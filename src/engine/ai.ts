import { getWaitingTiles } from './hu';
import { getSelfTurnOptions, ReactionDecision } from './game';
import {
  countByKind,
  getTileSuit,
  is258Tile,
  isSuitedTile,
  TILE_FA,
  TILE_ZHONG,
} from './tiles';
import { GameState, SelfGangOption, TileInstance, TileKind } from './types';

/**
 * Heuristic score for evaluating a 13-tile (3N+1) hand after discarding a tile.
 * Higher score = better hand.
 */
function scoreHand13(
  hand: TileInstance[],
  laiziKind: TileKind | null,
  state: GameState,
  seat: number
): number {
  const player = state.players[seat];
  const counts = countByKind(hand);
  const laiziCount = laiziKind !== null ? counts[laiziKind] : 0;

  let score = laiziCount * 35;

  // Bonus for Tenpai (waiting tiles)
  const waits = getWaitingTiles(hand, player.melds, laiziKind, state.config);
  if (waits.length > 0) {
    score += 180 + waits.length * 25;
    for (const w of waits) {
      if (w.evalResult.tier === 'dadahu') score += 40;
      else if (w.evalResult.tier === 'dahu') score += 20;
    }
  }

  // Evaluate meld shapes & pairs
  let has258Pair = false;
  const suitTotals: Record<string, number> = { wan: 0, tong: 0, tiao: 0 };
  let count258 = 0;

  for (let k = 0; k < 30; k++) {
    const c = counts[k];
    if (c === 0 || k === laiziKind) continue;

    if (isSuitedTile(k)) {
      suitTotals[getTileSuit(k)] += c;
      if (is258Tile(k)) count258 += c;
    }

    if (c >= 3) score += 26;
    else if (c === 2) {
      score += 14;
      if (!state.config.luanJiang && is258Tile(k)) {
        score += 10;
        has258Pair = true;
      }
    }

    // Connected suited tiles
    if (isSuitedTile(k)) {
      const rank = k % 9;
      if (rank <= 7 && counts[k + 1] > 0 && k + 1 !== laiziKind) score += 7;
      if (rank <= 6 && counts[k + 2] > 0 && k + 2 !== laiziKind) score += 4;
      // Middle tiles slightly better than terminals
      if (rank >= 2 && rank <= 6) score += 1.5 * c;
    } else {
      // Isolated honors are weak unless paired
      if (c === 1) score -= 8;
    }
  }

  if (!state.config.luanJiang && !has258Pair) {
    score -= 4;
  }

  // Slight push for 清一色 or 将一色 if hand already leans heavily that way
  const maxSuit = Math.max(suitTotals.wan, suitTotals.tong, suitTotals.tiao);
  if (maxSuit >= 9) score += (maxSuit - 8) * 6;
  if (count258 >= 8 && player.melds.every((m) => m.type !== 'chi')) {
    score += (count258 - 7) * 8;
  }

  return score;
}

export function chooseAiLiangDecision(_state: GameState, _seat: number): boolean {
  // 亮中发白 gives +1番 (or 4-5番 in 晃晃) and replaces 3 honors with 3 fresh tiles — almost always worth it!
  return true;
}

export function chooseAiSelfAction(
  state: GameState,
  seat: number
):
  | { type: 'hu' }
  | { type: 'gang'; option: SelfGangOption }
  | { type: 'discard'; tileId: number } {
  const { canZimo, gangOptions } = getSelfTurnOptions(state, seat);
  if (canZimo) return { type: 'hu' };

  const player = state.players[seat];

  // Prefer single kongs for 红中/发财 in 晃晃, and 暗杠/补杠 for non-laizi tiles
  for (const opt of gangOptions) {
    if (opt.kind === 'zhong' || opt.kind === 'fa') {
      return { type: 'gang', option: opt };
    }
  }
  for (const opt of gangOptions) {
    if (opt.kind === 'angang' || opt.kind === 'bugang') {
      // Avoid breaking laizi if 4 laizi unless no_zfb
      if (opt.tileKind !== state.laiziKind || state.config.mode === 'no_zfb') {
        return { type: 'gang', option: opt };
      }
    }
  }
  // Consider 癞子杠 if holding >= 2 laizi (to avoid 多癞小胡限制 and gain 1-2番)
  const laiziOpt = gangOptions.find((o) => o.kind === 'laizi');
  if (laiziOpt && state.laiziKind !== null) {
    const laiziCount = player.hand.filter((t) => t.kind === state.laiziKind).length;
    if (laiziCount >= 2 && state.wall.length > 22) {
      return { type: 'gang', option: laiziOpt };
    }
  }

  // Otherwise pick the best discard
  let bestTileId = player.hand[player.hand.length - 1].id;
  let bestScore = -Infinity;
  const seenKinds = new Set<TileKind>();

  for (const t of player.hand) {
    // Avoid discarding laizi normally in yangxin/huanghuang unless forced
    if (
      state.config.mode !== 'no_zfb' &&
      state.laiziKind !== null &&
      t.kind === state.laiziKind &&
      player.hand.some((x) => x.kind !== state.laiziKind)
    ) {
      continue;
    }
    if (seenKinds.has(t.kind)) continue;
    seenKinds.add(t.kind);

    const remaining = player.hand.filter((x) => x.id !== t.id);
    let s = scoreHand13(remaining, state.laiziKind, state, seat);

    // In 晃晃, prefer discarding isolated 白板 over useful tiles
    if (
      state.config.mode === 'huanghuang' &&
      (t.kind === TILE_ZHONG || t.kind === TILE_FA)
    ) {
      s -= 20;
    }

    if (s > bestScore) {
      bestScore = s;
      bestTileId = t.id;
    }
  }

  return { type: 'discard', tileId: bestTileId };
}

export function chooseAiReaction(
  state: GameState,
  seat: number
): ReactionDecision {
  const pr = state.pendingReaction;
  if (!pr) return { action: 'pass' };
  const opts = pr.seatOptions[seat];
  if (!opts) return { action: 'pass' };

  // Always Hu when able!
  if (opts.canHu) return { action: 'hu' };

  const player = state.players[seat];
  const currentWaits = getWaitingTiles(
    player.hand,
    player.melds,
    state.laiziKind,
    state.config
  );

  // If already in good tenpai with 门清, be conservative about opening unless 明杠
  if (opts.canMingGang) {
    return { action: 'minggang' };
  }

  if (opts.canPeng) {
    // Don't break a strong 门清 七对 hand
    const counts = countByKind(player.hand);
    const pairCount = counts.filter((c) => c >= 2).length;
    if (player.melds.length === 0 && pairCount >= 5) {
      return { action: 'pass' };
    }
    // Don't break 258-only pair if we have no other 258 and not luanJiang
    if (
      !state.config.luanJiang &&
      is258Tile(pr.tile.kind) &&
      currentWaits.length > 0
    ) {
      return { action: 'pass' };
    }
    return { action: 'peng' };
  }

  if (opts.chiOptions.length > 0) {
    // Always eat 吃癞子 (+2番) in 晃晃!
    const laiziChiIdx = opts.chiOptions.findIndex((o) => o.isChiLaizi);
    if (laiziChiIdx !== -1) {
      return { action: 'chi', optionIndex: laiziChiIdx };
    }
    // Don't chi if already tenpai or pursuing 碰碰胡/将一色/七对
    if (currentWaits.length > 0) return { action: 'pass' };
    const counts = countByKind(player.hand);
    const pairCount = counts.filter((c) => c >= 2).length;
    if (player.melds.length === 0 && pairCount >= 4) return { action: 'pass' };

    // Chi only if it improves hand connectivity (not already 3 openings unless helpful)
    if (player.openings.length < 2) {
      return { action: 'chi', optionIndex: 0 };
    }
  }

  return { action: 'pass' };
}

export function chooseAiHaidiDecision(state: GameState, seat: number): boolean {
  return Boolean(
    state.pendingHaidi &&
      state.pendingHaidi.seat === seat &&
      state.pendingHaidi.canHu
  );
}
