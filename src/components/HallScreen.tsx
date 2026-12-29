import React, { useState } from 'react';
import { DEFAULT_ROOM_CONFIG, RoomConfig } from '../engine/types';
import { AvatarId } from '../multiplayer/protocol';
import { AVATAR_LIST, PlayerAvatar } from './PlayerAvatar';

interface HallScreenProps {
  nickname: string;
  avatarId: AvatarId;
  beans: number;
  initialRoomCode?: string;
  errorMsg: string | null;
  onUpdateProfile: (name: string, avatar: AvatarId) => void;
  onQuickPlay: (config: RoomConfig) => void;
  onOpenCreateRoom: () => void;
  onJoinRoom: (roomCode: string) => void;
  onOpenRules: () => void;
  forceLandscape?: boolean;
  onToggleLandscape?: () => void;
}

const QUICK_MODES: Array<{
  title: string;
  badge: string;
  accent: string;
  config: RoomConfig;
}> = [
  {
    title: '阳新经典',
    badge: '4人 · 一二五七 · ≥4分起胡',
    accent: 'emerald',
    config: {
      ...DEFAULT_ROOM_CONFIG,
      playerCount: 4,
      mode: 'yangxin',
      scoringTable: '1257',
      minHuScore: 4,
    },
  },
  {
    title: '黄石晃晃',
    badge: '4人 · 二三五十 · ≥4分起胡',
    accent: 'crimson',
    config: {
      ...DEFAULT_ROOM_CONFIG,
      playerCount: 4,
      mode: 'huanghuang',
      scoringTable: '2350',
      huanghuangFaGang: true,
      minHuScore: 4,
    },
  },
  {
    title: '无中发白',
    badge: '4人 · 纯素牌局',
    accent: 'sapphire',
    config: {
      ...DEFAULT_ROOM_CONFIG,
      playerCount: 4,
      mode: 'no_zfb',
      scoringTable: '1257',
      multiLaiziXiaoHuZimoOnly: false,
      sanJuHua: false,
      minHuScore: 0,
    },
  },
  {
    title: '二人快局',
    badge: '2人 · 极速晃晃 · ≥4分起胡',
    accent: 'amber',
    config: {
      ...DEFAULT_ROOM_CONFIG,
      playerCount: 2,
      mode: 'huanghuang',
      scoringTable: '2350',
      huanghuangFaGang: true,
      baoPeiOnTwoOpenings: false,
      minHuScore: 4,
    },
  },
];

export const HallScreen: React.FC<HallScreenProps> = ({
  nickname,
  avatarId,
  beans,
  initialRoomCode = '',
  errorMsg,
  onUpdateProfile,
  onQuickPlay,
  onOpenCreateRoom,
  onJoinRoom,
  onOpenRules,
  forceLandscape = false,
  onToggleLandscape,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [showJoinModal, setShowJoinModal] = useState(Boolean(initialRoomCode));
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(nickname);
  const [draftAvatar, setDraftAvatar] = useState<AvatarId>(avatarId);

  const handleSaveProfile = () => {
    onUpdateProfile(draftName.trim() || '雀圣玩家', draftAvatar);
    setEditingProfile(false);
  };

  return (
    <div className={`hall-viewport ${forceLandscape ? 'force-landscape' : ''}`}>
      {/* Ambient silk lanterns & floating golden dust */}
      <div className="hall-ambient" aria-hidden="true">
        <span className="hall-orb hall-orb--1" />
        <span className="hall-orb hall-orb--2" />
        <span className="hall-orb hall-orb--3" />
      </div>

      {/* Top Tencent-style Header Bar */}
      <header className="hall-topbar">
        <button
          type="button"
          className="profile-pill"
          onClick={() => {
            setDraftName(nickname);
            setDraftAvatar(avatarId);
            setEditingProfile(true);
          }}
        >
          <PlayerAvatar avatarId={avatarId} size="sm" />
          <div className="profile-pill__info">
            <span className="profile-pill__name">{nickname}</span>
            <span className="profile-pill__beans">
              <i className="bean-icon">豆</i> {beans.toLocaleString()}
            </span>
          </div>
        </button>

        <div className="hall-logo">
          <span className="hall-logo__seal">將</span>
          <span className="hall-logo__title">聚闲 · 黄石麻将</span>
        </div>

        <div className="hall-topbar__actions">
          {onToggleLandscape && (
            <button
              type="button"
              className="hall-pill-btn"
              onClick={onToggleLandscape}
            >
              {forceLandscape ? '⇄ 切竖屏' : '⇄ 切横屏'}
            </button>
          )}
          <button type="button" className="hall-pill-btn" onClick={onOpenRules}>
            规则
          </button>
        </div>
      </header>

      {/* Main Hall Stage */}
      <main className="hall-stage">
        {errorMsg && <div className="hall-error-toast">{errorMsg}</div>}

        <div className="hall-grid">
          {/* Left Hero: Quick Match (4 classic Huangshi modes) */}
          <section className="hall-panel hall-panel--quick">
            <div className="hall-panel__head">
              <span className="hall-panel__tag">单机 · 瞬开</span>
              <h2>欢乐牌场</h2>
            </div>

            <div className="quick-cards">
              {QUICK_MODES.map((m) => (
                <button
                  key={m.title}
                  type="button"
                  className={`quick-card quick-card--${m.accent}`}
                  onClick={() => onQuickPlay(m.config)}
                >
                  <div className="quick-card__shine" />
                  <span className="quick-card__title">{m.title}</span>
                  <span className="quick-card__badge">{m.badge}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Right Hero: Friend Room Team-Up */}
          <section className="hall-panel hall-panel--friends">
            <div className="hall-panel__head">
              <span className="hall-panel__tag gold">好友组队 · 空位自动补AI</span>
              <h2>亲友牌室</h2>
            </div>

            <div className="friend-cards">
              <button
                type="button"
                className="friend-card friend-card--create"
                onClick={onOpenCreateRoom}
              >
                <span className="friend-card__emblem">创</span>
                <div className="friend-card__text">
                  <strong>创建好友房</strong>
                  <span>自定义规则 · 邀请组队</span>
                </div>
              </button>

              <button
                type="button"
                className="friend-card friend-card--join"
                onClick={() => setShowJoinModal(true)}
              >
                <span className="friend-card__emblem">入</span>
                <div className="friend-card__text">
                  <strong>加入房间</strong>
                  <span>输入 6 位房号入座</span>
                </div>
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Join Room 6-digit Code Modal */}
      {showJoinModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowJoinModal(false)}
        >
          <div
            className="join-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lobby-header">
              <h2 className="join-title">加入好友房间</h2>
              <button
                type="button"
                className="icon-close"
                onClick={() => setShowJoinModal(false)}
              >
                ×
              </button>
            </div>

            <div className="code-slots">
              {Array.from({ length: 6 }, (_, i) => (
                <span
                  key={i}
                  className={`code-slot ${joinCode[i] ? 'filled' : ''}`}
                >
                  {joinCode[i] ?? ''}
                </span>
              ))}
            </div>

            <div className="keypad-grid">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '清空', '0', '⌫'].map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    className={`keypad-btn ${
                      key === '清空' || key === '⌫' ? 'keypad-btn--fn' : ''
                    }`}
                    onClick={() => {
                      if (key === '清空') setJoinCode('');
                      else if (key === '⌫') setJoinCode((c) => c.slice(0, -1));
                      else if (joinCode.length < 6) {
                        const next = joinCode + key;
                        setJoinCode(next);
                        if (next.length === 6) onJoinRoom(next);
                      }
                    }}
                  >
                    {key}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              className="start-btn"
              disabled={joinCode.length !== 6}
              onClick={() => onJoinRoom(joinCode)}
            >
              进入房间
            </button>
          </div>
        </div>
      )}

      {/* Profile Editor Modal */}
      {editingProfile && (
        <div
          className="modal-backdrop"
          onClick={() => setEditingProfile(false)}
        >
          <div
            className="profile-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lobby-header">
              <h2 className="join-title">雀友形象</h2>
              <button
                type="button"
                className="icon-close"
                onClick={() => setEditingProfile(false)}
              >
                ×
              </button>
            </div>

            <input
              type="text"
              className="name-input"
              maxLength={10}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="输入昵称"
            />

            <div className="avatar-picker-grid">
              {AVATAR_LIST.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  className={`avatar-pick-btn ${
                    draftAvatar === av.id ? 'selected' : ''
                  }`}
                  onClick={() => setDraftAvatar(av.id)}
                >
                  <PlayerAvatar avatarId={av.id} size="md" />
                  <span>{av.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="start-btn"
              onClick={handleSaveProfile}
            >
              保存形象
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
