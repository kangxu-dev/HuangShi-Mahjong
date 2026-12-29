import {
  ALL_TILE_KINDS,
  countByKind,
  getTileSuit,
  is258Tile,
  isSuitedTile,
} from './tiles';
import {
  HuEvaluation,
  HuTier,
  Meld,
  RoomConfig,
  TileInstance,
  TileKind,
} from './types';

const PAIRS_258: TileKind[] = [1, 4, 7, 10, 13, 16, 19, 22, 25];

/**
 * Exact minimum wildcards needed to decompose a single 9-rank suit array into melds
 * (triplets + sequences, or triplets only).
 */
function minWildcardsForSuit(
  counts: number[],
  offset: number,
  onlyTriplets: boolean,
  memo: Map<number, number>
): number {
  if (onlyTriplets) {
    let need = 0;
    for (let i = 0; i < 9; i++) {
      const rem = counts[offset + i] % 3;
      if (rem === 1) need += 2;
      else if (rem === 2) need += 1;
    }
    return need;
  }

  // Encode 9 counts (each 0..4) into a base-5 integer key (max 5^9 = 1,953,125)
  let key = 0;
  let first = -1;
  for (let i = 0; i < 9; i++) {
    const c = counts[offset + i];
    key = key * 5 + c;
    if (first === -1 && c > 0) first = i;
  }
  if (first === -1) return 0;

  const cached = memo.get(key);
  if (cached !== undefined) return cached;

  let best = 99;
  const i = first;
  const ci = counts[offset + i];

  // Option 1: form a triplet at i
  if (ci >= 3) {
    counts[offset + i] -= 3;
    best = Math.min(best, minWildcardsForSuit(counts, offset, false, memo));
    counts[offset + i] += 3;
  } else if (ci === 2) {
    counts[offset + i] -= 2;
    best = Math.min(best, 1 + minWildcardsForSuit(counts, offset, false, memo));
    counts[offset + i] += 2;
  } else {
    counts[offset + i] -= 1;
    best = Math.min(best, 2 + minWildcardsForSuit(counts, offset, false, memo));
    counts[offset + i] += 1;
  }

  // Option 2: form a sequence [i, i+1, i+2]
  if (i <= 6) {
    counts[offset + i] -= 1;
    let cost = 0;
    const take1 = counts[offset + i + 1] > 0;
    if (take1) counts[offset + i + 1] -= 1;
    else cost += 1;
    const take2 = counts[offset + i + 2] > 0;
    if (take2) counts[offset + i + 2] -= 1;
    else cost += 1;

    if (cost < best) {
      best = Math.min(best, cost + minWildcardsForSuit(counts, offset, false, memo));
    }

    if (take2) counts[offset + i + 2] += 1;
    if (take1) counts[offset + i + 1] += 1;
    counts[offset + i] += 1;
  }

  // Option 3: sequence [6, 7, 8] when first non-zero is 7 (e.g. 8万+9万+laizi -> 7-8-9万)
  if (i === 7 && counts[offset + 8] > 0) {
    counts[offset + 7] -= 1;
    counts[offset + 8] -= 1;
    best = Math.min(best, 1 + minWildcardsForSuit(counts, offset, false, memo));
    counts[offset + 7] += 1;
    counts[offset + 8] += 1;
  }

  memo.set(key, best);
  return best;
}

const suitMemo = new Map<number, number>();

export function canFormMeldsOnly(
  counts: number[],
  wildcards: number,
  onlyTriplets: boolean
): boolean {
  let need = 0;
  // Honors (27..29): triplets only
  for (let h = 27; h < ALL_TILE_KINDS; h++) {
    const rem = counts[h] % 3;
    if (rem === 1) need += 2;
    else if (rem === 2) need += 1;
    if (need > wildcards) return false;
  }
  // Three suits
  for (let s = 0; s < 27; s += 9) {
    need += minWildcardsForSuit(counts, s, onlyTriplets, suitMemo);
    if (need > wildcards) return false;
  }
  return need <= wildcards;
}

export function canForm3N2(
  counts: number[],
  wildcards: number,
  require258Pair: boolean,
  onlyTriplets: boolean
): boolean {
  let total = wildcards;
  for (let i = 0; i < ALL_TILE_KINDS; i++) total += counts[i];
  if (total % 3 !== 2) return false;

  const candidates = require258Pair
    ? PAIRS_258
    : Array.from({ length: ALL_TILE_KINDS }, (_, idx) => idx);

  let triedEmptyPair = false;
  for (const k of candidates) {
    if (counts[k] >= 2) {
      counts[k] -= 2;
      const ok = canFormMeldsOnly(counts, wildcards, onlyTriplets);
      counts[k] += 2;
      if (ok) return true;
    } else if (counts[k] === 1 && wildcards >= 1) {
      counts[k] -= 1;
      const ok = canFormMeldsOnly(counts, wildcards - 1, onlyTriplets);
      counts[k] += 1;
      if (ok) return true;
    } else if (counts[k] === 0 && wildcards >= 2 && !triedEmptyPair) {
      triedEmptyPair = true;
      if (canFormMeldsOnly(counts, wildcards - 2, onlyTriplets)) return true;
    }
  }
  return false;
}

export function canFormQiDui(counts: number[], wildcards: number): boolean {
  let total = wildcards;
  let odds = 0;
  for (let i = 0; i < ALL_TILE_KINDS; i++) {
    total += counts[i];
    if (counts[i] % 2 === 1) odds++;
  }
  if (total !== 14) return false;
  return odds <= wildcards;
}

function checkAllSameSuit(
  hand: TileInstance[],
  melds: Meld[],
  laiziKind: TileKind | null,
  literalLaizi: boolean
): boolean {
  let suit: string | null = null;
  for (const m of melds) {
    for (const t of m.tiles) {
      if (!isSuitedTile(t.kind)) return false;
      const s = getTileSuit(t.kind);
      if (suit === null) suit = s;
      else if (suit !== s) return false;
    }
  }
  for (const t of hand) {
    if (!literalLaizi && laiziKind !== null && t.kind === laiziKind) continue;
    if (!isSuitedTile(t.kind)) return false;
    const s = getTileSuit(t.kind);
    if (suit === null) suit = s;
    else if (suit !== s) return false;
  }
  return suit !== null;
}

function checkAll258(
  hand: TileInstance[],
  melds: Meld[],
  laiziKind: TileKind | null,
  literalLaizi: boolean
): boolean {
  for (const m of melds) {
    if (m.type === 'chi') return false;
    for (const t of m.tiles) {
      if (!is258Tile(t.kind)) return false;
    }
  }
  for (const t of hand) {
    if (!literalLaizi && laiziKind !== null && t.kind === laiziKind) continue;
    if (!is258Tile(t.kind)) return false;
  }
  return true;
}

function splitWildcards(
  hand: TileInstance[],
  laiziKind: TileKind | null,
  literalLaizi: boolean
): { counts: number[]; wildcards: number } {
  const counts = countByKind(hand);
  let wildcards = 0;
  if (!literalLaizi && laiziKind !== null) {
    wildcards = counts[laiziKind];
    counts[laiziKind] = 0;
  }
  return { counts, wildcards };
}

interface InternalWinCheck {
  canHu: boolean;
  tier: HuTier;
  isQiDui: boolean;
  isPengPengHu: boolean;
  isQingYiSe: boolean;
  isJiangYiSe: boolean;
  isJinGouDiao: boolean;
}

function evaluateCore(
  hand: TileInstance[],
  melds: Meld[],
  laiziKind: TileKind | null,
  config: RoomConfig,
  literalLaizi: boolean
): InternalWinCheck {
  const empty: InternalWinCheck = {
    canHu: false,
    tier: 'xiaohu',
    isQiDui: false,
    isPengPengHu: false,
    isQingYiSe: false,
    isJiangYiSe: false,
    isJinGouDiao: false,
  };

  if (hand.length % 3 !== 2) return empty;

  const { counts, wildcards } = splitWildcards(hand, laiziKind, literalLaizi);
  const hasChiMeld = melds.some((m) => m.type === 'chi');

  // Structure checks
  const isJinGouDiao =
    hand.length === 2 &&
    melds.length === 4 &&
    (wildcards >= 1 || hand[0].kind === hand[1].kind);

  const isQiDui = melds.length === 0 && canFormQiDui(counts, wildcards);
  const isPengPengHu = !hasChiMeld && canForm3N2(counts, wildcards, false, true);
  const is3N2AnyPair = canForm3N2(counts, wildcards, false, false);
  const is3N2258Pair = config.luanJiang
    ? is3N2AnyPair
    : canForm3N2(counts, wildcards, true, false);

  const allSameSuit = checkAllSameSuit(hand, melds, laiziKind, literalLaizi);
  const all258 = checkAll258(hand, melds, laiziKind, literalLaizi);

  // 将一色: 全是258组成的牌型（碰、杠、手上都是258，无需顺子/可乱将一色）
  const isJiangYiSe = all258;
  // 清一色: 需满足有效胡牌结构（3N2任意将、七对、或金钩钓）
  const isQingYiSe = allSameSuit && (is3N2AnyPair || isQiDui || isJinGouDiao);

  // Determine whether the hand can win at all
  const canHu =
    isQingYiSe ||
    isJiangYiSe ||
    isQiDui ||
    isPengPengHu ||
    isJinGouDiao ||
    is3N2258Pair;

  if (!canHu) return empty;

  // Determine tier (小胡 / 大胡 / 大大胡)
  // 大大胡牌型：清一色碰碰胡、清一色七对
  const isDaDaHu = isQingYiSe && (isPengPengHu || isQiDui);

  // 大胡牌型：碰碰胡（勾选才算大胡）、清一色、将一色、七对
  const isDaHu =
    isDaDaHu ||
    isQingYiSe ||
    isJiangYiSe ||
    isQiDui ||
    (isPengPengHu && config.pengPengHuIsDaHu);

  const tier: HuTier = isDaDaHu ? 'dadahu' : isDaHu ? 'dahu' : 'xiaohu';

  return {
    canHu: true,
    tier,
    isQiDui,
    isPengPengHu,
    isQingYiSe,
    isJiangYiSe,
    isJinGouDiao,
  };
}

/**
 * 任意胡（见字胡）判定：手牌(3N+1)摸到牌堆中任意一种牌都能胡牌。
 * 规则：任意胡只能自摸，不能点炮胡。
 */
export function isRenYiHu(
  baseHand: TileInstance[],
  melds: Meld[],
  laiziKind: TileKind | null,
  config: RoomConfig
): boolean {
  if (baseHand.length % 3 !== 1) return false;
  const maxKind = config.mode === 'no_zfb' ? 27 : ALL_TILE_KINDS;
  for (let kind = 0; kind < maxKind; kind++) {
    const testHand = [...baseHand, { id: -1, kind }];
    const res = evaluateCore(testHand, melds, laiziKind, config, false);
    if (!res.canHu) return false;
  }
  return true;
}

/**
 * Full Hu evaluation for a player's hand + candidate winning tile.
 */
export function evaluateHu(params: {
  hand: TileInstance[];
  melds: Meld[];
  laiziKind: TileKind | null;
  config: RoomConfig;
  isZimo: boolean;
  /** Optional 3N+1 hand before adding the discarded tile (used for 任意胡只能自摸 check) */
  baseHand?: TileInstance[];
}): HuEvaluation {
  const { hand, melds, laiziKind, config, isZimo, baseHand } = params;
  const effectiveLaizi = laiziKind;

  const isMenQing = melds.every((m) => m.type === 'angang');

  const soft = evaluateCore(hand, melds, effectiveLaizi, config, false);
  if (!soft.canHu) {
    return {
      canHu: false,
      tier: 'xiaohu',
      isYingHu: false,
      isQiDui: false,
      isPengPengHu: false,
      isQingYiSe: false,
      isJiangYiSe: false,
      isJinGouDiao: false,
      isMenQing,
      patternLabels: [],
    };
  }

  // 任意胡只能自摸：手牌听牌为任意牌（见字胡）时不能点炮胡
  if (!isZimo) {
    const preHand = baseHand ?? hand.slice(0, -1);
    if (isRenYiHu(preHand, melds, effectiveLaizi, config)) {
      return {
        canHu: false,
        tier: soft.tier,
        isYingHu: false,
        isQiDui: false,
        isPengPengHu: false,
        isQingYiSe: false,
        isJiangYiSe: false,
        isJinGouDiao: false,
        isMenQing,
        patternLabels: [],
        reason: '任意胡只能自摸',
      };
    }
  }

  // 多癞小胡自摸胡：手上有两个及两个以上的癞子，小胡只能自摸胡
  const laiziCount =
    effectiveLaizi !== null
      ? hand.filter((t) => t.kind === effectiveLaizi).length
      : 0;

  if (
    config.multiLaiziXiaoHuZimoOnly &&
    !isZimo &&
    soft.tier === 'xiaohu' &&
    laiziCount >= 2
  ) {
    return {
      canHu: false,
      tier: 'xiaohu',
      isYingHu: false,
      isQiDui: false,
      isPengPengHu: false,
      isQingYiSe: false,
      isJiangYiSe: false,
      isJinGouDiao: false,
      isMenQing,
      patternLabels: [],
      reason: '多癞小胡只能自摸胡',
    };
  }

  // Check 硬胡 (无癞子 or 癞子全部还原作本牌且能达到同级或有效胡牌)
  let isYingHu = false;
  if (config.mode !== 'no_zfb') {
    if (laiziCount === 0) {
      isYingHu = true;
    } else {
      const hard = evaluateCore(hand, melds, effectiveLaizi, config, true);
      if (hard.canHu && hard.tier === soft.tier) {
        isYingHu = true;
      }
    }
  }

  const labels: string[] = [];
  if (soft.isQingYiSe && soft.isPengPengHu) {
    labels.push('清一色碰碰胡');
  } else if (soft.isQingYiSe && soft.isQiDui) {
    labels.push('清一色七对');
  } else {
    if (soft.isQingYiSe) labels.push('清一色');
    if (soft.isJiangYiSe) labels.push('将一色');
    if (soft.isQiDui) labels.push('七对');
    if (soft.isPengPengHu) labels.push('碰碰胡');
  }
  if (soft.isJinGouDiao) labels.push('金钩钓');
  if (labels.length === 0) labels.push('平胡');
  if (soft.tier === 'dadahu') labels.push('大大胡');
  if (isYingHu) labels.push('硬胡');

  return {
    canHu: true,
    tier: soft.tier,
    isYingHu,
    isQiDui: soft.isQiDui,
    isPengPengHu: soft.isPengPengHu,
    isQingYiSe: soft.isQingYiSe,
    isJiangYiSe: soft.isJiangYiSe,
    isJinGouDiao: soft.isJinGouDiao,
    isMenQing,
    patternLabels: labels,
  };
}

/**
 * Returns all tile kinds that would complete a winning hand (自摸) for a 3N+1 hand.
 */
export function getWaitingTiles(
  hand13: TileInstance[],
  melds: Meld[],
  laiziKind: TileKind | null,
  config: RoomConfig
): Array<{ kind: TileKind; evalResult: HuEvaluation }> {
  if (hand13.length % 3 !== 1) return [];
  const maxKind = config.mode === 'no_zfb' ? 27 : ALL_TILE_KINDS;
  const waits: Array<{ kind: TileKind; evalResult: HuEvaluation }> = [];
  for (let kind = 0; kind < maxKind; kind++) {
    const testHand = [...hand13, { id: -1, kind }];
    const res = evaluateHu({
      hand: testHand,
      melds,
      laiziKind,
      config,
      isZimo: true,
    });
    if (res.canHu) {
      waits.push({ kind, evalResult: res });
    }
  }
  return waits;
}
