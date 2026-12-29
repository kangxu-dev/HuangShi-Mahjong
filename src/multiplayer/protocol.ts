import { GameState, RoomConfig, SelfGangOption } from '../engine/types';
import { ReactionDecision } from '../engine/game';

export type AvatarId = 'abao' | 'qinglian' | 'shaoxia' | 'caishen' | 'taohua' | 'biaoshi';

export interface RoomSeatInfo {
  seat: number;
  playerId: string | null;
  name: string;
  avatarId: AvatarId;
  isBot: boolean;
  isReady: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  hostSeat: number;
  config: RoomConfig;
  status: 'waiting' | 'playing';
  seats: RoomSeatInfo[];
  /** Seconds left until auto-fill bots & start, or null if paused */
  autoStartSeconds: number | null;
}

export interface ChatBubble {
  id: number;
  seat: number;
  name: string;
  text: string;
  emoji?: string;
}

export type ClientMessage =
  | {
      type: 'create_room';
      playerId: string;
      name: string;
      avatarId: AvatarId;
      config: RoomConfig;
    }
  | {
      type: 'join_room';
      roomCode: string;
      playerId: string;
      name: string;
      avatarId: AvatarId;
    }
  | { type: 'leave_room' }
  | { type: 'toggle_ready' }
  | { type: 'update_config'; config: RoomConfig }
  | { type: 'toggle_bot_seat'; seat: number }
  | { type: 'toggle_auto_start'; enabled: boolean }
  | { type: 'start_match' }
  | { type: 'skip_phase' }
  | { type: 'liang'; doLiang: boolean }
  | { type: 'discard'; tileId: number }
  | { type: 'self_hu' }
  | { type: 'self_gang'; option: SelfGangOption }
  | { type: 'reaction'; decision: ReactionDecision }
  | { type: 'haidi'; doHu: boolean }
  | { type: 'next_round' }
  | { type: 'chat'; text: string; emoji?: string };

export type ServerMessage =
  | {
      type: 'room_joined';
      mySeat: number;
      room: RoomSnapshot;
    }
  | {
      type: 'room_update';
      room: RoomSnapshot;
    }
  | {
      type: 'game_state';
      mySeat: number;
      state: GameState;
      room: RoomSnapshot;
    }
  | {
      type: 'chat_broadcast';
      bubble: ChatBubble;
    }
  | {
      type: 'error';
      message: string;
    };
