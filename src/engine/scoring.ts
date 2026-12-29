import { TILE_FA, TILE_ZHONG, TILE_BAI } from './tiles';
import {
  FanItem,
  HuEvaluation,
  LoserScoreBreakdown,
  PlayerState,
  RoomConfig,
  RoundSettlement,
  TileInstance,
  TileKind,
} from './types';

/**
 * Computes a player's 杠番 + 亮中发白番 (输赢都算).
 * Returns 0 items when mode === 'no_zfb' (无中发白不存在任何加番).
 */
export function computeGangAndLiangFan(
  player: PlayerState,
  config: RoomConfig,
  laiziKind: TileKind | null
): { totalFan: number; items: FanItem[] } {
  if (config.mode === 'no_zfb') {
    return { totalFan: 0, items: [] };
  }

  const items: FanItem[] = [];
  const isHH = config.mode === 'huanghuang';

  // Meld kongs (明杠 / 补杠 / 暗杠). Note: robbed kong still counts!
  let mingKongCount = 0;
  let buKongCount = 0;
  let anKongCount = 0;
  for (const m of player.melds) {
    if (m.type === 'minggang') mingKongCount++;
    else if (m.type === 'bugang') buKongCount++;
    else if (m.type === 'angang') anKongCount++;
  }

  if (mingKongCount > 0) {
    items.push({ label: `明杠×${mingKongCount}`, fan: mingKongCount * 1 });
  }
  if (buKongCount > 0) {
    items.push({ label: `补杠×${buKongCount}`, fan: buKongCount * 1 });
  }
  if (anKongCount > 0) {
    const perAn = isHH ? 2 : 1;
    items.push({ label: `暗杠×${anKongCount}`, fan: anKongCount * perAn });
  }

  // Single kongs (癞子杠 / 红中杠 / 发财杠)
  let laiziKongCount = 0;
  let zhongKongCount = 0;
  let faKongCount = 0;
  for (const sg of player.singleGangs) {
    if (sg.type === 'laizi') laiziKongCount++;
    else if (sg.type === 'zhong') zhongKongCount++;
    else if (sg.type === 'fa') faKongCount++;
  }

  if (laiziKongCount > 0) {
    const perLaizi = isHH ? 2 : 1;
    items.push({ label: `癞子杠×${laiziKongCount}`, fan: laiziKongCount * perLaizi });
  }
  if (zhongKongCount > 0) {
    items.push({ label: `红中杠×${zhongKongCount}`, fan: zhongKongCount * 1 });
  }
  if (faKongCount > 0) {
    items.push({ label: `发财杠×${faKongCount}`, fan: faKongCount * 1 });
  }

  // 亮中发白 (输赢都算)
  // 阳新玩法: 一组 1番
  // 晃晃玩法: 中发白 1番（有红中有癞子 4番）（有红中有发财有癞子 5番）
  const liangCount = player.liangSets.length;
  if (liangCount > 0) {
    if (!isHH) {
      items.push({ label: `亮中发白×${liangCount}`, fan: liangCount * 1 });
    } else {
      const zfbHasLaizi =
        laiziKind === TILE_ZHONG || laiziKind === TILE_FA || laiziKind === TILE_BAI;
      if (zfbHasLaizi) {
        const perSet = config.huanghuangFaGang ? 5 : 4;
        const desc = config.huanghuangFaGang
          ? `亮中发白(红中发财癞子)×${liangCount}`
          : `亮中发白(红中癞子)×${liangCount}`;
        items.push({ label: desc, fan: liangCount * perSet });
      } else {
        items.push({ label: `亮中发白×${liangCount}`, fan: liangCount * 1 });
      }
    }
  }

  // 吃癞子 (晃晃玩法: 2番)
  if (isHH && player.chiLaiziCount > 0) {
    items.push({
      label: `吃癞子×${player.chiLaiziCount}`,
      fan: player.chiLaiziCount * 2,
    });
  }

  const totalFan = items.reduce((acc, it) => acc + it.fan, 0);
  return { totalFan, items };
}

/**
 * Determines base score for a given loser according to 一二五七 / 二三五十 and 门清自摸5分.
 */
function getBaseScoreForLoser(params: {
  config: RoomConfig;
  huEval: HuEvaluation;
  isZimoStyle: boolean; // 自摸 / 抢杠胡 / 海底捞
  isDianPaoLoser: boolean;
}): { baseScore: number; isMenQingZimo5: boolean } {
  const { config, huEval, isZimoStyle, isDianPaoLoser } = params;
  const isBig = huEval.tier === 'dahu' || huEval.tier === 'dadahu';

  if (config.scoringTable === '1257') {
    if (!isBig) {
      // 小胡: 自摸各2; 点炮者2, 其余各1
      if (isZimoStyle) return { baseScore: 2, isMenQingZimo5: false };
      return { baseScore: isDianPaoLoser ? 2 : 1, isMenQingZimo5: false };
    }
    // 大胡/大大胡: 自摸各7; 点炮者7, 其余各5
    if (isZimoStyle) return { baseScore: 7, isMenQingZimo5: false };
    return { baseScore: isDianPaoLoser ? 7 : 5, isMenQingZimo5: false };
  }

  // 二三五十
  if (!isBig) {
    if (isZimoStyle) {
      // 特殊：门清（不吃不碰不明杠）二三五十小胡自摸每人5分，覆盖3分
      if (huEval.isMenQing) {
        return { baseScore: 5, isMenQingZimo5: true };
      }
      return { baseScore: 3, isMenQingZimo5: false };
    }
    // 点炮: 点炮者2, 其余各1
    return { baseScore: isDianPaoLoser ? 2 : 1, isMenQingZimo5: false };
  }

  // 大胡/大大胡: 自摸各10; 点炮者10, 其余各5
  if (isZimoStyle) return { baseScore: 10, isMenQingZimo5: false };
  return { baseScore: isDianPaoLoser ? 10 : 5, isMenQingZimo5: false };
}

/**
 * Determines 承包者 (contractor) if applicable.
 * 规则：清一色、碰碰胡才有承包。
 * - 胡牌前开口 >= 3次：无论勾不勾选承包，谁让胡牌玩家第三次开口，谁承包；
 * - 胡牌前开口 === 2次 且 点炮胡 且 勾选了「承包」：谁点炮谁承包。
 */
export function detectContractor(params: {
  winner: PlayerState;
  huEval: HuEvaluation;
  winType: 'zimo' | 'dianpao' | 'qianggang' | 'haidi';
  fromSeat: number | null;
  config: RoomConfig;
}): { contractorSeat: number | null; reason: string | null } {
  const { winner, huEval, winType, fromSeat, config } = params;
  const eligiblePattern = huEval.isQingYiSe || huEval.isPengPengHu;
  if (!eligiblePattern) return { contractorSeat: null, reason: null };

  if (winner.openings.length >= 3) {
    const thirdOpener = winner.openings[2].fromSeat;
    if (thirdOpener !== winner.seat) {
      return { contractorSeat: thirdOpener, reason: '三口承包' };
    }
  }

  if (
    config.baoPeiOnTwoOpenings &&
    winner.openings.length === 2 &&
    winType === 'dianpao' &&
    fromSeat !== null &&
    fromSeat !== winner.seat
  ) {
    return { contractorSeat: fromSeat, reason: '两口点炮承包' };
  }

  return { contractorSeat: null, reason: null };
}

export function calculateSettlement(params: {
  players: PlayerState[];
  winnerSeat: number;
  winType: 'zimo' | 'dianpao' | 'qianggang' | 'haidi';
  winningTile: TileInstance;
  fromSeat: number | null;
  huEval: HuEvaluation;
  config: RoomConfig;
  laiziKind: TileKind | null;
  isGangShangKaiHua: boolean;
  isHaiDiLao: boolean;
  isQiangGangHu: boolean;
}): RoundSettlement {
  const {
    players,
    winnerSeat,
    winType,
    winningTile,
    fromSeat,
    huEval,
    config,
    laiziKind,
    isGangShangKaiHua,
    isHaiDiLao,
    isQiangGangHu,
  } = params;

  const winner = players[winnerSeat];
  const isZimoStyle = winType === 'zimo' || winType === 'qianggang' || winType === 'haidi';
  const isSanJuHua = config.sanJuHua && winner.openings.length >= 3;

  // Winner's own non-gang fan items
  const winnerOwnItems: FanItem[] = [];
  if (config.mode !== 'no_zfb') {
    if (huEval.isYingHu) winnerOwnItems.push({ label: '硬胡', fan: 1 });
    if (huEval.tier === 'dadahu') winnerOwnItems.push({ label: '大大胡', fan: 1 });
    if (huEval.isJinGouDiao) winnerOwnItems.push({ label: '全求人', fan: 1 });
    if (isGangShangKaiHua) winnerOwnItems.push({ label: '杠上开花', fan: 1 });
    if (isHaiDiLao) winnerOwnItems.push({ label: '海底捞', fan: 1 });
    if (isQiangGangHu) winnerOwnItems.push({ label: '抢杠胡', fan: 1 });
    if (isSanJuHua) winnerOwnItems.push({ label: '三句话', fan: 1 });
  }
  const winnerOwnFan = winnerOwnItems.reduce((a, b) => a + b.fan, 0);

  const winnerGangLiang = computeGangAndLiangFan(winner, config, laiziKind);
  const { contractorSeat, reason: contractorReason } = detectContractor({
    winner,
    huEval,
    winType,
    fromSeat,
    config,
  });

  const loserBreakdowns: LoserScoreBreakdown[] = [];
  let isMenQingZimo5 = false;

  for (const p of players) {
    if (p.seat === winnerSeat) continue;
    const isDianPaoLoser = winType === 'dianpao' && fromSeat === p.seat;
    const { baseScore, isMenQingZimo5: mq5 } = getBaseScoreForLoser({
      config,
      huEval,
      isZimoStyle,
      isDianPaoLoser,
    });
    if (mq5) isMenQingZimo5 = true;

    const loserGangLiang = computeGangAndLiangFan(p, config, laiziKind);
    const totalFan =
      config.mode === 'no_zfb'
        ? 0
        : winnerOwnFan + winnerGangLiang.totalFan + loserGangLiang.totalFan;

    const rawAmount = baseScore * Math.pow(2, totalFan);

    const fanItems: FanItem[] = [
      ...winnerOwnItems,
      ...winnerGangLiang.items.map((it) => ({ label: `赢家·${it.label}`, fan: it.fan })),
      ...loserGangLiang.items.map((it) => ({ label: `输家·${it.label}`, fan: it.fan })),
    ];

    loserBreakdowns.push({
      seat: p.seat,
      baseScore,
      winnerFan: winnerOwnFan,
      winnerGangLiangFan: winnerGangLiang.totalFan,
      loserGangLiangFan: loserGangLiang.totalFan,
      totalFan,
      rawAmount,
      finalPaid: rawAmount,
      isDianPao: isDianPaoLoser,
      isContractor: contractorSeat === p.seat,
      fanItems,
    });
  }

  // Apply 承包 (takes priority over 仅点炮输分) or 仅点炮输分
  if (contractorSeat !== null) {
    const totalAll = loserBreakdowns.reduce((sum, b) => sum + b.rawAmount, 0);
    for (const b of loserBreakdowns) {
      b.finalPaid = b.seat === contractorSeat ? totalAll : 0;
    }
  } else if (config.dianPaoOnlyLose && winType === 'dianpao' && fromSeat !== null) {
    for (const b of loserBreakdowns) {
      if (!b.isDianPao) {
        b.finalPaid = 0;
      }
    }
  }

  const scoreDeltas = new Array<number>(players.length).fill(0);
  let winnerGain = 0;
  for (const b of loserBreakdowns) {
    scoreDeltas[b.seat] = b.finalPaid === 0 ? 0 : -b.finalPaid;
    winnerGain += b.finalPaid;
  }
  scoreDeltas[winnerSeat] = winnerGain;

  return {
    isHuangZhuang: false,
    winnerSeat,
    winType,
    winningTile,
    fromSeat,
    contractorSeat,
    contractorReason,
    huEval,
    isGangShangKaiHua,
    isHaiDiLao,
    isQiangGangHu,
    isSanJuHua,
    isMenQingZimo5,
    loserBreakdowns,
    scoreDeltas,
    nextDealerSeat: winnerSeat, // 谁胡谁当庄
  };
}

/**
 * Checks 胡番门槛 (minHuScore):
 * If minHuScore > 0, checks whether the winning score (max single loser rawAmount,
 * or total won score) meets the threshold. Specifically, checks max single-payer
 * score (baseScore * 2^N) >= minHuScore; if all payers are below minHuScore, cannot Hu.
 */
export function meetsMinHuScore(params: {
  players: PlayerState[];
  winnerSeat: number;
  winType: 'zimo' | 'dianpao' | 'qianggang' | 'haidi';
  winningTile: TileInstance;
  fromSeat: number | null;
  huEval: HuEvaluation;
  config: RoomConfig;
  laiziKind: TileKind | null;
  isGangShangKaiHua: boolean;
  isHaiDiLao: boolean;
  isQiangGangHu: boolean;
}): boolean {
  if (params.config.minHuScore <= 0) return true;
  const settlement = calculateSettlement(params);
  const relevant =
    params.config.dianPaoOnlyLose && params.winType === 'dianpao'
      ? settlement.loserBreakdowns.filter((b) => b.isDianPao)
      : settlement.loserBreakdowns;
  const maxRaw = Math.max(0, ...relevant.map((b) => b.rawAmount));
  return maxRaw >= params.config.minHuScore;
}
