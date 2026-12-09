import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Palette } from 'lucide-react';
import { THEMES, ThemeDefinition, VibrancyEffect } from '../themes';
import { MODULE_SKINS } from '../moduleSkins';
import { useI18n } from '../i18n';

interface ThemeSelectorProps {
  currentThemeId: string;
  onThemeChange: (themeId: string) => void;
  windowEffect?: VibrancyEffect;
  onWindowEffectChange?: (effect: VibrancyEffect) => void;
  currentSkinId?: string;
  onSkinChange?: (skinId: string) => void;
  align?: 'left' | 'right';
}

export default function ThemeSelector({
  currentThemeId,
  onThemeChange,
  windowEffect = 'mica',
  onWindowEffectChange,
  currentSkinId,
  onSkinChange,
  align = 'left',
}: ThemeSelectorProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'theme' | 'skin'>('theme');
  const containerRef = useRef<HTMLDivElement>(null);

  const activeTheme: ThemeDefinition =
    THEMES.find((theme) => theme.id === currentThemeId) || THEMES[0];
  const activeThemeName = t.themeNames[activeTheme.id] ?? activeTheme.name;

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative inline-block z-40">
      {/* Trigger Button Pill */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-hover)] hover:bg-[var(--surface-hover)] transition-all duration-150 cursor-pointer shadow-xs active:scale-95 select-none"
        title={t.changeThemeTitle}
        aria-label={t.themeSelectorAria}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="text-xs select-none" role="img" aria-hidden="true">
          {activeTheme.icon}
        </span>
        <span className="font-semibold tracking-tight whitespace-nowrap text-xs max-w-[100px] truncate">
          {activeThemeName}
        </span>
        <ChevronDown
          size={12}
          className={`shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[var(--accent-cyan)]' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} mt-1.5 w-[356px] max-w-[92vw] max-h-[480px] overflow-y-auto rounded-2xl bg-[var(--surface-elevated)] p-1.5 shadow-soft-elevated backdrop-blur-2xl custom-scrollbar animate-in fade-in zoom-in-95 duration-100 z-50`}
          role="listbox"
        >
          {/* Tabs header if onSkinChange is provided */}
          {onSkinChange ? (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--surface-input)] rounded-xl mb-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('theme')}
                className={`py-1 text-xs font-semibold rounded-lg transition-all text-center cursor-pointer select-none flex items-center justify-center gap-1.5 ${
                  activeTab === 'theme'
                    ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span>🪟</span>
                <span>{t.tabWindowTheme}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('skin')}
                className={`py-1 text-xs font-semibold rounded-lg transition-all text-center cursor-pointer select-none flex items-center justify-center gap-1.5 ${
                  activeTab === 'skin'
                    ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Palette size={12} />
                <span>{t.tabModuleSkins}</span>
              </button>
            </div>
          ) : (
            <div className="px-2.5 py-1.5 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] font-mono">
                {t.colorThemesHeading}
              </span>
            </div>
          )}

          {activeTab === 'theme' ? (
            <>
              <div className="space-y-0.5">
                {THEMES.map((theme) => {
                  const isSelected = theme.id === currentThemeId;
                  const themeName = t.themeNames[theme.id] ?? theme.name;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        onThemeChange(theme.id);
                        setIsOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-100 cursor-pointer select-none ${
                        isSelected
                          ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                      }`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="text-sm shrink-0 select-none" role="img" aria-hidden="true">
                          {theme.icon}
                        </span>
                        <span className={`text-xs truncate ${isSelected ? 'font-bold text-[var(--accent-cyan)]' : 'font-medium text-[var(--text-primary)]'}`}>
                          {themeName}
                        </span>
                      </div>

                      {/* Right side: Color dots + Checkmark slot */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1 shrink-0">
                          {theme.previewColors.map((color, idx) => (
                            <span
                              key={idx}
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span className="flex w-3.5 items-center justify-center shrink-0">
                          {isSelected && (
                            <Check size={13} className="text-[var(--accent-cyan)] font-bold stroke-[3]" />
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Vibrancy Quick Switch (Mica / Acrylic / Solid) */}
              {onWindowEffectChange && (
                <div className="mt-2 pt-1.5 px-2 pb-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] font-mono">
                      {t.windowVibrancyHeading}
                    </span>
                    <span className="text-xs text-[var(--accent-cyan)] font-mono font-semibold uppercase">
                      {windowEffect === 'mica' ? t.vibrancyMica : windowEffect === 'acrylic' ? t.vibrancyAcrylic : t.vibrancySolid}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-[var(--surface-input)] p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => onWindowEffectChange('mica')}
                      className={`py-1 text-xs font-semibold rounded-lg transition-all text-center cursor-pointer select-none ${
                        windowEffect === 'mica'
                          ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/[0.04]'
                      }`}
                      title={t.vibrancyMicaShortTooltip}
                    >
                      {t.vibrancyMica}
                    </button>
                    <button
                      type="button"
                      onClick={() => onWindowEffectChange('acrylic')}
                      className={`py-1 text-xs font-semibold rounded-lg transition-all text-center cursor-pointer select-none ${
                        windowEffect === 'acrylic'
                          ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/[0.04]'
                      }`}
                      title={t.vibrancyAcrylicTooltip}
                    >
                      {t.vibrancyAcrylic}
                    </button>
                    <button
                      type="button"
                      onClick={() => onWindowEffectChange('none')}
                      className={`py-1 text-xs font-semibold rounded-lg transition-all text-center cursor-pointer select-none ${
                        windowEffect === 'none'
                          ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/[0.04]'
                      }`}
                      title={t.vibrancySolidTooltip}
                    >
                      {t.vibrancySolid}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Module Skins Tab */
            <div className="space-y-0.5">
              <div className="px-2 py-1 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] font-mono">
                  {t.polyominoFamiliesHeading}
                </span>
              </div>
              {MODULE_SKINS.map((skin) => {
                const isSelected = skin.id === currentSkinId;
                const skinName = t.skinNames[skin.id] ?? skin.name;
                const skinDesc = t.skinDescriptions[skin.id] ?? skin.description;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => {
                      if (onSkinChange) onSkinChange(skin.id);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-100 cursor-pointer select-none ${
                      isSelected
                        ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] font-bold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-sm shrink-0 select-none" role="img" aria-hidden="true">
                        {skin.icon}
                      </span>
                      <div className="min-w-0 flex-1 flex flex-col">
                        <span
                          className={`text-xs truncate ${
                            isSelected
                              ? 'font-bold text-[var(--accent-cyan)]'
                              : 'font-medium text-[var(--text-primary)]'
                          }`}
                        >
                          {skinName}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                          {skinDesc}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 rounded-full px-1.5 py-0.5 bg-black/30">
                        {skin.previewColors.map((color, idx) => (
                          <span
                            key={idx}
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: color }}
                            title={t.typeFamilyColorTitle(idx + 2)}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      <span className="flex w-3.5 items-center justify-center shrink-0">
                        {isSelected && (
                          <Check
                            size={13}
                            className="text-[var(--accent-cyan)] font-bold stroke-[3]"
                          />
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
