import { useCallback, useEffect, useRef, useState } from 'react';
import { GameState } from '../engine/types';
import {
  ChatBubble,
  ClientMessage,
  RoomSnapshot,
  ServerMessage,
} from './protocol';

function getOrCreatePlayerId(): string {
  const key = 'hs_mj_player_id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = `p_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

export interface RoomClientApi {
  playerId: string;
  connected: boolean;
  room: RoomSnapshot | null;
  mySeat: number;
  remoteState: GameState | null;
  errorMsg: string | null;
  clearError: () => void;
  chatBubbles: ChatBubble[];
  send: (msg: ClientMessage) => void;
  disconnectRoom: () => void;
}

export function useRoomClient(): RoomClientApi {
  const playerId = useRef<string>(getOrCreatePlayerId()).current;
  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<ClientMessage[]>([]);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);
  const lastRoomMetaRef = useRef<{
    roomCode: string;
    name: string;
    avatarId: RoomSnapshot['seats'][number]['avatarId'];
  } | null>(null);

  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [mySeat, setMySeat] = useState(0);
  const [remoteState, setRemoteState] = useState<GameState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chatBubbles, setChatBubbles] = useState<ChatBubble[]>([]);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      // Auto re-attach to active room after mobile network blip / screen wake
      if (lastRoomMetaRef.current && queueRef.current.length === 0) {
        const meta = lastRoomMetaRef.current;
        ws.send(
          JSON.stringify({
            type: 'join_room',
            roomCode: meta.roomCode,
            playerId,
            name: meta.name,
            avatarId: meta.avatarId,
          } satisfies ClientMessage)
        );
      }
      while (queueRef.current.length > 0) {
        const next = queueRef.current.shift()!;
        ws.send(JSON.stringify(next));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage;
        if (msg.type === 'room_joined') {
          setMySeat(msg.mySeat);
          setRoom(msg.room);
          setRemoteState(null);
          setErrorMsg(null);
          const me = msg.room.seats[msg.mySeat];
          if (me) {
            lastRoomMetaRef.current = {
              roomCode: msg.room.roomCode,
              name: me.name,
              avatarId: me.avatarId,
            };
          }
        } else if (msg.type === 'room_update') {
          setRoom(msg.room);
        } else if (msg.type === 'game_state') {
          setMySeat(msg.mySeat);
          setRoom(msg.room);
          setRemoteState(msg.state);
          const me = msg.room.seats[msg.mySeat];
          if (me) {
            lastRoomMetaRef.current = {
              roomCode: msg.room.roomCode,
              name: me.name,
              avatarId: me.avatarId,
            };
          }
        } else if (msg.type === 'chat_broadcast') {
          setChatBubbles((prev) => [...prev.slice(-8), msg.bubble]);
          setTimeout(() => {
            setChatBubbles((prev) => prev.filter((b) => b.id !== msg.bubble.id));
          }, 3400);
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message);
        }
      } catch {
        // Ignore malformed server packets
      }
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      if (!unmountedRef.current) {
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, 1800);
      }
    };

    ws.onerror = () => {
      setConnected(false);
    };
  }, [playerId]);

  useEffect(() => {
    unmountedRef.current = false;
    connect();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        connect();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unmountedRef.current = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback(
    (msg: ClientMessage) => {
      if (msg.type === 'leave_room') {
        lastRoomMetaRef.current = null;
      }
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      } else {
        queueRef.current.push(msg);
        connect();
      }
    },
    [connect]
  );

  const disconnectRoom = useCallback(() => {
    lastRoomMetaRef.current = null;
    send({ type: 'leave_room' });
    setRoom(null);
    setRemoteState(null);
    setMySeat(0);
  }, [send]);

  return {
    playerId,
    connected,
    room,
    mySeat,
    remoteState,
    errorMsg,
    clearError: () => setErrorMsg(null),
    chatBubbles,
    send,
    disconnectRoom,
  };
}
