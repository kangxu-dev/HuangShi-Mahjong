import React from 'react';
import { AvatarId } from '../multiplayer/protocol';

export const AVATAR_LIST: Array<{ id: AvatarId; label: string }> = [
  { id: 'abao', label: '雀圣阿宝' },
  { id: 'qinglian', label: '磁湖青莲' },
  { id: 'shaoxia', label: '西塞少侠' },
  { id: 'caishen', label: '黄石财神' },
  { id: 'taohua', label: '桃花仙子' },
  { id: 'biaoshi', label: '铜都镖师' },
];

interface PlayerAvatarProps {
  avatarId: AvatarId;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  isDealer?: boolean;
  isBot?: boolean;
}

function renderPortrait(id: AvatarId) {
  switch (id) {
    case 'caishen':
      return (
        <g>
          <rect width="64" height="64" rx="32" fill="url(#bg-caishen)" />
          <defs>
            <linearGradient id="bg-caishen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#450a0a" />
            </linearGradient>
          </defs>
          {/* Official golden hat */}
          <path d="M14 23 Q32 10 50 23 L48 29 L16 29 Z" fill="#eab308" />
          <rect x="8" y="23" width="10" height="5" rx="2.5" fill="#facc15" />
          <rect x="46" y="23" width="10" height="5" rx="2.5" fill="#facc15" />
          <circle cx="32" cy="21" r="4" fill="#dc2626" stroke="#fef08a" strokeWidth="1.5" />
          {/* Face */}
          <circle cx="32" cy="39" r="14" fill="#fde0c2" />
          {/* Eyes & cheerful smile */}
          <path d="M24 37 Q27 34 30 37" stroke="#1e293b" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M34 37 Q37 34 40 37" stroke="#1e293b" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* Beard */}
          <path d="M21 44 Q32 58 43 44 Q38 48 32 48 Q26 48 21 44 Z" fill="#1e293b" />
          <path d="M27 44 Q32 47 37 44" stroke="#b91c1c" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'qinglian':
      return (
        <g>
          <rect width="64" height="64" rx="32" fill="url(#bg-qinglian)" />
          <defs>
            <linearGradient id="bg-qinglian" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#134e4a" />
            </linearGradient>
          </defs>
          {/* Hair buns */}
          <circle cx="16" cy="23" r="8" fill="#1e293b" />
          <circle cx="48" cy="23" r="8" fill="#1e293b" />
          <circle cx="16" cy="23" r="3" fill="#5eead4" />
          <circle cx="48" cy="23" r="3" fill="#5eead4" />
          <path d="M16 32 Q32 12 48 32 L49 52 L15 52 Z" fill="#1e293b" />
          {/* Face */}
          <circle cx="32" cy="36" r="14" fill="#ffe4cc" />
          <path d="M20 29 Q32 21 44 29 Q38 25 32 27 Q26 25 20 29 Z" fill="#1e293b" />
          <circle cx="26.5" cy="36.5" r="2.3" fill="#0f172a" />
          <circle cx="37.5" cy="36.5" r="2.3" fill="#0f172a" />
          <circle cx="22.5" cy="40.5" r="2.6" fill="#fda4af" opacity="0.55" />
          <circle cx="41.5" cy="40.5" r="2.6" fill="#fda4af" opacity="0.55" />
          <path d="M29 43 Q32 46 35 43" stroke="#e11d48" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M20 53 Q32 47 44 53 L48 64 L16 64 Z" fill="#14b8a6" />
        </g>
      );
    case 'taohua':
      return (
        <g>
          <rect width="64" height="64" rx="32" fill="url(#bg-taohua)" />
          <defs>
            <linearGradient id="bg-taohua" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#be185d" />
              <stop offset="100%" stopColor="#500724" />
            </linearGradient>
          </defs>
          <path d="M14 34 Q32 10 50 34 L52 58 L12 58 Z" fill="#271a1a" />
          {/* Flower ornament */}
          <circle cx="45" cy="22" r="5" fill="#f472b6" />
          <circle cx="45" cy="22" r="2" fill="#fef08a" />
          <circle cx="32" cy="37" r="14" fill="#ffe6d4" />
          <path d="M19 30 Q32 20 45 30 Q36 25 32 28 Q26 25 19 30 Z" fill="#271a1a" />
          <circle cx="26.5" cy="37" r="2.3" fill="#1e293b" />
          <circle cx="37.5" cy="37" r="2.3" fill="#1e293b" />
          <path d="M28.5 43.5 Q32 46.5 35.5 43.5" stroke="#e11d48" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M19 54 Q32 48 45 54 L49 64 L15 64 Z" fill="#f43f5e" />
        </g>
      );
    case 'shaoxia':
      return (
        <g>
          <rect width="64" height="64" rx="32" fill="url(#bg-shaoxia)" />
          <defs>
            <linearGradient id="bg-shaoxia" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#172554" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="17" r="6" fill="#0f172a" />
          <rect x="24" y="18" width="16" height="4" rx="2" fill="#facc15" />
          <path d="M16 32 Q32 15 48 32 L46 46 L18 46 Z" fill="#0f172a" />
          <circle cx="32" cy="38" r="14" fill="#f8d5b8" />
          <path d="M22 33 L29 35" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M42 33 L35 35" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="26.5" cy="38" r="2.2" fill="#0f172a" />
          <circle cx="37.5" cy="38" r="2.2" fill="#0f172a" />
          <path d="M28 45 Q32 47 36 44" stroke="#9a3412" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M16 54 L32 49 L48 54 L52 64 L12 64 Z" fill="#2563eb" />
        </g>
      );
    case 'biaoshi':
      return (
        <g>
          <rect width="64" height="64" rx="32" fill="url(#bg-biaoshi)" />
          <defs>
            <linearGradient id="bg-biaoshi" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#451a03" />
            </linearGradient>
          </defs>
          <path d="M10 26 Q32 12 54 26 Q32 29 10 26 Z" fill="#d97706" stroke="#fde68a" strokeWidth="1.5" />
          <circle cx="32" cy="39" r="14" fill="#f2c6a0" />
          <rect x="22" y="34" width="8" height="3" rx="1.5" fill="#1e293b" />
          <rect x="34" y="34" width="8" height="3" rx="1.5" fill="#1e293b" />
          <circle cx="26" cy="39" r="2.2" fill="#0f172a" />
          <circle cx="38" cy="39" r="2.2" fill="#0f172a" />
          <path d="M27 46 L37 46" stroke="#7c2d12" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M15 55 Q32 49 49 55 L52 64 L12 64 Z" fill="#78350f" />
        </g>
      );
    case 'abao':
    default:
      return (
        <g>
          <rect width="64" height="64" rx="32" fill="url(#bg-abao)" />
          <defs>
            <linearGradient id="bg-abao" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#047857" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
          </defs>
          {/* Cute lucky panda-mahjong mascot */}
          <circle cx="17" cy="20" r="8" fill="#111827" />
          <circle cx="47" cy="20" r="8" fill="#111827" />
          <circle cx="32" cy="37" r="17" fill="#fffdf5" />
          <ellipse cx="24.5" cy="36" rx="5" ry="6" fill="#111827" transform="rotate(-14 24.5 36)" />
          <ellipse cx="39.5" cy="36" rx="5" ry="6" fill="#111827" transform="rotate(14 39.5 36)" />
          <circle cx="25.2" cy="35" r="2" fill="#ffffff" />
          <circle cx="38.8" cy="35" r="2" fill="#ffffff" />
          <ellipse cx="32" cy="42" rx="3.2" ry="2.2" fill="#111827" />
          <path d="M28 45.5 Q32 49 36 45.5" stroke="#111827" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          {/* Mini golden crown */}
          <path d="M24 21 L27 14 L32 18 L37 14 L40 21 Z" fill="#facc15" stroke="#b45309" strokeWidth="1.2" />
        </g>
      );
  }
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatarId,
  size = 'md',
  active = false,
  isDealer = false,
  isBot = false,
}) => {
  return (
    <div
      className={`p-avatar p-avatar--${size} ${active ? 'p-avatar--active' : ''}`}
    >
      <svg viewBox="0 0 64 64" className="p-avatar__svg" aria-hidden="true">
        {renderPortrait(avatarId)}
      </svg>
      {isDealer && <span className="p-avatar__dealer">庄</span>}
      {isBot && <span className="p-avatar__bot">AI</span>}
    </div>
  );
};
