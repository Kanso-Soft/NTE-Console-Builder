import { memo } from 'react';
import { Shape } from '../constants';

interface MiniCanvasProps {
  shape: Shape;
  color: string;
  size?: 'sm' | 'md';
}

function MiniCanvas({ shape, color, size = 'md' }: MiniCanvasProps) {
  const isSm = size === 'sm';
  const cellSize = isSm ? 7 : 8.5;
  const padding = isSm ? 5 : 8;

  const maxX = Math.max(...shape.cells.map(c => c[0]));
  const maxY = Math.max(...shape.cells.map(c => c[1]));

  const shapeWidth = (maxX + 1) * cellSize;
  const shapeHeight = (maxY + 1) * cellSize;

  const width = Math.max(isSm ? 26 : 44, shapeWidth + padding);
  const height = Math.max(isSm ? 26 : 40, shapeHeight + padding);

  const offsetX = (width - shapeWidth) / 2;
  const offsetY = (height - shapeHeight) / 2;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`shrink-0 ${isSm ? 'rounded-md' : 'rounded-lg'} border border-white/[0.12] bg-[#0c101c] shadow-inner`}
      aria-hidden="true"
    >
      {shape.cells.map(([dx, dy], i) => (
        <rect
          key={i}
          x={offsetX + dx * cellSize + 0.5}
          y={offsetY + dy * cellSize + 0.5}
          width={cellSize - 1}
          height={cellSize - 1}
          rx={isSm ? 1.2 : 1.5}
          fill={color}
          stroke="rgba(255, 255, 255, 0.35)"
          strokeWidth={0.75}
        />
      ))}
    </svg>
  );
}

export default memo(MiniCanvas);
