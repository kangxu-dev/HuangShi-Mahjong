import React, { useState } from 'react';
import { GameMode, RoomConfig, ScoringTable } from '../engine/types';

interface LobbyModalProps {
  initialConfig: RoomConfig;
  isOverlay?: boolean;
  onStart: (config: RoomConfig) => void;
  onClose?: () => void;
}

const PRESETS: Array<{ label: string; patch: Partial<RoomConfig> }> = [
  {
    label: '阳新经典',
    patch: {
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
    },
  },
  {
    label: '黄石晃晃',
    patch: {
      playerCount: 4,
      mode: 'huanghuang',
      scoringTable: '2350',
      huanghuangFaGang: true,
      pengPengHuIsDaHu: true,
      baoPeiOnTwoOpenings: true,
      multiLaiziXiaoHuZimoOnly: true,
      dianPaoOnlyLose: false,
      luanJiang: false,
      sanJuHua: true,
      minHuScore: 4,
    },
  },
  {
    label: '无中发白',
    patch: {
      playerCount: 4,
      mode: 'no_zfb',
      scoringTable: '1257',
      huanghuangFaGang: false,
      pengPengHuIsDaHu: true,
      baoPeiOnTwoOpenings: true,
      multiLaiziXiaoHuZimoOnly: false,
      dianPaoOnlyLose: false,
      luanJiang: false,
      sanJuHua: false,
      minHuScore: 0,
    },
  },
  {
    label: '二人快局',
    patch: {
      playerCount: 2,
      mode: 'huanghuang',
      scoringTable: '2350',
      huanghuangFaGang: true,
      pengPengHuIsDaHu: true,
      baoPeiOnTwoOpenings: false,
      multiLaiziXiaoHuZimoOnly: true,
      dianPaoOnlyLose: false,
      luanJiang: false,
      sanJuHua: true,
      minHuScore: 4,
    },
  },
];

export const LobbyModal: React.FC<LobbyModalProps> = ({
  initialConfig,
  isOverlay = false,
  onStart,
  onClose,
}) => {
  const [cfg, setCfg] = useState<RoomConfig>(initialConfig);

  const update = <K extends keyof RoomConfig>(key: K, value: RoomConfig[K]) => {
    setCfg((prev) => ({ ...prev, [key]: value }));
  };

  const toggle = (
    key:
      | 'huanghuangFaGang'
      | 'pengPengHuIsDaHu'
      | 'baoPeiOnTwoOpenings'
      | 'multiLaiziXiaoHuZimoOnly'
      | 'dianPaoOnlyLose'
      | 'luanJiang'
      | 'sanJuHua'
  ) => {
    setCfg((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className={isOverlay ? 'modal-backdrop' : 'lobby-screen'}>
      <div className="lobby-card">
        <div className="lobby-header">
          <div className="lobby-brand">
            <span className="lobby-emblem">將</span>
            <div>
              <h1 className="lobby-title">聚闲 · 黄石麻将</h1>
            </div>
          </div>
          {isOverlay && onClose && (
            <button type="button" className="icon-close" onClick={onClose}>
              ×
            </button>
          )}
        </div>

        <div className="preset-row">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="preset-pill"
              onClick={() => setCfg((prev) => ({ ...prev, ...p.patch }))}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="config-grid">
          <div className="config-row">
            <span className="config-label">人数</span>
            <div className="seg-group">
              {([4, 3, 2] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${cfg.playerCount === n ? 'active' : ''}`}
                  onClick={() => update('playerCount', n)}
                >
                  {n}人
                </button>
              ))}
            </div>
          </div>

          <div className="config-row">
            <span className="config-label">玩法</span>
            <div className="seg-group">
              {(
                [
                  { v: 'yangxin', l: '阳新玩法' },
                  { v: 'huanghuang', l: '晃晃玩法' },
                  { v: 'no_zfb', l: '无中发白' },
                ] as Array<{ v: GameMode; l: string }>
              ).map((m) => (
                <button
                  key={m.v}
                  type="button"
                  className={`seg-btn ${cfg.mode === m.v ? 'active' : ''}`}
                  onClick={() => update('mode', m.v)}
                >
                  {m.l}
                </button>
              ))}
            </div>
          </div>

          <div className="config-row">
            <span className="config-label">底分</span>
            <div className="seg-group">
              {(
                [
                  { v: '1257', l: '一二五七' },
                  { v: '2350', l: '二三五十' },
                ] as Array<{ v: ScoringTable; l: string }>
              ).map((s) => (
                <button
                  key={s.v}
                  type="button"
                  className={`seg-btn ${cfg.scoringTable === s.v ? 'active' : ''}`}
                  onClick={() => update('scoringTable', s.v)}
                >
                  {s.l}
                </button>
              ))}
            </div>
          </div>

          <div className="config-row">
            <span className="config-label">起胡分</span>
            <div className="seg-group">
              {[0, 4, 8, 16].map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`seg-btn ${cfg.minHuScore === v ? 'active' : ''}`}
                  onClick={() => update('minHuScore', v)}
                >
                  {v === 0 ? '不限' : `≥${v}分`}
                </button>
              ))}
            </div>
          </div>

          <div className="config-row config-row--toggles">
            <span className="config-label">规则</span>
            <div className="toggle-grid">
              {cfg.mode === 'huanghuang' && (
                <button
                  type="button"
                  className={`toggle-chip ${cfg.huanghuangFaGang ? 'checked' : ''}`}
                  onClick={() => toggle('huanghuangFaGang')}
                >
                  发财杠
                </button>
              )}
              <button
                type="button"
                className={`toggle-chip ${cfg.pengPengHuIsDaHu ? 'checked' : ''}`}
                onClick={() => toggle('pengPengHuIsDaHu')}
              >
                碰碰胡大胡
              </button>
              <button
                type="button"
                className={`toggle-chip ${cfg.baoPeiOnTwoOpenings ? 'checked' : ''}`}
                onClick={() => toggle('baoPeiOnTwoOpenings')}
              >
                两口点炮承包
              </button>
              <button
                type="button"
                className={`toggle-chip ${cfg.multiLaiziXiaoHuZimoOnly ? 'checked' : ''}`}
                onClick={() => toggle('multiLaiziXiaoHuZimoOnly')}
              >
                多癞小胡自摸
              </button>
              <button
                type="button"
                className={`toggle-chip ${cfg.dianPaoOnlyLose ? 'checked' : ''}`}
                onClick={() => toggle('dianPaoOnlyLose')}
              >
                仅点炮输分
              </button>
              <button
                type="button"
                className={`toggle-chip ${cfg.luanJiang ? 'checked' : ''}`}
                onClick={() => toggle('luanJiang')}
              >
                乱将
              </button>
              {cfg.mode !== 'no_zfb' && (
                <button
                  type="button"
                  className={`toggle-chip ${cfg.sanJuHua ? 'checked' : ''}`}
                  onClick={() => toggle('sanJuHua')}
                >
                  三句话
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="start-btn"
          onClick={() => onStart(cfg)}
        >
          {isOverlay ? '应用并重新开局' : '开始对局'}
        </button>
      </div>
    </div>
  );
};
