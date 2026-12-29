import React from 'react';
import { RoomConfig } from '../engine/types';

interface RulesModalProps {
  config: RoomConfig;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ config, onClose }) => {
  const modeName =
    config.mode === 'yangxin'
      ? '阳新玩法'
      : config.mode === 'huanghuang'
      ? '晃晃玩法'
      : '无中发白';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="rules-card" onClick={(e) => e.stopPropagation()}>
        <div className="rules-header">
          <h2>聚闲 · 黄石麻将规则</h2>
          <button type="button" className="icon-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="rules-body">
          <section>
            <h3>当前房间</h3>
            <div className="rule-tags">
              <span>{config.playerCount}人局</span>
              <span>{modeName}</span>
              <span>{config.scoringTable === '1257' ? '一二五七' : '二三五十'}</span>
              <span>{config.luanJiang ? '乱将' : '258将'}</span>
              <span>{config.pengPengHuIsDaHu ? '碰碰胡大胡' : '碰碰胡小胡'}</span>
              {config.mode === 'huanghuang' && config.huanghuangFaGang && <span>发财杠</span>}
              {config.baoPeiOnTwoOpenings && <span>两口点炮承包</span>}
              {config.multiLaiziXiaoHuZimoOnly && <span>多癞小胡自摸</span>}
              {config.dianPaoOnlyLose && <span>仅点炮输分</span>}
              {config.mode !== 'no_zfb' && config.sanJuHua && <span>三句话+1番</span>}
              {config.minHuScore > 0 && <span>起胡≥{config.minHuScore}分</span>}
            </div>
          </section>

          <section>
            <h3>核心玩法</h3>
            <ul>
              <li>用牌：万饼条 108 张 + 中发白 12 张（无中发白仅 108 张），庄家 14 张，闲家 13 张。</li>
              <li>亮牌：起手有完整中发白可先亮牌（补 3 张），亮完再翻牌定癞子（翻牌+1 为癞子，移除翻牌）。</li>
              <li>胡牌：3N+2（默认平胡须 258 将）、七对、金钩钓（全求人）、将一色（全 258）。</li>
              <li>大胡：碰碰胡（勾选时）、清一色、将一色、七对；大大胡：清一色碰碰胡、清一色七对（+1番）。</li>
              <li>海底捞：剩 14 张进入海底捞模式，按序摸牌不打出，摸完荒庄连庄。</li>
              <li>承包：清一色、碰碰胡开口 3 次由让开三口者包赔；勾选承包则开口 2 次点炮亦包赔。</li>
              <li>过张：同一张点炮未胡，下次摸牌前同张不可点炮胡（不同张或自摸可胡）。</li>
            </ul>
          </section>

          <section>
            <h3>算分公式：总分 = 底分 × 2^N</h3>
            <ul>
              <li>一二五七：小胡自摸各 2 / 点炮 2·1；大胡自摸各 7 / 点炮 7·5。</li>
              <li>二三五十：小胡自摸各 3（门清各 5） / 点炮 2·1；大胡自摸各 10 / 点炮 10·5。</li>
              <li>通用番（无中发白无番）：硬胡 +1、大大胡 +1、全求人 +1、杠上开花 +1、海底捞 +1、抢杠胡 +1、三句话 +1。</li>
              <li>输赢都算：明杠/补杠 +1、暗杠（阳新 +1 / 晃晃 +2）、癞子杠（阳新 +1 / 晃晃 +2）、亮中发白（阳新 +1 / 晃晃含红中癞子 +4、含发财 +5）、晃晃红中/发财杠 +1、吃癞子 +2。</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
