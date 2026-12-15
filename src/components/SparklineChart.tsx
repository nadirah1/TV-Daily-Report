import React, { useId } from 'react';

interface SparklineChartProps {
  values: number[];
  color: string;
  label: string;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  values,
  color,
  label,
}) => {
  const gradId = useId();
  const safeValues = values.length >= 2 ? values : [1, 1];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = max - min || 1;
  const width = 140;
  const height = 32;
  const padTop = 5;
  const padBottom = 5;
  const usableH = height - padTop - padBottom;

  const points = safeValues.map((val, idx) => {
    const x = (idx / (safeValues.length - 1)) * width;
    const y = padTop + usableH - ((val - min) / range) * usableH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`)
    .join(' ');
  const areaPath = `${linePath} L${width} ${height} L0 ${height} Z`;
  const last = points[points.length - 1];

  return (
    <svg
      className="w-full h-8 overflow-visible"
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={label}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="0"
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.5" fill={color} />
    </svg>
  );
};
