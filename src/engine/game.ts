import { evaluateHu } from './hu';
import { calculateSettlement, meetsMinHuScore } from './scoring';
import {
  countCompleteZfbSets,
  createDeck,
  getNextLaiziKind,
  getTileShortName,
  getTileSuit,
  isSuitedTile,
  shuffleTiles,
  sortHand,
  TILE_BAI,
  TILE_FA,
  TILE_ZHONG,
} from './tiles';
import {
  ChiOption,
  GameState,
  PlayerState,
  RoomConfig,
  SelfGangOption,
  TileInstance,
  TileKind,
} from './types';

const AI_NAMES = ['磁湖雀友', '大冶牌神', '阳新阿妹'];

function clonePlayers(players: PlayerState[]): PlayerState[] {
  return players.map((p) => ({
    ...p,
    hand: [...p.hand],
    melds: p.melds.map((m) => ({ ...m, tiles: [...m.tiles] })),
    singleGangs: [...p.singleGangs],
    liangSets: p.liangSets.map((l) => ({ tiles: [...l.tiles] })),
    discards: [...p.discards],
    openings: [...p.openings],
    passedDiscardHuTiles: [...p.passedDiscardHuTiles],
  }));
}

export interface SeatProfile {
  name: string;
  isHuman: boolean;
}

function createEmptyPlayers(
  config: RoomConfig,
  prevScores?: number[],
  profiles?: SeatProfile[]
): PlayerState[] {
  const players: PlayerState[] = [];
  for (let i = 0; i < config.playerCount; i++) {
    const prof = profiles?.[i];
    players.push({
      seat: i,
      name: prof?.name ?? (i === 0 ? '我' : AI_NAMES[i - 1] ?? `电脑${i}`),
      isHuman: prof ? prof.isHuman : i === 0,
      score: prevScores ? prevScores[i] ?? 0 : 0,
      hand: [],
      melds: [],
      singleGangs: [],
      liangSets: [],
      discards: [],
      openings: [],
      passedDiscardHuTiles: [],
      declinedLiang: false,
      chiLaiziCount: 0,
    });
  }
  return players;
}

export function createLobbyState(config: RoomConfig): GameState {
  return {
    config: { ...config },
    phase: 'lobby',
    roundNumber: 0,
    dealerSeat: 0,
    dice: { dealerDice: [1, 1], startDice: [1, 1], startSeat: 0 },
    wall: [],
    totalWallCount: config.mode === 'no_zfb' ? 108 : 120,
    indicatorTile: null,
    laiziKind: null,
    players: createEmptyPlayers(config),
    currentSeat: 0,
    justDrawnTileId: null,
    isGangDraw: false,
    lastDiscard: null,
    pendingLiang: null,
    pendingReaction: null,
    pendingHaidi: null,
    haidiRevealed: [],
    settlement: null,
    banner: null,
    log: [],
    actionSeq: 0,
  };
}

function roll2Dice(rng: () => number): [number, number] {
  const d1 = Math.floor(rng() * 6) + 1;
  const d2 = Math.floor(rng() * 6) + 1;
  return [d1, d2];
}

export function startNewMatch(
  config: RoomConfig,
  rng: () => number = Math.random,
  profiles?: SeatProfile[]
): GameState {
  const dealerSeat = Math.floor(rng() * config.playerCount);
  const lobby = createLobbyState(config);
  return startRound(
    {
      ...lobby,
      roundNumber: 0,
      dealerSeat,
    },
    rng,
    profiles
  );
}

export function startRound(
  prevState: GameState,
  rng: () => number = Math.random,
  profiles?: SeatProfile[]
): GameState {
  const { config } = prevState;
  const dealerSeat =
    prevState.settlement?.nextDealerSeat ?? prevState.dealerSeat % config.playerCount;
  const prevScores = prevState.players.map((p) => p.score);
  const effectiveProfiles: SeatProfile[] =
    profiles ??
    prevState.players.map((p) => ({ name: p.name, isHuman: p.isHuman }));
  const players = createEmptyPlayers(config, prevScores, effectiveProfiles);

  const dealerDice = roll2Dice(rng);
  const startDice = roll2Dice(rng);
  const startSeat = (dealerSeat + startDice[0] + startDice[1] - 1) % config.playerCount;

  const deck = shuffleTiles(createDeck(config.mode), rng);
  const totalWallCount = deck.length;

  // Deal: 庄家14张, 闲家13张
  let cursor = 0;
  for (let offset = 0; offset < config.playerCount; offset++) {
    const seat = (dealerSeat + offset) % config.playerCount;
    const count = seat === dealerSeat ? 14 : 13;
    players[seat].hand = sortHand(deck.slice(cursor, cursor + count), null);
    cursor += count;
  }

  const wall = deck.slice(cursor);
  const roundNumber = prevState.roundNumber + 1;

  return {
    ...prevState,
    phase: 'dice',
    roundNumber,
    dealerSeat,
    dice: { dealerDice, startDice, startSeat },
    wall,
    totalWallCount,
    indicatorTile: null,
    laiziKind: null,
    players,
    currentSeat: dealerSeat,
    justDrawnTileId: players[dealerSeat].hand[players[dealerSeat].hand.length - 1]?.id ?? null,
    isGangDraw: false,
    lastDiscard: null,
    pendingLiang: null,
    pendingReaction: null,
    pendingHaidi: null,
    haidiRevealed: [],
    settlement: null,
    banner: null,
    log: [
      `第 ${roundNumber} 局开始，${players[dealerSeat].name} 坐庄`,
    ],
    actionSeq: prevState.actionSeq + 1,
  };
}

function findNextLiangCandidate(
  players: PlayerState[],
  startSeat: number,
  playerCount: number
): { seat: number; remainingGroups: number } | null {
  for (let i = 0; i < playerCount; i++) {
    const seat = (startSeat + i) % playerCount;
    const p = players[seat];
    if (p.declinedLiang) continue;
    const sets = countCompleteZfbSets(p.hand);
    if (sets > 0) {
      return { seat, remainingGroups: sets };
    }
  }
  return null;
}

/**
 * Transitions from dice animation into 亮中发白 (if applicable) or 翻癞子.
 */
export function advanceFromDice(state: GameState): GameState {
  if (state.phase !== 'dice') return state;
  if (state.config.mode !== 'no_zfb') {
    const candidate = findNextLiangCandidate(
      state.players,
      state.dealerSeat,
      state.config.playerCount
    );
    if (candidate) {
      return {
        ...state,
        phase: 'liang',
        pendingLiang: candidate,
        currentSeat: candidate.seat,
      };
    }
  }
  return revealLaizi(state);
}

/**
 * Handles a player's 亮中发白 / 不亮 choice before 定癞子.
 * 规则：亮完一组再亮下一组；如果第一组选择不亮就不再提示。
 */
export function handleLiangDecision(
  state: GameState,
  seat: number,
  doLiang: boolean
): GameState {
  if (state.phase !== 'liang' || !state.pendingLiang || state.pendingLiang.seat !== seat) {
    return state;
  }

  const players = clonePlayers(state.players);
  const wall = [...state.wall];
  const player = players[seat];
  const log = [...state.log];
  let banner = state.banner;
  let actionSeq = state.actionSeq;

  if (doLiang) {
    const zIdx = player.hand.findIndex((t) => t.kind === TILE_ZHONG);
    const fIdx = player.hand.findIndex((t) => t.kind === TILE_FA);
    const bIdx = player.hand.findIndex((t) => t.kind === TILE_BAI);
    if (zIdx !== -1 && fIdx !== -1 && bIdx !== -1) {
      const zTile = player.hand[zIdx];
      const fTile = player.hand[fIdx];
      const bTile = player.hand[bIdx];
      const removeIds = new Set([zTile.id, fTile.id, bTile.id]);
      player.hand = player.hand.filter((t) => !removeIds.has(t.id));
      player.liangSets.push({ tiles: [zTile, fTile, bTile] });

      // 补摸 3 张牌保持手牌张数平衡
      for (let i = 0; i < 3 && wall.length > 0; i++) {
        const rep = wall.pop()!;
        player.hand.push(rep);
      }
      player.hand = sortHand(player.hand, null);
      actionSeq++;
      banner = { seat, text: '亮中发白', id: actionSeq };
      log.push(`${player.name} 亮出一组中发白（补3张）`);
    }

    // 检查是否还有下一组中发白可亮
    const more = countCompleteZfbSets(player.hand);
    if (more > 0) {
      return {
        ...state,
        players,
        wall,
        pendingLiang: { seat, remainingGroups: more },
        banner,
        log,
        actionSeq,
      };
    }
  } else {
    player.declinedLiang = true;
    log.push(`${player.name} 选择不亮中发白`);
  }

  const nextSeat = (seat + 1) % state.config.playerCount;
  const nextCandidate = findNextLiangCandidate(
    players,
    nextSeat,
    state.config.playerCount
  );

  if (nextCandidate) {
    return {
      ...state,
      players,
      wall,
      pendingLiang: nextCandidate,
      currentSeat: nextCandidate.seat,
      banner,
      log,
      actionSeq,
    };
  }

  return revealLaizi({
    ...state,
    players,
    wall,
    pendingLiang: null,
    banner,
    log,
    actionSeq,
  });
}

/**
 * 翻牌定癞子：翻开牌堆第一张移除牌堆，加一为癞子。
 */
export function revealLaizi(state: GameState): GameState {
  const wall = [...state.wall];
  const indicatorTile = wall.shift() ?? null;
  const laiziKind = indicatorTile ? getNextLaiziKind(indicatorTile.kind) : null;
  const players = clonePlayers(state.players);
  for (const p of players) {
    p.hand = sortHand(p.hand, laiziKind);
  }
  const dealer = players[state.dealerSeat];
  const log = [
    ...state.log,
    indicatorTile && laiziKind !== null
      ? `翻牌 ${getTileShortName(indicatorTile.kind)}，定癞子为 ${getTileShortName(laiziKind)}`
      : '开局定癞子完成',
  ];

  return {
    ...state,
    phase: 'laizi_reveal',
    wall,
    indicatorTile,
    laiziKind,
    players,
    currentSeat: state.dealerSeat,
    justDrawnTileId: dealer.hand[dealer.hand.length - 1]?.id ?? null,
    pendingLiang: null,
    log,
  };
}

export function beginPlayingAfterLaizi(state: GameState): GameState {
  if (state.phase !== 'laizi_reveal') return state;
  return {
    ...state,
    phase: 'playing',
    currentSeat: state.dealerSeat,
  };
}

/**
 * Returns self-turn options (自摸胡 & 暗杠/补杠/癞子杠/红中杠/发财杠) for `seat`.
 */
export function getSelfTurnOptions(
  state: GameState,
  seat: number
): { canZimo: boolean; gangOptions: SelfGangOption[] } {
  if (
    state.phase !== 'playing' ||
    state.currentSeat !== seat ||
    state.pendingReaction !== null
  ) {
    return { canZimo: false, gangOptions: [] };
  }

  const player = state.players[seat];
  if (player.hand.length % 3 !== 2) {
    return { canZimo: false, gangOptions: [] };
  }

  // 1. 自摸胡检查
  const huEval = evaluateHu({
    hand: player.hand,
    melds: player.melds,
    laiziKind: state.laiziKind,
    config: state.config,
    isZimo: true,
  });

  const winningTile =
    player.hand.find((t) => t.id === state.justDrawnTileId) ??
    player.hand[player.hand.length - 1];

  const canZimo =
    huEval.canHu &&
    meetsMinHuScore({
      players: state.players,
      winnerSeat: seat,
      winType: 'zimo',
      winningTile,
      fromSeat: null,
      huEval,
      config: state.config,
      laiziKind: state.laiziKind,
      isGangShangKaiHua: state.isGangDraw,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });

  // 2. 杠牌选项（需要牌堆仍有牌可补摸，且未进入海底捞限制）
  const gangOptions: SelfGangOption[] = [];
  if (state.wall.length > 0) {
    const byKind = new Map<TileKind, TileInstance[]>();
    for (const t of player.hand) {
      const list = byKind.get(t.kind) ?? [];
      list.push(t);
      byKind.set(t.kind, list);
    }

    // 暗杠：手上有4张相同牌
    for (const [kind, tiles] of byKind.entries()) {
      if (tiles.length === 4) {
        gangOptions.push({
          kind: 'angang',
          tileKind: kind,
          tileIds: tiles.map((t) => t.id),
          label: `暗杠 ${getTileShortName(kind)}`,
        });
      }
    }

    // 补杠：已碰过3张，手上又有第4张
    for (const meld of player.melds) {
      if (meld.type === 'peng') {
        const k = meld.tiles[0].kind;
        const match = byKind.get(k);
        if (match && match.length > 0) {
          gangOptions.push({
            kind: 'bugang',
            tileKind: k,
            tileIds: [match[0].id],
            label: `补杠 ${getTileShortName(k)}`,
          });
        }
      }
    }

    // 单张癞子杠（非无中发白玩法）
    if (state.config.mode !== 'no_zfb' && state.laiziKind !== null) {
      const laiziTiles = byKind.get(state.laiziKind);
      if (laiziTiles && laiziTiles.length > 0) {
        gangOptions.push({
          kind: 'laizi',
          tileKind: state.laiziKind,
          tileIds: [laiziTiles[0].id],
          label: `癞子杠 ${getTileShortName(state.laiziKind)}`,
        });
      }
    }

    // 晃晃玩法单张红中杠、发财杠
    if (state.config.mode === 'huanghuang') {
      if (state.laiziKind !== TILE_ZHONG) {
        const zTiles = byKind.get(TILE_ZHONG);
        if (zTiles && zTiles.length > 0) {
          gangOptions.push({
            kind: 'zhong',
            tileKind: TILE_ZHONG,
            tileIds: [zTiles[0].id],
            label: '红中杠',
          });
        }
      }
      if (state.config.huanghuangFaGang && state.laiziKind !== TILE_FA) {
        const fTiles = byKind.get(TILE_FA);
        if (fTiles && fTiles.length > 0) {
          gangOptions.push({
            kind: 'fa',
            tileKind: TILE_FA,
            tileIds: [fTiles[0].id],
            label: '发财杠',
          });
        }
      }
    }
  }

  return { canZimo, gangOptions };
}

function finalizeWin(
  state: GameState,
  params: {
    winnerSeat: number;
    winType: 'zimo' | 'dianpao' | 'qianggang' | 'haidi';
    winningTile: TileInstance;
    fromSeat: number | null;
    isGangShangKaiHua: boolean;
    isHaiDiLao: boolean;
    isQiangGangHu: boolean;
  }
): GameState {
  const players = clonePlayers(state.players);
  const winner = players[params.winnerSeat];

  // For dianpao / qianggang / haidi, append winningTile to winner's hand for display & eval
  const fullHand =
    params.winType === 'zimo'
      ? winner.hand
      : [...winner.hand, params.winningTile];

  if (params.winType !== 'zimo') {
    winner.hand = fullHand;
  }

  const huEval = evaluateHu({
    hand: winner.hand,
    melds: winner.melds,
    laiziKind: state.laiziKind,
    config: state.config,
    isZimo: params.winType !== 'dianpao',
  });

  const settlement = calculateSettlement({
    players,
    winnerSeat: params.winnerSeat,
    winType: params.winType,
    winningTile: params.winningTile,
    fromSeat: params.fromSeat,
    huEval,
    config: state.config,
    laiziKind: state.laiziKind,
    isGangShangKaiHua: params.isGangShangKaiHua,
    isHaiDiLao: params.isHaiDiLao,
    isQiangGangHu: params.isQiangGangHu,
  });

  for (let i = 0; i < players.length; i++) {
    players[i].score += settlement.scoreDeltas[i];
  }

  const winTitle =
    params.winType === 'qianggang'
      ? '抢杠胡'
      : params.winType === 'haidi'
      ? '海底捞'
      : params.isGangShangKaiHua
      ? '杠上开花'
      : params.winType === 'zimo'
      ? '自摸'
      : '胡牌';

  const actionSeq = state.actionSeq + 1;
  return {
    ...state,
    phase: 'round_end',
    players,
    pendingReaction: null,
    pendingHaidi: null,
    settlement,
    banner: { seat: params.winnerSeat, text: winTitle, id: actionSeq },
    log: [
      ...state.log,
      `${winner.name} ${winTitle}（${huEval.patternLabels.join('·')}），赢得 ${settlement.scoreDeltas[params.winnerSeat]} 分`,
    ],
    actionSeq,
  };
}

export function declareSelfHu(state: GameState, seat: number): GameState {
  const { canZimo } = getSelfTurnOptions(state, seat);
  if (!canZimo) return state;

  const player = state.players[seat];
  const winningTile =
    player.hand.find((t) => t.id === state.justDrawnTileId) ??
    player.hand[player.hand.length - 1];

  return finalizeWin(state, {
    winnerSeat: seat,
    winType: 'zimo',
    winningTile,
    fromSeat: null,
    isGangShangKaiHua: state.isGangDraw,
    isHaiDiLao: false,
    isQiangGangHu: false,
  });
}

function drawReplacementAfterKong(
  state: GameState,
  seat: number,
  bannerText: string
): GameState {
  const players = clonePlayers(state.players);
  const wall = [...state.wall];
  const player = players[seat];
  player.passedDiscardHuTiles = [];

  if (wall.length === 0) {
    return finalizeHuangZhuang({ ...state, players, wall });
  }

  const drawn = wall.pop()!;
  player.hand = sortHand([...player.hand, drawn], state.laiziKind);
  const actionSeq = state.actionSeq + 1;

  return {
    ...state,
    phase: 'playing',
    players,
    wall,
    currentSeat: seat,
    justDrawnTileId: drawn.id,
    isGangDraw: true,
    pendingReaction: null,
    banner: { seat, text: bannerText, id: actionSeq },
    actionSeq,
  };
}

function buildQiangGangReaction(
  state: GameState,
  fromSeat: number,
  tile: TileInstance,
  robbedMeldIndex: number,
  robbedKongType: 'minggang' | 'bugang'
): GameState | null {
  const { playerCount } = state.config;
  const seatOptions: NonNullable<GameState['pendingReaction']>['seatOptions'] = {};
  const activeSeats: number[] = [];

  for (let offset = 1; offset < playerCount; offset++) {
    const seat = (fromSeat + offset) % playerCount;
    const p = state.players[seat];
    const testHand = [...p.hand, tile];
    const huEval = evaluateHu({
      hand: testHand,
      melds: p.melds,
      laiziKind: state.laiziKind,
      config: state.config,
      isZimo: true, // 抢杠胡算自摸
    });
    const canHu =
      huEval.canHu &&
      meetsMinHuScore({
        players: state.players,
        winnerSeat: seat,
        winType: 'qianggang',
        winningTile: tile,
        fromSeat,
        huEval,
        config: state.config,
        laiziKind: state.laiziKind,
        isGangShangKaiHua: false,
        isHaiDiLao: false,
        isQiangGangHu: true,
      });

    if (canHu) {
      seatOptions[seat] = {
        canHu: true,
        canMingGang: false,
        canPeng: false,
        chiOptions: [],
      };
      activeSeats.push(seat);
    }
  }

  if (activeSeats.length === 0) return null;

  return {
    ...state,
    pendingReaction: {
      type: 'qianggang',
      fromSeat,
      tile,
      seatOptions,
      activeSeats,
      decisions: {},
      robbedMeldIndex,
      robbedKongType,
    },
  };
}

export function declareSelfGang(
  state: GameState,
  seat: number,
  option: SelfGangOption
): GameState {
  if (
    state.phase !== 'playing' ||
    state.currentSeat !== seat ||
    state.pendingReaction !== null
  ) {
    return state;
  }

  const players = clonePlayers(state.players);
  const player = players[seat];
  const removeIds = new Set(option.tileIds);
  const taken = player.hand.filter((t) => removeIds.has(t.id));
  if (taken.length !== option.tileIds.length) return state;

  player.hand = player.hand.filter((t) => !removeIds.has(t.id));
  const log = [...state.log];

  // Single kongs (癞子杠 / 红中杠 / 发财杠): cannot be robbed
  if (option.kind === 'laizi' || option.kind === 'zhong' || option.kind === 'fa') {
    player.singleGangs.push({ type: option.kind, tile: taken[0] });
    const text =
      option.kind === 'laizi'
        ? '癞子杠'
        : option.kind === 'zhong'
        ? '红中杠'
        : '发财杠';
    log.push(`${player.name} ${text}（${getTileShortName(taken[0].kind)}）`);
    return drawReplacementAfterKong(
      { ...state, players, log },
      seat,
      text
    );
  }

  // 暗杠: cannot be robbed
  if (option.kind === 'angang') {
    player.melds.push({
      type: 'angang',
      tiles: taken,
      fromSeat: seat,
    });
    log.push(`${player.name} 暗杠 ${getTileShortName(option.tileKind)}`);
    return drawReplacementAfterKong(
      { ...state, players, log },
      seat,
      '暗杠'
    );
  }

  // 补杠: can be 抢杠胡!
  const meldIdx = player.melds.findIndex(
    (m) => m.type === 'peng' && m.tiles[0].kind === option.tileKind
  );
  if (meldIdx === -1) return state;

  player.melds[meldIdx] = {
    ...player.melds[meldIdx],
    type: 'bugang',
    tiles: [...player.melds[meldIdx].tiles, taken[0]],
  };
  log.push(`${player.name} 补杠 ${getTileShortName(option.tileKind)}`);

  const intermediateState: GameState = { ...state, players, log };
  const qiangGangState = buildQiangGangReaction(
    intermediateState,
    seat,
    taken[0],
    meldIdx,
    'bugang'
  );
  if (qiangGangState) {
    return qiangGangState;
  }

  return drawReplacementAfterKong(intermediateState, seat, '补杠');
}

function getChiOptionsForHand(
  hand: TileInstance[],
  discarded: TileInstance,
  laiziKind: TileKind | null,
  config: RoomConfig
): ChiOption[] {
  const k = discarded.kind;
  if (!isSuitedTile(k)) return [];

  // In yangxin, discarded laizi cannot be eaten.
  // In huanghuang, eating a discarded laizi is 吃癞子 (+2番).
  // In no_zfb, laizi acts as a normal tile for chi/peng/hu.
  const isDiscardedLaizi = laiziKind !== null && k === laiziKind;
  if (isDiscardedLaizi && config.mode === 'yangxin') return [];

  const suit = getTileSuit(k);
  const rank = (k % 9) + 1;
  const candidates: Array<[TileKind, TileKind]> = [];
  if (rank >= 3) candidates.push([k - 2, k - 1]);
  if (rank >= 2 && rank <= 8) candidates.push([k - 1, k + 1]);
  if (rank <= 7) candidates.push([k + 1, k + 2]);

  const options: ChiOption[] = [];
  for (const [k1, k2] of candidates) {
    if (getTileSuit(k1) !== suit || getTileSuit(k2) !== suit) continue;
    // Do not allow hand laizi to be used in chi unless no_zfb
    if (
      config.mode !== 'no_zfb' &&
      laiziKind !== null &&
      (k1 === laiziKind || k2 === laiziKind)
    ) {
      continue;
    }
    const t1 = hand.find((t) => t.kind === k1);
    const t2 = hand.find((t) => t.kind === k2);
    if (t1 && t2) {
      const kinds = [k1, k2, k].sort((a, b) => a - b) as [
        TileKind,
        TileKind,
        TileKind,
      ];
      options.push({
        handTileIds: [t1.id, t2.id],
        kinds,
        isChiLaizi: config.mode === 'huanghuang' && isDiscardedLaizi,
      });
    }
  }
  return options;
}

export function discardTile(
  state: GameState,
  seat: number,
  tileId: number
): GameState {
  if (
    state.phase !== 'playing' ||
    state.currentSeat !== seat ||
    state.pendingReaction !== null
  ) {
    return state;
  }

  const players = clonePlayers(state.players);
  const player = players[seat];
  const idx = player.hand.findIndex((t) => t.id === tileId);
  if (idx === -1) return state;

  const [tile] = player.hand.splice(idx, 1);
  player.hand = sortHand(player.hand, state.laiziKind);
  player.discards.push(tile);

  const log = [...state.log, `${player.name} 打出 ${getTileShortName(tile.kind)}`];
  const nextState: GameState = {
    ...state,
    players,
    justDrawnTileId: null,
    isGangDraw: false,
    lastDiscard: { seat, tile },
    log,
  };

  // Build reaction options for other players
  const { playerCount } = state.config;
  const nextSeat = (seat + 1) % playerCount;
  const isDiscardedLaizi =
    state.laiziKind !== null && tile.kind === state.laiziKind;

  const seatOptions: NonNullable<GameState['pendingReaction']>['seatOptions'] = {};
  const activeSeats: number[] = [];

  for (let offset = 1; offset < playerCount; offset++) {
    const otherSeat = (seat + offset) % playerCount;
    const other = players[otherSeat];

    // 1. 点炮胡检查（含过张检查）
    const isPassedTile = other.passedDiscardHuTiles.includes(tile.kind);
    let canHu = false;
    // In yangxin/huanghuang, a normally discarded laizi only allows normal hu in no_zfb or if valid
    if (!isPassedTile && (!isDiscardedLaizi || state.config.mode === 'no_zfb')) {
      const testHand = [...other.hand, tile];
      const huEval = evaluateHu({
        hand: testHand,
        baseHand: other.hand,
        melds: other.melds,
        laiziKind: state.laiziKind,
        config: state.config,
        isZimo: false,
      });
      if (
        huEval.canHu &&
        meetsMinHuScore({
          players,
          winnerSeat: otherSeat,
          winType: 'dianpao',
          winningTile: tile,
          fromSeat: seat,
          huEval,
          config: state.config,
          laiziKind: state.laiziKind,
          isGangShangKaiHua: false,
          isHaiDiLao: false,
          isQiangGangHu: false,
        })
      ) {
        canHu = true;
      }
    }

    // 2. 明杠 / 碰检查
    const sameCount = other.hand.filter((t) => t.kind === tile.kind).length;
    const canClaimLaiziForPeng =
      !isDiscardedLaizi || state.config.mode === 'no_zfb';
    const canMingGang =
      canClaimLaiziForPeng && sameCount === 3 && state.wall.length > 0;
    const canPeng = canClaimLaiziForPeng && sameCount >= 2;

    // 3. 吃牌检查（仅下家）
    const chiOptions =
      otherSeat === nextSeat
        ? getChiOptionsForHand(other.hand, tile, state.laiziKind, state.config)
        : [];

    if (canHu || canMingGang || canPeng || chiOptions.length > 0) {
      seatOptions[otherSeat] = {
        canHu,
        canMingGang,
        canPeng,
        chiOptions,
      };
      activeSeats.push(otherSeat);
    }
  }

  if (activeSeats.length > 0) {
    return {
      ...nextState,
      pendingReaction: {
        type: 'discard',
        fromSeat: seat,
        tile,
        seatOptions,
        activeSeats,
        decisions: {},
      },
    };
  }

  return advanceToNextTurn(nextState, seat);
}

export type ReactionDecision =
  | { action: 'pass' }
  | { action: 'hu' }
  | { action: 'minggang' }
  | { action: 'peng' }
  | { action: 'chi'; optionIndex: number };

export function submitReaction(
  state: GameState,
  seat: number,
  decision: ReactionDecision
): GameState {
  const pr = state.pendingReaction;
  if (!pr || !pr.activeSeats.includes(seat) || pr.decisions[seat]) {
    return state;
  }

  const players = clonePlayers(state.players);
  // 过张记录：点炮同一张没胡，在自己下次摸牌/出牌前同张不能再点炮胡
  if (
    pr.type === 'discard' &&
    decision.action === 'pass' &&
    pr.seatOptions[seat]?.canHu
  ) {
    if (!players[seat].passedDiscardHuTiles.includes(pr.tile.kind)) {
      players[seat].passedDiscardHuTiles.push(pr.tile.kind);
    }
  }

  const decisions = {
    ...pr.decisions,
    [seat]: decision,
  };

  // Check if all active seats have decided
  const allDecided = pr.activeSeats.every((s) => Boolean(decisions[s]));
  if (!allDecided) {
    return {
      ...state,
      players,
      pendingReaction: {
        ...pr,
        decisions,
      },
    };
  }

  // Resolve by priority: 胡 (nearest counter-clockwise) > 明杠 / 碰 > 吃
  const { playerCount } = state.config;
  const orderFromSource = Array.from(
    { length: playerCount - 1 },
    (_, i) => (pr.fromSeat + 1 + i) % playerCount
  );

  // 1. Hu
  for (const s of orderFromSource) {
    if (decisions[s]?.action === 'hu') {
      if (pr.type === 'qianggang') {
        // 被抢杠者仍要算杠番（该杠已留在被抢杠者的 melds 中，仅标记 robbed）
        if (pr.robbedMeldIndex !== undefined) {
          const robbed = players[pr.fromSeat].melds[pr.robbedMeldIndex];
          if (robbed) robbed.robbed = true;
        }
        return finalizeWin(
          { ...state, players },
          {
            winnerSeat: s,
            winType: 'qianggang',
            winningTile: pr.tile,
            fromSeat: pr.fromSeat,
            isGangShangKaiHua: false,
            isHaiDiLao: false,
            isQiangGangHu: true,
          }
        );
      }

      // 点炮胡：从放炮者河牌中移除该牌
      const discIdx = players[pr.fromSeat].discards.findIndex(
        (t) => t.id === pr.tile.id
      );
      if (discIdx !== -1) players[pr.fromSeat].discards.splice(discIdx, 1);

      return finalizeWin(
        { ...state, players },
        {
          winnerSeat: s,
          winType: 'dianpao',
          winningTile: pr.tile,
          fromSeat: pr.fromSeat,
          isGangShangKaiHua: false,
          isHaiDiLao: false,
          isQiangGangHu: false,
        }
      );
    }
  }

  // If this was a qianggang reaction and everyone passed -> complete the kong draw!
  if (pr.type === 'qianggang') {
    const label = pr.robbedKongType === 'minggang' ? '明杠' : '补杠';
    return drawReplacementAfterKong({ ...state, players }, pr.fromSeat, label);
  }

  // 2. 明杠
  for (const s of orderFromSource) {
    if (decisions[s]?.action === 'minggang') {
      const claimer = players[s];
      const discIdx = players[pr.fromSeat].discards.findIndex(
        (t) => t.id === pr.tile.id
      );
      if (discIdx !== -1) players[pr.fromSeat].discards.splice(discIdx, 1);

      const matching = claimer.hand.filter((t) => t.kind === pr.tile.kind).slice(0, 3);
      const removeIds = new Set(matching.map((t) => t.id));
      claimer.hand = claimer.hand.filter((t) => !removeIds.has(t.id));

      const meldIdx = claimer.melds.length;
      claimer.melds.push({
        type: 'minggang',
        tiles: [...matching, pr.tile],
        fromSeat: pr.fromSeat,
      });
      claimer.openings.push({ type: 'minggang', fromSeat: pr.fromSeat });
      claimer.passedDiscardHuTiles = [];

      const log = [
        ...state.log,
        `${claimer.name} 明杠 ${getTileShortName(pr.tile.kind)}`,
      ];
      const intermediate: GameState = {
        ...state,
        players,
        pendingReaction: null,
        lastDiscard: null,
        log,
      };

      // 明杠亦可被抢杠胡（按规则：明杠，补杠可以抢，被抢杠者仍要算杠番）
      const qiangGangState = buildQiangGangReaction(
        intermediate,
        s,
        pr.tile,
        meldIdx,
        'minggang'
      );
      if (qiangGangState) return qiangGangState;

      return drawReplacementAfterKong(intermediate, s, '明杠');
    }
  }

  // 3. 碰
  for (const s of orderFromSource) {
    if (decisions[s]?.action === 'peng') {
      const claimer = players[s];
      const discIdx = players[pr.fromSeat].discards.findIndex(
        (t) => t.id === pr.tile.id
      );
      if (discIdx !== -1) players[pr.fromSeat].discards.splice(discIdx, 1);

      const matching = claimer.hand.filter((t) => t.kind === pr.tile.kind).slice(0, 2);
      const removeIds = new Set(matching.map((t) => t.id));
      claimer.hand = sortHand(
        claimer.hand.filter((t) => !removeIds.has(t.id)),
        state.laiziKind
      );
      claimer.melds.push({
        type: 'peng',
        tiles: [...matching, pr.tile],
        fromSeat: pr.fromSeat,
      });
      claimer.openings.push({ type: 'peng', fromSeat: pr.fromSeat });
      claimer.passedDiscardHuTiles = [];

      const actionSeq = state.actionSeq + 1;
      return {
        ...state,
        players,
        currentSeat: s,
        justDrawnTileId: null,
        isGangDraw: false,
        pendingReaction: null,
        lastDiscard: null,
        banner: { seat: s, text: '碰', id: actionSeq },
        log: [...state.log, `${claimer.name} 碰 ${getTileShortName(pr.tile.kind)}`],
        actionSeq,
      };
    }
  }

  // 4. 吃
  for (const s of orderFromSource) {
    const dec = decisions[s];
    if (dec?.action === 'chi') {
      const opt = pr.seatOptions[s]?.chiOptions[dec.optionIndex];
      if (!opt) continue;
      const claimer = players[s];
      const discIdx = players[pr.fromSeat].discards.findIndex(
        (t) => t.id === pr.tile.id
      );
      if (discIdx !== -1) players[pr.fromSeat].discards.splice(discIdx, 1);

      const removeIds = new Set(opt.handTileIds);
      const taken = claimer.hand.filter((t) => removeIds.has(t.id));
      claimer.hand = sortHand(
        claimer.hand.filter((t) => !removeIds.has(t.id)),
        state.laiziKind
      );
      const meldTiles = [...taken, pr.tile].sort((a, b) => a.kind - b.kind);
      claimer.melds.push({
        type: 'chi',
        tiles: meldTiles,
        fromSeat: pr.fromSeat,
        isChiLaizi: opt.isChiLaizi,
      });
      claimer.openings.push({ type: 'chi', fromSeat: pr.fromSeat });
      if (opt.isChiLaizi) claimer.chiLaiziCount++;
      claimer.passedDiscardHuTiles = [];

      const actionSeq = state.actionSeq + 1;
      const label = opt.isChiLaizi ? '吃癞子' : '吃';
      return {
        ...state,
        players,
        currentSeat: s,
        justDrawnTileId: null,
        isGangDraw: false,
        pendingReaction: null,
        lastDiscard: null,
        banner: { seat: s, text: label, id: actionSeq },
        log: [
          ...state.log,
          `${claimer.name} ${label} ${meldTiles.map((t) => getTileShortName(t.kind)).join('')}`,
        ],
        actionSeq,
      };
    }
  }

  // Everyone passed on discard -> next player draws
  return advanceToNextTurn({ ...state, players, pendingReaction: null }, pr.fromSeat);
}

function finalizeHuangZhuang(state: GameState): GameState {
  const actionSeq = state.actionSeq + 1;
  return {
    ...state,
    phase: 'round_end',
    pendingReaction: null,
    pendingHaidi: null,
    settlement: {
      isHuangZhuang: true,
      winnerSeat: null,
      winType: null,
      winningTile: null,
      fromSeat: null,
      contractorSeat: null,
      contractorReason: null,
      huEval: null,
      isGangShangKaiHua: false,
      isHaiDiLao: false,
      isQiangGangHu: false,
      isSanJuHua: false,
      isMenQingZimo5: false,
      loserBreakdowns: [],
      scoreDeltas: new Array<number>(state.config.playerCount).fill(0),
      nextDealerSeat: state.dealerSeat, // 荒庄连庄
    },
    banner: { seat: state.dealerSeat, text: '荒庄连庄', id: actionSeq },
    log: [...state.log, '摸完海底牌，荒庄连庄'],
    actionSeq,
  };
}

function drawNextHaidiTile(state: GameState, seat: number): GameState {
  const wall = [...state.wall];
  if (wall.length === 0) {
    return finalizeHuangZhuang(state);
  }

  const drawnTile = wall.shift()!;
  const player = state.players[seat];
  const testHand = [...player.hand, drawnTile];
  const huEval = evaluateHu({
    hand: testHand,
    melds: player.melds,
    laiziKind: state.laiziKind,
    config: state.config,
    isZimo: true,
  });

  const canHu =
    huEval.canHu &&
    meetsMinHuScore({
      players: state.players,
      winnerSeat: seat,
      winType: 'haidi',
      winningTile: drawnTile,
      fromSeat: null,
      huEval,
      config: state.config,
      laiziKind: state.laiziKind,
      isGangShangKaiHua: false,
      isHaiDiLao: true,
      isQiangGangHu: false,
    });

  return {
    ...state,
    phase: 'haidi',
    wall,
    currentSeat: seat,
    justDrawnTileId: null,
    isGangDraw: false,
    pendingReaction: null,
    pendingHaidi: {
      seat,
      drawnTile,
      canHu,
    },
    log:
      state.phase !== 'haidi'
        ? [...state.log, '牌墙剩余14张，进入海底捞模式']
        : state.log,
  };
}

/**
 * Resolves a player's 海底捞 turn (胡 or 过 — 摸到的牌不用打出去).
 */
export function resolveHaidi(
  state: GameState,
  seat: number,
  doHu: boolean
): GameState {
  if (state.phase !== 'haidi' || !state.pendingHaidi || state.pendingHaidi.seat !== seat) {
    return state;
  }

  const { drawnTile, canHu } = state.pendingHaidi;
  if (doHu && canHu) {
    return finalizeWin(state, {
      winnerSeat: seat,
      winType: 'haidi',
      winningTile: drawnTile,
      fromSeat: null,
      isGangShangKaiHua: false,
      isHaiDiLao: true,
      isQiangGangHu: false,
    });
  }

  const haidiRevealed = [...state.haidiRevealed, { seat, tile: drawnTile }];
  const nextSeat = (seat + 1) % state.config.playerCount;
  const log = [
    ...state.log,
    `${state.players[seat].name} 海底摸 ${getTileShortName(drawnTile.kind)}（未胡）`,
  ];

  return drawNextHaidiTile(
    {
      ...state,
      haidiRevealed,
      log,
    },
    nextSeat
  );
}

function advanceToNextTurn(state: GameState, previousSeat: number): GameState {
  const nextSeat = (previousSeat + 1) % state.config.playerCount;

  // 海底捞：牌桌剩14张牌不摸，倒数第14张牌时进入海底捞模式
  if (state.wall.length <= 14) {
    return drawNextHaidiTile(state, nextSeat);
  }

  const wall = [...state.wall];
  const drawn = wall.shift()!;
  const players = clonePlayers(state.players);
  const nextPlayer = players[nextSeat];
  nextPlayer.passedDiscardHuTiles = [];
  nextPlayer.hand = sortHand([...nextPlayer.hand, drawn], state.laiziKind);

  return {
    ...state,
    phase: 'playing',
    wall,
    players,
    currentSeat: nextSeat,
    justDrawnTileId: drawn.id,
    isGangDraw: false,
    pendingReaction: null,
  };
}
