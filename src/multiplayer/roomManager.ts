import type { WebSocket } from 'ws';
import {
  chooseAiHaidiDecision,
  chooseAiLiangDecision,
  chooseAiReaction,
  chooseAiSelfAction,
} from '../engine/ai';
import {
  advanceFromDice,
  beginPlayingAfterLaizi,
  declareSelfGang,
  declareSelfHu,
  discardTile,
  handleLiangDecision,
  resolveHaidi,
  startNewMatch,
  startRound,
  submitReaction,
} from '../engine/game';
import { GameState, RoomConfig } from '../engine/types';
import {
  AvatarId,
  ClientMessage,
  RoomSeatInfo,
  RoomSnapshot,
  ServerMessage,
} from './protocol';

const BOT_PROFILES: Array<{ name: string; avatarId: AvatarId }> = [
  { name: '磁湖雀友', avatarId: 'qinglian' },
  { name: '大冶牌神', avatarId: 'caishen' },
  { name: '阳新阿妹', avatarId: 'taohua' },
  { name: '西塞少侠', avatarId: 'shaoxia' },
];

interface Room {
  roomCode: string;
  hostSeat: number;
  config: RoomConfig;
  status: 'waiting' | 'playing';
  seats: RoomSeatInfo[];
  sockets: Map<number, WebSocket>;
  gameState: GameState | null;
  stepTimer: ReturnType<typeof setTimeout> | null;
  autoStartSeconds: number | null;
  autoStartInterval: ReturnType<typeof setInterval> | null;
  chatSeq: number;
}

interface ClientSession {
  ws: WebSocket;
  roomCode: string | null;
  seat: number | null;
  playerId: string | null;
}

function sendJson(ws: WebSocket | undefined, msg: ServerMessage) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Ignore closed socket write errors
  }
}

function makeEmptySeat(seat: number): RoomSeatInfo {
  return {
    seat,
    playerId: null,
    name: '',
    avatarId: 'abao',
    isBot: false,
    isReady: false,
    connected: false,
  };
}

function makeBotSeat(seat: number): RoomSeatInfo {
  const profile = BOT_PROFILES[seat % BOT_PROFILES.length];
  return {
    seat,
    playerId: `bot-${seat}`,
    name: profile.name,
    avatarId: profile.avatarId,
    isBot: true,
    isReady: true,
    connected: true,
  };
}

/**
 * Masks opponent hands and wall contents for a specific player's view during play.
 */
function sanitizeStateForSeat(state: GameState, viewerSeat: number): GameState {
  if (state.phase === 'round_end') return state;
  return {
    ...state,
    wall: state.wall.map((t) => ({ id: t.id, kind: -1 })),
    players: state.players.map((p) => {
      if (p.seat === viewerSeat) return p;
      return {
        ...p,
        hand: p.hand.map((t) => ({ id: t.id, kind: -1 })),
        melds: p.melds.map((m) =>
          m.type === 'angang'
            ? { ...m, tiles: m.tiles.map((t) => ({ id: t.id, kind: -1 })) }
            : m
        ),
      };
    }),
  };
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private sessions = new Map<WebSocket, ClientSession>();

  handleConnection(ws: WebSocket) {
    const session: ClientSession = {
      ws,
      roomCode: null,
      seat: null,
      playerId: null,
    };
    this.sessions.set(ws, session);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as ClientMessage;
        this.handleMessage(session, msg);
      } catch {
        sendJson(ws, { type: 'error', message: '无效消息格式' });
      }
    });

    ws.on('close', () => {
      this.handleDisconnect(session);
      this.sessions.delete(ws);
    });
  }

  private generateCode(): string {
    for (let i = 0; i < 50; i++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (!this.rooms.has(code)) return code;
    }
    return String(Date.now()).slice(-6);
  }

  private toSnapshot(room: Room): RoomSnapshot {
    return {
      roomCode: room.roomCode,
      hostSeat: room.hostSeat,
      config: { ...room.config },
      status: room.status,
      seats: room.seats.map((s) => ({ ...s })),
      autoStartSeconds: room.autoStartSeconds,
    };
  }

  private broadcastRoom(room: Room) {
    const snap = this.toSnapshot(room);
    for (const [, ws] of room.sockets) {
      sendJson(ws, { type: 'room_update', room: snap });
    }
  }

  private broadcastGameState(room: Room) {
    if (!room.gameState) return;
    const snap = this.toSnapshot(room);
    for (const [seat, ws] of room.sockets) {
      sendJson(ws, {
        type: 'game_state',
        mySeat: seat,
        state: sanitizeStateForSeat(room.gameState, seat),
        room: snap,
      });
    }
  }

  private clearTimers(room: Room) {
    if (room.stepTimer) {
      clearTimeout(room.stepTimer);
      room.stepTimer = null;
    }
    if (room.autoStartInterval) {
      clearInterval(room.autoStartInterval);
      room.autoStartInterval = null;
    }
  }

  private isSeatAutomated(room: Room, seat: number): boolean {
    const s = room.seats[seat];
    if (!s) return true;
    return s.isBot || !s.connected;
  }

  private scheduleNextStep(room: Room) {
    if (room.stepTimer) {
      clearTimeout(room.stepTimer);
      room.stepTimer = null;
    }
    const st = room.gameState;
    if (!st || st.phase === 'lobby' || st.phase === 'round_end') return;

    if (st.phase === 'dice') {
      room.stepTimer = setTimeout(() => {
        if (!room.gameState || room.gameState.phase !== 'dice') return;
        room.gameState = advanceFromDice(room.gameState);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
      }, 1350);
      return;
    }

    if (st.phase === 'laizi_reveal') {
      room.stepTimer = setTimeout(() => {
        if (!room.gameState || room.gameState.phase !== 'laizi_reveal') return;
        room.gameState = beginPlayingAfterLaizi(room.gameState);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
      }, 1400);
      return;
    }

    if (st.phase === 'liang' && st.pendingLiang) {
      const seat = st.pendingLiang.seat;
      if (this.isSeatAutomated(room, seat)) {
        room.stepTimer = setTimeout(() => {
          if (!room.gameState || room.gameState.phase !== 'liang' || !room.gameState.pendingLiang) {
            return;
          }
          const s = room.gameState.pendingLiang.seat;
          room.gameState = handleLiangDecision(
            room.gameState,
            s,
            chooseAiLiangDecision(room.gameState, s)
          );
          this.broadcastGameState(room);
          this.scheduleNextStep(room);
        }, 620);
      }
      return;
    }

    if (st.phase === 'haidi' && st.pendingHaidi) {
      const { seat, canHu } = st.pendingHaidi;
      const auto = this.isSeatAutomated(room, seat);
      if (auto || !canHu) {
        room.stepTimer = setTimeout(() => {
          if (!room.gameState || room.gameState.phase !== 'haidi' || !room.gameState.pendingHaidi) {
            return;
          }
          const { seat: s, canHu: ch } = room.gameState.pendingHaidi;
          const doHu = this.isSeatAutomated(room, s)
            ? chooseAiHaidiDecision(room.gameState, s)
            : false;
          if (!this.isSeatAutomated(room, s) && ch) return;
          room.gameState = resolveHaidi(room.gameState, s, doHu);
          this.broadcastGameState(room);
          this.scheduleNextStep(room);
        }, auto ? 650 : 850);
      }
      return;
    }

    if (st.phase === 'playing') {
      if (st.pendingReaction) {
        const pendingAutoSeat = st.pendingReaction.activeSeats.find(
          (s) => this.isSeatAutomated(room, s) && !st.pendingReaction!.decisions[s]
        );
        if (pendingAutoSeat !== undefined) {
          room.stepTimer = setTimeout(() => {
            if (!room.gameState || !room.gameState.pendingReaction) return;
            const dec = chooseAiReaction(room.gameState, pendingAutoSeat);
            room.gameState = submitReaction(room.gameState, pendingAutoSeat, dec);
            this.broadcastGameState(room);
            this.scheduleNextStep(room);
          }, 360);
        }
        return;
      }

      if (this.isSeatAutomated(room, st.currentSeat)) {
        room.stepTimer = setTimeout(() => {
          if (
            !room.gameState ||
            room.gameState.phase !== 'playing' ||
            room.gameState.pendingReaction
          ) {
            return;
          }
          const seat = room.gameState.currentSeat;
          if (!this.isSeatAutomated(room, seat)) return;
          const act = chooseAiSelfAction(room.gameState, seat);
          if (act.type === 'hu') {
            room.gameState = declareSelfHu(room.gameState, seat);
          } else if (act.type === 'gang') {
            room.gameState = declareSelfGang(room.gameState, seat, act.option);
          } else {
            room.gameState = discardTile(room.gameState, seat, act.tileId);
          }
          this.broadcastGameState(room);
          this.scheduleNextStep(room);
        }, 620);
      }
    }
  }

  private fillEmptySeatsWithBotsAndStart(room: Room) {
    if (room.autoStartInterval) {
      clearInterval(room.autoStartInterval);
      room.autoStartInterval = null;
    }
    room.autoStartSeconds = null;

    // 自动补齐空位人机
    for (let i = 0; i < room.config.playerCount; i++) {
      if (!room.seats[i] || !room.seats[i].playerId) {
        room.seats[i] = makeBotSeat(i);
      }
    }
    room.seats = room.seats.slice(0, room.config.playerCount);
    room.status = 'playing';

    const profiles = room.seats.map((s) => ({
      name: s.name,
      isHuman: !s.isBot,
    }));

    room.gameState = startNewMatch(room.config, Math.random, profiles);
    this.broadcastGameState(room);
    this.scheduleNextStep(room);
  }

  private setAutoStart(room: Room, enabled: boolean) {
    if (room.autoStartInterval) {
      clearInterval(room.autoStartInterval);
      room.autoStartInterval = null;
    }
    if (!enabled || room.status !== 'waiting') {
      room.autoStartSeconds = null;
      this.broadcastRoom(room);
      return;
    }
    room.autoStartSeconds = 15;
    this.broadcastRoom(room);
    room.autoStartInterval = setInterval(() => {
      if (room.status !== 'waiting' || room.autoStartSeconds === null) {
        if (room.autoStartInterval) clearInterval(room.autoStartInterval);
        room.autoStartInterval = null;
        return;
      }
      room.autoStartSeconds--;
      if (room.autoStartSeconds <= 0) {
        this.fillEmptySeatsWithBotsAndStart(room);
      } else {
        this.broadcastRoom(room);
      }
    }, 1000);
  }

  private handleMessage(session: ClientSession, msg: ClientMessage) {
    switch (msg.type) {
      case 'create_room': {
        this.leaveCurrentRoom(session);
        const roomCode = this.generateCode();
        const seats: RoomSeatInfo[] = Array.from(
          { length: msg.config.playerCount },
          (_, i) => makeEmptySeat(i)
        );
        seats[0] = {
          seat: 0,
          playerId: msg.playerId,
          name: msg.name.trim() || '房主',
          avatarId: msg.avatarId,
          isBot: false,
          isReady: true,
          connected: true,
        };
        const room: Room = {
          roomCode,
          hostSeat: 0,
          config: { ...msg.config },
          status: 'waiting',
          seats,
          sockets: new Map([[0, session.ws]]),
          gameState: null,
          stepTimer: null,
          autoStartSeconds: null,
          autoStartInterval: null,
          chatSeq: 0,
        };
        this.rooms.set(roomCode, room);
        session.roomCode = roomCode;
        session.seat = 0;
        session.playerId = msg.playerId;

        sendJson(session.ws, {
          type: 'room_joined',
          mySeat: 0,
          room: this.toSnapshot(room),
        });
        return;
      }

      case 'join_room': {
        const code = msg.roomCode.trim();
        const room = this.rooms.get(code);
        if (!room) {
          sendJson(session.ws, { type: 'error', message: `房间 ${code} 不存在` });
          return;
        }
        this.leaveCurrentRoom(session);

        // Reconnect existing human player?
        const existing = room.seats.find(
          (s) => !s.isBot && s.playerId === msg.playerId
        );
        if (existing) {
          existing.connected = true;
          existing.name = msg.name.trim() || existing.name;
          existing.avatarId = msg.avatarId;
          room.sockets.set(existing.seat, session.ws);
          session.roomCode = code;
          session.seat = existing.seat;
          session.playerId = msg.playerId;

          if (room.status === 'playing' && room.gameState) {
            sendJson(session.ws, {
              type: 'game_state',
              mySeat: existing.seat,
              state: sanitizeStateForSeat(room.gameState, existing.seat),
              room: this.toSnapshot(room),
            });
          } else {
            sendJson(session.ws, {
              type: 'room_joined',
              mySeat: existing.seat,
              room: this.toSnapshot(room),
            });
          }
          this.broadcastRoom(room);
          return;
        }

        if (room.status !== 'waiting') {
          sendJson(session.ws, { type: 'error', message: '该房间已开始对局' });
          return;
        }

        // Find empty seat first, or replace a bot seat
        let target = room.seats.find((s) => !s.playerId);
        if (!target) {
          target = room.seats.find((s) => s.isBot);
        }
        if (!target) {
          sendJson(session.ws, { type: 'error', message: '房间人数已满' });
          return;
        }

        target.playerId = msg.playerId;
        target.name = msg.name.trim() || `雀友${target.seat + 1}`;
        target.avatarId = msg.avatarId;
        target.isBot = false;
        target.isReady = true;
        target.connected = true;

        room.sockets.set(target.seat, session.ws);
        session.roomCode = code;
        session.seat = target.seat;
        session.playerId = msg.playerId;

        sendJson(session.ws, {
          type: 'room_joined',
          mySeat: target.seat,
          room: this.toSnapshot(room),
        });
        this.broadcastRoom(room);
        return;
      }

      case 'leave_room': {
        this.leaveCurrentRoom(session);
        return;
      }

      default:
        break;
    }

    if (!session.roomCode || session.seat === null) return;
    const room = this.rooms.get(session.roomCode);
    if (!room) return;
    const seat = session.seat;

    switch (msg.type) {
      case 'toggle_ready': {
        if (room.status !== 'waiting') return;
        const s = room.seats[seat];
        if (s && !s.isBot) {
          s.isReady = !s.isReady;
          this.broadcastRoom(room);
        }
        return;
      }

      case 'update_config': {
        if (room.status !== 'waiting' || seat !== room.hostSeat) return;
        room.config = { ...msg.config };
        // Resize seats if playerCount changed
        const nextSeats: RoomSeatInfo[] = [];
        for (let i = 0; i < room.config.playerCount; i++) {
          nextSeats.push(room.seats[i] ?? makeEmptySeat(i));
        }
        // Kick overflow non-host seats cleanly if shrunk
        for (let i = room.config.playerCount; i < room.seats.length; i++) {
          const ws = room.sockets.get(i);
          if (ws) {
            sendJson(ws, { type: 'error', message: '房主调整了人数，请重新加入' });
            room.sockets.delete(i);
          }
        }
        room.seats = nextSeats;
        this.broadcastRoom(room);
        return;
      }

      case 'toggle_bot_seat': {
        if (room.status !== 'waiting' || seat !== room.hostSeat) return;
        const target = room.seats[msg.seat];
        if (!target || msg.seat === room.hostSeat) return;
        if (!target.playerId) {
          room.seats[msg.seat] = makeBotSeat(msg.seat);
        } else if (target.isBot) {
          room.seats[msg.seat] = makeEmptySeat(msg.seat);
        }
        this.broadcastRoom(room);
        return;
      }

      case 'toggle_auto_start': {
        if (room.status !== 'waiting' || seat !== room.hostSeat) return;
        this.setAutoStart(room, msg.enabled);
        return;
      }

      case 'start_match': {
        if (room.status !== 'waiting' || seat !== room.hostSeat) return;
        this.fillEmptySeatsWithBotsAndStart(room);
        return;
      }

      case 'chat': {
        room.chatSeq++;
        const sender = room.seats[seat];
        const bubble = {
          id: room.chatSeq,
          seat,
          name: sender?.name || `玩家${seat + 1}`,
          text: msg.text.slice(0, 40),
          emoji: msg.emoji,
        };
        for (const [, ws] of room.sockets) {
          sendJson(ws, { type: 'chat_broadcast', bubble });
        }
        return;
      }

      case 'skip_phase': {
        if (!room.gameState) return;
        if (room.gameState.phase === 'dice') {
          room.gameState = advanceFromDice(room.gameState);
          this.broadcastGameState(room);
          this.scheduleNextStep(room);
        } else if (room.gameState.phase === 'laizi_reveal') {
          room.gameState = beginPlayingAfterLaizi(room.gameState);
          this.broadcastGameState(room);
          this.scheduleNextStep(room);
        }
        return;
      }

      case 'liang': {
        if (!room.gameState) return;
        room.gameState = handleLiangDecision(room.gameState, seat, msg.doLiang);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }

      case 'discard': {
        if (!room.gameState) return;
        room.gameState = discardTile(room.gameState, seat, msg.tileId);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }

      case 'self_hu': {
        if (!room.gameState) return;
        room.gameState = declareSelfHu(room.gameState, seat);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }

      case 'self_gang': {
        if (!room.gameState) return;
        room.gameState = declareSelfGang(room.gameState, seat, msg.option);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }

      case 'reaction': {
        if (!room.gameState) return;
        room.gameState = submitReaction(room.gameState, seat, msg.decision);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }

      case 'haidi': {
        if (!room.gameState) return;
        room.gameState = resolveHaidi(room.gameState, seat, msg.doHu);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }

      case 'next_round': {
        if (!room.gameState || room.gameState.phase !== 'round_end') return;
        const profiles = room.seats.map((s) => ({
          name: s.name,
          isHuman: !s.isBot,
        }));
        room.gameState = startRound(room.gameState, Math.random, profiles);
        this.broadcastGameState(room);
        this.scheduleNextStep(room);
        return;
      }
    }
  }

  private leaveCurrentRoom(session: ClientSession) {
    if (!session.roomCode || session.seat === null) return;
    const room = this.rooms.get(session.roomCode);
    const seat = session.seat;
    session.roomCode = null;
    session.seat = null;
    if (!room) return;

    room.sockets.delete(seat);

    if (room.status === 'waiting') {
      room.seats[seat] = makeEmptySeat(seat);
      // Reassign host if host left
      if (seat === room.hostSeat) {
        const nextHuman = room.seats.find((s) => !s.isBot && s.playerId);
        if (nextHuman) {
          room.hostSeat = nextHuman.seat;
        }
      }
    } else if (room.seats[seat]) {
      // Mid-game leave -> mark disconnected so AI takes over seamlessly
      room.seats[seat].connected = false;
      this.scheduleNextStep(room);
    }

    // Cleanup room if no connected humans remain
    if (room.sockets.size === 0) {
      this.clearTimers(room);
      this.rooms.delete(room.roomCode);
    } else {
      this.broadcastRoom(room);
    }
  }

  private handleDisconnect(session: ClientSession) {
    this.leaveCurrentRoom(session);
  }
}
