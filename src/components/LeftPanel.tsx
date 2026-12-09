import React, { memo, useCallback, useEffect, useState, useMemo } from 'react';
import { 
  Download, 
  FolderUp, 
  Save, 
  Trash2, 
  X, 
  Sliders, 
  Grid3X3, 
  Boxes, 
  Cpu, 
  Bookmark, 
  ChevronDown, 
  RotateCcw, 
  Sparkles, 
  ExternalLink,
  Square
} from 'lucide-react';
import { Shape, SHAPES, COLORS } from '../constants';
import Spinbox from './Spinbox';
import MiniCanvas from './MiniCanvas';
import Switch from './Switch';
import CustomSelect from './CustomSelect';
import { useI18n } from '../i18n';

interface ModuleRowProps {
  shape: Shape;
  count: number;
  isExcluded: boolean;
  setSpecificCounts: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  onToggleExclude: (shapeId: number) => void;
  color?: string;
}

const ModuleRow = memo(function ModuleRow({
  shape,
  count,
  isExcluded,
  setSpecificCounts,
  onToggleExclude,
  color,
}: ModuleRowProps) {
  const { t } = useI18n();
  const shapeName = t.shapeName(shape.type, shape.variant);
  const handleChange = useCallback(
    (value: number) => setSpecificCounts((previous) => ({ ...previous, [shape.id]: value })),
    [shape.id, setSpecificCounts],
  );

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 transition-colors ${
        isExcluded ? 'bg-rose-500/[0.08]' : 'hover:bg-[var(--surface-hover)]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onToggleExclude(shape.id)}
          className="group relative shrink-0 cursor-pointer select-none rounded-lg transition-transform hover:scale-105 active:scale-95 focus:outline-none"
          title={
            isExcluded
              ? t.shapeExcludedTitle(shapeName)
              : t.shapeClickToExcludeTitle(shapeName)
          }
          aria-label={t.shapeToggleExcludeAria(shapeName)}
        >
          <div className={isExcluded ? 'opacity-35 grayscale contrast-125 transition-opacity' : 'transition-opacity'}>
            <MiniCanvas shape={shape} color={color || COLORS[shape.id]} />
          </div>
          {isExcluded && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-rose-950/55 backdrop-blur-[0.5px]">
              <span className="rounded bg-rose-600/95 px-1.5 py-0.5 text-xs font-mono font-black uppercase tracking-wider text-white">
                {t.offBadge}
              </span>
            </div>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-semibold ${isExcluded ? 'text-slate-400 line-through' : 'text-[var(--text-primary)]'}`}>
            {shapeName}
          </p>
          <p className="text-xs text-[var(--text-muted)] font-mono">
            {isExcluded ? <span className="text-rose-400 font-bold">{t.offExcluded}</span> : t.cellsCount(shape.cells.length)}
          </p>
        </div>
      </div>
      <Spinbox value={isExcluded ? 0 : count} onChange={handleChange} min={0} max={20} width="w-[88px]" disabled={isExcluded} />
    </div>
  );
});

interface LeftPanelProps {
  cols: number;
  setCols: (value: number) => void;
  rows: number;
  setRows: (value: number) => void;
  boardMask?: boolean[][];
  specificCounts: Record<number, number>;
  setSpecificCounts: React.Dispatch<React.SetStateAction<Record<number, number>>>;
  excludedShapes: Record<number, boolean>;
  setExcludedShapes: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  generalQuotas: Record<number, string>;
  setGeneralQuotas: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  timeout: number;
  setTimeoutVal: (value: number) => void;
  onGenerate: () => void;
  onCancelGenerate?: () => void;
  onReset: () => void;
  presets: Record<string, unknown>;
  onSavePreset: (name: string) => void;
  onLoadPreset: (name: string) => void;
  onDeletePreset: (name: string) => void;
  onImportPresets: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onExportPresets: () => void;
  useMultithreading: boolean;
  setUseMultithreading: (value: boolean) => void;
  minimizeToTray: boolean;
  setMinimizeToTray: (value: boolean) => void;
  isGenerating: boolean;
  onClose: () => void;
  onOpenPresetsModal?: () => void;
  onOpenSettingsModal?: () => void;
  colors?: string[];
  badgeStyles?: Record<number, string>;
}

const quotaValues = ['0', 'Max', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const moduleGroupsStorageKey = 'nteconsole.setupModuleGroupsOpen';

const loadModuleGroups = () => {
  try {
    const saved = localStorage.getItem(moduleGroupsStorageKey);
    if (!saved) return { 2: true, 3: false, 4: false };
    const parsed = JSON.parse(saved) as Record<number, unknown>;
    return { 2: Boolean(parsed[2]), 3: Boolean(parsed[3]), 4: Boolean(parsed[4]) };
  } catch {
    return { 2: true, 3: false, 4: false };
  }
};

const quickAspects = [
  { c: 5, r: 4, label: '5×4' },
  { c: 6, r: 4, label: '6×4' },
  { c: 7, r: 5, label: '7×5' },
  { c: 8, r: 6, label: '8×6' },
];

export default function LeftPanel({
  cols,
  setCols,
  rows,
  setRows,
  boardMask,
  specificCounts,
  setSpecificCounts,
  excludedShapes,
  setExcludedShapes,
  generalQuotas,
  setGeneralQuotas,
  timeout,
  setTimeoutVal,
  onGenerate,
  onCancelGenerate,
  onReset,
  presets,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  onImportPresets,
  onExportPresets,
  useMultithreading,
  setUseMultithreading,
  minimizeToTray,
  setMinimizeToTray,
  isGenerating,
  onClose,
  onOpenPresetsModal,
  onOpenSettingsModal,
  colors,
  badgeStyles,
}: LeftPanelProps) {
  const { t } = useI18n();
  const [presetName, setPresetName] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('');
  const [moduleGroupsOpen, setModuleGroupsOpen] = useState<Record<number, boolean>>(loadModuleGroups);

  const quotaOptions = useMemo(
    () =>
      quotaValues.map((val) => ({
        value: val,
        label: val === 'Max' ? t.quotaMax : val,
      })),
    [t.quotaMax],
  );

  useEffect(() => {
    localStorage.setItem(moduleGroupsStorageKey, JSON.stringify(moduleGroupsOpen));
  }, [moduleGroupsOpen]);

  useEffect(() => {
    if (selectedPreset && !(selectedPreset in presets)) {
      setSelectedPreset('');
    }
  }, [presets, selectedPreset]);

  // Active cell count helper
  const { totalCells, activeCells } = useMemo(() => {
    const total = cols * rows;
    if (!boardMask) return { totalCells: total, activeCells: total };
    let active = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (boardMask[r]?.[c]) active++;
      }
    }
    return { totalCells: total, activeCells: active };
  }, [cols, rows, boardMask]);

  const presetOptions = useMemo(() => {
    const names = Object.keys(presets).sort();
    return names.map((name) => ({ value: name, label: name }));
  }, [presets]);

  const handleToggleExclude = useCallback(
    (shapeId: number) => {
      setExcludedShapes((prev) => {
        const nextVal = !prev[shapeId];
        if (nextVal) {
          setSpecificCounts((countsPrev) => {
            if (!countsPrev[shapeId]) return countsPrev;
            const nextCounts = { ...countsPrev };
            delete nextCounts[shapeId];
            return nextCounts;
          });
        }
        return { ...prev, [shapeId]: nextVal };
      });
    },
    [setExcludedShapes, setSpecificCounts],
  );

  const handleToggleTypeExclude = useCallback(
    (type: number) => {
      const typeShapes = SHAPES.filter((s) => s.type === type);
      const allOff = typeShapes.every((s) => Boolean(excludedShapes[s.id]));
      setExcludedShapes((prev) => {
        const next = { ...prev };
        for (const s of typeShapes) {
          next[s.id] = !allOff;
        }
        return next;
      });
      if (!allOff) {
        setSpecificCounts((countsPrev) => {
          const nextCounts = { ...countsPrev };
          for (const s of typeShapes) {
            delete nextCounts[s.id];
          }
          return nextCounts;
        });
      }
    },
    [excludedShapes, setExcludedShapes, setSpecificCounts],
  );

  return (
    <div className="panel-shell custom-scrollbar flex h-full flex-col gap-3 overflow-y-auto p-3.5">
      {/* Panel Top Heading */}
      <div className="flex items-center justify-between pb-1">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)]">
            <Sliders size={16} />
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">{t.configTitle}</h2>
            <p className="text-xs text-[var(--text-secondary)]">{t.configSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          className="icon-button lg:hidden"
          aria-label={t.closeConfigAria}
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      {/* Bento Card 1: Presets Studio */}
      <section className="bento-card">
        <div className="section-heading">
          <div className="section-title">
            <Bookmark size={14} className="text-accentCyan" /> {t.presetsStudioTitle}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="section-subtitle font-mono">{t.savedCount(Object.keys(presets).length)}</span>
            {onOpenPresetsModal && (
              <button
                type="button"
                onClick={onOpenPresetsModal}
                className="icon-button h-6 w-6 text-slate-400 hover:text-accentCyan"
                title={t.openPresetsModalTitle}
              >
                <ExternalLink size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Save preset row */}
        <div className="flex gap-2 mb-2">
          <input
            className="control-input h-8.5 min-w-0 flex-1 rounded-lg text-xs font-mono"
            placeholder={t.newPresetPlaceholder}
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
          />
          <button
            type="button"
            className="icon-button accent h-8.5 w-8.5 rounded-lg"
            title={t.savePresetTitle}
            aria-label={t.savePresetAria}
            disabled={!presetName.trim()}
            onClick={() => {
              const name = presetName.trim();
              onSavePreset(name);
              setSelectedPreset(name);
              setPresetName('');
            }}
          >
            <Save size={15} />
          </button>
        </div>

        {/* Load / Delete preset row */}
        <div className="flex gap-2 items-center">
          <CustomSelect
            value={selectedPreset}
            onChange={setSelectedPreset}
            options={presetOptions}
            placeholder={t.selectPresetPlaceholder}
            width="flex-1 min-w-0"
          />
          <button
            type="button"
            className="subtle-button h-8.5 px-3 rounded-lg font-bold shrink-0 text-xs"
            disabled={!selectedPreset}
            onClick={() => onLoadPreset(selectedPreset)}
          >
            {t.loadButton}
          </button>
          <button
            type="button"
            className="icon-button danger h-8.5 w-8.5 rounded-lg shrink-0"
            disabled={!selectedPreset}
            title={t.deleteSelectedPresetTitle}
            aria-label={t.deleteSelectedPresetAria}
            onClick={() => {
              onDeletePreset(selectedPreset);
              setSelectedPreset('');
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>

        {/* Import & Export bar */}
        <div className="grid grid-cols-2 gap-2 mt-3">
          <label className="subtle-button h-8.5 rounded-xl justify-center cursor-pointer text-xs font-semibold">
            <FolderUp size={13} /> {t.importJson}
            <input type="file" accept=".json" className="hidden" onChange={onImportPresets} />
          </label>
          <button
            type="button"
            className="subtle-button h-8.5 rounded-xl justify-center text-xs font-semibold"
            onClick={onExportPresets}
          >
            <Download size={13} /> {t.exportJson}
          </button>
        </div>
      </section>

      {/* Bento Card 2: Area Geometry */}
      <section className="bento-card">
        <div className="section-heading">
          <div className="section-title">
            <Grid3X3 size={14} className="text-[var(--accent-blue)]" /> {t.areaGeometryTitle}
          </div>
          <span className="section-subtitle font-mono tabular-nums">
            {t.activeCellsOfTotal(activeCells, totalCells)}
          </span>
        </div>

        {/* Dimension Spinboxes */}
        <div className="grid grid-cols-2 gap-2.5 mb-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] text-center">{t.columnsLabel}</span>
            <Spinbox value={cols} onChange={setCols} min={1} max={15} width="w-full" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] text-center">{t.rowsLabel}</span>
            <Spinbox value={rows} onChange={setRows} min={1} max={15} width="w-full" />
          </div>
        </div>

        {/* Quick Dimensions Grid */}
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">{t.quickGridLabel}</span>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">{t.gridActiveBadge(cols, rows)}</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {quickAspects.map(({ c, r, label }) => {
              const isActive = cols === c && rows === r;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setCols(c);
                    setRows(r);
                  }}
                  className={`h-8 rounded-lg font-mono text-xs font-bold tabular-nums transition-colors duration-150 flex items-center justify-center cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)]'
                      : 'bg-[var(--surface-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] active:scale-95'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bento Card 3: Modules Library & Quotas */}
      <section className="flex flex-col gap-2">
        <div className="section-heading px-1 mb-0">
          <div className="section-title">
            <Boxes size={14} className="text-accentIndigo" /> {t.moduleConstraintsTitle}
          </div>
          <span className="section-subtitle font-mono">{t.shapesCountBadge(SHAPES.length)}</span>
        </div>

        {[2, 3, 4].map((type) => {
          const shapes = SHAPES.filter((shape) => shape.type === type);
          const totalSpecificForType = shapes.reduce((acc, s) => acc + (excludedShapes[s.id] ? 0 : (specificCounts[s.id] || 0)), 0);
          const excludedInType = shapes.filter((s) => Boolean(excludedShapes[s.id])).length;
          const isTypeOff = shapes.length > 0 && excludedInType === shapes.length;
          const quota = generalQuotas[type] || '0';
          const quotaDisplay = quota === 'Max' ? t.quotaMax : quota;

          return (
            <details
              key={type}
              className="module-group"
              open={moduleGroupsOpen[type]}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open;
                setModuleGroupsOpen((previous) => ({ ...previous, [type]: isOpen }));
              }}
            >
              <summary className="min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer select-none rounded-xl hover:bg-[var(--surface-hover)] transition-colors">
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      handleToggleTypeExclude(type);
                    }}
                    className={`inline-flex h-6 px-2.5 rounded-md text-xs font-bold shrink-0 items-center justify-center whitespace-nowrap transition-opacity hover:opacity-85 active:scale-95 cursor-pointer ${
                      isTypeOff
                        ? 'bg-rose-500/20 text-rose-300'
                        : badgeStyles?.[type] ||
                          (type === 2
                            ? 'bg-sky-500/15 text-sky-400'
                            : type === 3
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-purple-500/15 text-purple-400')
                    }`}
                    title={
                      isTypeOff
                        ? t.typeExcludedTitle(type)
                        : t.typeClickToExcludeTitle(type)
                    }
                  >
                    {t.typeLabel(type)} {isTypeOff ? t.offBadge : ''}
                  </button>
                  <span className="font-semibold text-sm text-[var(--text-primary)] whitespace-nowrap">
                    {t.typeModulesTitle(type)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {excludedInType > 0 && !isTypeOff && (
                    <span className="inline-flex items-center rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-mono font-bold text-rose-300 whitespace-nowrap tabular-nums">
                      -{excludedInType}
                    </span>
                  )}
                  {totalSpecificForType > 0 && (
                    <span className="inline-flex items-center rounded-md bg-[var(--surface-input)] px-2 py-0.5 text-xs font-mono font-bold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                      {t.specCountBadge(totalSpecificForType)}
                    </span>
                  )}
                  {quota !== '0' && (
                    <span className="inline-flex items-center rounded-md bg-[var(--accent-cyan)]/15 px-2 py-0.5 text-xs font-mono font-bold text-[var(--accent-cyan)] whitespace-nowrap tabular-nums">
                      {t.targetQuotaBadge(quotaDisplay)}
                    </span>
                  )}
                  <ChevronDown size={14} className="module-group-chevron shrink-0" />
                </div>
              </summary>

              <div className="space-y-1.5 p-2 pt-1 bg-[var(--surface-base)]/45 rounded-b-xl">
                {/* General Quota Row */}
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] px-2.5 py-2 mb-1">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{t.anyTypeTargetTitle(type)}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{t.totalQuotaHint}</p>
                  </div>
                  <CustomSelect
                    value={quota}
                    onChange={(val) =>
                      setGeneralQuotas((prev) => ({
                        ...prev,
                        [type]: val,
                      }))
                    }
                    options={quotaOptions}
                    width="w-[88px]"
                    align="right"
                    centerValue={true}
                  />
                </div>

                {/* Specific Shape Rows */}
                <div className="space-y-1">
                  {shapes.map((shape) => (
                    <ModuleRow
                      key={shape.id}
                      shape={shape}
                      count={specificCounts[shape.id] || 0}
                      isExcluded={Boolean(excludedShapes[shape.id])}
                      setSpecificCounts={setSpecificCounts}
                      onToggleExclude={handleToggleExclude}
                      color={colors?.[shape.id]}
                    />
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </section>

      {/* Bento Card 4: Compute Engine Settings */}
      <section className="bento-card mt-auto">
        <div className="section-heading">
          <div className="section-title">
            <Cpu size={14} className="text-accentTurquoise" /> {t.engineSystemTitle}
          </div>
          {onOpenSettingsModal && (
            <button
              type="button"
              onClick={onOpenSettingsModal}
              className="icon-button h-6 w-6 text-slate-400 hover:text-accentCyan"
              title={t.openFullSettingsTitle}
            >
              <ExternalLink size={12} />
            </button>
          )}
        </div>

        <div className="flex flex-col gap-3.5">
          <Switch
            checked={useMultithreading}
            onChange={setUseMultithreading}
            label={t.multithreadedSolverLabel}
            description={t.multithreadedSolverDesc}
          />

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{t.timeoutLimitLabel}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t.timeoutLimitDesc}</p>
            </div>
            <Spinbox
              value={timeout}
              onChange={setTimeoutVal}
              min={1}
              max={300}
              width="w-[88px]"
            />
          </div>

          <div>
            <Switch
              checked={minimizeToTray}
              onChange={setMinimizeToTray}
              label={t.minimizeToTrayLabel}
              description={t.minimizeToTrayDesc}
            />
          </div>
        </div>

        {/* Primary Action Button / Cancel Row */}
        {isGenerating ? (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="primary-button h-11 rounded-xl flex-1 font-bold"
              disabled
            >
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              <span>{t.generatingBtn}</span>
            </button>
            {onCancelGenerate && (
              <button
                type="button"
                onClick={onCancelGenerate}
                className="subtle-button danger h-11 px-4 rounded-xl shrink-0 font-bold"
                title={t.stopGenerationTitle}
                aria-label={t.stopGenerationAria}
              >
                <Square size={14} className="fill-current" />
                <span>{t.stopBtn}</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="primary-button h-11 rounded-xl mt-3.5 w-full font-bold"
            onClick={onGenerate}
          >
            <Sparkles size={16} />
            <span>{t.generateLayoutsBtn}</span>
          </button>
        )}

        {/* Reset Settings Button */}
        <button
          type="button"
          className="subtle-button danger h-8.5 rounded-xl mt-2 w-full justify-center text-xs font-semibold"
          disabled={isGenerating}
          onClick={onReset}
        >
          <RotateCcw size={13} /> {t.resetSettingsBtn}
        </button>
      </section>
    </div>
  );
}
