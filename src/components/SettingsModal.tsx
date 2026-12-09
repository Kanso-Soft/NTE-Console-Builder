import { Sliders, Cpu, Clock, Minimize2, Layers, Sparkles, Palette, Globe } from 'lucide-react';
import ModalShell from './ModalShell';
import Switch from './Switch';
import Spinbox from './Spinbox';
import ModuleSkinSelector from './ModuleSkinSelector';
import { VibrancyEffect } from '../themes';
import { APP_LANGUAGES, useI18n } from '../i18n';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  useMultithreading: boolean;
  setUseMultithreading: (v: boolean) => void;
  timeout: number;
  setTimeoutVal: (v: number) => void;
  minimizeToTray: boolean;
  setMinimizeToTray: (v: boolean) => void;
  sharpBorders: boolean;
  setSharpBorders: (v: boolean) => void;
  windowEffect?: VibrancyEffect;
  setWindowEffect?: (v: VibrancyEffect) => void;
  currentSkinId?: string;
  onSkinChange?: (skinId: string) => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  useMultithreading,
  setUseMultithreading,
  timeout,
  setTimeoutVal,
  minimizeToTray,
  setMinimizeToTray,
  sharpBorders,
  setSharpBorders,
  windowEffect = 'mica',
  setWindowEffect,
  currentSkinId,
  onSkinChange,
}: SettingsModalProps) {
  const { lang, setLang, t } = useI18n();

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.settingsModalTitle}
      subtitle={t.settingsModalSubtitle}
      icon={<Sliders size={18} />}
      iconClassName="bg-[var(--accent-indigo)]/15 text-[var(--accent-indigo)] shadow-glow-indigo"
      maxWidthClass="max-w-lg"
      closeLabel={t.closeSettingsAria}
      footer={
        <button
          type="button"
          className="primary-button w-full justify-center h-10 font-bold"
          onClick={onClose}
        >
          {t.applyAndClose}
        </button>
      }
    >
      <div className="space-y-3">
        {/* Interface Language */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/20 mt-0.5">
              <Globe size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{t.langSectionTitle}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t.langSectionDescription}</p>
            </div>
          </div>
          <div
            data-tauri-drag-region="false"
            className="flex items-center gap-1 bg-[var(--surface-input)] p-1 rounded-xl shrink-0"
            role="group"
            aria-label={t.langAriaLabel}
          >
            {APP_LANGUAGES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLang(item.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  lang === item.id
                    ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title={item.label}
                aria-pressed={lang === item.id}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Multithreaded Solver */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[var(--accent-teal)]/10 text-[var(--accent-teal)] border border-[var(--accent-teal)]/20 mt-0.5">
              <Cpu size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{t.parallelMultithreadingLabel}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t.parallelMultithreadingDesc}</p>
            </div>
          </div>
          <Switch checked={useMultithreading} onChange={setUseMultithreading} />
        </div>

        {/* Solver Timeout */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[var(--accent-amber)]/10 text-[var(--accent-amber)] border border-[var(--accent-amber)]/20 mt-0.5">
              <Clock size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{t.maxTimeoutLabel}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t.maxTimeoutDesc}</p>
            </div>
          </div>
          <Spinbox value={timeout} onChange={setTimeoutVal} min={1} max={300} width="w-[88px]" />
        </div>

        {/* Minimize to Tray */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/20 mt-0.5">
              <Minimize2 size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{t.minimizeToTrayLabel}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t.keepInBackgroundDesc}</p>
            </div>
          </div>
          <Switch checked={minimizeToTray} onChange={setMinimizeToTray} />
        </div>

        {/* Solid Polyomino Rendering */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[var(--accent-indigo)]/10 text-[var(--accent-indigo)] border border-[var(--accent-indigo)]/20 mt-0.5">
              <Layers size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{t.solidPolyominoLabel}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t.solidPolyominoDesc}</p>
            </div>
          </div>
          <Switch checked={sharpBorders} onChange={setSharpBorders} />
        </div>

        {/* Polyomino Module Skin */}
        {onSkinChange && currentSkinId && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/20 mt-0.5">
                <Palette size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">{t.moduleSkinLabel}</p>
                <p className="text-xs text-[var(--text-secondary)]">{t.moduleSkinDesc}</p>
              </div>
            </div>
            <ModuleSkinSelector currentSkinId={currentSkinId} onSkinChange={onSkinChange} />
          </div>
        )}

        {/* Window Vibrancy Effect (Mica & Acrylic) */}
        {setWindowEffect && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-card)] p-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/20 mt-0.5">
                <Sparkles size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">{t.windowVibrancyTitle}</p>
                <p className="text-xs text-[var(--text-secondary)]">{t.windowVibrancyDesc}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 bg-[var(--surface-input)] p-1 rounded-xl shrink-0">
              {(['mica', 'acrylic', 'none'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setWindowEffect(mode)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    windowEffect === mode
                      ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  title={
                    mode === 'mica'
                      ? t.vibrancyMicaTooltip
                      : mode === 'acrylic'
                      ? t.vibrancyAcrylicTooltip
                      : t.vibrancySolidTooltip
                  }
                >
                  {mode === 'mica' ? t.vibrancyMica : mode === 'acrylic' ? t.vibrancyAcrylic : t.vibrancySolid}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
