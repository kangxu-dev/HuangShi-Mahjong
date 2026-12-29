import { GameMode, TileInstance, TileKind, TileSuit } from './types';

export const TILE_ZHONG: TileKind = 27;
export const TILE_FA: TileKind = 28;
export const TILE_BAI: TileKind = 29;
export const ALL_TILE_KINDS = 30;
export const NUM_SUIT_KINDS = 27;

export function getTileSuit(kind: TileKind): TileSuit {
  if (kind < 9) return 'wan';
  if (kind < 18) return 'tong';
  if (kind < 27) return 'tiao';
  return 'zfb';
}

/** Returns 1..9 for suited tiles, or 1..3 for 中/发/白 */
export function getTileRank(kind: TileKind): number {
  if (kind < 27) return (kind % 9) + 1;
  return kind - 26;
}

export function isSuitedTile(kind: TileKind): boolean {
  return kind >= 0 && kind < 27;
}

export function isZfbTile(kind: TileKind): boolean {
  return kind >= 27 && kind <= 29;
}

/** 2, 5, 8 of any suited tile (万/饼/条) */
export function is258Tile(kind: TileKind): boolean {
  if (!isSuitedTile(kind)) return false;
  const r = getTileRank(kind);
  return r === 2 || r === 5 || r === 8;
}

/**
 * 翻牌加一作为癞子：
 * 1..8 -> +1, 9 -> 1 (同花色循环)
 * 中(27) -> 发(28) -> 白(29) -> 中(27)
 */
export function getNextLaiziKind(indicatorKind: TileKind): TileKind {
  if (isSuitedTile(indicatorKind)) {
    const suitBase = Math.floor(indicatorKind / 9) * 9;
    const rankIdx = indicatorKind % 9;
    return suitBase + ((rankIdx + 1) % 9);
  }
  return 27 + ((indicatorKind - 27 + 1) % 3);
}

const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function getTileShortName(kind: TileKind): string {
  if (kind < 9) return `${CN_NUMS[kind]}万`;
  if (kind < 18) return `${CN_NUMS[kind - 9]}饼`;
  if (kind < 27) return `${CN_NUMS[kind - 18]}条`;
  if (kind === TILE_ZHONG) return '红中';
  if (kind === TILE_FA) return '发财';
  return '白板';
}

export function createDeck(mode: GameMode): TileInstance[] {
  const maxKind = mode === 'no_zfb' ? NUM_SUIT_KINDS : ALL_TILE_KINDS;
  const deck: TileInstance[] = [];
  let id = 0;
  for (let kind = 0; kind < maxKind; kind++) {
    for (let copy = 0; copy < 4; copy++) {
      deck.push({ id: id++, kind });
    }
  }
  return deck;
}

export function shuffleTiles<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Sort hand tiles: laizi first (leftmost) for crystal clarity, then 万 -> 饼 -> 条 -> 中发白.
 */
export function sortHand(tiles: TileInstance[], laiziKind: TileKind | null): TileInstance[] {
  return [...tiles].sort((a, b) => {
    const aL = laiziKind !== null && a.kind === laiziKind ? 0 : 1;
    const bL = laiziKind !== null && b.kind === laiziKind ? 0 : 1;
    if (aL !== bL) return aL - bL;
    if (a.kind !== b.kind) return a.kind - b.kind;
    return a.id - b.id;
  });
}

export function countByKind(tiles: TileInstance[]): number[] {
  const counts = new Array<number>(ALL_TILE_KINDS).fill(0);
  for (const t of tiles) {
    counts[t.kind]++;
  }
  return counts;
}

export function countCompleteZfbSets(hand: TileInstance[]): number {
  let z = 0;
  let f = 0;
  let b = 0;
  for (const t of hand) {
    if (t.kind === TILE_ZHONG) z++;
    else if (t.kind === TILE_FA) f++;
    else if (t.kind === TILE_BAI) b++;
  }
  return Math.min(z, f, b);
}

export function getWindLabel(seat: number, dealerSeat: number, playerCount: number): string {
  const rel = (seat - dealerSeat + playerCount) % playerCount;
  const winds4 = ['东', '南', '西', '北'];
  const winds3 = ['东', '南', '西'];
  const winds2 = ['东', '西'];
  if (playerCount === 4) return winds4[rel];
  if (playerCount === 3) return winds3[rel];
  return winds2[rel];
}
