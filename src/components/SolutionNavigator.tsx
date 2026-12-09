import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Boxes,
  BarChart3,
} from 'lucide-react';
import { SHAPES, COLORS } from '../constants';
import MiniCanvas from './MiniCanvas';
import { useI18n } from '../i18n';

interface SolutionNavigatorProps {
  currentIndex: number;
  totalLayouts: number;
  onSelectIndex: (index: number) => void;
  currentLayout?: number[][];
  allLayouts?: number[][][];
  colors?: string[];
}

export default function SolutionNavigator({
  currentIndex,
  totalLayouts,
  onSelectIndex,
  currentLayout,
  allLayouts,
  colors = COLORS,
}: SolutionNavigatorProps) {
  const { t, locale } = useI18n();
  const [jumpInput, setJumpInput] = useState(String(currentIndex + 1));
  const [statsScope, setStatsScope] = useState<'current' | 'all'>('current');

  useEffect(() => {
    setJumpInput(String(currentIndex + 1));
  }, [currentIndex]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(jumpInput, 10);
    if (!isNaN(val) && val >= 1 && val <= totalLayouts) {
      onSelectIndex(val - 1);
    } else {
      setJumpInput(String(currentIndex + 1));
    }
  };

  // Extract shapes and counts from current layout
  const pieceSummary = useMemo(() => {
    if (!currentLayout || currentLayout.length === 0) return [];

    const counts: Record<number, number> = {};
    for (const row of currentLayout) {
      for (const cell of row) {
        if (cell !== -1) {
          const shapeId = Math.floor(cell / 1000);
          counts[shapeId] = (counts[shapeId] || 0) + 1;
        }
      }
    }

    const result: { shapeId: number; count: number }[] = [];
    for (const shape of SHAPES) {
      const pieceCount = Math.floor((counts[shape.id] || 0) / shape.cells.length);
      if (pieceCount > 0) {
        result.push({ shapeId: shape.id, count: pieceCount });
      }
    }

    return result;
  }, [currentLayout]);

  // Aggregate shape usage across all filtered layouts
  const globalSummary = useMemo(() => {
    if (!allLayouts || allLayouts.length === 0) return [];

    const totals: Record<number, number> = {};
    const presence: Record<number, number> = {};

    for (const layout of allLayouts) {
      const counts: Record<number, number> = {};
      for (const row of layout) {
        for (const cell of row) {
          if (cell !== -1) {
            const shapeId = Math.floor(cell / 1000);
            counts[shapeId] = (counts[shapeId] || 0) + 1;
          }
        }
      }
      for (const shape of SHAPES) {
        const pieceCount = Math.floor((counts[shape.id] || 0) / shape.cells.length);
        if (pieceCount > 0) {
          totals[shape.id] = (totals[shape.id] || 0) + pieceCount;
          presence[shape.id] = (presence[shape.id] || 0) + 1;
        }
      }
    }

    const totalCount = allLayouts.length;
    return SHAPES.filter((s) => (totals[s.id] || 0) > 0).map((shape) => ({
      shapeId: shape.id,
      total: totals[shape.id] || 0,
      presenceCount: presence[shape.id] || 0,
      presencePct: Math.round(((presence[shape.id] || 0) / totalCount) * 100),
    }));
  }, [allLayouts]);

  const totalPieces = pieceSummary.reduce((sum, p) => sum + p.count, 0);
  const totalGlobalPieces = globalSummary.reduce((sum, p) => sum + p.total, 0);

  if (totalLayouts === 0) return null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-[var(--surface-base)]/95 p-3.5 shadow-soft-elevated backdrop-blur-xl w-full">
      {/* Top Tier: Scope Switcher (left), Pagination (center), Composition Summary (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Stats Scope Switcher */}
        {allLayouts && allLayouts.length > 1 ? (
          <div
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-input)] p-1 shrink-0"
            role="group"
            aria-label={t.pieceSummaryScopeAria}
          >
            <button
              type="button"
              onClick={() => setStatsScope('current')}
              className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer select-none ${
                statsScope === 'current'
                  ? 'bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={t.thisLayoutTitle}
            >
              {t.thisLayoutBtn}
            </button>
            <button
              type="button"
              onClick={() => setStatsScope('all')}
              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer select-none tabular-nums ${
                statsScope === 'all'
                  ? 'bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={t.allLayoutsTitle(totalLayouts.toLocaleString(locale))}
            >
              <BarChart3 size={12} />
              <span>{t.allLayoutsBtn(totalLayouts.toLocaleString(locale))}</span>
            </button>
          </div>
        ) : (
          <div className="hidden sm:block w-24 shrink-0" aria-hidden="true" />
        )}

        {/* Center Pagination Controls */}
        <div className="flex items-center gap-1 bg-[var(--surface-input)] rounded-xl p-1 shrink-0 mx-auto">
          <button
            type="button"
            className="icon-button h-8 w-8 rounded-lg bg-transparent hover:bg-[var(--surface-hover)]"
            disabled={currentIndex === 0}
            onClick={() => onSelectIndex(0)}
            title={t.firstSolutionTitle}
            aria-label={t.firstSolutionAria}
          >
            <ChevronsLeft size={16} />
          </button>

          <button
            type="button"
            className="icon-button h-8 w-8 rounded-lg bg-transparent hover:bg-[var(--surface-hover)]"
            disabled={currentIndex === 0}
            onClick={() => onSelectIndex(Math.max(0, currentIndex - 1))}
            title={t.prevSolutionTitle}
            aria-label={t.prevSolutionAria}
          >
            <ChevronLeft size={16} />
          </button>

          {/* Direct Jump Input */}
          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5 px-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">#</span>
            <input
              type="text"
              inputMode="numeric"
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              onBlur={handleJumpSubmit}
              className="h-8 w-16 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-center font-mono text-sm font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-cyan)] focus:ring-1 focus:ring-[var(--accent-cyan)] tabular-nums"
              title={t.jumpInputTitle}
            />
            <span className="text-xs font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
              / {totalLayouts.toLocaleString(locale)}
            </span>
          </form>

          <button
            type="button"
            className="icon-button h-8 w-8 rounded-lg bg-transparent hover:bg-[var(--surface-hover)]"
            disabled={currentIndex >= totalLayouts - 1}
            onClick={() => onSelectIndex(Math.min(totalLayouts - 1, currentIndex + 1))}
            title={t.nextSolutionTitle}
            aria-label={t.nextSolutionAria}
          >
            <ChevronRight size={16} />
          </button>

          <button
            type="button"
            className="icon-button h-8 w-8 rounded-lg bg-transparent hover:bg-[var(--surface-hover)]"
            disabled={currentIndex >= totalLayouts - 1}
            onClick={() => onSelectIndex(totalLayouts - 1)}
            title={t.lastSolutionTitle}
            aria-label={t.lastSolutionAria}
          >
            <ChevronsRight size={16} />
          </button>
        </div>

        {/* Right: Composition / Total Summary */}
        <div className="hidden md:flex items-center gap-2 rounded-xl bg-[var(--surface-input)] px-3.5 py-1.5 shrink-0">
          <Boxes size={16} className="text-[var(--accent-cyan)] shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {statsScope === 'current' ? t.compositionLabel : t.totalUsedLabel}
          </span>
          <span className="text-sm font-mono font-bold text-[var(--text-primary)] tabular-nums">
            {statsScope === 'current'
              ? t.piecesCount(totalPieces)
              : t.piecesShort(totalGlobalPieces.toLocaleString(locale))}
          </span>
        </div>
      </div>

      {/* Bottom Tier: Pieces Tray Shelf */}
      {statsScope === 'current' && pieceSummary.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {pieceSummary.map(({ shapeId, count }) => {
            const shape = SHAPES.find((s) => s.id === shapeId);
            if (!shape) return null;
            const shapeName = t.shapeName(shape.type, shape.variant);
            const shapeShort = t.shapeShortName(shape.type, shape.variant);

            return (
              <div
                key={shapeId}
                className="inline-flex items-center gap-2.5 rounded-xl bg-[var(--surface-card)] px-3 py-1.5 hover:bg-[var(--surface-elevated)] transition-colors duration-150 shrink-0 whitespace-nowrap select-none cursor-default"
                title={t.pieceTitleWithCount(shapeName, count)}
              >
                <MiniCanvas shape={shape} color={colors[shapeId] || COLORS[shapeId]} size="sm" />
                <span className="text-xs font-mono font-bold text-[var(--text-primary)] tracking-tight">
                  {shapeShort}
                </span>
                <span className="text-xs font-mono font-bold bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] px-2 py-0.5 rounded-md tabular-nums">
                  ×{count}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {statsScope === 'all' && globalSummary.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {globalSummary.map(({ shapeId, total, presenceCount, presencePct }) => {
            const shape = SHAPES.find((s) => s.id === shapeId);
            if (!shape) return null;
            const shapeName = t.shapeName(shape.type, shape.variant);
            const shapeShort = t.shapeShortName(shape.type, shape.variant);

            return (
              <div
                key={shapeId}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--surface-card)] px-2.5 py-1.5 hover:bg-[var(--surface-elevated)] transition-colors duration-150 shrink-0 whitespace-nowrap select-none cursor-default"
                title={t.globalPieceTitle(
                  shapeName,
                  total.toLocaleString(locale),
                  presenceCount.toLocaleString(locale),
                  totalLayouts.toLocaleString(locale),
                  presencePct,
                )}
              >
                <MiniCanvas shape={shape} color={colors[shapeId] || COLORS[shapeId]} size="sm" />
                <span className="text-xs font-mono font-bold text-[var(--text-primary)] tracking-tight">
                  {shapeShort}
                </span>
                <span className="text-xs font-mono font-bold bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] px-1.5 py-0.5 rounded-md tabular-nums">
                  {total.toLocaleString(locale)}
                </span>
                <span className="text-xs font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                  {presencePct}%
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
