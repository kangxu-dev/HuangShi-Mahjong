import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActionVfx } from './components/ActionVfx';
import { HallScreen } from './components/HallScreen';
import { LobbyModal } from './components/LobbyModal';
import { MahjongTile } from './components/MahjongTile';
import { PlayerAvatar } from './components/PlayerAvatar';
import { RulesModal } from './components/RulesModal';
import { SettlementModal } from './components/SettlementModal';
import { WaitingRoom } from './components/WaitingRoom';
import {
  chooseAiHaidiDecision,
  chooseAiLiangDecision,
  chooseAiReaction,
  chooseAiSelfAction,
} from './engine/ai';
import {
  advanceFromDice,
  beginPlayingAfterLaizi,
  createLobbyState,
  declareSelfGang,
  declareSelfHu,
  discardTile,
  getSelfTurnOptions,
  handleLiangDecision,
  resolveHaidi,
  startNewMatch,
  startRound,
  submitReaction,
} from './engine/game';
import { getWaitingTiles } from './engine/hu';
import { meetsMinHuScore } from './engine/scoring';
import { getTileShortName, getWindLabel } from './engine/tiles';
import {
  DEFAULT_ROOM_CONFIG,
  GameState,
  PlayerState,
  RoomConfig,
  SelfGangOption,
  TileKind,
} from './engine/types';
import { AvatarId, ChatBubble } from './multiplayer/protocol';
import { useRoomClient } from './multiplayer/useRoomClient';
import { sound } from './utils/sound';

type SeatPosition = 'bottom' | 'right' | 'top' | 'left';

const SOLO_BOT_AVATARS: AvatarId[] = ['qinglian', 'caishen', 'taohua', 'shaoxia'];
const QUICK_CHATS: Array<{ emoji: string; text: string }> = [
  { emoji: '😄', text: '快点吧，我等到花儿都谢了！' },
  { emoji: '🔥', text: '手气爆棚，谁也挡不住！' },
  { emoji: '👏', text: '这手牌打得漂亮！' },
  { emoji: '😅', text: '别杠了，给条活路吧！' },
  { emoji: '🧧', text: '大胡在手，天下我有！' },
  { emoji: '🤝', text: '承让承让，再来一局！' },
];

function getSeatPosition(
  seat: number,
  mySeat: number,
  playerCount: number
): SeatPosition {
  const rel = (seat - mySeat + playerCount) % playerCount;
  if (rel === 0) return 'bottom';
  if (playerCount === 2) return 'top';
  if (playerCount === 3) return rel === 1 ? 'right' : 'left';
  if (rel === 1) return 'right';
  if (rel === 2) return 'top';
  return 'left';
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    out.push(items.slice(i, i + chunkSize));
  }
  return out;
}

function countVisibleTiles(state: GameState, mySeat: number, kind: TileKind): number {
  let count = 0;
  if (state.indicatorTile?.kind === kind) count++;
  for (const h of state.haidiRevealed) {
    if (h.tile.kind === kind) count++;
  }
  for (const p of state.players) {
    for (const d of p.discards) if (d.kind === kind) count++;
    for (const ls of p.liangSets) {
      for (const t of ls.tiles) if (t.kind === kind) count++;
    }
    for (const sg of p.singleGangs) {
      if (sg.tile.kind === kind) count++;
    }
    for (const m of p.melds) {
      if (m.type === 'angang' && p.seat !== mySeat) continue;
      for (const t of m.tiles) if (t.kind === kind) count++;
    }
    if (p.seat === mySeat) {
      for (const t of p.hand) if (t.kind === kind) count++;
    }
  }
  return count;
}

const DiceFace: React.FC<{ value: number }> = ({ value }) => (
  <span className="dice-cube">{value}</span>
);

export const App: React.FC = () => {
  // User profile (persisted in localStorage)
  const [nickname, setNickname] = useState<string>(
    () => localStorage.getItem('hs_mj_name') || '雀圣玩家'
  );
  const [avatarId, setAvatarId] = useState<AvatarId>(
    () => (localStorage.getItem('hs_mj_avatar') as AvatarId) || 'abao'
  );
  const [beans, setBeans] = useState<number>(() => {
    const saved = Number(localStorage.getItem('hs_mj_beans'));
    return Number.isFinite(saved) && saved > 0 ? saved : 10000;
  });

  // Solo state vs Multiplayer Room Client
  const [soloState, setSoloState] = useState<GameState>(() =>
    createLobbyState(DEFAULT_ROOM_CONFIG)
  );
  const [soloBubbles, setSoloBubbles] = useState<ChatBubble[]>([]);
  const soloBubbleSeq = useRef(0);

  const client = useRoomClient();
  const isMultiplayer = Boolean(client.room);
  const state =
    isMultiplayer && client.remoteState ? client.remoteState : soloState;
  const mySeat = isMultiplayer ? client.mySeat : 0;

  // Modals & local UI state
  const [createRoomConfigModal, setCreateRoomConfigModal] = useState<
    null | 'create' | 'edit_room' | 'solo_settings'
  >(null);
  const [showRules, setShowRules] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [hoveredTileId, setHoveredTileId] = useState<number | null>(null);
  const [showGangPicker, setShowGangPicker] = useState(false);
  const [showChiPicker, setShowChiPicker] = useState(false);
  const [muted, setMuted] = useState(false);
  const [autoTrust, setAutoTrust] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitPhone, setIsPortraitPhone] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.innerWidth <= 900 &&
      window.innerHeight > window.innerWidth
  );
  const [wantLandscape, setWantLandscape] = useState(false);
  const [turnSeconds, setTurnSeconds] = useState(15);
  const [vfxBanner, setVfxBanner] = useState<{ text: string; id: number } | null>(
    null
  );

  const lastSettledSeq = useRef<number>(-1);
  const lastBannerId = useRef<number>(0);

  // Detect ?room=XXXXXX URL invite on mount
  const [urlRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim() ?? '';
    return /^\d{6}$/.test(code) ? code : '';
  });

  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (urlRoomCode && !autoJoinedRef.current && client.connected && !client.room) {
      autoJoinedRef.current = true;
      client.send({
        type: 'join_room',
        roomCode: urlRoomCode,
        playerId: client.playerId,
        name: nickname,
        avatarId,
      });
    }
  }, [urlRoomCode, client.connected, client.room, client, nickname, avatarId]);

  const handleUpdateProfile = (name: string, av: AvatarId) => {
    setNickname(name);
    setAvatarId(av);
    localStorage.setItem('hs_mj_name', name);
    localStorage.setItem('hs_mj_avatar', av);
  };

  // Update 欢乐豆 on round settlement
  useEffect(() => {
    if (
      state.phase === 'round_end' &&
      state.settlement &&
      state.actionSeq !== lastSettledSeq.current
    ) {
      lastSettledSeq.current = state.actionSeq;
      const delta = state.settlement.scoreDeltas[mySeat] ?? 0;
      if (delta !== 0) {
        setBeans((prev) => {
          const next = Math.max(0, prev + delta * 100);
          localStorage.setItem('hs_mj_beans', String(next));
          return next;
        });
      }
    }
  }, [state.phase, state.settlement, state.actionSeq, mySeat]);

  // Trigger dramatic VFX & sound on action banners
  useEffect(() => {
    if (!state.banner || state.banner.id === lastBannerId.current) return;
    lastBannerId.current = state.banner.id;
    setVfxBanner({ text: state.banner.text, id: state.banner.id });
    if (state.phase === 'round_end' && !state.settlement?.isHuangZhuang) {
      sound.playWin(state.banner.text);
    } else {
      sound.playAction(state.banner.text);
    }
    const t = setTimeout(() => setVfxBanner(null), 1350);
    return () => clearTimeout(t);
  }, [state.banner, state.phase, state.settlement]);

  // Turn countdown timer visual (resets every turn/reaction)
  useEffect(() => {
    if (state.phase !== 'playing' && state.phase !== 'liang' && state.phase !== 'haidi') {
      return;
    }
    setTurnSeconds(15);
    const id = setInterval(() => {
      setTurnSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [state.phase, state.currentSeat, state.pendingReaction, state.pendingHaidi, state.pendingLiang]);

  // Track mobile portrait orientation & sync fullscreen status
  useEffect(() => {
    const checkPortrait = () => {
      setIsPortraitPhone(
        window.innerWidth <= 900 && window.innerHeight > window.innerWidth
      );
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('resize', checkPortrait);
    window.addEventListener('orientationchange', checkPortrait);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', checkPortrait);
      window.removeEventListener('orientationchange', checkPortrait);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const isTableActive =
    (isMultiplayer && client.room?.status === 'playing') ||
    (!isMultiplayer && soloState.phase !== 'lobby');

  // Auto-enter virtual landscape when starting a match on a portrait phone
  const prevTableActiveRef = useRef(false);
  useEffect(() => {
    if (isTableActive && !prevTableActiveRef.current && isPortraitPhone) {
      setWantLandscape(true);
    } else if (!isTableActive && prevTableActiveRef.current) {
      setWantLandscape(false);
    }
    prevTableActiveRef.current = isTableActive;
  }, [isTableActive, isPortraitPhone]);

  const effectiveForceLandscape = isPortraitPhone && wantLandscape;

  const handleToggleLandscape = () => {
    const next = !wantLandscape;
    setWantLandscape(next);
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (o: string) => Promise<void>;
      unlock?: () => void;
    };
    if (next && orientation?.lock) {
      orientation.lock('landscape').catch(() => {});
    } else if (!next && orientation?.unlock) {
      try {
        orientation.unlock();
      } catch {
        // ignore
      }
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        if (orientation?.lock) {
          orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // iOS Safari / WeChat fallback: toggle CSS landscape directly
      if (isPortraitPhone) {
        setWantLandscape((v) => !v);
      }
    }
  };

  // Clear local pickers on phase/turn changes
  useEffect(() => {
    setSelectedTileId(null);
    setHoveredTileId(null);
    setShowGangPicker(false);
    setShowChiPicker(false);
  }, [state.phase, state.currentSeat, state.pendingReaction, state.roundNumber]);

  // ==================== SOLO MODE SCHEDULER ====================
  useEffect(() => {
    if (isMultiplayer) return;
    if (soloState.phase === 'lobby' || soloState.phase === 'round_end') return;

    if (soloState.phase === 'dice') {
      sound.playDice();
      const t = setTimeout(() => setSoloState((p) => advanceFromDice(p)), 1300);
      return () => clearTimeout(t);
    }

    if (soloState.phase === 'laizi_reveal') {
      sound.playAction();
      const t = setTimeout(
        () => setSoloState((p) => beginPlayingAfterLaizi(p)),
        1350
      );
      return () => clearTimeout(t);
    }

    if (soloState.phase === 'liang' && soloState.pendingLiang) {
      const seat = soloState.pendingLiang.seat;
      if (!soloState.players[seat].isHuman || autoTrust) {
        const t = setTimeout(() => {
          setSoloState((prev) => {
            if (prev.phase !== 'liang' || !prev.pendingLiang) return prev;
            const s = prev.pendingLiang.seat;
            return handleLiangDecision(prev, s, chooseAiLiangDecision(prev, s));
          });
        }, 560);
        return () => clearTimeout(t);
      }
      return;
    }

    if (soloState.phase === 'haidi' && soloState.pendingHaidi) {
      const { seat, canHu } = soloState.pendingHaidi;
      const isHuman = soloState.players[seat].isHuman && !autoTrust;
      if (!isHuman || !canHu) {
        const t = setTimeout(() => {
          setSoloState((prev) => {
            if (prev.phase !== 'haidi' || !prev.pendingHaidi) return prev;
            const s = prev.pendingHaidi.seat;
            const doH =
              !prev.players[s].isHuman || autoTrust
                ? chooseAiHaidiDecision(prev, s)
                : false;
            return resolveHaidi(prev, s, doH);
          });
        }, !isHuman ? 600 : 820);
        return () => clearTimeout(t);
      }
      return;
    }

    if (soloState.phase === 'playing') {
      if (soloState.pendingReaction) {
        const pendingSeat = soloState.pendingReaction.activeSeats.find(
          (s) =>
            (!soloState.players[s].isHuman || autoTrust) &&
            !soloState.pendingReaction!.decisions[s]
        );
        if (pendingSeat !== undefined) {
          const t = setTimeout(() => {
            setSoloState((prev) => {
              if (!prev.pendingReaction) return prev;
              return submitReaction(
                prev,
                pendingSeat,
                chooseAiReaction(prev, pendingSeat)
              );
            });
          }, 340);
          return () => clearTimeout(t);
        }
        return;
      }

      if (!soloState.players[soloState.currentSeat].isHuman || autoTrust) {
        const t = setTimeout(() => {
          setSoloState((prev) => {
            if (prev.phase !== 'playing' || prev.pendingReaction) return prev;
            const seat = prev.currentSeat;
            if (prev.players[seat].isHuman && !autoTrust) return prev;
            const act = chooseAiSelfAction(prev, seat);
            if (act.type === 'hu') return declareSelfHu(prev, seat);
            if (act.type === 'gang') return declareSelfGang(prev, seat, act.option);
            sound.playTileClick();
            return discardTile(prev, seat, act.tileId);
          });
        }, 560);
        return () => clearTimeout(t);
      }
    }
  }, [soloState, isMultiplayer, autoTrust]);

  // Multiplayer 托管 auto-play for human if enabled
  useEffect(() => {
    if (!isMultiplayer || !autoTrust || !client.remoteState) return;
    const st = client.remoteState;
    if (st.phase === 'liang' && st.pendingLiang?.seat === mySeat) {
      const t = setTimeout(() => {
        client.send({
          type: 'liang',
          doLiang: chooseAiLiangDecision(st, mySeat),
        });
      }, 450);
      return () => clearTimeout(t);
    }
    if (st.phase === 'haidi' && st.pendingHaidi?.seat === mySeat && st.pendingHaidi.canHu) {
      const t = setTimeout(() => {
        client.send({ type: 'haidi', doHu: true });
      }, 450);
      return () => clearTimeout(t);
    }
    if (st.phase === 'playing') {
      if (
        st.pendingReaction &&
        st.pendingReaction.activeSeats.includes(mySeat) &&
        !st.pendingReaction.decisions[mySeat]
      ) {
        const t = setTimeout(() => {
          client.send({
            type: 'reaction',
            decision: chooseAiReaction(st, mySeat),
          });
        }, 420);
        return () => clearTimeout(t);
      }
      if (!st.pendingReaction && st.currentSeat === mySeat && st.players[mySeat].hand.length % 3 === 2) {
        const t = setTimeout(() => {
          const act = chooseAiSelfAction(st, mySeat);
          if (act.type === 'hu') client.send({ type: 'self_hu' });
          else if (act.type === 'gang') client.send({ type: 'self_gang', option: act.option });
          else client.send({ type: 'discard', tileId: act.tileId });
        }, 520);
        return () => clearTimeout(t);
      }
    }
  }, [isMultiplayer, autoTrust, client.remoteState, mySeat, client]);

  // ==================== UNIFIED GAME ACTIONS ====================
  const dispatchSkipPhase = () => {
    if (isMultiplayer) {
      client.send({ type: 'skip_phase' });
    } else if (soloState.phase === 'dice') {
      setSoloState((p) => advanceFromDice(p));
    } else if (soloState.phase === 'laizi_reveal') {
      setSoloState((p) => beginPlayingAfterLaizi(p));
    }
  };

  const dispatchLiang = (doLiang: boolean) => {
    if (isMultiplayer) client.send({ type: 'liang', doLiang });
    else setSoloState((p) => handleLiangDecision(p, 0, doLiang));
  };

  const dispatchDiscard = (tileId: number) => {
    sound.playTileClick();
    setSelectedTileId(null);
    if (isMultiplayer) client.send({ type: 'discard', tileId });
    else setSoloState((p) => discardTile(p, 0, tileId));
  };

  const dispatchSelfHu = () => {
    if (isMultiplayer) client.send({ type: 'self_hu' });
    else setSoloState((p) => declareSelfHu(p, 0));
  };

  const dispatchSelfGang = (option: SelfGangOption) => {
    setShowGangPicker(false);
    if (isMultiplayer) client.send({ type: 'self_gang', option });
    else setSoloState((p) => declareSelfGang(p, 0, option));
  };

  const dispatchReaction = (
    decision: Parameters<typeof submitReaction>[2]
  ) => {
    setShowChiPicker(false);
    if (isMultiplayer) client.send({ type: 'reaction', decision });
    else setSoloState((p) => submitReaction(p, 0, decision));
  };

  const dispatchHaidi = (doHu: boolean) => {
    if (isMultiplayer) client.send({ type: 'haidi', doHu });
    else setSoloState((p) => resolveHaidi(p, 0, doHu));
  };

  const dispatchNextRound = () => {
    if (isMultiplayer) client.send({ type: 'next_round' });
    else setSoloState((p) => startRound(p));
  };

  const pushSoloBubble = (seat: number, name: string, text: string, emoji?: string) => {
    soloBubbleSeq.current++;
    const id = soloBubbleSeq.current;
    setSoloBubbles((prev) => [...prev.slice(-6), { id, seat, name, text, emoji }]);
    setTimeout(() => {
      setSoloBubbles((prev) => prev.filter((b) => b.id !== id));
    }, 3400);
  };

  const handleSendChat = (text: string, emoji?: string) => {
    setShowChatMenu(false);
    if (isMultiplayer) {
      client.send({ type: 'chat', text, emoji });
    } else {
      pushSoloBubble(0, nickname, text, emoji);
      // Friendly AI banter reply in solo mode
      if (soloState.players.length > 1) {
        const bot = soloState.players[1 + Math.floor(Math.random() * (soloState.players.length - 1))];
        const replies = ['哈哈，接招吧！', '稳住别慌，马上胡了！', '这局必出大胡！'];
        setTimeout(() => {
          pushSoloBubble(
            bot.seat,
            bot.name,
            replies[Math.floor(Math.random() * replies.length)],
            '😎'
          );
        }, 900);
      }
    }
  };

  const startSoloMatch = (cfg: RoomConfig) => {
    setAutoTrust(false);
    setCreateRoomConfigModal(null);
    const profiles = Array.from({ length: cfg.playerCount }, (_, i) => ({
      name:
        i === 0
          ? nickname
          : ['磁湖雀友', '大冶牌神', '阳新阿妹'][i - 1] ?? `雀友${i}`,
      isHuman: i === 0,
    }));
    setSoloState(startNewMatch(cfg, Math.random, profiles));
  };

  const handleBackToHall = () => {
    setAutoTrust(false);
    if (isMultiplayer) {
      client.disconnectRoom();
      // Clean ?room= from URL so reload doesn't auto-rejoin
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    } else {
      setSoloState((prev) => createLobbyState(prev.config));
    }
  };

  const handleCopyInvite = () => {
    if (!client.room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${client.room.roomCode}`;
    const inviteText = `【聚闲·黄石麻将】房号 ${client.room.roomCode}，点击直达组队：${url}`;
    navigator.clipboard?.writeText(inviteText).catch(() => {});
  };

  const handleOpenFriendTab = () => {
    if (!client.room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${client.room.roomCode}`;
    window.open(url, '_blank');
  };

  const myPlayer = state.players[mySeat] ?? state.players[0];
  const isMyTurnToPlay =
    state.phase === 'playing' &&
    state.currentSeat === mySeat &&
    !state.pendingReaction &&
    Boolean(myPlayer) &&
    myPlayer.hand.length % 3 === 2;

  const selfOptions = useMemo(
    () => (myPlayer ? getSelfTurnOptions(state, mySeat) : { canZimo: false, gangOptions: [] }),
    [state, mySeat, myPlayer]
  );

  const myReactionOpts = useMemo(() => {
    if (
      state.phase !== 'playing' ||
      !state.pendingReaction ||
      !state.pendingReaction.activeSeats.includes(mySeat) ||
      state.pendingReaction.decisions[mySeat]
    ) {
      return null;
    }
    return state.pendingReaction.seatOptions[mySeat] ?? null;
  }, [state, mySeat]);

  const previewWaits = useMemo(() => {
    if (!myPlayer || (state.phase !== 'playing' && state.phase !== 'haidi')) return [];
    let hand13: PlayerState['hand'] | null = null;
    if (isMyTurnToPlay) {
      const targetId = selectedTileId ?? hoveredTileId;
      if (targetId === null) return [];
      hand13 = myPlayer.hand.filter((t) => t.id !== targetId);
    } else if (myPlayer.hand.length % 3 === 1) {
      hand13 = myPlayer.hand;
    }
    if (!hand13) return [];
    const rawWaits = getWaitingTiles(
      hand13,
      myPlayer.melds,
      state.laiziKind,
      state.config
    );
    if (state.config.minHuScore <= 0) return rawWaits;
    return rawWaits.filter((w) =>
      meetsMinHuScore({
        players: state.players,
        winnerSeat: mySeat,
        winType: 'zimo',
        winningTile: { id: -1, kind: w.kind },
        fromSeat: null,
        huEval: w.evalResult,
        config: state.config,
        laiziKind: state.laiziKind,
        isGangShangKaiHua: false,
        isHaiDiLao: state.phase === 'haidi',
        isQiangGangHu: false,
      })
    );
  }, [
    state.phase,
    state.laiziKind,
    state.config,
    state.players,
    mySeat,
    isMyTurnToPlay,
    selectedTileId,
    hoveredTileId,
    myPlayer,
  ]);

  // Highlight matching tiles on the board when hovering/selecting a hand tile
  const focusedTileKind = useMemo<TileKind | null>(() => {
    if (!myPlayer) return null;
    const id = selectedTileId ?? hoveredTileId;
    if (id === null) return null;
    return myPlayer.hand.find((t) => t.id === id)?.kind ?? null;
  }, [selectedTileId, hoveredTileId, myPlayer]);

  // ==================== SCREEN ROUTING ====================
  // 1. Waiting Room (Multiplayer room before match starts)
  if (client.room && client.room.status === 'waiting') {
    return (
      <>
        <WaitingRoom
          room={client.room}
          mySeat={client.mySeat}
          chatBubbles={client.chatBubbles}
          onCopyInvite={handleCopyInvite}
          onOpenFriendTab={handleOpenFriendTab}
          onToggleBotSeat={(seat) =>
            client.send({ type: 'toggle_bot_seat', seat })
          }
          onToggleReady={() => client.send({ type: 'toggle_ready' })}
          onToggleAutoStart={(enabled) =>
            client.send({ type: 'toggle_auto_start', enabled })
          }
          onStartMatch={() => client.send({ type: 'start_match' })}
          onEditRules={() => setCreateRoomConfigModal('edit_room')}
          onSendChat={(text) => handleSendChat(text)}
          onLeave={handleBackToHall}
          forceLandscape={effectiveForceLandscape}
          onToggleLandscape={isPortraitPhone ? handleToggleLandscape : undefined}
        />
        {createRoomConfigModal === 'edit_room' && (
          <LobbyModal
            initialConfig={client.room.config}
            isOverlay
            onStart={(cfg) => {
              client.send({ type: 'update_config', config: cfg });
              setCreateRoomConfigModal(null);
            }}
            onClose={() => setCreateRoomConfigModal(null)}
          />
        )}
      </>
    );
  }

  // 2. Main Tencent-Style Hall
  if (!isMultiplayer && soloState.phase === 'lobby') {
    return (
      <>
        <HallScreen
          nickname={nickname}
          avatarId={avatarId}
          beans={beans}
          initialRoomCode={urlRoomCode}
          errorMsg={client.errorMsg}
          onUpdateProfile={handleUpdateProfile}
          onQuickPlay={startSoloMatch}
          onOpenCreateRoom={() => {
            client.clearError();
            setCreateRoomConfigModal('create');
          }}
          onJoinRoom={(roomCode) => {
            client.clearError();
            client.send({
              type: 'join_room',
              roomCode,
              playerId: client.playerId,
              name: nickname,
              avatarId,
            });
          }}
          onOpenRules={() => setShowRules(true)}
          forceLandscape={effectiveForceLandscape}
          onToggleLandscape={isPortraitPhone ? handleToggleLandscape : undefined}
        />

        {createRoomConfigModal === 'create' && (
          <LobbyModal
            initialConfig={soloState.config}
            isOverlay
            onStart={(cfg) => {
              setCreateRoomConfigModal(null);
              client.send({
                type: 'create_room',
                playerId: client.playerId,
                name: nickname,
                avatarId,
                config: cfg,
              });
            }}
            onClose={() => setCreateRoomConfigModal(null)}
          />
        )}

        {showRules && (
          <RulesModal
            config={soloState.config}
            onClose={() => setShowRules(false)}
          />
        )}
      </>
    );
  }

  // ==================== 3. ACTIVE 3D MAHJONG TABLE ====================
  const seatAvatars: AvatarId[] = state.players.map((p) => {
    if (client.room?.seats[p.seat]) {
      return client.room.seats[p.seat].avatarId;
    }
    if (p.seat === mySeat) return avatarId;
    return SOLO_BOT_AVATARS[(p.seat - 1 + 4) % SOLO_BOT_AVATARS.length];
  });

  const activeBubbles = isMultiplayer ? client.chatBubbles : soloBubbles;

  const handleTileClick = (tileId: number) => {
    if (!isMyTurnToPlay) return;
    if (selectedTileId === tileId) {
      dispatchDiscard(tileId);
    } else {
      sound.playTileClick();
      setSelectedTileId(tileId);
    }
  };

  const modeBadge =
    state.config.mode === 'yangxin'
      ? '阳新玩法'
      : state.config.mode === 'huanghuang'
      ? '晃晃玩法'
      : '无中发白';
  const scoreBadge = state.config.scoringTable === '1257' ? '一二五七' : '二三五十';

  const renderPlayerMeldsAndExtras = (
    p: PlayerState,
    pos: SeatPosition,
    compact = false
  ) => {
    const hasAny =
      p.liangSets.length > 0 ||
      p.singleGangs.length > 0 ||
      p.melds.length > 0;
    if (!hasAny) return null;

    const size = compact ? 'xs' : 'sm';
    const isSide = pos === 'left' || pos === 'right';
    const orient: 'up' | 'left' | 'right' =
      pos === 'left' ? 'left' : pos === 'right' ? 'right' : 'up';

    return (
      <div className={`player-exposed-row player-exposed-row--${pos}`}>
        {p.liangSets.map((ls, idx) => (
          <div
            key={`ls-${idx}`}
            className={`meld-cluster meld-cluster--liang ${
              isSide ? 'meld-cluster--vertical' : ''
            }`}
          >
            {ls.tiles.map((t) => (
              <MahjongTile
                key={t.id}
                kind={t.kind}
                variant="meld"
                orientation={orient}
                isLaizi={state.laiziKind === t.kind}
                matched={focusedTileKind === t.kind}
                size={size}
              />
            ))}
          </div>
        ))}
        {p.singleGangs.map((sg, idx) => (
          <div
            key={`sg-${idx}`}
            className={`meld-cluster meld-cluster--single ${
              isSide ? 'meld-cluster--vertical' : ''
            }`}
          >
            <MahjongTile
              kind={sg.tile.kind}
              variant="meld"
              orientation={orient}
              isLaizi={state.laiziKind === sg.tile.kind}
              matched={focusedTileKind === sg.tile.kind}
              size={size}
            />
          </div>
        ))}
        {p.melds.map((m, idx) => (
          <div
            key={`m-${idx}`}
            className={`meld-cluster ${isSide ? 'meld-cluster--vertical' : ''}`}
          >
            {m.tiles.map((t, ti) => {
              const isHidden =
                m.type === 'angang' && (p.seat === mySeat ? ti < 3 : true);
              return (
                <MahjongTile
                  key={t.id}
                  kind={t.kind}
                  variant="meld"
                  orientation={orient}
                  faceDown={isHidden}
                  isLaizi={!isHidden && state.laiziKind === t.kind}
                  matched={!isHidden && focusedTileKind === t.kind}
                  size={size}
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  const renderSeatCard = (p: PlayerState, pos: SeatPosition) => {
    const active = state.currentSeat === p.seat && state.phase !== 'round_end';
    const wind = getWindLabel(p.seat, state.dealerSeat, state.config.playerCount);
    const bubble = [...activeBubbles].reverse().find((b) => b.seat === p.seat);
    const isBot = client.room
      ? client.room.seats[p.seat]?.isBot
      : !p.isHuman;

    return (
      <div
        className={`player-plaque player-plaque--${pos} ${
          active ? 'active' : ''
        }`}
      >
        {bubble && (
          <div className={`table-chat-bubble table-chat-bubble--${pos}`}>
            {bubble.emoji && <span className="chat-emoji">{bubble.emoji}</span>}
            <span>{bubble.text}</span>
          </div>
        )}
        <PlayerAvatar
          avatarId={seatAvatars[p.seat]}
          size={pos === 'bottom' ? 'md' : 'sm'}
          active={active}
          isDealer={p.seat === state.dealerSeat}
          isBot={isBot}
        />
        <div className="plaque-meta">
          <div className="plaque-top-row">
            <span className="seat-wind">{wind}</span>
            <span className="seat-name">{p.name}</span>
            {p.openings.length > 0 && (
              <span className="seat-openings">{p.openings.length}口</span>
            )}
          </div>
          <div className="plaque-score-row">
            <span
              className={`seat-score ${
                p.score > 0 ? 'pos' : p.score < 0 ? 'neg' : ''
              }`}
            >
              {p.score > 0 ? `+${p.score}` : p.score}分
            </span>
            {p.seat === mySeat && (
              <span className="plaque-beans">豆 {beans.toLocaleString()}</span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderOpponentArea = (p: PlayerState, pos: 'top' | 'left' | 'right') => {
    const isReveal = state.phase === 'round_end';
    const sideOrient: 'up' | 'left' | 'right' =
      pos === 'left' ? 'left' : pos === 'right' ? 'right' : 'up';

    return (
      <div key={p.seat} className={`seat-area seat-area--${pos}`}>
        {renderSeatCard(p, pos)}
        <div className={`opp-tiles-wrap opp-tiles-wrap--${pos}`}>
          <div className={`opp-hand opp-hand--${pos}`}>
            {p.hand.map((t) => (
              <MahjongTile
                key={t.id}
                faceDown={!isReveal || t.kind < 0}
                kind={t.kind >= 0 ? t.kind : undefined}
                variant={isReveal ? 'meld' : 'stand'}
                orientation={isReveal ? sideOrient : 'up'}
                isLaizi={
                  isReveal && t.kind >= 0 && state.laiziKind === t.kind
                }
                size="xs"
              />
            ))}
          </div>
          {renderPlayerMeldsAndExtras(p, pos, true)}
        </div>
      </div>
    );
  };

  const renderRiver = (p: PlayerState, pos: SeatPosition) => {
    const isSide = pos === 'left' || pos === 'right';
    const perGroup =
      !isSide && state.config.playerCount === 2 ? 10 : 6;
    const groups = chunkArray(p.discards, perGroup);
    const orient: 'up' | 'left' | 'right' =
      pos === 'left' ? 'left' : pos === 'right' ? 'right' : 'up';

    return (
      <div
        key={`river-${p.seat}`}
        className={`river river--${pos} ${
          state.config.playerCount === 2 ? 'river--duel' : ''
        }`}
      >
        {groups.map((group, gIdx) => (
          <div
            key={gIdx}
            className={
              isSide
                ? `river-col river-col--${pos}`
                : `river-row river-row--${pos}`
            }
          >
            {group.map((t) => {
              const isLast =
                state.lastDiscard?.seat === p.seat &&
                state.lastDiscard.tile.id === t.id;
              return (
                <MahjongTile
                  key={t.id}
                  kind={t.kind}
                  variant="river"
                  orientation={orient}
                  isLaizi={state.laiziKind === t.kind}
                  highlighted={isLast}
                  lastMarker={isLast}
                  matched={!isLast && focusedTileKind === t.kind}
                  size="xs"
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  const drawnTile =
    state.currentSeat === mySeat && state.justDrawnTileId !== null
      ? myPlayer.hand.find((t) => t.id === state.justDrawnTileId) ?? null
      : null;
  const mainHandTiles = drawnTile
    ? myPlayer.hand.filter((t) => t.id !== drawnTile.id)
    : myPlayer.hand;

  const showMyLiangBar =
    state.phase === 'liang' && state.pendingLiang?.seat === mySeat;
  const showMyHaidiBar =
    state.phase === 'haidi' &&
    state.pendingHaidi?.seat === mySeat &&
    state.pendingHaidi.canHu;
  const showMySelfActions =
    isMyTurnToPlay && (selfOptions.canZimo || selfOptions.gangOptions.length > 0);
  const showMyReactionBar = Boolean(myReactionOpts);

  const activePos = getSeatPosition(
    state.currentSeat,
    mySeat,
    state.config.playerCount
  );

  const windByPos: Record<SeatPosition, string> = {
    bottom: '',
    right: '',
    top: '',
    left: '',
  };
  for (const p of state.players) {
    const pos = getSeatPosition(p.seat, mySeat, state.config.playerCount);
    windByPos[pos] = getWindLabel(
      p.seat,
      state.dealerSeat,
      state.config.playerCount
    );
  }

  const lastDiscardPos: SeatPosition | null = state.lastDiscard
    ? getSeatPosition(state.lastDiscard.seat, mySeat, state.config.playerCount)
    : null;

  return (
    <div
      className={`table-viewport ${
        effectiveForceLandscape ? 'force-landscape' : ''
      }`}
    >
      {/* Top Bar */}
      <header className="top-bar">
        <div className="top-bar__left">
          <button type="button" className="top-btn" onClick={handleBackToHall}>
            ← 大厅
          </button>
          <span className="top-title">聚闲 · 黄石麻将</span>
          {client.room && (
            <span className="top-pill gold">房号 {client.room.roomCode}</span>
          )}
          <span className="top-pill">{modeBadge}</span>
          <span className="top-pill">{scoreBadge}</span>
          <span className="top-pill">第 {state.roundNumber} 局</span>
          <span className="top-pill">
            {state.config.luanJiang ? '乱将' : '258将'}
          </span>
          {state.config.minHuScore > 0 && (
            <span className="top-pill">起胡≥{state.config.minHuScore}分</span>
          )}
        </div>
        <div className="top-bar__right">
          <button
            type="button"
            className={`top-btn ${autoTrust ? 'top-btn--active' : ''}`}
            onClick={() => setAutoTrust((v) => !v)}
          >
            {autoTrust ? '取消托管' : '托管'}
          </button>
          <button
            type="button"
            className="top-btn"
            onClick={() => {
              sound.muted = !muted;
              setMuted(!muted);
            }}
          >
            {muted ? '静音' : '音效'}
          </button>
          {isPortraitPhone && (
            <button
              type="button"
              className={`top-btn ${
                effectiveForceLandscape ? 'top-btn--active' : ''
              }`}
              onClick={handleToggleLandscape}
            >
              {effectiveForceLandscape ? '⇄ 切竖屏' : '⇄ 切横屏'}
            </button>
          )}
          <button
            type="button"
            className={`top-btn ${isFullscreen ? 'top-btn--active' : ''}`}
            onClick={handleToggleFullscreen}
          >
            {isFullscreen ? '退出全屏' : '全屏'}
          </button>
          <button
            type="button"
            className="top-btn"
            onClick={() => setShowRules(true)}
          >
            规则
          </button>
          {!isMultiplayer && (
            <button
              type="button"
              className="top-btn"
              onClick={() => setCreateRoomConfigModal('solo_settings')}
            >
              玩法设置
            </button>
          )}
        </div>
      </header>

      {/* 3D Tencent-Style Mahjong Table */}
      <main className="mahjong-table">
        {/* Decorative wooden rail & 3D perspective inlaid mat */}
        <div className="table-felt-frame" aria-hidden="true" />
        <div className="table-perspective-mat" aria-hidden="true" />

        {/* Top-Left Floating Laizi / Indicator Badge (Tencent Happy Mahjong placement) */}
        {state.indicatorTile && state.laiziKind !== null && (
          <div className="table-laizi-widget">
            <div className="laizi-widget-head">
              <span>本局癞子</span>
              {state.isGangDraw && <span className="gang-draw-dot">杠补</span>}
            </div>
            <div className="hub-laizi-pair">
              <div className="hub-tile-slot">
                <MahjongTile
                  kind={state.indicatorTile.kind}
                  variant="meld"
                  size="xs"
                />
                <span className="hub-slot-cap">翻</span>
              </div>
              <span className="hub-arrow">→</span>
              <div className="hub-tile-slot">
                <MahjongTile
                  kind={state.laiziKind}
                  variant="meld"
                  isLaizi
                  size="xs"
                />
                <span className="hub-slot-cap gold">癞</span>
              </div>
            </div>
          </div>
        )}

        {/* Opponents around the 3 outer edges */}
        {state.players
          .filter((p) => p.seat !== mySeat)
          .map((p) =>
            renderOpponentArea(
              p,
              getSeatPosition(p.seat, mySeat, state.config.playerCount) as
                | 'top'
                | 'left'
                | 'right'
            )
          )}

        {/* Central Arena: Compact 3D Wind Compass + 4 Pinwheel Discard Rivers */}
        <div className="table-arena">
          {state.players.map((p) =>
            renderRiver(
              p,
              getSeatPosition(p.seat, mySeat, state.config.playerCount)
            )
          )}

          {/* Compact Square 3D Brass Wind Compass */}
          <div
            className={`center-compass ${
              state.phase === 'haidi' ? 'center-compass--haidi' : ''
            }`}
          >
            <span
              className={`compass-dir compass-dir--top ${
                activePos === 'top' ? 'lit' : ''
              }`}
            >
              {windByPos.top}
            </span>
            <span
              className={`compass-dir compass-dir--right ${
                activePos === 'right' ? 'lit' : ''
              }`}
            >
              {windByPos.right}
            </span>
            <span
              className={`compass-dir compass-dir--bottom ${
                activePos === 'bottom' ? 'lit' : ''
              }`}
            >
              {windByPos.bottom}
            </span>
            <span
              className={`compass-dir compass-dir--left ${
                activePos === 'left' ? 'lit' : ''
              }`}
            >
              {windByPos.left}
            </span>

            <div className="compass-core">
              <span
                className={`hub-timer ${turnSeconds <= 5 ? 'urgent' : ''}`}
              >
                {String(turnSeconds).padStart(2, '0')}
              </span>
              <span
                className={`wall-counter ${
                  state.wall.length <= 14 ? 'haidi' : ''
                }`}
              >
                {state.phase === 'haidi' ? '海底' : '余'}{' '}
                <strong>{state.wall.length}</strong>
              </span>
            </div>
          </div>

          {/* Brief Floating Enlarged Discard Preview (Tencent signature cue) */}
          {state.phase === 'playing' &&
            state.lastDiscard &&
            lastDiscardPos && (
              <div
                key={`pop-${state.lastDiscard.tile.id}`}
                className={`discard-popup discard-popup--${lastDiscardPos}`}
                aria-hidden="true"
              >
                <MahjongTile
                  kind={state.lastDiscard.tile.kind}
                  isLaizi={state.laiziKind === state.lastDiscard.tile.kind}
                  size="md"
                  highlighted
                />
              </div>
            )}
        </div>

        {/* Floating Haidi Draw Banner */}
        {state.phase === 'haidi' && state.pendingHaidi && (
          <div className="haidi-floating-banner">
            <span className="haidi-badge">海底捞月</span>
            <span className="haidi-seat-name">
              {state.players[state.pendingHaidi.seat].name} 摸牌
            </span>
            <MahjongTile
              kind={state.pendingHaidi.drawnTile.kind}
              isLaizi={state.laiziKind === state.pendingHaidi.drawnTile.kind}
              size="sm"
              highlighted
            />
          </div>
        )}

        {/* Bottom-Left Corner Avatar Plaque */}
        <div className="bottom-avatar-anchor">
          {renderSeatCard(myPlayer, 'bottom')}
        </div>

        {/* Floating Ting Preview Bar (never shifts table) */}
        {previewWaits.length > 0 && (
          <div className="ting-bar ting-bar--floating">
            <span className="ting-tag">听</span>
            <div className="ting-tiles">
              {previewWaits.slice(0, 12).map((w) => {
                const left = Math.max(
                  0,
                  4 - countVisibleTiles(state, mySeat, w.kind)
                );
                return (
                  <div key={w.kind} className="ting-item">
                    <MahjongTile
                      kind={w.kind}
                      isLaizi={state.laiziKind === w.kind}
                      size="xs"
                    />
                    <span className="ting-left">{left}张</span>
                  </div>
                );
              })}
              {previewWaits.length > 12 && (
                <span className="ting-more">+{previewWaits.length - 12}</span>
              )}
            </div>
          </div>
        )}

        {/* Floating Action Buttons Bar (never shifts table) */}
        {(showMyLiangBar ||
          showMyHaidiBar ||
          showMySelfActions ||
          showMyReactionBar) && (
          <div className="action-bar-wrap action-bar-wrap--floating">
            {showGangPicker && selfOptions.gangOptions.length > 1 && (
              <div className="sub-picker">
                {selfOptions.gangOptions.map((opt, idx) => (
                  <button
                    key={`${opt.kind}-${opt.tileKind}-${idx}`}
                    type="button"
                    className="sub-picker-item"
                    onClick={() => dispatchSelfGang(opt)}
                  >
                    <MahjongTile
                      kind={opt.tileKind}
                      isLaizi={state.laiziKind === opt.tileKind}
                      size="xs"
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}

            {showChiPicker &&
              myReactionOpts &&
              myReactionOpts.chiOptions.length > 1 && (
                <div className="sub-picker">
                  {myReactionOpts.chiOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="sub-picker-item"
                      onClick={() =>
                        dispatchReaction({ action: 'chi', optionIndex: idx })
                      }
                    >
                      <div className="sub-picker-trio">
                        {opt.kinds.map((k, ki) => (
                          <MahjongTile
                            key={ki}
                            kind={k}
                            isLaizi={state.laiziKind === k}
                            size="xs"
                          />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              )}

            <div className="action-bar">
              {showMyLiangBar && (
                <>
                  <button
                    type="button"
                    className="act-btn act-btn--hu"
                    onClick={() => dispatchLiang(true)}
                  >
                    亮中发白
                  </button>
                  <button
                    type="button"
                    className="act-btn act-btn--pass"
                    onClick={() => dispatchLiang(false)}
                  >
                    不亮
                  </button>
                </>
              )}

              {showMyHaidiBar && (
                <>
                  <button
                    type="button"
                    className="act-btn act-btn--hu"
                    onClick={() => dispatchHaidi(true)}
                  >
                    海底捞胡
                  </button>
                  <button
                    type="button"
                    className="act-btn act-btn--pass"
                    onClick={() => dispatchHaidi(false)}
                  >
                    过
                  </button>
                </>
              )}

              {showMySelfActions && (
                <>
                  {selfOptions.canZimo && (
                    <button
                      type="button"
                      className="act-btn act-btn--hu"
                      onClick={dispatchSelfHu}
                    >
                      {state.isGangDraw ? '杠上开花' : '自摸'}
                    </button>
                  )}
                  {selfOptions.gangOptions.length > 0 && (
                    <button
                      type="button"
                      className="act-btn act-btn--gang"
                      onClick={() => {
                        if (selfOptions.gangOptions.length === 1) {
                          dispatchSelfGang(selfOptions.gangOptions[0]);
                        } else {
                          setShowGangPicker((v) => !v);
                        }
                      }}
                    >
                      {selfOptions.gangOptions.length === 1
                        ? selfOptions.gangOptions[0].label
                        : '杠'}
                    </button>
                  )}
                </>
              )}

              {showMyReactionBar && myReactionOpts && (
                <>
                  {myReactionOpts.canHu && (
                    <button
                      type="button"
                      className="act-btn act-btn--hu"
                      onClick={() => dispatchReaction({ action: 'hu' })}
                    >
                      {state.pendingReaction?.type === 'qianggang'
                        ? '抢杠胡'
                        : '胡'}
                    </button>
                  )}
                  {myReactionOpts.canMingGang && (
                    <button
                      type="button"
                      className="act-btn act-btn--gang"
                      onClick={() => dispatchReaction({ action: 'minggang' })}
                    >
                      杠
                    </button>
                  )}
                  {myReactionOpts.canPeng && (
                    <button
                      type="button"
                      className="act-btn act-btn--peng"
                      onClick={() => dispatchReaction({ action: 'peng' })}
                    >
                      碰
                    </button>
                  )}
                  {myReactionOpts.chiOptions.length > 0 && (
                    <button
                      type="button"
                      className="act-btn act-btn--chi"
                      onClick={() => {
                        if (myReactionOpts.chiOptions.length === 1) {
                          dispatchReaction({ action: 'chi', optionIndex: 0 });
                        } else {
                          setShowChiPicker((v) => !v);
                        }
                      }}
                    >
                      {myReactionOpts.chiOptions[0].isChiLaizi
                        ? '吃癞子'
                        : '吃'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="act-btn act-btn--pass"
                    onClick={() => dispatchReaction({ action: 'pass' })}
                  >
                    过
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Bottom Seat: Inline Melds + Standing 3D Hand */}
        <section className="seat-area seat-area--bottom">
          <div className="human-hand-stage">
            {renderPlayerMeldsAndExtras(myPlayer, 'bottom', false)}

            <div className="human-hand">
              {mainHandTiles.map((t) => (
                <MahjongTile
                  key={t.id}
                  kind={t.kind}
                  isLaizi={state.laiziKind === t.kind}
                  size="lg"
                  selected={selectedTileId === t.id}
                  disabled={!isMyTurnToPlay}
                  onClick={() => handleTileClick(t.id)}
                  onDoubleClick={() => dispatchDiscard(t.id)}
                  onSwipeUp={() => dispatchDiscard(t.id)}
                  swipeAxis={effectiveForceLandscape ? 'left' : 'up'}
                  onMouseEnter={() => setHoveredTileId(t.id)}
                  onMouseLeave={() => setHoveredTileId(null)}
                />
              ))}
              {drawnTile && (
                <div className="drawn-tile-gap">
                  <MahjongTile
                    key={drawnTile.id}
                    kind={drawnTile.kind}
                    isLaizi={state.laiziKind === drawnTile.kind}
                    size="lg"
                    selected={selectedTileId === drawnTile.id}
                    justDrawn
                    disabled={!isMyTurnToPlay}
                    onClick={() => handleTileClick(drawnTile.id)}
                    onDoubleClick={() => dispatchDiscard(drawnTile.id)}
                    onSwipeUp={() => dispatchDiscard(drawnTile.id)}
                    swipeAxis={effectiveForceLandscape ? 'left' : 'up'}
                    onMouseEnter={() => setHoveredTileId(drawnTile.id)}
                    onMouseLeave={() => setHoveredTileId(null)}
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Floating Quick Chat Button (Bottom-Right) */}
        <div className="chat-fab-wrap">
          {showChatMenu && (
            <div className="chat-popover">
              {QUICK_CHATS.map((item) => (
                <button
                  key={item.text}
                  type="button"
                  className="chat-option"
                  onClick={() => handleSendChat(item.text, item.emoji)}
                >
                  <span>{item.emoji}</span>
                  <span>{item.text}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="chat-fab"
            onClick={() => setShowChatMenu((v) => !v)}
            aria-label="快捷互动"
          >
            💬
          </button>
        </div>

        {/* Full-Stage Tencent-Style Calligraphic Action VFX */}
        {vfxBanner && <ActionVfx text={vfxBanner.text} id={vfxBanner.id} />}

        {/* Opening Dice Overlay */}
        {state.phase === 'dice' && (
          <div className="phase-toast" onClick={dispatchSkipPhase}>
            <div className="dice-row dice-row--tumble">
              <DiceFace value={state.dice.dealerDice[0]} />
              <DiceFace value={state.dice.dealerDice[1]} />
              <span className="dice-sep">·</span>
              <DiceFace value={state.dice.startDice[0]} />
              <DiceFace value={state.dice.startDice[1]} />
            </div>
            <div className="phase-toast-title">
              {state.players[state.dealerSeat].name} 坐庄起牌
            </div>
          </div>
        )}

        {/* Laizi Reveal Overlay */}
        {state.phase === 'laizi_reveal' &&
          state.indicatorTile &&
          state.laiziKind !== null && (
            <div className="phase-toast" onClick={dispatchSkipPhase}>
              <div className="laizi-reveal-row">
                <MahjongTile kind={state.indicatorTile.kind} size="md" />
                <span className="laizi-reveal-arrow">→</span>
                <MahjongTile
                  kind={state.laiziKind}
                  isLaizi
                  size="md"
                  highlighted
                />
              </div>
              <div className="phase-toast-title">
                本局癞子：{getTileShortName(state.laiziKind)}
              </div>
            </div>
          )}
      </main>

      {state.phase === 'round_end' && (
        <SettlementModal
          state={state}
          mySeat={mySeat}
          seatAvatars={seatAvatars}
          isMultiplayer={isMultiplayer}
          onNextRound={dispatchNextRound}
          onOpenSettings={() => setCreateRoomConfigModal('solo_settings')}
          onBackHall={handleBackToHall}
        />
      )}

      {createRoomConfigModal === 'solo_settings' && (
        <LobbyModal
          initialConfig={state.config}
          isOverlay
          onStart={startSoloMatch}
          onClose={() => setCreateRoomConfigModal(null)}
        />
      )}

      {showRules && (
        <RulesModal
          config={state.config}
          onClose={() => setShowRules(false)}
        />
      )}
    </div>
  );
};
