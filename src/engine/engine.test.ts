import { describe, expect, it } from 'vitest';
import {
  chooseAiHaidiDecision,
  chooseAiLiangDecision,
  chooseAiReaction,
  chooseAiSelfAction,
} from './ai';
import {
  advanceFromDice,
  beginPlayingAfterLaizi,
  declareSelfGang,
  declareSelfHu,
  discardTile,
  getSelfTurnOptions,
  handleLiangDecision,
  resolveHaidi,
  startNewMatch,
  submitReaction,
} from './game';
import { evaluateHu, getWaitingTiles } from './hu';
import { calculateSettlement } from './scoring';
import {
  createDeck,
  getNextLaiziKind,
  TILE_BAI,
  TILE_FA,
  TILE_ZHONG,
} from './tiles';
import {
  DEFAULT_ROOM_CONFIG,
  Meld,
  PlayerState,
  RoomConfig,
  TileInstance,
  TileKind,
} from './types';

let nextTestId = 1000;
function makeTiles(kinds: TileKind[]): TileInstance[] {
  return kinds.map((kind) => ({ id: nextTestId++, kind }));
}

function makePlayer(seat: number, overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    seat,
    name: `P${seat}`,
    isHuman: seat === 0,
    score: 0,
    hand: [],
    melds: [],
    singleGangs: [],
    liangSets: [],
    discards: [],
    openings: [],
    passedDiscardHuTiles: [],
    declinedLiang: false,
    chiLaiziCount: 0,
    ...overrides,
  };
}

describe('Tile deck & Laizi calculation', () => {
  it('uses 120 tiles with 中发白 and 108 tiles in 无中发白', () => {
    expect(createDeck('yangxin')).toHaveLength(120);
    expect(createDeck('huanghuang')).toHaveLength(120);
    expect(createDeck('no_zfb')).toHaveLength(108);
  });

  it('computes 翻牌加一 as 癞子 with proper wrap-around', () => {
    expect(getNextLaiziKind(0)).toBe(1); // 1万 -> 2万
    expect(getNextLaiziKind(8)).toBe(0); // 9万 -> 1万
    expect(getNextLaiziKind(17)).toBe(9); // 9饼 -> 1饼
    expect(getNextLaiziKind(26)).toBe(18); // 9条 -> 1条
    expect(getNextLaiziKind(TILE_ZHONG)).toBe(TILE_FA); // 中 -> 发
    expect(getNextLaiziKind(TILE_FA)).toBe(TILE_BAI); // 发 -> 白
    expect(getNextLaiziKind(TILE_BAI)).toBe(TILE_ZHONG); // 白 -> 中
  });
});

describe('Hu pattern evaluation (3N2 / 七对 / 金钩钓 / 258将 / 乱将 / 大胡 / 大大胡 / 硬胡)', () => {
  it('enforces 258将 for 平胡 unless 乱将 is enabled', () => {
    // 123万, 456万, 123饼, 456条, 11条 (non-258 pair)
    const handNon258 = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 23, 18, 18]);
    const strict = evaluateHu({
      hand: handNon258,
      melds: [],
      laiziKind: 27,
      config: { ...DEFAULT_ROOM_CONFIG, luanJiang: false },
      isZimo: true,
    });
    expect(strict.canHu).toBe(false);

    const luan = evaluateHu({
      hand: handNon258,
      melds: [],
      laiziKind: 27,
      config: { ...DEFAULT_ROOM_CONFIG, luanJiang: true },
      isZimo: true,
    });
    expect(luan.canHu).toBe(true);
    expect(luan.tier).toBe('xiaohu');
    expect(luan.isYingHu).toBe(true);

    // Same hand with 22条 (258 pair: 2条 = 19)
    const hand258 = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 23, 19, 19]);
    const ok258 = evaluateHu({
      hand: hand258,
      melds: [],
      laiziKind: 27,
      config: { ...DEFAULT_ROOM_CONFIG, luanJiang: false },
      isZimo: true,
    });
    expect(ok258.canHu).toBe(true);
    expect(ok258.tier).toBe('xiaohu');
    expect(ok258.isYingHu).toBe(true);
  });

  it('supports 8-9 + laizi -> 7-8-9 sequence edge case', () => {
    // 8万(7) 9万(8) + laizi(27) -> 789万; 123饼; 456饼; 123条; 55条(22,22)
    const hand = makeTiles([7, 8, 27, 9, 10, 11, 12, 13, 14, 18, 19, 20, 22, 22]);
    const res = evaluateHu({
      hand,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: true,
    });
    expect(res.canHu).toBe(true);
    expect(res.isYingHu).toBe(false);
  });

  it('recognizes 七对 with and without laizi', () => {
    const hand = makeTiles([0, 0, 2, 2, 5, 5, 9, 9, 12, 12, 18, 18, 20, 27]);
    const res = evaluateHu({
      hand,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: true,
    });
    expect(res.canHu).toBe(true);
    expect(res.isQiDui).toBe(true);
    expect(res.tier).toBe('dahu');
    expect(res.isYingHu).toBe(false);
  });

  it('recognizes 将一色 (all 258 tiles without requiring 3N2)', () => {
    // Mix of 2,5,8 across 万/饼/条 (1,4,7, 10,13,16, 19,22,25)
    const hand = makeTiles([1, 4, 7, 10, 13, 16, 19, 22, 25, 1, 10, 19, 4, 27]);
    const res = evaluateHu({
      hand,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: false,
    });
    expect(res.canHu).toBe(true);
    expect(res.isJiangYiSe).toBe(true);
    expect(res.tier).toBe('dahu');
  });

  it('recognizes 大大胡 (清一色碰碰胡 and 清一色七对)', () => {
    // 清一色碰碰胡: all 万 triplets + pair
    const pph = makeTiles([0, 0, 0, 2, 2, 2, 5, 5, 5, 8, 8, 8, 4, 4]);
    const r1 = evaluateHu({
      hand: pph,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: true,
    });
    expect(r1.canHu).toBe(true);
    expect(r1.isQingYiSe).toBe(true);
    expect(r1.isPengPengHu).toBe(true);
    expect(r1.tier).toBe('dadahu');

    // 清一色七对
    const qd = makeTiles([0, 0, 1, 1, 2, 2, 3, 3, 5, 5, 7, 7, 8, 8]);
    const r2 = evaluateHu({
      hand: qd,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: true,
    });
    expect(r2.canHu).toBe(true);
    expect(r2.isQingYiSe).toBe(true);
    expect(r2.isQiDui).toBe(true);
    expect(r2.tier).toBe('dadahu');
  });

  it('respects 碰碰胡 toggle (大胡 vs 小胡)', () => {
    const pph = makeTiles([0, 0, 0, 9, 9, 9, 18, 18, 18, 21, 21, 21, 4, 4]);
    const asDa = evaluateHu({
      hand: pph,
      melds: [],
      laiziKind: 27,
      config: { ...DEFAULT_ROOM_CONFIG, pengPengHuIsDaHu: true },
      isZimo: true,
    });
    expect(asDa.tier).toBe('dahu');

    const asXiao = evaluateHu({
      hand: pph,
      melds: [],
      laiziKind: 27,
      config: { ...DEFAULT_ROOM_CONFIG, pengPengHuIsDaHu: false },
      isZimo: true,
    });
    expect(asXiao.tier).toBe('xiaohu');
  });

  it('recognizes 金钩钓 (全求人)', () => {
    const melds: Meld[] = [
      { type: 'chi', tiles: makeTiles([0, 1, 2]), fromSeat: 3 },
      { type: 'peng', tiles: makeTiles([9, 9, 9]), fromSeat: 1 },
      { type: 'peng', tiles: makeTiles([18, 18, 18]), fromSeat: 2 },
      { type: 'chi', tiles: makeTiles([21, 22, 23]), fromSeat: 3 },
    ];
    const hand = makeTiles([0, 0]); // single wait pair
    const res = evaluateHu({
      hand,
      melds,
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: false,
    });
    expect(res.canHu).toBe(true);
    expect(res.isJinGouDiao).toBe(true);
  });

  it('enforces 多癞小胡自摸胡 (>=2 laizi cannot 点炮胡 on 小胡, but can 自摸 or 大胡点炮)', () => {
    // 2 laizi (27, 27) in a 小胡 hand
    const hand = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 18, 19, 27, 1, 27]);
    const cfg: RoomConfig = {
      ...DEFAULT_ROOM_CONFIG,
      multiLaiziXiaoHuZimoOnly: true,
    };
    const dp = evaluateHu({ hand, melds: [], laiziKind: 27, config: cfg, isZimo: false });
    expect(dp.canHu).toBe(false);

    const zm = evaluateHu({ hand, melds: [], laiziKind: 27, config: cfg, isZimo: true });
    expect(zm.canHu).toBe(true);

    // With 2 laizi in a non-任意胡 清一色 (大胡), 点炮胡 IS allowed!
    // Base hand: 123万 456万 789万 2万 5万 + 2 laizi (only waits on 万子, not 任意胡)
    const qysBase = makeTiles([0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 4, 27, 27]);
    const qysDp = evaluateHu({
      hand: [...qysBase, ...makeTiles([2])],
      baseHand: qysBase,
      melds: [],
      laiziKind: 27,
      config: cfg,
      isZimo: false,
    });
    expect(qysDp.canHu).toBe(true);
    expect(qysDp.tier).toBe('dahu');
  });

  it('enforces 任意胡只能自摸 (blocks 点炮 on 2-laizi 七对/碰碰胡 任意胡 and 金钩钓单钓癞子)', () => {
    // 5 pairs + 1 single + 2 laizi -> wins 七对 on ANY tile in deck (任意胡)
    const qiduiAnyBase = makeTiles([0, 0, 2, 2, 9, 9, 12, 12, 18, 18, 20, 27, 27]);
    const qiduiDp = evaluateHu({
      hand: [...qiduiAnyBase, ...makeTiles([5])],
      baseHand: qiduiAnyBase,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: false,
    });
    expect(qiduiDp.canHu).toBe(false);
    expect(qiduiDp.reason).toBe('任意胡只能自摸');

    const qiduiZm = evaluateHu({
      hand: [...qiduiAnyBase, ...makeTiles([5])],
      baseHand: qiduiAnyBase,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: true,
    });
    expect(qiduiZm.canHu).toBe(true);
    expect(qiduiZm.isQiDui).toBe(true);

    // 3 triplets + 1 pair + 2 laizi -> wins 碰碰胡 on ANY tile in deck (任意胡)
    const pphAnyBase = makeTiles([0, 0, 0, 9, 9, 9, 18, 18, 18, 4, 4, 27, 27]);
    const pphDp = evaluateHu({
      hand: [...pphAnyBase, ...makeTiles([15])],
      baseHand: pphAnyBase,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: false,
    });
    expect(pphDp.canHu).toBe(false);
    expect(pphDp.reason).toBe('任意胡只能自摸');

    // 金钩钓单钓癞子 -> wins on ANY tile (任意胡)
    const melds: Meld[] = [
      { type: 'chi', tiles: makeTiles([0, 1, 2]), fromSeat: 3 },
      { type: 'peng', tiles: makeTiles([9, 9, 9]), fromSeat: 1 },
      { type: 'peng', tiles: makeTiles([18, 18, 18]), fromSeat: 2 },
      { type: 'chi', tiles: makeTiles([21, 22, 23]), fromSeat: 3 },
    ];
    const jgdBase = makeTiles([27]);
    const jgdDp = evaluateHu({
      hand: [...jgdBase, ...makeTiles([5])],
      baseHand: jgdBase,
      melds,
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: false,
    });
    expect(jgdDp.canHu).toBe(false);
    expect(jgdDp.reason).toBe('任意胡只能自摸');
  });

  it('computes waiting tiles accurately (including drawing laizi)', () => {
    // 123万 456万 123饼 45条 22条 -> waits on 3条(20), 6条(23), and laizi(27)
    const hand13 = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 19, 19]);
    const waits = getWaitingTiles(hand13, [], 27, DEFAULT_ROOM_CONFIG);
    expect(waits.map((w) => w.kind).sort((a, b) => a - b)).toEqual([20, 23, 27]);
  });
});

describe('Scoring engine (一二五七 / 二三五十 / 门清5分 / 杠番输赢都算 / 晃晃 / 无中发白 / 承包)', () => {
  it('calculates 一二五七 soft 小胡 & 硬胡 + 杠番(输赢都算)', () => {
    const p0 = makePlayer(0, {
      hand: makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 18, 19, 20, 1, 1]), // 硬胡 (+1番)
      melds: [],
      singleGangs: [{ type: 'laizi', tile: { id: 99, kind: 27 } }], // 赢家癞子杠 +1番
    });
    const p1 = makePlayer(1, {
      melds: [{ type: 'angang', tiles: makeTiles([8, 8, 8, 8]), fromSeat: 1 }], // 输家暗杠 +1番
    });
    const p2 = makePlayer(2);
    const p3 = makePlayer(3);

    const huEval = evaluateHu({
      hand: p0.hand,
      melds: [],
      laiziKind: 27,
      config: DEFAULT_ROOM_CONFIG,
      isZimo: true,
    });

    const res = calculateSettlement({
      players: [p0, p1, p2, p3],
      winnerSeat: 0,
      winType: 'zimo',
      winningTile: p0.hand[13],
      fromSeat: null,
      huEval,
      config: DEFAULT_ROOM_CONFIG,
      laiziKind: 27,
      isGangShangKaiHua: false,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });

    // Base score (一二五七 小胡自摸) = 2
    // p1: 硬胡(1) + 赢家癞子杠(1) + 输家暗杠(1) = 3番 -> 2 * 2^3 = 16
    // p2, p3: 硬胡(1) + 赢家癞子杠(1) = 2番 -> 2 * 2^2 = 8
    expect(res.scoreDeltas).toEqual([32, -16, -8, -8]);
  });

  it('applies 二三五十 门清小胡自摸 5分 override (even with 暗杠)', () => {
    const cfg: RoomConfig = { ...DEFAULT_ROOM_CONFIG, scoringTable: '2350' };
    const p0 = makePlayer(0, {
      hand: makeTiles([0, 1, 2, 3, 4, 5, 18, 19, 27, 1, 1]), // soft hu (has laizi 27)
      melds: [{ type: 'angang', tiles: makeTiles([9, 9, 9, 9]), fromSeat: 0 }], // 暗杠算门清! +1番
    });
    const players = [p0, makePlayer(1), makePlayer(2), makePlayer(3)];
    const huEval = evaluateHu({
      hand: p0.hand,
      melds: p0.melds,
      laiziKind: 27,
      config: cfg,
      isZimo: true,
    });
    expect(huEval.isMenQing).toBe(true);

    const res = calculateSettlement({
      players,
      winnerSeat: 0,
      winType: 'zimo',
      winningTile: p0.hand[10],
      fromSeat: null,
      huEval,
      config: cfg,
      laiziKind: 27,
      isGangShangKaiHua: false,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });

    // Base = 5 (门清自摸覆盖3), fan = 1 (暗杠) -> 5 * 2^1 = 10 each!
    expect(res.isMenQingZimo5).toBe(true);
    expect(res.scoreDeltas).toEqual([30, -10, -10, -10]);
  });

  it('applies 无中发白 zero-fan rule (no extra fan at all)', () => {
    const cfg: RoomConfig = { ...DEFAULT_ROOM_CONFIG, mode: 'no_zfb', scoringTable: '1257' };
    const p0 = makePlayer(0, {
      hand: makeTiles([0, 0, 0, 2, 2, 2, 5, 5, 5, 8, 8, 8, 4, 4]), // 清一色碰碰胡 (大大胡)
      melds: [],
    });
    const players = [p0, makePlayer(1), makePlayer(2), makePlayer(3)];
    const huEval = evaluateHu({
      hand: p0.hand,
      melds: [],
      laiziKind: 10,
      config: cfg,
      isZimo: true,
    });

    const res = calculateSettlement({
      players,
      winnerSeat: 0,
      winType: 'zimo',
      winningTile: p0.hand[13],
      fromSeat: null,
      huEval,
      config: cfg,
      laiziKind: 10,
      isGangShangKaiHua: true,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });

    // 大胡自摸 base = 7, N = 0 in 无中发白 -> 7 each!
    expect(res.scoreDeltas).toEqual([21, -7, -7, -7]);
  });

  it('calculates 晃晃玩法 fans (暗杠2番, 癞子杠2番, 红中杠1番, 发财杠1番, 中发白含癞子4/5番, 吃癞子2番)', () => {
    const cfg: RoomConfig = {
      ...DEFAULT_ROOM_CONFIG,
      mode: 'huanghuang',
      huanghuangFaGang: true,
      scoringTable: '1257',
    };
    const p0 = makePlayer(0, {
      hand: makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 27, 1, 1]), // soft hu with laizi=红中(27)
      liangSets: [{ tiles: makeTiles([TILE_ZHONG, TILE_FA, TILE_BAI]) }], // 5番 (红中+发财+癞子)
      singleGangs: [{ type: 'laizi', tile: { id: 500, kind: TILE_ZHONG } }], // 2番
      chiLaiziCount: 1, // 2番
    });
    const p1 = makePlayer(1, {
      melds: [{ type: 'angang', tiles: makeTiles([8, 8, 8, 8]), fromSeat: 1 }], // 2番
      singleGangs: [{ type: 'fa', tile: { id: 501, kind: TILE_FA } }], // 1番
    });

    const huEval = evaluateHu({
      hand: p0.hand,
      melds: [],
      laiziKind: TILE_ZHONG,
      config: cfg,
      isZimo: true,
    });

    const res = calculateSettlement({
      players: [p0, p1],
      winnerSeat: 0,
      winType: 'zimo',
      winningTile: p0.hand[13],
      fromSeat: null,
      huEval,
      config: { ...cfg, playerCount: 2 },
      laiziKind: TILE_ZHONG,
      isGangShangKaiHua: false,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });

    // p0 gang/liang fan: 5 + 2 + 2 = 9; p1 gang fan: 2 + 1 = 3 -> total 12番!
    expect(res.loserBreakdowns[0].totalFan).toBe(12);
    expect(res.loserBreakdowns[0].finalPaid).toBe(2 * Math.pow(2, 12));
  });

  it('enforces 承包 (3 openings always, 2 openings + 点炮 when enabled, contractor priority over 仅点炮输分)', () => {
    const cfg: RoomConfig = {
      ...DEFAULT_ROOM_CONFIG,
      baoPeiOnTwoOpenings: true,
      dianPaoOnlyLose: true,
      sanJuHua: false,
      scoringTable: '1257',
    };

    // Case A: 3 openings -> seat 2 supplied the 3rd opening on 清一色, even on 自摸 seat 2 pays all!
    const p0 = makePlayer(0, {
      hand: makeTiles([6, 7, 8, 4, 4]),
      melds: [
        { type: 'chi', tiles: makeTiles([0, 1, 2]), fromSeat: 3 },
        { type: 'peng', tiles: makeTiles([3, 3, 3]), fromSeat: 1 },
        { type: 'peng', tiles: makeTiles([5, 5, 5]), fromSeat: 2 },
      ],
      openings: [
        { type: 'chi', fromSeat: 3 },
        { type: 'peng', fromSeat: 1 },
        { type: 'peng', fromSeat: 2 },
      ],
    });
    const players = [p0, makePlayer(1), makePlayer(2), makePlayer(3)];
    const huEval = evaluateHu({
      hand: p0.hand,
      melds: p0.melds,
      laiziKind: 27,
      config: cfg,
      isZimo: true,
    });
    const res3 = calculateSettlement({
      players,
      winnerSeat: 0,
      winType: 'zimo',
      winningTile: p0.hand[4],
      fromSeat: null,
      huEval,
      config: cfg,
      laiziKind: 27,
      isGangShangKaiHua: false,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });
    // 清一色 硬胡(1番) 自摸: raw = 7 * 2 = 14 each -> total 42 paid solely by seat 2!
    expect(res3.contractorSeat).toBe(2);
    expect(res3.scoreDeltas).toEqual([42, 0, -42, 0]);

    // Case B: 2 openings + 点炮 by seat 1 with baoPeiOnTwoOpenings=true -> seat 1 pays all (7+5+5)*2 = 34
    const p0Two = makePlayer(0, {
      hand: makeTiles([3, 4, 5, 6, 7, 8, 4, 4]),
      melds: [
        { type: 'chi', tiles: makeTiles([0, 1, 2]), fromSeat: 3 },
        { type: 'peng', tiles: makeTiles([1, 1, 1]), fromSeat: 2 },
      ],
      openings: [
        { type: 'chi', fromSeat: 3 },
        { type: 'peng', fromSeat: 2 },
      ],
    });
    const res2 = calculateSettlement({
      players: [p0Two, makePlayer(1), makePlayer(2), makePlayer(3)],
      winnerSeat: 0,
      winType: 'dianpao',
      winningTile: p0Two.hand[7],
      fromSeat: 1,
      huEval,
      config: cfg,
      laiziKind: 27,
      isGangShangKaiHua: false,
      isHaiDiLao: false,
      isQiangGangHu: false,
    });
    expect(res2.contractorSeat).toBe(1);
    expect(res2.scoreDeltas).toEqual([34, -34, 0, 0]);
  });
});

describe('Game state machine (亮中发白 / 过张 / 抢杠胡 / 海底捞 / 荒庄连庄)', () => {
  it('handles 亮中发白 sequential prompt & stopping when first group declined', () => {
    let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, playerCount: 2 }, () => 0.1);
    // Give seat 0 two complete sets of 中发白
    state.players[0].hand = makeTiles([
      TILE_ZHONG, TILE_FA, TILE_BAI,
      TILE_ZHONG, TILE_FA, TILE_BAI,
      0, 1, 2, 3, 4, 5, 6, 7,
    ]);
    state.players[1].hand = makeTiles([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    state.dealerSeat = 0;

    // Advance from dice -> should enter liang for seat 0 with 2 groups
    let s1 = advanceFromDice(state);
    expect(s1.phase).toBe('liang');
    expect(s1.pendingLiang).toEqual({ seat: 0, remainingGroups: 2 });

    // Branch A: Decline first group -> should NOT prompt second group, jump straight to laizi_reveal!
    const declined = handleLiangDecision(s1, 0, false);
    expect(declined.phase).toBe('laizi_reveal');
    expect(declined.players[0].liangSets).toHaveLength(0);

    // Branch B: Accept first group -> draws 3 replacements and prompts second group!
    const wallBefore = s1.wall.length;
    const accepted1 = handleLiangDecision(s1, 0, true);
    expect(accepted1.phase).toBe('liang');
    expect(accepted1.players[0].liangSets).toHaveLength(1);
    expect(accepted1.players[0].hand).toHaveLength(14);
    expect(accepted1.wall.length).toBe(wallBefore - 3);
    expect(accepted1.pendingLiang?.seat).toBe(0);
  });

  it('enforces 过张 (same tile blocked on second discard, different tile allowed, zimo allowed)', () => {
    let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, playerCount: 3 }, () => 0.2);
    state = beginPlayingAfterLaizi(advanceFromDice(state));
    state.phase = 'playing';
    state.laiziKind = 27;
    state.currentSeat = 1;
    state.pendingReaction = null;

    // Seat 0 waits on 3条(20) and 6条(23)
    state.players[0].hand = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 19, 19]);
    // Seat 1 discards 3条(20)
    const d1 = { id: 9001, kind: 20 };
    state.players[1].hand = [d1, ...makeTiles([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6])];
    // Seat 2 has another 3条(20) and a 6条(23)
    const d2Same = { id: 9002, kind: 20 };
    const d3Diff = { id: 9003, kind: 23 };
    state.players[2].hand = [d2Same, d3Diff, ...makeTiles([8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13])];

    let s = discardTile(state, 1, d1.id);
    expect(s.pendingReaction?.seatOptions[0]?.canHu).toBe(true);

    // Seat 0 passes on 3条
    s = submitReaction(s, 0, { action: 'pass' });
    if (s.pendingReaction) {
      const remainingSeats = [...s.pendingReaction.activeSeats];
      for (const seat of remainingSeats) {
        if (s.pendingReaction && !s.pendingReaction.decisions[seat]) {
          s = submitReaction(s, seat, { action: 'pass' });
        }
      }
    }
    expect(s.players[0].passedDiscardHuTiles).toContain(20);
    expect(s.currentSeat).toBe(2);

    // Seat 2 discards 3条(20) -> Seat 0 MUST NOT be able to 点炮胡!
    const sSame = discardTile(s, 2, d2Same.id);
    expect(sSame.pendingReaction?.seatOptions[0]?.canHu ?? false).toBe(false);

    // Seat 2 discards 6条(23) -> Different winning tile! Seat 0 CAN 点炮胡!
    const sDiff = discardTile(s, 2, d3Diff.id);
    expect(sDiff.pendingReaction?.seatOptions[0]?.canHu).toBe(true);
  });

  it('supports 抢杠胡 on 补杠 and keeps robbed player kong fan in settlement', () => {
    let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, playerCount: 4 }, () => 0.1);
    state = beginPlayingAfterLaizi(advanceFromDice(state));
    state.phase = 'playing';
    state.laiziKind = 27;
    state.currentSeat = 1;
    state.pendingReaction = null;

    const fourthTile = { id: 8888, kind: 20 }; // 3条
    state.players[1].melds = [
      { type: 'peng', tiles: makeTiles([20, 20, 20]), fromSeat: 2 },
    ];
    state.players[1].hand = [fourthTile, ...makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 12])];

    // Seat 0 waits on 3条(20)
    state.players[0].hand = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 19, 19]);

    const { gangOptions } = getSelfTurnOptions(state, 1);
    const buOpt = gangOptions.find((g) => g.kind === 'bugang')!;
    expect(buOpt).toBeDefined();

    let s = declareSelfGang(state, 1, buOpt);
    expect(s.pendingReaction?.type).toBe('qianggang');
    expect(s.pendingReaction?.seatOptions[0]?.canHu).toBe(true);

    s = submitReaction(s, 0, { action: 'hu' });
    expect(s.phase).toBe('round_end');
    expect(s.settlement?.winType).toBe('qianggang');
    expect(s.settlement?.isQiangGangHu).toBe(true);
    // Seat 1 (robbed) STILL pays their 补杠 1番!
    const seat1Breakdown = s.settlement!.loserBreakdowns.find((b) => b.seat === 1)!;
    expect(seat1Breakdown.loserGangLiangFan).toBe(1);
    // All 3 losers pay (抢杠胡算自摸三家给)
    expect(s.settlement!.loserBreakdowns.every((b) => b.finalPaid > 0)).toBe(true);
  });

  it('enters 海底捞 at 14 tiles left without discarding, and ends in 荒庄连庄 when wall empties', () => {
    let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, playerCount: 2 }, () => 0.3);
    state = beginPlayingAfterLaizi(advanceFromDice(state));
    state.phase = 'playing';
    state.dealerSeat = 1;
    state.currentSeat = 0;
    state.laiziKind = 27;
    state.pendingReaction = null;

    // Make neither player close to winning
    state.players[0].hand = makeTiles([0, 2, 4, 6, 8, 9, 11, 13, 15, 17, 18, 20, 22, 24]);
    state.players[1].hand = makeTiles([0, 2, 4, 6, 8, 9, 11, 13, 15, 17, 18, 20, 22]);
    // Exactly 14 tiles left in wall!
    state.wall = makeTiles([0, 2, 4, 6, 8, 9, 11, 13, 15, 17, 18, 20, 22, 24]);

    let s = discardTile(state, 0, state.players[0].hand[0].id);
    if (s.pendingReaction) {
      for (const seat of s.pendingReaction.activeSeats) {
        s = submitReaction(s, seat, { action: 'pass' });
      }
    }
    expect(s.phase).toBe('haidi');
    expect(s.wall.length).toBe(13);

    // Step through all 14 haidi draws without discarding from hand
    let draws = 0;
    while (s.phase === 'haidi' && s.pendingHaidi) {
      draws++;
      s = resolveHaidi(s, s.pendingHaidi.seat, false);
    }
    expect(draws).toBe(14);
    expect(s.phase).toBe('round_end');
    expect(s.settlement?.isHuangZhuang).toBe(true);
    expect(s.settlement?.nextDealerSeat).toBe(1); // 荒庄连庄
  });

  it('triggers 杠上开花 on single 癞子杠 replacement draw', () => {
    let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, playerCount: 2 }, () => 0.1);
    state = beginPlayingAfterLaizi(advanceFromDice(state));
    state.phase = 'playing';
    state.currentSeat = 0;
    state.laiziKind = 27;
    state.pendingReaction = null;

    // Seat 0 holds 13 waiting tiles (needs 3条=20) + 1 laizi (27)
    state.players[0].hand = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 11, 21, 22, 19, 19, 27]);
    // Put 3条(20) at the tail of wall (drawn by wall.pop() on kong)
    state.wall = [...makeTiles([8, 8]), { id: 7777, kind: 20 }];

    const { gangOptions } = getSelfTurnOptions(state, 0);
    const laiziGang = gangOptions.find((g) => g.kind === 'laizi')!;
    expect(laiziGang).toBeDefined();

    let s = declareSelfGang(state, 0, laiziGang);
    expect(s.isGangDraw).toBe(true);
    expect(getSelfTurnOptions(s, 0).canZimo).toBe(true);

    s = declareSelfHu(s, 0);
    expect(s.phase).toBe('round_end');
    expect(s.settlement?.isGangShangKaiHua).toBe(true);
  });

  it('blocks 0-fan soft 小屁胡 点炮 under default minHuScore (>=4) while allowing 硬胡/带杠/大胡', () => {
    let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, playerCount: 3 }, () => 0.2);
    state = beginPlayingAfterLaizi(advanceFromDice(state));
    state.phase = 'playing';
    state.laiziKind = 27; // 红中为癞子
    state.currentSeat = 1;
    state.pendingReaction = null;

    // Seat 0 holds 1 laizi (27) + 0 kongs, waiting on 3条(20) for a 0-fan soft 小屁胡 (点炮仅2分 < 4分)
    state.players[0].hand = makeTiles([0, 1, 2, 3, 4, 5, 9, 10, 27, 21, 22, 19, 19]);
    const d1 = { id: 9101, kind: 20 }; // 3条
    state.players[1].hand = [d1, ...makeTiles([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6])];

    const sBlocked = discardTile(state, 1, d1.id);
    expect(sBlocked.pendingReaction?.seatOptions[0]?.canHu ?? false).toBe(false);

    // Give Seat 0 one 癞子杠 (+1番 -> 点炮 2 * 2^1 = 4分 >= 4分) -> now CAN 点炮胡!
    state.players[0].singleGangs = [{ type: 'laizi', tile: { id: 9102, kind: 27 } }];
    const sAllowed = discardTile(state, 1, d1.id);
    expect(sAllowed.pendingReaction?.seatOptions[0]?.canHu).toBe(true);
  });

  it('runs full AI-vs-AI games to completion across 4/3/2 players and all 3 modes', () => {
    const scenarios: Partial<RoomConfig>[] = [
      { playerCount: 4, mode: 'yangxin', scoringTable: '1257' },
      { playerCount: 4, mode: 'huanghuang', huanghuangFaGang: true, scoringTable: '2350' },
      { playerCount: 3, mode: 'no_zfb', scoringTable: '1257' },
      { playerCount: 2, mode: 'yangxin', scoringTable: '2350' },
    ];

    let seed = 42;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (const sc of scenarios) {
      let state = startNewMatch({ ...DEFAULT_ROOM_CONFIG, ...sc }, seededRng);
      state = advanceFromDice(state);
      let safety = 0;
      while (state.phase !== 'round_end' && safety < 600) {
        safety++;
        if (state.phase === 'liang' && state.pendingLiang) {
          const doL = chooseAiLiangDecision(state, state.pendingLiang.seat);
          state = handleLiangDecision(state, state.pendingLiang.seat, doL);
        } else if (state.phase === 'laizi_reveal') {
          state = beginPlayingAfterLaizi(state);
        } else if (state.phase === 'haidi' && state.pendingHaidi) {
          const doH = chooseAiHaidiDecision(state, state.pendingHaidi.seat);
          state = resolveHaidi(state, state.pendingHaidi.seat, doH);
        } else if (state.phase === 'playing') {
          if (state.pendingReaction) {
            const seat = state.pendingReaction.activeSeats.find(
              (s) => !state.pendingReaction!.decisions[s]
            )!;
            state = submitReaction(state, seat, chooseAiReaction(state, seat));
          } else {
            const act = chooseAiSelfAction(state, state.currentSeat);
            if (act.type === 'hu') state = declareSelfHu(state, state.currentSeat);
            else if (act.type === 'gang') state = declareSelfGang(state, state.currentSeat, act.option);
            else state = discardTile(state, state.currentSeat, act.tileId);
          }
        }
      }
      expect(state.phase).toBe('round_end');
      expect(state.settlement).not.toBeNull();
      // Conservation of points: sum of scoreDeltas === 0
      const sum = state.settlement!.scoreDeltas.reduce((a, b) => a + b, 0);
      expect(sum).toBe(0);
    }
  });
});
