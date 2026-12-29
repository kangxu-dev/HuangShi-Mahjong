import React from 'react';
import { getTileRank, getTileShortName, getTileSuit } from '../engine/tiles';
import { TileKind } from '../engine/types';

interface MahjongTileProps {
  kind?: TileKind;
  faceDown?: boolean;
  isLaizi?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'stand' | 'river' | 'meld';
  orientation?: 'up' | 'left' | 'right';
  selected?: boolean;
  highlighted?: boolean;
  matched?: boolean;
  lastMarker?: boolean;
  disabled?: boolean;
  justDrawn?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onSwipeUp?: () => void;
  swipeAxis?: 'up' | 'left';
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

const WAN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

const DOT_RED = '#c62828';
const DOT_BLUE = '#1565c0';
const DOT_GREEN = '#1b7a43';

function DotCircle({
  cx,
  cy,
  r,
  color,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
}) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <circle cx={cx} cy={cy} r={r * 0.56} fill="none" stroke="#fff8e7" strokeWidth={r * 0.22} />
      <circle cx={cx} cy={cy} r={r * 0.2} fill="#fff8e7" />
    </g>
  );
}

function renderTong(rank: number) {
  switch (rank) {
    case 1:
      return (
        <g>
          <circle cx={30} cy={41} r={20} fill={DOT_GREEN} />
          <circle cx={30} cy={41} r={16} fill="#fff8e7" />
          <circle cx={30} cy={41} r={12.5} fill={DOT_RED} />
          <circle cx={30} cy={41} r={6.5} fill="#fff8e7" />
          <circle cx={30} cy={41} r={3.5} fill={DOT_RED} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={30 + Math.cos(rad) * 14.5}
                cy={41 + Math.sin(rad) * 14.5}
                r={2.2}
                fill={DOT_BLUE}
              />
            );
          })}
        </g>
      );
    case 2:
      return (
        <g>
          <DotCircle cx={30} cy={24} r={11.5} color={DOT_GREEN} />
          <DotCircle cx={30} cy={58} r={11.5} color={DOT_BLUE} />
        </g>
      );
    case 3:
      return (
        <g>
          <DotCircle cx={18} cy={20} r={9.5} color={DOT_BLUE} />
          <DotCircle cx={30} cy={41} r={9.5} color={DOT_RED} />
          <DotCircle cx={42} cy={62} r={9.5} color={DOT_GREEN} />
        </g>
      );
    case 4:
      return (
        <g>
          <DotCircle cx={19} cy={25} r={9.5} color={DOT_BLUE} />
          <DotCircle cx={41} cy={25} r={9.5} color={DOT_GREEN} />
          <DotCircle cx={19} cy={57} r={9.5} color={DOT_GREEN} />
          <DotCircle cx={41} cy={57} r={9.5} color={DOT_BLUE} />
        </g>
      );
    case 5:
      return (
        <g>
          <DotCircle cx={17} cy={21} r={8.5} color={DOT_BLUE} />
          <DotCircle cx={43} cy={21} r={8.5} color={DOT_GREEN} />
          <DotCircle cx={30} cy={41} r={8.5} color={DOT_RED} />
          <DotCircle cx={17} cy={61} r={8.5} color={DOT_GREEN} />
          <DotCircle cx={43} cy={61} r={8.5} color={DOT_BLUE} />
        </g>
      );
    case 6:
      return (
        <g>
          <DotCircle cx={19} cy={19} r={8.2} color={DOT_GREEN} />
          <DotCircle cx={41} cy={19} r={8.2} color={DOT_GREEN} />
          <DotCircle cx={19} cy={44} r={8.2} color={DOT_RED} />
          <DotCircle cx={41} cy={44} r={8.2} color={DOT_RED} />
          <DotCircle cx={19} cy={63} r={8.2} color={DOT_RED} />
          <DotCircle cx={41} cy={63} r={8.2} color={DOT_RED} />
        </g>
      );
    case 7:
      return (
        <g>
          <DotCircle cx={15} cy={16} r={7.2} color={DOT_GREEN} />
          <DotCircle cx={30} cy={23} r={7.2} color={DOT_GREEN} />
          <DotCircle cx={45} cy={30} r={7.2} color={DOT_GREEN} />
          <DotCircle cx={19} cy={48} r={7.8} color={DOT_RED} />
          <DotCircle cx={41} cy={48} r={7.8} color={DOT_RED} />
          <DotCircle cx={19} cy={66} r={7.8} color={DOT_RED} />
          <DotCircle cx={41} cy={66} r={7.8} color={DOT_RED} />
        </g>
      );
    case 8:
      return (
        <g>
          {[16, 33, 50, 67].map((y) => (
            <React.Fragment key={y}>
              <DotCircle cx={19} cy={y} r={7.2} color={DOT_BLUE} />
              <DotCircle cx={41} cy={y} r={7.2} color={DOT_BLUE} />
            </React.Fragment>
          ))}
        </g>
      );
    case 9:
    default:
      return (
        <g>
          {[17, 41, 65].map((y, rowIdx) =>
            [14, 30, 46].map((x) => (
              <DotCircle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={7.2}
                color={rowIdx === 0 ? DOT_BLUE : rowIdx === 1 ? DOT_RED : DOT_GREEN}
              />
            ))
          )}
        </g>
      );
  }
}

function BambooStick({
  x,
  y,
  h = 20,
  color = DOT_GREEN,
  rotate = 0,
}: {
  x: number;
  y: number;
  h?: number;
  color?: string;
  rotate?: number;
}) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotate})`}>
      <rect x={-3.4} y={-h / 2} width={6.8} height={h} rx={3.2} fill={color} />
      <rect x={-1.1} y={-h / 2 + 2.5} width={2.2} height={h - 5} rx={1} fill="#e8f5e9" opacity={0.45} />
      <line x1={-3.4} y1={0} x2={3.4} y2={0} stroke="#fff8e7" strokeWidth={1.6} />
    </g>
  );
}

function renderTiao(rank: number) {
  switch (rank) {
    case 1:
      // Classic stylized sparrow / peacock medallion for 一条
      return (
        <g>
          <ellipse cx={30} cy={46} rx={13} ry={16} fill={DOT_GREEN} />
          <ellipse cx={30} cy={47} rx={8} ry={10} fill="#e8f5e9" />
          <circle cx={30} cy={23} r={7.5} fill={DOT_GREEN} />
          <polygon points="36,21 44,23 36,26" fill={DOT_RED} />
          <circle cx={32} cy={21.5} r={1.8} fill="#fff" />
          <path d="M21 56 Q30 72 39 56" fill={DOT_RED} />
          <circle cx={30} cy={47} r={4.5} fill={DOT_RED} />
        </g>
      );
    case 2:
      return (
        <g>
          <BambooStick x={30} y={25} h={24} color={DOT_BLUE} />
          <BambooStick x={30} y={57} h={24} color={DOT_GREEN} />
        </g>
      );
    case 3:
      return (
        <g>
          <BambooStick x={30} y={24} h={23} color={DOT_BLUE} />
          <BambooStick x={19} y={56} h={23} color={DOT_GREEN} />
          <BambooStick x={41} y={56} h={23} color={DOT_GREEN} />
        </g>
      );
    case 4:
      return (
        <g>
          <BambooStick x={19} y={25} h={23} color={DOT_BLUE} />
          <BambooStick x={41} y={25} h={23} color={DOT_GREEN} />
          <BambooStick x={19} y={57} h={23} color={DOT_GREEN} />
          <BambooStick x={41} y={57} h={23} color={DOT_BLUE} />
        </g>
      );
    case 5:
      return (
        <g>
          <BambooStick x={16} y={24} h={22} color={DOT_GREEN} />
          <BambooStick x={44} y={24} h={22} color={DOT_BLUE} />
          <BambooStick x={30} y={41} h={22} color={DOT_RED} />
          <BambooStick x={16} y={58} h={22} color={DOT_BLUE} />
          <BambooStick x={44} y={58} h={22} color={DOT_GREEN} />
        </g>
      );
    case 6:
      return (
        <g>
          {[16, 30, 44].map((x) => (
            <BambooStick key={`t-${x}`} x={x} y={24} h={22} color={DOT_GREEN} />
          ))}
          {[16, 30, 44].map((x) => (
            <BambooStick key={`b-${x}`} x={x} y={57} h={22} color={DOT_BLUE} />
          ))}
        </g>
      );
    case 7:
      return (
        <g>
          <BambooStick x={30} y={17} h={17} color={DOT_RED} />
          {[16, 30, 44].map((x) => (
            <BambooStick key={`m-${x}`} x={x} y={40} h={18} color={DOT_BLUE} />
          ))}
          {[16, 30, 44].map((x) => (
            <BambooStick key={`b-${x}`} x={x} y={63} h={18} color={DOT_GREEN} />
          ))}
        </g>
      );
    case 8:
      return (
        <g>
          <BambooStick x={15} y={24} h={21} color={DOT_GREEN} />
          <BambooStick x={26} y={24} h={19} color={DOT_GREEN} rotate={24} />
          <BambooStick x={34} y={24} h={19} color={DOT_GREEN} rotate={-24} />
          <BambooStick x={45} y={24} h={21} color={DOT_GREEN} />
          <BambooStick x={15} y={58} h={21} color={DOT_BLUE} />
          <BambooStick x={26} y={58} h={19} color={DOT_BLUE} rotate={-24} />
          <BambooStick x={34} y={58} h={19} color={DOT_BLUE} rotate={24} />
          <BambooStick x={45} y={58} h={21} color={DOT_BLUE} />
        </g>
      );
    case 9:
    default:
      return (
        <g>
          {[18, 41, 64].map((y) => (
            <React.Fragment key={y}>
              <BambooStick x={16} y={y} h={18} color={DOT_BLUE} />
              <BambooStick x={30} y={y} h={18} color={DOT_RED} />
              <BambooStick x={44} y={y} h={18} color={DOT_GREEN} />
            </React.Fragment>
          ))}
        </g>
      );
  }
}

function renderTileFace(kind: TileKind) {
  const suit = getTileSuit(kind);
  const rank = getTileRank(kind);

  if (suit === 'wan') {
    return (
      <g>
        <text
          x={30}
          y={34}
          textAnchor="middle"
          fontSize="26"
          fontWeight="800"
          fill="#1b263b"
          fontFamily="'Noto Serif SC', 'STKaiti', 'KaiTi', serif"
        >
          {WAN_NUMS[rank - 1]}
        </text>
        <text
          x={30}
          y={67}
          textAnchor="middle"
          fontSize="27"
          fontWeight="900"
          fill={DOT_RED}
          fontFamily="'Noto Serif SC', 'STKaiti', 'KaiTi', serif"
        >
          萬
        </text>
      </g>
    );
  }

  if (suit === 'tong') return renderTong(rank);
  if (suit === 'tiao') return renderTiao(rank);

  // 字牌: 中 / 发 / 白
  if (rank === 1) {
    return (
      <text
        x={30}
        y={56}
        textAnchor="middle"
        fontSize="44"
        fontWeight="900"
        fill={DOT_RED}
        fontFamily="'Noto Serif SC', 'STKaiti', 'KaiTi', serif"
      >
        中
      </text>
    );
  }
  if (rank === 2) {
    return (
      <text
        x={30}
        y={56}
        textAnchor="middle"
        fontSize="42"
        fontWeight="900"
        fill={DOT_GREEN}
        fontFamily="'Noto Serif SC', 'STKaiti', 'KaiTi', serif"
      >
        發
      </text>
    );
  }
  // 白板
  return (
    <g>
      <rect
        x={12}
        y={14}
        width={36}
        height={54}
        rx={4}
        fill="none"
        stroke={DOT_BLUE}
        strokeWidth={3.2}
      />
      <rect
        x={17}
        y={19}
        width={26}
        height={44}
        rx={2}
        fill="none"
        stroke={DOT_BLUE}
        strokeWidth={1.3}
        strokeDasharray="3 2"
      />
    </g>
  );
}

export const MahjongTile: React.FC<MahjongTileProps> = ({
  kind,
  faceDown = false,
  isLaizi = false,
  size = 'md',
  variant = 'stand',
  orientation = 'up',
  selected = false,
  highlighted = false,
  matched = false,
  lastMarker = false,
  disabled = false,
  justDrawn = false,
  onClick,
  onDoubleClick,
  onSwipeUp,
  swipeAxis = 'up',
  onMouseEnter,
  onMouseLeave,
}) => {
  const touchStartPos = React.useRef<{ x: number; y: number } | null>(null);
  const interactive = Boolean(onClick && !disabled);
  const isSideways = orientation === 'left' || orientation === 'right';
  const classes = [
    'mj-tile',
    `mj-tile--${size}`,
    `mj-tile--${variant}`,
    isSideways ? `mj-tile--orient-${orientation}` : '',
    faceDown ? 'mj-tile--back' : 'mj-tile--face',
    isLaizi && !faceDown ? 'mj-tile--laizi' : '',
    selected ? 'mj-tile--selected' : '',
    highlighted ? 'mj-tile--highlighted' : '',
    matched && !faceDown ? 'mj-tile--matched' : '',
    justDrawn ? 'mj-tile--drawn' : '',
    interactive ? 'mj-tile--interactive' : '',
    disabled ? 'mj-tile--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!interactive || !onSwipeUp) return;
    const t = e.touches[0];
    if (t) touchStartPos.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!interactive || !onSwipeUp || !touchStartPos.current) return;
    const t = e.changedTouches[0];
    const start = touchStartPos.current;
    touchStartPos.current = null;
    if (!t) return;
    const delta =
      swipeAxis === 'left' ? start.x - t.clientX : start.y - t.clientY;
    if (delta > 28) {
      e.preventDefault();
      onSwipeUp();
    }
  };

  return (
    <button
      type="button"
      className={classes}
      onClick={interactive ? onClick : undefined}
      onDoubleClick={interactive ? onDoubleClick : undefined}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      aria-label={faceDown || kind === undefined ? '牌背' : getTileShortName(kind)}
      tabIndex={interactive ? 0 : -1}
    >
      {faceDown || kind === undefined ? (
        <span className="mj-tile__back-inner" />
      ) : (
        <>
          <span
            className={
              isSideways
                ? `mj-tile__face-rot mj-tile__face-rot--${orientation}`
                : 'mj-tile__face-box'
            }
          >
            <svg viewBox="0 0 60 82" className="mj-tile__svg" aria-hidden="true">
              {renderTileFace(kind)}
            </svg>
          </span>
          {isLaizi && <span className="mj-tile__laizi-badge">癞</span>}
          {lastMarker && <span className="mj-tile__last-pointer" aria-hidden="true" />}
        </>
      )}
    </button>
  );
};
