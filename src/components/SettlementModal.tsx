import React from 'react';
import { sortHand } from '../engine/tiles';
import { GameState } from '../engine/types';
import { AvatarId } from '../multiplayer/protocol';
import { MahjongTile } from './MahjongTile';
import { PlayerAvatar } from './PlayerAvatar';

interface SettlementModalProps {
  state: GameState;
  mySeat: number;
  seatAvatars: AvatarId[];
  isMultiplayer: boolean;
  onNextRound: () => void;
  onOpenSettings: () => void;
  onBackHall: () => void;
}

export const SettlementModal: React.FC<SettlementModalProps> = ({
  state,
  mySeat,
  seatAvatars,
  isMultiplayer,
  onNextRound,
  onOpenSettings,
  onBackHall,
}) => {
  const s = state.settlement;
  if (!s) return null;

  const winner = s.winnerSeat !== null ? state.players[s.winnerSeat] : null;
  const myDelta = s.scoreDeltas[mySeat] ?? 0;
  const iWon = !s.isHuangZhuang && s.winnerSeat === mySeat;

  const winTypeLabel =
    s.winType === 'qianggang'
      ? '抢杠胡'
      : s.winType === 'haidi'
      ? '海底捞'
      : s.isGangShangKaiHua
      ? '杠上开花'
      : s.winType === 'zimo'
      ? '自摸'
      : s.winType === 'dianpao'
      ? '点炮胡'
      : '荒庄连庄';

  const displayHand = winner
    ? sortHand(
        winner.hand.filter((t) => t.id !== s.winningTile?.id),
        state.laiziKind
      )
    : [];

  return (
    <div className="modal-backdrop">
      <div
        className={`settlement-card ${
          iWon ? 'settlement-card--victory' : s.isHuangZhuang ? '' : 'settlement-card--defeat'
        }`}
      >
        {/* Tencent-style celebratory crest */}
        <div className="settlement-crest">
          <div className={`crest-medal ${iWon ? 'win' : s.isHuangZhuang ? 'draw' : 'lose'}`}>
            {iWon ? '胜' : s.isHuangZhuang ? '荒' : '负'}
          </div>
          <div className="crest-info">
            <div className="settlement-title-group">
              <span className={`settlement-badge ${s.isHuangZhuang ? 'draw' : 'win'}`}>
                {winTypeLabel}
              </span>
              <h2>
                {s.isHuangZhuang
                  ? `第 ${state.roundNumber} 局 · 荒庄连庄`
                  : `${winner?.name} 胜出`}
              </h2>
            </div>
            {myDelta !== 0 && (
              <div className={`crest-bean-delta ${myDelta > 0 ? 'pos' : 'neg'}`}>
                欢乐豆 {myDelta > 0 ? `+${myDelta * 100}` : myDelta * 100}
              </div>
            )}
          </div>
          {s.contractorSeat !== null && (
            <span className="contractor-badge">
              {state.players[s.contractorSeat].name} {s.contractorReason}
            </span>
          )}
        </div>

        {!s.isHuangZhuang && winner && s.huEval && (
          <div className="settlement-hand-box">
            <div className="pattern-chips">
              {s.huEval.patternLabels.map((lbl) => (
                <span key={lbl} className="pattern-chip">
                  {lbl}
                </span>
              ))}
              {s.isMenQingZimo5 && <span className="pattern-chip gold">门清底5</span>}
              {s.isGangShangKaiHua && <span className="pattern-chip gold">杠上开花</span>}
              {s.isHaiDiLao && <span className="pattern-chip gold">海底捞</span>}
              {s.isQiangGangHu && <span className="pattern-chip gold">抢杠胡</span>}
              {s.isSanJuHua && <span className="pattern-chip gold">三句话</span>}
            </div>

            <div className="settlement-tiles">
              {winner.liangSets.map((ls, i) => (
                <div key={`ls-${i}`} className="meld-group liang-group">
                  {ls.tiles.map((t) => (
                    <MahjongTile
                      key={t.id}
                      kind={t.kind}
                      isLaizi={state.laiziKind === t.kind}
                      size="sm"
                    />
                  ))}
                </div>
              ))}
              {winner.singleGangs.map((sg, i) => (
                <div key={`sg-${i}`} className="meld-group single-gang-group">
                  <MahjongTile
                    kind={sg.tile.kind}
                    isLaizi={state.laiziKind === sg.tile.kind}
                    size="sm"
                  />
                </div>
              ))}
              {winner.melds.map((m, i) => (
                <div key={`m-${i}`} className="meld-group">
                  {m.tiles.map((t) => (
                    <MahjongTile
                      key={t.id}
                      kind={t.kind}
                      isLaizi={state.laiziKind === t.kind}
                      size="sm"
                    />
                  ))}
                </div>
              ))}
              <div className="hand-group">
                {displayHand.map((t) => (
                  <MahjongTile
                    key={t.id}
                    kind={t.kind}
                    isLaizi={state.laiziKind === t.kind}
                    size="sm"
                  />
                ))}
                {s.winningTile && (
                  <div className="winning-tile-slot">
                    <MahjongTile
                      kind={s.winningTile.kind}
                      isLaizi={state.laiziKind === s.winningTile.kind}
                      size="sm"
                      highlighted
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="settlement-table">
          {state.players.map((p) => {
            const delta = s.scoreDeltas[p.seat] ?? 0;
            const lb = s.loserBreakdowns.find((b) => b.seat === p.seat);
            const isWin = s.winnerSeat === p.seat;
            return (
              <div
                key={p.seat}
                className={`settlement-row ${isWin ? 'is-winner' : ''} ${
                  lb?.isContractor ? 'is-contractor' : ''
                }`}
              >
                <div className="settlement-player">
                  <PlayerAvatar
                    avatarId={seatAvatars[p.seat] ?? 'abao'}
                    size="sm"
                    isDealer={p.seat === state.dealerSeat}
                    isBot={!p.isHuman}
                  />
                  <div className="settlement-player-meta">
                    <span className="player-name">{p.name}</span>
                    <div className="settlement-tags">
                      {lb?.isDianPao && <span className="tag-dianpao">点炮</span>}
                      {lb?.isContractor && <span className="tag-contractor">承包</span>}
                    </div>
                  </div>
                </div>

                <div className="settlement-formula">
                  {lb && (
                    <>
                      <span className="formula-math">
                        {lb.baseScore} × 2<sup>{lb.totalFan}</sup> = {lb.rawAmount}
                      </span>
                      {lb.fanItems.length > 0 && (
                        <div className="fan-pills">
                          {lb.fanItems.map((fi, idx) => (
                            <span key={idx} className="fan-pill">
                              {fi.label} +{fi.fan}番
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="settlement-scores">
                  <span
                    className={`delta-num ${
                      delta > 0 ? 'pos' : delta < 0 ? 'neg' : 'zero'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                  <span className="total-num">累计 {p.score}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="settlement-actions settlement-actions--3">
          <button type="button" className="btn-secondary" onClick={onBackHall}>
            返回大厅
          </button>
          {!isMultiplayer && (
            <button type="button" className="btn-secondary" onClick={onOpenSettings}>
              更换玩法
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onNextRound}>
            再来一局
          </button>
        </div>
      </div>
    </div>
  );
};
