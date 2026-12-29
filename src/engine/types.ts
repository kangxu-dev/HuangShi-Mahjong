export type TileSuit = 'wan' | 'tong' | 'tiao' | 'zfb';

/**
 * 0..8   = 1万..9万
 * 9..17  = 1饼..9饼
 * 18..26 = 1条..9条
 * 27     = 红中
 * 28     = 发财
 * 29     = 白板
 */
export type TileKind = number;

export interface TileInstance {
  id: number;
  kind: TileKind;
}

export type GameMode = 'yangxin' | 'huanghuang' | 'no_zfb';
export type ScoringTable = '1257' | '2350';

export interface RoomConfig {
  playerCount: 2 | 3 | 4;
  mode: GameMode;
  scoringTable: ScoringTable;
  huanghuangFaGang: boolean;
  pengPengHuIsDaHu: boolean;
  baoPeiOnTwoOpenings: boolean;
  multiLaiziXiaoHuZimoOnly: boolean;
  dianPaoOnlyLose: boolean;
  luanJiang: boolean;
  sanJuHua: boolean;
  minHuScore: number;
}

export type MeldType = 'chi' | 'peng' | 'minggang' | 'bugang' | 'angang';

export interface Meld {
  type: MeldType;
  tiles: TileInstance[];
  fromSeat: number;
  isChiLaizi?: boolean;
  robbed?: boolean;
}

export type SingleGangType = 'laizi' | 'zhong' | 'fa';

export interface SingleGang {
  type: SingleGangType;
  tile: TileInstance;
}

export interface LiangSet {
  tiles: TileInstance[];
}

export interface OpeningRecord {
  type: 'chi' | 'peng' | 'minggang';
  fromSeat: number;
}

export interface PlayerState {
  seat: number;
  name: string;
  isHuman: boolean;
  score: number;
  hand: TileInstance[];
  melds: Meld[];
  singleGangs: SingleGang[];
  liangSets: LiangSet[];
  discards: TileInstance[];
  openings: OpeningRecord[];
  /** Tiles the player passed on 点炮胡 since their last turn (过张) */
  passedDiscardHuTiles: TileKind[];
  /** Whether the player declined their opening 亮中发白 (if true, stop prompting further groups) */
  declinedLiang: boolean;
  /** Number of 吃癞子 events (晃晃玩法) */
  chiLaiziCount: number;
}

export type HuTier = 'xiaohu' | 'dahu' | 'dadahu';

export interface HuEvaluation {
  canHu: boolean;
  tier: HuTier;
  /** True if won without using any laizi as a wildcard (硬胡) */
  isYingHu: boolean;
  isQiDui: boolean;
  isPengPengHu: boolean;
  isQingYiSe: boolean;
  isJiangYiSe: boolean;
  isJinGouDiao: boolean;
  isMenQing: boolean;
  patternLabels: string[];
  reason?: string;
}

export interface FanItem {
  label: string;
  fan: number;
}

export interface LoserScoreBreakdown {
  seat: number;
  baseScore: number;
  winnerFan: number;
  winnerGangLiangFan: number;
  loserGangLiangFan: number;
  totalFan: number;
  rawAmount: number;
  finalPaid: number;
  isDianPao: boolean;
  isContractor: boolean;
  fanItems: FanItem[];
}

export interface RoundSettlement {
  isHuangZhuang: boolean;
  winnerSeat: number | null;
  winType: 'zimo' | 'dianpao' | 'qianggang' | 'haidi' | null;
  winningTile: TileInstance | null;
  fromSeat: number | null;
  contractorSeat: number | null;
  contractorReason: string | null;
  huEval: HuEvaluation | null;
  isGangShangKaiHua: boolean;
  isHaiDiLao: boolean;
  isQiangGangHu: boolean;
  isSanJuHua: boolean;
  isMenQingZimo5: boolean;
  loserBreakdowns: LoserScoreBreakdown[];
  scoreDeltas: number[];
  nextDealerSeat: number;
}

export type GamePhase =
  | 'lobby'
  | 'dice'
  | 'liang'
  | 'laizi_reveal'
  | 'playing'
  | 'haidi'
  | 'round_end';

export interface ChiOption {
  handTileIds: [number, number];
  kinds: [TileKind, TileKind, TileKind];
  isChiLaizi: boolean;
}

export interface SelfGangOption {
  kind: 'angang' | 'bugang' | 'laizi' | 'zhong' | 'fa';
  tileKind: TileKind;
  tileIds: number[];
  label: string;
}

export interface PendingReaction {
  type: 'discard' | 'qianggang';
  fromSeat: number;
  tile: TileInstance;
  /** Eligible actions per seat */
  seatOptions: Record<
    number,
    {
      canHu: boolean;
      canMingGang: boolean;
      canPeng: boolean;
      chiOptions: ChiOption[];
    }
  >;
  /** Seat currently being prompted (highest priority first) */
  activeSeats: number[];
  /** Decisions already submitted for multi-seat priority resolution */
  decisions: Record<
    number,
    | { action: 'pass' }
    | { action: 'hu' }
    | { action: 'minggang' }
    | { action: 'peng' }
    | { action: 'chi'; optionIndex: number }
  >;
  /** If qianggang, which kong is being robbed */
  robbedMeldIndex?: number;
  robbedKongType?: 'minggang' | 'bugang';
}

export interface PendingLiang {
  seat: number;
  remainingGroups: number;
}

export interface PendingHaidi {
  seat: number;
  drawnTile: TileInstance;
  canHu: boolean;
}

export interface LastActionBanner {
  seat: number;
  text: string;
  id: number;
}

export interface GameState {
  config: RoomConfig;
  phase: GamePhase;
  roundNumber: number;
  dealerSeat: number;
  /** Dice roll for起庄 (2 dice) and 抓牌起点 (2 dice) */
  dice: {
    dealerDice: [number, number];
    startDice: [number, number];
    startSeat: number;
  };
  wall: TileInstance[];
  totalWallCount: number;
  indicatorTile: TileInstance | null;
  laiziKind: TileKind | null;
  players: PlayerState[];
  currentSeat: number;
  /** Tile just drawn by currentSeat (displayed separated on right of hand) */
  justDrawnTileId: number | null;
  /** True if the current draw came from a kong replacement (for 杠上开花) */
  isGangDraw: boolean;
  /** Last discarded tile info for table highlight */
  lastDiscard: { seat: number; tile: TileInstance } | null;
  pendingLiang: PendingLiang | null;
  pendingReaction: PendingReaction | null;
  pendingHaidi: PendingHaidi | null;
  /** Revealed haidi draws that were not won */
  haidiRevealed: Array<{ seat: number; tile: TileInstance }>;
  settlement: RoundSettlement | null;
  banner: LastActionBanner | null;
  log: string[];
  actionSeq: number;
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  playerCount: 4,
  mode: 'yangxin',
  scoringTable: '1257',
  huanghuangFaGang: false,
  pengPengHuIsDaHu: true,
  baoPeiOnTwoOpenings: true,
  multiLaiziXiaoHuZimoOnly: true,
  dianPaoOnlyLose: false,
  luanJiang: false,
  sanJuHua: true,
  minHuScore: 4,
};
