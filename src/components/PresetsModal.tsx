import React, { useState, useMemo } from 'react';
import { Bookmark, FolderUp, Download, Trash2, Search, Check, Save } from 'lucide-react';
import ModalShell from './ModalShell';
import { useI18n } from '../i18n';

interface PresetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  presets: Record<string, unknown>;
  currentCols: number;
  currentRows: number;
  onLoadPreset: (name: string) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (name: string) => void;
  onImportPresets: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onExportPresets: () => void;
}

export default function PresetsModal({
  isOpen,
  onClose,
  presets,
  currentCols,
  currentRows,
  onLoadPreset,
  onSavePreset,
  onDeletePreset,
  onImportPresets,
  onExportPresets,
}: PresetsModalProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [newPresetName, setNewPresetName] = useState('');

  const presetList = useMemo(() => {
    const keys = Object.keys(presets).sort();
    if (!search.trim()) return keys;
    return keys.filter((k) => k.toLowerCase().includes(search.toLowerCase()));
  }, [presets, search]);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.presetManagerTitle}
      subtitle={t.presetManagerSubtitle}
      icon={<Bookmark size={18} />}
      iconClassName="bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] shadow-glow-cyan"
      maxWidthClass="max-w-xl"
      closeLabel={t.closePresetsModalAria}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <label className="subtle-button h-9 rounded-xl justify-center cursor-pointer text-xs font-semibold">
            <FolderUp size={14} />
            <span>{t.importJson}</span>
            <input type="file" accept=".json" className="hidden" onChange={onImportPresets} />
          </label>
          <button
            type="button"
            className="subtle-button h-9 rounded-xl justify-center text-xs font-semibold"
            onClick={onExportPresets}
          >
            <Download size={14} />
            <span>{t.exportAllJson}</span>
          </button>
        </div>
      }
    >
      {/* Save Current as New Preset */}
      <div className="rounded-xl bg-[var(--surface-card)] p-3 mb-3">
        <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2 tabular-nums">
          {t.saveCurrentBoard(currentCols, currentRows)}
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder={t.enterPresetNamePlaceholder}
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newPresetName.trim()) {
                onSavePreset(newPresetName.trim());
                setNewPresetName('');
              }
            }}
            className="control-input flex-1 font-mono text-xs"
          />
          <button
            type="button"
            disabled={!newPresetName.trim()}
            onClick={() => {
              onSavePreset(newPresetName.trim());
              setNewPresetName('');
            }}
            className="primary-button h-9 px-4 shrink-0"
          >
            <Save size={14} />
            <span>{t.saveBtn}</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative mb-3">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="text"
          placeholder={t.searchPresetsPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="control-input w-full pl-9 font-sans text-xs"
        />
      </div>

      {/* Presets List */}
      <div className="space-y-2">
        {presetList.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            {search ? t.noPresetsMatchSearch : t.noSavedPresetsYet}
          </div>
        ) : (
          presetList.map((name) => {
            const preset = presets[name] as { cols?: number; rows?: number } | undefined;
            return (
              <div
                key={name}
                className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3 hover:bg-[var(--surface-elevated)] transition-colors duration-150"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--text-primary)] font-mono">{name}</p>
                  <p className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                    {preset?.cols && preset?.rows ? t.footerGridSize(preset.cols, preset.rows) : t.customMatrixLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    className="subtle-button h-8 px-3 font-semibold text-xs"
                    onClick={() => {
                      onLoadPreset(name);
                      onClose();
                    }}
                  >
                    <Check size={13} />
                    <span>{t.loadButton}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-button danger h-8 w-8"
                    title={t.deletePresetTitle}
                    aria-label={t.deletePresetAria(name)}
                    onClick={() => onDeletePreset(name)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </ModalShell>
  );
}
