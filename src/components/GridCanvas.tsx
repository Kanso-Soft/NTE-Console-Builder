import React, { useRef, useEffect, useState, useCallback, forwardRef } from 'react';
import { COLORS, SHAPES } from '../constants';
import { useI18n } from '../i18n';

interface GridCanvasProps {
  cols: number;
  rows: number;
  boardMask: boolean[][];
  setBoardMask: React.Dispatch<React.SetStateAction<boolean[][]>>;
  layout: number[][]; // -1 for empty, or (shape_id * 1000 + instance_id)
  sharpBorders: boolean;
  cellSize?: number;
  onClick?: () => void;
  interactive?: boolean;
  onBoardEdit?: () => void;
  showLabels?: boolean;
  colors?: string[];
  themeKey?: string;
}

const GridCanvas = forwardRef<HTMLCanvasElement, GridCanvasProps>(function GridCanvas(
  {
    cols,
    rows,
    boardMask,
    setBoardMask,
    layout,
    sharpBorders,
    cellSize = 120,
    onClick,
    interactive = true,
    onBoardEdit,
    showLabels = true,
    colors = COLORS,
    themeKey,
  },
  forwardedRef,
) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setCombinedRef = useCallback(
    (node: HTMLCanvasElement | null) => {
      canvasRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number } | null>(null);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (onClick) {
      onClick();
      return;
    }
    if (!interactive) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const scaleX = (cols * cellSize) / rect.width;
    const scaleY = (rows * cellSize) / rect.height;

    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const c = Math.floor(x / cellSize);
    const r = Math.floor(y / cellSize);

    if (r >= 0 && r < rows && c >= 0 && c < cols) {
      onBoardEdit?.();
      setBoardMask((prev) => {
        if (!prev || !prev[r]) return prev;
        const next = prev.map((row) => [...row]);
        next[r][c] = !next[r][c];
        return next;
      });
    }
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!interactive) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const scaleX = (cols * cellSize) / rect.width;
      const scaleY = (rows * cellSize) / rect.height;

      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      const c = Math.floor(x / cellSize);
      const r = Math.floor(y / cellSize);

      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        setHoveredCell((prev) => (prev?.r === r && prev?.c === c ? prev : { r, c }));
      } else {
        setHoveredCell(null);
      }
    },
    [cols, rows, cellSize, interactive],
  );

  const handleMouseLeave = useCallback(() => {
    if (interactive) setHoveredCell(null);
  }, [interactive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const displayWidth = cols * cellSize;
    const displayHeight = rows * cellSize;

    // High-DPI buffer scaling
    canvas.width = Math.round(displayWidth * dpr);
    canvas.height = Math.round(displayHeight * dpr);

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.scale(dpr, dpr);

    // Resolve live CSS theme tokens so <canvas> adapts seamlessly across all 12 themes
    const cs = getComputedStyle(canvas);
    const canvasBg = cs.getPropertyValue('--canvas-bg').trim() || '#080c15';
    const inputBg = cs.getPropertyValue('--surface-input').trim() || '#0e1424';
    const elevBg = cs.getPropertyValue('--surface-elevated').trim() || '#192238';
    const accentCyan = cs.getPropertyValue('--accent-cyan').trim() || '#38bdf8';
    const borderSubtle = cs.getPropertyValue('--border-subtle').trim() || 'rgba(255, 255, 255, 0.08)';

    // Base opaque backing + active theme canvas fill
    ctx.fillStyle = '#080c15';
    ctx.fillRect(0, 0, displayWidth, displayHeight);
    ctx.fillStyle = canvasBg;
    ctx.fillRect(0, 0, displayWidth, displayHeight);

    const cellRadius = Math.max(3, Math.min(8, Math.floor(cellSize * 0.12)));
    const gap = sharpBorders ? Math.max(2, Math.floor(cellSize * 0.05)) : Math.max(2, Math.floor(cellSize * 0.04));

    // Custom rounded rect helper
    const drawCustomRoundedRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      rTL: number,
      rTR: number,
      rBR: number,
      rBL: number,
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + rTL, y);
      ctx.lineTo(x + w - rTR, y);
      if (rTR > 0) ctx.arcTo(x + w, y, x + w, y + rTR, rTR);
      ctx.lineTo(x + w, y + h - rBR);
      if (rBR > 0) ctx.arcTo(x + w, y + h, x + w - rBR, y + h, rBR);
      ctx.lineTo(x + rBL, y + h);
      if (rBL > 0) ctx.arcTo(x, y + h, x, y + h - rBL, rBL);
      ctx.lineTo(x, y + rTL);
      if (rTL > 0) ctx.arcTo(x, y, x + rTL, y, rTL);
      ctx.closePath();
    };

    // Track pieces for centered badge computation
    interface PieceInfo {
      shapeId: number;
      shapeType: number;
      color: string;
      cells: { r: number; c: number }[];
    }
    const piecesMap = new Map<number, PieceInfo>();

    // Seamless polyomino rendering with corner fillets
    const drawSmoothPolyominoCell = (
      xL: number,
      yT: number,
      size: number,
      cellGap: number,
      rad: number,
      hasTop: boolean,
      hasBottom: boolean,
      hasLeft: boolean,
      hasRight: boolean,
      hasTopLeft: boolean,
      hasTopRight: boolean,
      hasBottomLeft: boolean,
      hasBottomRight: boolean,
    ) => {
      const xR = xL + size;
      const yB = yT + size;

      const rTL = !hasTop && !hasLeft ? rad : 0;
      const rTR = !hasTop && !hasRight ? rad : 0;
      const rBR = !hasBottom && !hasRight ? rad : 0;
      const rBL = !hasBottom && !hasLeft ? rad : 0;

      const isConcaveTL = hasTop && hasLeft && !hasTopLeft;
      const isConcaveTR = hasTop && hasRight && !hasTopRight;
      const isConcaveBR = hasBottom && hasRight && !hasBottomRight;
      const isConcaveBL = hasBottom && hasLeft && !hasBottomLeft;

      const topY = hasTop ? yT : yT + cellGap;
      const bottomY = hasBottom ? yB : yB - cellGap;
      const leftX = hasLeft ? xL : xL + cellGap;
      const rightX = hasRight ? xR : xR - cellGap;

      const rInner = Math.max(3, Math.min(8, Math.floor(rad * 0.85)));

      ctx.beginPath();

      // Top edge
      if (rTL > 0) {
        ctx.moveTo(leftX + rTL, topY);
      } else if (isConcaveTL) {
        ctx.moveTo(xL + cellGap, yT);
      } else {
        ctx.moveTo(leftX, topY);
      }

      if (isConcaveTR) {
        ctx.lineTo(xR - cellGap, yT);
        ctx.arcTo(xR - cellGap, yT + cellGap, xR, yT + cellGap, rInner);
        ctx.lineTo(xR, yT + cellGap);
      } else if (rTR > 0) {
        ctx.lineTo(rightX - rTR, topY);
        ctx.arcTo(rightX, topY, rightX, topY + rTR, rTR);
      } else {
        ctx.lineTo(rightX, topY);
      }

      // Right edge
      if (isConcaveBR) {
        ctx.lineTo(xR, yB - cellGap);
        ctx.arcTo(xR - cellGap, yB - cellGap, xR - cellGap, yB, rInner);
        ctx.lineTo(xR - cellGap, yB);
      } else if (rBR > 0) {
        ctx.lineTo(rightX, bottomY - rBR);
        ctx.arcTo(rightX, bottomY, rightX - rBR, bottomY, rBR);
      } else {
        ctx.lineTo(rightX, bottomY);
      }

      // Bottom edge
      if (isConcaveBL) {
        ctx.lineTo(xL + cellGap, yB);
        ctx.arcTo(xL + cellGap, yB - cellGap, xL, yB - cellGap, rInner);
        ctx.lineTo(xL, yB - cellGap);
      } else if (rBL > 0) {
        ctx.lineTo(leftX + rBL, bottomY);
        ctx.arcTo(leftX, bottomY, leftX, bottomY - rBL, rBL);
      } else {
        ctx.lineTo(leftX, bottomY);
      }

      // Left edge
      if (isConcaveTL) {
        ctx.lineTo(xL, yT + cellGap);
        ctx.arcTo(xL + cellGap, yT + cellGap, xL + cellGap, yT, rInner);
        ctx.lineTo(xL + cellGap, yT);
      } else if (rTL > 0) {
        ctx.lineTo(leftX, topY + rTL);
        ctx.arcTo(leftX, topY, leftX + rTL, topY, rTL);
      } else {
        ctx.lineTo(leftX, topY);
      }

      ctx.closePath();
      ctx.fill();

      // Dividing seams between internal connected cells
      if (hasRight || hasBottom) {
        ctx.strokeStyle = 'rgba(10, 15, 28, 0.25)';
        ctx.lineWidth = 1;
        if (hasRight) {
          ctx.beginPath();
          ctx.moveTo(xR - 0.5, topY);
          ctx.lineTo(xR - 0.5, bottomY);
          ctx.stroke();
        }
        if (hasBottom) {
          ctx.beginPath();
          ctx.moveTo(leftX, yB - 0.5);
          ctx.lineTo(rightX, yB - 0.5);
          ctx.stroke();
        }
      }
    };

    // Pass 1: Draw sockets and pieces
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const xLeft = c * cellSize;
        const yTop = r * cellSize;
        const isHovered = interactive && hoveredCell?.r === r && hoveredCell?.c === c;

        // Inactive / Hole socket
        if (!boardMask || !boardMask[r] || !boardMask[r][c]) {
          const x = xLeft + gap;
          const y = yTop + gap;
          const w = cellSize - gap * 2;
          const h = cellSize - gap * 2;

          ctx.fillStyle = canvasBg;
          drawCustomRoundedRect(x, y, w, h, cellRadius, cellRadius, cellRadius, cellRadius);
          ctx.fill();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
          drawCustomRoundedRect(x, y, w, h, cellRadius, cellRadius, cellRadius, cellRadius);
          ctx.fill();

          ctx.save();
          ctx.strokeStyle = isHovered ? accentCyan : borderSubtle;
          if (isHovered) ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1;
          drawCustomRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, cellRadius, cellRadius, cellRadius, cellRadius);
          ctx.stroke();
          ctx.restore();

          // Subtle diagonal cross-hatch in inactive holes
          if (cellSize >= 28) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + 4, y + 4);
            ctx.lineTo(x + w - 4, y + h - 4);
            ctx.moveTo(x + w - 4, y + 4);
            ctx.lineTo(x + 4, y + h - 4);
            ctx.stroke();
          }
          continue;
        }

        const cellDataRaw = layout && layout[r] ? layout[r][c] : undefined;
        const cellData = cellDataRaw !== undefined ? cellDataRaw : -1;

        if (cellData !== -1) {
          const shapeId = Math.floor(cellData / 1000);
          const color = colors[shapeId] || '#38bdf8';
          const shapeType = SHAPES[shapeId]?.type ?? 2;

          if (!piecesMap.has(cellData)) {
            piecesMap.set(cellData, { shapeId, shapeType, color, cells: [] });
          }
          piecesMap.get(cellData)!.cells.push({ r, c });

          ctx.fillStyle = color;

          if (sharpBorders) {
            const hasTop = r > 0 && layout[r - 1]?.[c] === cellData;
            const hasBottom = r < rows - 1 && layout[r + 1]?.[c] === cellData;
            const hasLeft = c > 0 && layout[r]?.[c - 1] === cellData;
            const hasRight = c < cols - 1 && layout[r]?.[c + 1] === cellData;

            const hasTopLeft = r > 0 && c > 0 && layout[r - 1]?.[c - 1] === cellData;
            const hasTopRight = r > 0 && c < cols - 1 && layout[r - 1]?.[c + 1] === cellData;
            const hasBottomLeft = r < rows - 1 && c > 0 && layout[r + 1]?.[c - 1] === cellData;
            const hasBottomRight = r < rows - 1 && c < cols - 1 && layout[r + 1]?.[c + 1] === cellData;

            drawSmoothPolyominoCell(
              xLeft,
              yTop,
              cellSize,
              gap,
              cellRadius,
              hasTop,
              hasBottom,
              hasLeft,
              hasRight,
              hasTopLeft,
              hasTopRight,
              hasBottomLeft,
              hasBottomRight,
            );
          } else {
            // Discrete chip
            const x = xLeft + gap;
            const y = yTop + gap;
            const w = cellSize - gap * 2;
            const h = cellSize - gap * 2;

            drawCustomRoundedRect(x, y, w, h, cellRadius, cellRadius, cellRadius, cellRadius);
            ctx.fill();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.lineWidth = 1;
            drawCustomRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, cellRadius, cellRadius, cellRadius, cellRadius);
            ctx.stroke();
          }
        } else {
          // Active empty socket
          const x = xLeft + gap;
          const y = yTop + gap;
          const w = cellSize - gap * 2;
          const h = cellSize - gap * 2;

          ctx.fillStyle = isHovered ? elevBg : inputBg;
          drawCustomRoundedRect(x, y, w, h, cellRadius, cellRadius, cellRadius, cellRadius);
          ctx.fill();

          ctx.save();
          ctx.strokeStyle = isHovered ? accentCyan : borderSubtle;
          if (isHovered) ctx.globalAlpha = 0.8;
          ctx.lineWidth = isHovered ? 1.5 : 1;
          drawCustomRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, cellRadius, cellRadius, cellRadius, cellRadius);
          ctx.stroke();
          ctx.restore();

          // Subtle center crosshair in empty sockets
          if (cellSize >= 36) {
            const centerX = x + w / 2;
            const centerY = y + h / 2;
            ctx.save();
            ctx.strokeStyle = isHovered ? accentCyan : 'rgba(255, 255, 255, 0.08)';
            if (isHovered) ctx.globalAlpha = 0.65;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(centerX - 3, centerY);
            ctx.lineTo(centerX + 3, centerY);
            ctx.moveTo(centerX, centerY - 3);
            ctx.lineTo(centerX, centerY + 3);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    // Helper: calculate center of mass for polyomino
    const getPieceCenter = (cells: { r: number; c: number }[]): { x: number; y: number } => {
      const count = cells.length;
      if (count === 1) {
        return {
          x: cells[0].c * cellSize + cellSize / 2,
          y: cells[0].r * cellSize + cellSize / 2,
        };
      }

      const degrees = cells.map((cell) =>
        cells.filter((other) => {
          const dr = Math.abs(cell.r - other.r);
          const dc = Math.abs(cell.c - other.c);
          return (dr === 1 && dc === 0) || (dr === 0 && dc === 1);
        }).length,
      );

      // Corner / L-shape: center on elbow
      if (count === 3) {
        const elbowIdx = degrees.indexOf(2);
        if (elbowIdx !== -1) {
          const elbow = cells[elbowIdx];
          return {
            x: elbow.c * cellSize + cellSize / 2,
            y: elbow.r * cellSize + cellSize / 2,
          };
        }
      }

      // S/Z shape: midpoint of 2 center cells
      if (count === 4) {
        const degree2Cells = cells.filter((_, i) => degrees[i] === 2);
        if (degree2Cells.length === 2) {
          return {
            x: ((degree2Cells[0].c + degree2Cells[1].c + 1) * cellSize) / 2,
            y: ((degree2Cells[0].r + degree2Cells[1].r + 1) * cellSize) / 2,
          };
        }
      }

      // Straight bars: bounding center
      const minC = Math.min(...cells.map((c) => c.c));
      const maxC = Math.max(...cells.map((c) => c.c));
      const minR = Math.min(...cells.map((c) => c.r));
      const maxR = Math.max(...cells.map((c) => c.r));

      return {
        x: ((minC + maxC + 1) * cellSize) / 2,
        y: ((minR + maxR + 1) * cellSize) / 2,
      };
    };

    // Pass 2: Draw piece badges
    if (showLabels && cellSize >= 32) {
      if (sharpBorders) {
        for (const piece of piecesMap.values()) {
          const { x: avgX, y: avgY } = getPieceCenter(piece.cells);

          const badgeRadius = Math.max(9, Math.min(15, Math.floor(cellSize * 0.18)));
          const fontSize = Math.max(11, Math.min(16, Math.floor(cellSize * 0.22)));

          // Frosted circular badge
          ctx.fillStyle = 'rgba(8, 12, 22, 0.55)';
          ctx.beginPath();
          ctx.arc(avgX, avgY, badgeRadius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(avgX, avgY, badgeRadius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.font = `700 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          ctx.fillStyle = '#ffffff';
          ctx.fillText(piece.shapeType.toString(), avgX, avgY + 0.5);
        }
      } else {
        // Discrete cells
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cellDataRaw = layout && layout[r] ? layout[r][c] : undefined;
            if (cellDataRaw !== undefined && cellDataRaw !== -1) {
              const shapeId = Math.floor(cellDataRaw / 1000);
              const shapeType = SHAPES[shapeId]?.type ?? 2;
              const fontSize = Math.max(10, Math.floor(cellSize * 0.2));

              ctx.font = `700 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';

              ctx.fillStyle = 'rgba(8, 12, 22, 0.7)';
              ctx.fillText(shapeType.toString(), c * cellSize + cellSize / 2 + 0.5, r * cellSize + cellSize / 2 + 0.5);

              ctx.fillStyle = '#ffffff';
              ctx.fillText(shapeType.toString(), c * cellSize + cellSize / 2, r * cellSize + cellSize / 2);
            }
          }
        }
      }
    }
  }, [cols, rows, boardMask, layout, sharpBorders, cellSize, showLabels, hoveredCell, interactive, colors, themeKey]);

  return (
    <canvas
      ref={setCombinedRef}
      onClick={handleCanvasClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`max-h-full max-w-full object-contain rounded-2xl shadow-soft-elevated ${
        interactive || onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
      aria-label={interactive ? t.canvasEditAria : t.canvasPreviewAria}
      style={{
        width: `${cols * cellSize}px`,
        height: `${rows * cellSize}px`,
        maxWidth: '100%',
        maxHeight: '100%',
      }}
    />
  );
});

export default React.memo(GridCanvas);
