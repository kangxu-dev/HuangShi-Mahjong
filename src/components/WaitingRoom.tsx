import React, { useState } from 'react';
import { ChatBubble, RoomSnapshot } from '../multiplayer/protocol';
import { PlayerAvatar } from './PlayerAvatar';

interface WaitingRoomProps {
  room: RoomSnapshot;
  mySeat: number;
  chatBubbles: ChatBubble[];
  onCopyInvite: () => void;
  onOpenFriendTab: () => void;
  onToggleBotSeat: (seat: number) => void;
  onToggleReady: () => void;
  onToggleAutoStart: (enabled: boolean) => void;
  onStartMatch: () => void;
  onEditRules: () => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
  forceLandscape?: boolean;
  onToggleLandscape?: () => void;
}

const WAIT_CHATS = ['快来组队！', '还差人，先补人机开吧', '准备好了！', '今天必胡清一色'];

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  room,
  mySeat,
  chatBubbles,
  onCopyInvite,
  onOpenFriendTab,
  onToggleBotSeat,
  onToggleReady,
  onToggleAutoStart,
  onStartMatch,
  onEditRules,
  onSendChat,
  onLeave,
  forceLandscape = false,
  onToggleLandscape,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = mySeat === room.hostSeat;
  const myInfo = room.seats[mySeat];

  const filledCount = room.seats.filter((s) => Boolean(s.playerId)).length;
  const emptyCount = room.config.playerCount - filledCount;

  const modeName =
    room.config.mode === 'yangxin'
      ? '阳新玩法'
      : room.config.mode === 'huanghuang'
      ? '晃晃玩法'
      : '无中发白';

  const handleCopy = () => {
    onCopyInvite();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`waiting-viewport ${forceLandscape ? 'force-landscape' : ''}`}>
      <header className="top-bar">
        <div className="top-bar__left">
          <button type="button" className="top-btn" onClick={onLeave}>
            ← 返回大厅
          </button>
          <span className="top-title">好友牌室</span>
          <span className="top-pill">{room.config.playerCount}人局</span>
          <span className="top-pill">{modeName}</span>
          <span className="top-pill">
            {room.config.scoringTable === '1257' ? '一二五七' : '二三五十'}
          </span>
        </div>
        <div className="top-bar__right">
          {onToggleLandscape && (
            <button
              type="button"
              className="top-btn"
              onClick={onToggleLandscape}
            >
              {forceLandscape ? '⇄ 切竖屏' : '⇄ 切横屏'}
            </button>
          )}
          {isHost && (
            <button type="button" className="top-btn" onClick={onEditRules}>
              修改规则
            </button>
          )}
        </div>
      </header>

      <main className="waiting-stage">
        {/* Room Code & Invite Plaque */}
        <div className="room-code-banner">
          <div className="room-code-box">
            <span className="room-code-label">房号</span>
            <strong className="room-code-digits">{room.roomCode}</strong>
          </div>
          <div className="room-invite-actions">
            <button type="button" className="invite-btn primary" onClick={handleCopy}>
              {copied ? '已复制邀请链接' : '复制邀请链接'}
            </button>
            <button type="button" className="invite-btn" onClick={onOpenFriendTab}>
              新窗口模拟好友入座
            </button>
          </div>
        </div>

        {/* Waiting Seats Ring */}
        <div
          className={`waiting-seats-grid waiting-seats-grid--${room.config.playerCount}`}
        >
          {room.seats.map((seatInfo) => {
            const occupied = Boolean(seatInfo.playerId);
            const bubble = [...chatBubbles]
              .reverse()
              .find((b) => b.seat === seatInfo.seat);

            return (
              <div
                key={seatInfo.seat}
                className={`wait-seat-card ${
                  occupied ? 'occupied' : 'empty'
                } ${seatInfo.seat === mySeat ? 'is-me' : ''}`}
              >
                {bubble && (
                  <div className="wait-chat-bubble">{bubble.text}</div>
                )}

                {occupied ? (
                  <>
                    <PlayerAvatar
                      avatarId={seatInfo.avatarId}
                      size="lg"
                      active={seatInfo.isReady}
                      isDealer={seatInfo.seat === room.hostSeat}
                      isBot={seatInfo.isBot}
                    />
                    <div className="wait-seat-name">
                      {seatInfo.name}
                      {seatInfo.seat === mySeat && <span className="me-dot">我</span>}
                    </div>
                    <div className="wait-seat-status">
                      {seatInfo.seat === room.hostSeat
                        ? '房主'
                        : seatInfo.isBot
                        ? '人机就绪'
                        : seatInfo.isReady
                        ? '已准备'
                        : '未准备'}
                    </div>
                    {isHost && seatInfo.isBot && (
                      <button
                        type="button"
                        className="seat-mini-btn danger"
                        onClick={() => onToggleBotSeat(seatInfo.seat)}
                      >
                        移除人机
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="empty-seat-circle">+</div>
                    <div className="wait-seat-empty-actions">
                      <button
                        type="button"
                        className="seat-mini-btn"
                        onClick={handleCopy}
                      >
                        邀请好友
                      </button>
                      {isHost && (
                        <button
                          type="button"
                          className="seat-mini-btn gold"
                          onClick={() => onToggleBotSeat(seatInfo.seat)}
                        >
                          + 添人机
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick chat strip */}
        <div className="wait-chat-strip">
          {WAIT_CHATS.map((phrase) => (
            <button
              key={phrase}
              type="button"
              className="wait-chat-pill"
              onClick={() => onSendChat(phrase)}
            >
              {phrase}
            </button>
          ))}
        </div>

        {/* Bottom Start Controls */}
        <div className="waiting-footer">
          {isHost ? (
            <>
              <button
                type="button"
                className={`auto-timer-btn ${
                  room.autoStartSeconds !== null ? 'running' : ''
                }`}
                onClick={() =>
                  onToggleAutoStart(room.autoStartSeconds === null)
                }
              >
                {room.autoStartSeconds !== null
                  ? `${room.autoStartSeconds}s 后自动补人机开局（取消）`
                  : '开启 15s 自动补人机开局'}
              </button>
              <button
                type="button"
                className="start-btn start-btn--wide"
                onClick={onStartMatch}
              >
                {emptyCount > 0
                  ? `立即开局（自动补 ${emptyCount} 名人机）`
                  : '全员就绪 · 立即开局'}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="start-btn start-btn--wide"
              onClick={onToggleReady}
            >
              {myInfo?.isReady ? '取消准备' : '准备就绪'}
            </button>
          )}
        </div>
      </main>
    </div>
  );
};
