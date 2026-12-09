import { useMemo } from 'react';
import { SlidersHorizontal, Eye } from 'lucide-react';
import GridCanvas from './GridCanvas';
import { SHAPES } from '../constants';
import { useI18n } from '../i18n';

interface GalleryViewProps {
  layouts: number[][][];
  cols: number;
  rows: number;
  boardMask: boolean[][];
  sharpBorders: boolean;
  onSelectLayout: (index: number) => void;
  onResetFilters: () => void;
  colors?: string[];
  themeKey?: string;
}

export default function GalleryView({
  layouts,
  cols,
  rows,
  boardMask,
  sharpBorders,
  onSelectLayout,
  onResetFilters,
  colors,
  themeKey,
}: GalleryViewProps) {
  const { t, locale } = useI18n();
  // Compute piece summary for each layout
  const layoutSummaries = useMemo(() => {
    return layouts.slice(0, 200).map((layout) => {
      const typeCounts: Record<number, number> = { 2: 0, 3: 0, 4: 0 };
      const visited = new Set<number>();

      for (const row of layout) {
        for (const cell of row) {
          if (cell !== -1 && !visited.has(cell)) {
            visited.add(cell);
            const shapeId = Math.floor(cell / 1000);
            const shapeType = SHAPES[shapeId]?.type ?? 2;
            typeCounts[shapeType] = (typeCounts[shapeType] || 0) + 1;
          }
        }
      }

      return typeCounts;
    });
  }, [layouts]);

  if (layouts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-[var(--surface-card)] px-8 py-12 text-center shadow-soft-card max-w-md m-auto">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-input)] text-[var(--text-secondary)]">
          <SlidersHorizontal size={24} />
        </div>
        <div>
          <p className="text-sm font-bold text-[var(--text-primary)]">{t.noMatchingLayoutsTitle}</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t.noMatchingLayoutsDesc}
          </p>
        </div>
        <button
          type="button"
          className="subtle-button mt-2 text-xs"
          onClick={onResetFilters}
        >
          {t.resetSolutionFilters}
        </button>
      </div>
    );
  }

  return (
    <div className="custom-scrollbar flex h-full w-full flex-col overflow-y-auto p-4">
      <div className="grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(165px,1fr))] content-start gap-3.5">
        {layouts.slice(0, 200).map((layout, index) => {
          const summary = layoutSummaries[index] || { 2: 0, 3: 0, 4: 0 };
          return (
            <button
              key={index}
              type="button"
              className="gallery-card group text-left"
              onClick={() => onSelectLayout(index)}
              title={t.viewLayoutTitle(index + 1)}
            >
              <div className="relative w-full flex items-center justify-center overflow-hidden rounded-lg bg-[var(--surface-input)] p-2">
                <GridCanvas
                  cols={cols}
                  rows={rows}
                  boardMask={boardMask}
                  setBoardMask={() => {}}
                  layout={layout}
                  sharpBorders={sharpBorders}
                  cellSize={24}
                  interactive={false}
                  showLabels={false}
                  colors={colors}
                  themeKey={themeKey}
                />
                <div className="absolute inset-0 bg-[var(--accent-cyan)]/15 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[1px]">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] bg-[var(--surface-base)]/95 px-2.5 py-1 rounded-lg shadow">
                    <Eye size={13} /> {t.inspectLabel}
                  </span>
                </div>
              </div>

              <div className="w-full flex items-center justify-between pt-1">
                <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                  #{index + 1}
                </span>
                <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--text-secondary)] font-bold tabular-nums">
                  <span className="text-[var(--accent-cyan)] font-bold" title={t.typePiecesTitle(2)}>{summary[2]}</span>
                  <span className="text-[var(--text-muted)]">/</span>
                  <span className="text-[var(--accent-teal)] font-bold" title={t.typePiecesTitle(3)}>{summary[3]}</span>
                  <span className="text-[var(--text-muted)]">/</span>
                  <span className="text-[var(--accent-amber)] font-bold" title={t.typePiecesTitle(4)}>{summary[4]}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {layouts.length > 200 && (
        <div className="py-4 text-center">
          <span className="inline-block rounded-full bg-[var(--surface-card)] px-3.5 py-1 text-xs text-[var(--text-secondary)] tabular-nums">
            {t.showingFirstLimit(200, layouts.length.toLocaleString(locale))}
          </span>
        </div>
      )}
    </div>
  );
}
