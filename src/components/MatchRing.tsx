import React, { useState, useEffect } from 'react';

interface MatchRingProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  theme?: 'light' | 'dark';
}

export const MatchRing: React.FC<MatchRingProps> = ({
  score,
  size = 'md',
  showLabel = true,
  theme = 'light',
}) => {
  const [animatedScore, setAnimatedScore] = useState(score);

  const dimensions = {
    sm: { diameter: 44, stroke: 3.5, fontSize: 'text-[11px]', labelSize: 'text-[8px]' },
    md: { diameter: 56, stroke: 4, fontSize: 'text-[13px]', labelSize: 'text-[9px]' },
    lg: { diameter: 76, stroke: 5, fontSize: 'text-[17px]', labelSize: 'text-[10px]' },
  }[size];

  const radius = (dimensions.diameter - dimensions.stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    setAnimatedScore(score);
  }, [score]);

  const strokeDashoffset = circumference - (animatedScore / 100) * circumference;
  const strokeColor = theme === 'dark' ? '#A78BFA' : '#6D4AFF';
  const trackColor = theme === 'dark' ? 'rgba(255,255,255,0.14)' : '#F1EEFF';
  const valueClass = theme === 'dark' ? 'text-white' : 'text-[#111827]';
  const labelClass = theme === 'dark' ? 'text-[#CBD5E1]' : 'text-[#64748B]';

  return (
    <div className="relative inline-flex items-center justify-center select-none" aria-label={`${score}% match`}>
      <svg width={dimensions.diameter} height={dimensions.diameter} className="-rotate-90 block">
        <circle
          cx={dimensions.diameter / 2}
          cy={dimensions.diameter / 2}
          r={radius}
          fill="transparent"
          stroke={trackColor}
          strokeWidth={dimensions.stroke}
        />
        <circle
          cx={dimensions.diameter / 2}
          cy={dimensions.diameter / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={dimensions.stroke}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.25s ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-semibold tabular-nums leading-none ${valueClass} ${dimensions.fontSize}`}>
          {score}%
        </span>
        {showLabel && (
          <span className={`font-medium uppercase mt-0.5 ${labelClass} ${dimensions.labelSize}`}>
            fit
          </span>
        )}
      </div>
    </div>
  );
};
