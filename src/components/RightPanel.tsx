import React, { memo, useCallback, useEffect, useState } from 'react';
import { RotateCcw, SlidersHorizontal, X, AlertCircle, ChevronDown, CheckCircle2 } from 'lucide-react';
import { Shape, SHAPES, COLORS } from '../constants';
import Spinbox from './Spinbox';
import MiniCanvas from './MiniCanvas';
import { useI18n } from '../i18n';

interface FilterRowProps {
  shape: Shape;
  min: number;
  max: number;
  isInvalid: boolean;
  setFilterMin: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  setFilterMax: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  color?: string;
}

const FilterRow = memo(function FilterRow({
  shape,
  min,
  max,
  isInvalid,
  setFilterMin,
  setFilterMax,
  color,
}: FilterRowProps) {
  const { t } = useI18n();
  const shapeName = t.shapeName(shape.type, shape.variant);
  const handleMinChange = useCallback(
    (value: number) => setFilterMin((previous) => ({ ...previous, [shape.id]: value })),
    [shape.id, setFilterMin],
  );

  const handleMaxChange = useCallback(
    (value: number) => setFilterMax((previous) => ({ ...previous, [shape.id]: value })),
    [shape.id, setFilterMax],
  );

  const isOff = max === 0;
  const isActive = (min > 0 || max < 99) && !isOff;

  const handleToggleOff = useCallback(() => {
    if (isOff) {
      // Turn back on -> reset max to 99, min to 0
      setFilterMax((prev) => {
        const next = { ...prev };
        delete next[shape.id];
        return next;
      });
      setFilterMin((prev) => {
        const next = { ...prev };
        delete next[shape.id];
        return next;
      });
    } else {
      // Turn off -> set max to 0, min to 0
      setFilterMin((prev) => ({ ...prev, [shape.id]: 0 }));
      setFilterMax((prev) => ({ ...prev, [shape.id]: 0 }));
    }
  }, [isOff, shape.id, setFilterMin, setFilterMax]);

  return (
    <div
      className={`grid grid-cols-[1fr_80px_80px] items-center gap-2 rounded-xl px-2.5 py-1.5 transition-colors ${
        isInvalid
          ? 'bg-rose-500/[0.14]'
          : isOff
          ? 'bg-rose-500/[0.08]'
          : isActive
          ? 'bg-[var(--accent-cyan)]/[0.10]'
          : 'hover:bg-[var(--surface-hover)]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggleOff}
          className="group relative shrink-0 cursor-pointer select-none rounded-lg transition-transform hover:scale-105 active:scale-95 focus:outline-none"
          title={isOff ? t.filterShapeExcludedTitle(shapeName) : t.filterShapeClickExcludeTitle(shapeName)}
          aria-label={t.filterShapeToggleAria(shapeName)}
        >
          <div className={isOff ? 'opacity-35 grayscale contrast-125 transition-opacity' : 'transition-opacity'}>
            <MiniCanvas shape={shape} color={color || COLORS[shape.id]} />
          </div>
          {isOff && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-rose-950/55 backdrop-blur-[0.5px]">
              <span className="rounded bg-rose-600/95 px-1.5 py-0.5 text-xs font-mono font-black uppercase tracking-wider text-white">
                {t.offBadge}
              </span>
            </div>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-semibold ${isOff ? 'text-slate-400 line-through' : 'text-slate-100'}`}>
            {shapeName}
          </p>
          <p className="text-xs text-slate-400 font-mono">
            {isOff ? <span className="text-rose-400 font-bold">{t.offExcluded}</span> : t.cellsCount(shape.cells.length)}
          </p>
        </div>
      </div>
      <Spinbox value={min} onChange={handleMinChange} min={0} max={99} width="w-full" />
      <Spinbox value={max} onChange={handleMaxChange} min={0} max={99} width="w-full" />
    </div>
  );
});

interface RightPanelProps {
  filterMin: Record<number, number>;
  setFilterMin: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  filterMax: Record<number, number>;
  setFilterMax: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  onResetFilter: () => void;
  onClose: () => void;
  activeFilterCount: number;
  colors?: string[];
  badgeStyles?: Record<number, string>;
}

const filterGroupsStorageKey = 'nteconsole.filterModuleGroupsOpen';

const loadFilterGroups = () => {
  try {
    const saved = localStorage.getItem(filterGroupsStorageKey);
    if (!saved) return { 2: true, 3: false, 4: false };
    const parsed = JSON.parse(saved) as Record<number, unknown>;
    return { 2: Boolean(parsed[2]), 3: Boolean(parsed[3]), 4: Boolean(parsed[4]) };
  } catch {
    return { 2: true, 3: false, 4: false };
  }
};

export default function RightPanel({
  filterMin,
  setFilterMin,
  filterMax,
  setFilterMax,
  onResetFilter,
  onClose,
  activeFilterCount,
  colors,
  badgeStyles,
}: RightPanelProps) {
  const { t } = useI18n();
  const [filterGroupsOpen, setFilterGroupsOpen] = useState<Record<number, boolean>>(loadFilterGroups);
  const invalidFilterCount = SHAPES.filter(
    (shape) => (filterMin[shape.id] ?? 0) > (filterMax[shape.id] ?? 99),
  ).length;

  useEffect(() => {
    localStorage.setItem(filterGroupsStorageKey, JSON.stringify(filterGroupsOpen));
  }, [filterGroupsOpen]);

  const handleToggleTypeOff = useCallback(
    (type: number) => {
      const typeShapes = SHAPES.filter((s) => s.type === type);
      const allOff = typeShapes.every((s) => (filterMax[s.id] ?? 99) === 0);

      if (allOff) {
        // Turn all shapes of this type back on
        setFilterMax((prev) => {
          const next = { ...prev };
          for (const s of typeShapes) delete next[s.id];
          return next;
        });
        setFilterMin((prev) => {
          const next = { ...prev };
          for (const s of typeShapes) delete next[s.id];
          return next;
        });
      } else {
        // Turn all shapes of this type off
        setFilterMin((prev) => {
          const next = { ...prev };
          for (const s of typeShapes) next[s.id] = 0;
          return next;
        });
        setFilterMax((prev) => {
          const next = { ...prev };
          for (const s of typeShapes) next[s.id] = 0;
          return next;
        });
      }
    },
    [filterMax, setFilterMax, setFilterMin],
  );

  return (
    <div className="panel-shell custom-scrollbar flex h-full flex-col gap-3 overflow-y-auto p-3.5">
      {/* Top Heading */}
      <div className="flex items-center justify-between pb-1">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)]">
            <SlidersHorizontal size={16} />
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">{t.resultsFilterTitle}</h2>
            <p className="text-xs text-[var(--text-secondary)]">{t.resultsFilterSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] px-2.5 py-0.5 text-xs font-mono font-bold tabular-nums">
              {t.activeRulesCount(activeFilterCount)}
            </span>
          )}
          <button
            type="button"
            className="icon-button xl:hidden"
            aria-label={t.closeFiltersAria}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Invalid Filter Warning */}
      {invalidFilterCount > 0 && (
        <div
          className="flex items-center gap-2.5 rounded-xl bg-rose-500/15 p-3 text-xs text-rose-200"
          role="alert"
        >
          <AlertCircle size={16} className="text-rose-400 shrink-0" />
          <p className="leading-tight">
            <span className="font-bold">{t.invalidFilterTitle(invalidFilterCount)}</span>{' '}
            {t.invalidFilterBody}
          </p>
        </div>
      )}

      {/* Filter Accordion Groups */}
      {[2, 3, 4].map((type) => {
        const shapes = SHAPES.filter((shape) => shape.type === type);
        const activeInType = shapes.filter(
          (s) => (filterMin[s.id] ?? 0) > 0 || (filterMax[s.id] ?? 99) < 99,
        ).length;
        const isTypeOff = shapes.length > 0 && shapes.every((s) => (filterMax[s.id] ?? 99) === 0);

        return (
          <details
            key={type}
            className="module-group"
            open={filterGroupsOpen[type]}
            onToggle={(event) => {
              const isOpen = event.currentTarget.open;
              setFilterGroupsOpen((previous) => ({ ...previous, [type]: isOpen }));
            }}
          >
            <summary className="min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer select-none rounded-xl hover:bg-[var(--surface-hover)] transition-colors">
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleToggleTypeOff(type);
                  }}
                  className={`inline-flex h-6 px-2.5 rounded-md text-xs font-bold shrink-0 items-center justify-center whitespace-nowrap transition-opacity hover:opacity-85 active:scale-95 cursor-pointer ${
                    isTypeOff
                      ? 'bg-rose-500/20 text-rose-300'
                      : badgeStyles?.[type]
                      ? badgeStyles[type]
                      : type === 2
                      ? 'bg-sky-500/15 text-sky-400'
                      : type === 3
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-purple-500/15 text-purple-400'
                  }`}
                  title={
                    isTypeOff
                      ? t.filterTypeExcludedTitle(type)
                      : t.filterTypeClickExcludeTitle(type)
                  }
                >
                  {t.typeLabel(type)} {isTypeOff ? t.offBadge : ''}
                </button>
                <span className="font-semibold text-sm text-[var(--text-primary)] whitespace-nowrap">
                  {t.typeModulesTitle(type)}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeInType > 0 && (
                  <span className="inline-flex items-center rounded-md bg-[var(--accent-cyan)]/15 px-2 py-0.5 text-xs font-mono font-bold text-[var(--accent-cyan)] whitespace-nowrap tabular-nums">
                    {t.filterRulesCount(activeInType)}
                  </span>
                )}
                <ChevronDown size={14} className="module-group-chevron shrink-0" />
              </div>
            </summary>

            <div className="space-y-1.5 p-2.5 pt-1 bg-[var(--surface-base)]/45 rounded-b-xl">
              {/* Header Columns */}
              <div className="grid grid-cols-[1fr_80px_80px] gap-2 px-2.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <span>{t.filterColShape}</span>
                <span className="text-center font-mono">{t.filterColMin}</span>
                <span className="text-center font-mono">{t.filterColMax}</span>
              </div>

              {shapes.map((shape) => {
                const min = filterMin[shape.id] ?? 0;
                const max = filterMax[shape.id] ?? 99;
                return (
                  <FilterRow
                    key={shape.id}
                    shape={shape}
                    min={min}
                    max={max}
                    isInvalid={min > max}
                    setFilterMin={setFilterMin}
                    setFilterMax={setFilterMax}
                    color={colors?.[shape.id]}
                  />
                );
              })}
            </div>
          </details>
        );
      })}

      {/* Reset Filter Bento Card */}
      <section className="bento-card mt-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300">{t.activeFilterRulesLabel}</span>
          <span className="text-xs font-mono text-slate-400">
            {activeFilterCount > 0 ? (
              <span className="text-accentCyan font-bold">{t.activeRulesCount(activeFilterCount)}</span>
            ) : (
              <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                <CheckCircle2 size={13} /> {t.showingAllLabel}
              </span>
            )}
          </span>
        </div>
        <button
          type="button"
          className="subtle-button h-9 rounded-xl mt-1 w-full justify-center text-xs font-bold"
          disabled={activeFilterCount === 0}
          onClick={onResetFilter}
        >
          <RotateCcw size={14} /> {t.resetAllFilters}
        </button>
      </section>
    </div>
  );
}
