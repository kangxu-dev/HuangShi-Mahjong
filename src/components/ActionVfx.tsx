import React from 'react';

interface ActionVfxProps {
  text: string;
  id: number;
}

function getVfxTheme(text: string): 'hu' | 'gang' | 'peng' | 'chi' | 'liang' | 'draw' {
  if (
    text.includes('胡') ||
    text.includes('自摸') ||
    text.includes('开花') ||
    text.includes('海底')
  ) {
    return 'hu';
  }
  if (text.includes('杠')) return 'gang';
  if (text.includes('亮')) return 'liang';
  if (text.includes('碰')) return 'peng';
  if (text.includes('吃')) return 'chi';
  return 'draw';
}

export const ActionVfx: React.FC<ActionVfxProps> = ({ text, id }) => {
  const theme = getVfxTheme(text);
  const isCelebration = theme === 'hu' || theme === 'gang' || theme === 'liang';

  return (
    <div key={id} className={`vfx-stage vfx-stage--${theme}`}>
      <div className="vfx-ring" />
      <div className="vfx-rays" />
      <div className="vfx-text">{text}</div>
      {isCelebration && (
        <div className="vfx-sparks" aria-hidden="true">
          {Array.from({ length: 12 }, (_, idx) => (
            <span
              key={idx}
              className="vfx-spark"
              style={{
                ['--angle' as string]: `${idx * 30}deg`,
                ['--delay' as string]: `${(idx % 4) * 0.04}s`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
