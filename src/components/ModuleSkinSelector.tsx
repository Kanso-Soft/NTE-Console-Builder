import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Palette } from 'lucide-react';
import { MODULE_SKINS, ModuleSkin, getModuleSkin } from '../moduleSkins';
import { useI18n } from '../i18n';

interface ModuleSkinSelectorProps {
  currentSkinId: string;
  onSkinChange: (skinId: string) => void;
  compact?: boolean;
}

export default function ModuleSkinSelector({
  currentSkinId,
  onSkinChange,
  compact = false,
}: ModuleSkinSelectorProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeSkin: ModuleSkin = getModuleSkin(currentSkinId);
  const activeSkinName = t.skinNames[activeSkin.id] ?? activeSkin.name;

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
    <div ref={containerRef} className="relative inline-block z-30">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-hover)] hover:bg-[var(--surface-hover)] transition-all duration-150 cursor-pointer shadow-xs active:scale-95 select-none"
        title={t.changeSkinTitle}
        aria-label={t.skinSelectorAria}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <Palette size={13} className="text-[var(--accent-cyan)] shrink-0" />
        <span className="font-semibold tracking-tight whitespace-nowrap text-xs">
          {compact ? activeSkinName.split(' ')[0] : activeSkinName}
        </span>

        {/* 3-segment color swatch */}
        <div className="flex items-center gap-0.5 ml-0.5 rounded-full p-0.5 bg-black/25 shrink-0">
          {activeSkin.previewColors.map((col, idx) => (
            <span
              key={idx}
              className="inline-block h-2 w-2 rounded-full shadow-xs"
              style={{ backgroundColor: col }}
              aria-hidden="true"
            />
          ))}
        </div>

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
          className="absolute right-0 mt-1.5 w-[356px] max-w-[90vw] max-h-[460px] overflow-y-auto rounded-2xl bg-[var(--surface-elevated)] p-1.5 shadow-soft-elevated backdrop-blur-2xl custom-scrollbar animate-in fade-in zoom-in-95 duration-100 z-50"
          role="listbox"
        >
          <div className="px-2.5 py-1.5 mb-1 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] font-mono">
              {t.moduleColorSkinsHeading}
            </span>
            <span className="text-xs font-mono text-[var(--accent-cyan)] tabular-nums">
              {t.skinsCount(MODULE_SKINS.length)}
            </span>
          </div>

          <div className="space-y-0.5">
            {MODULE_SKINS.map((skin) => {
              const isSelected = skin.id === currentSkinId;
              const skinName = t.skinNames[skin.id] ?? skin.name;
              const skinDesc = t.skinDescriptions[skin.id] ?? skin.description;
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => {
                    onSkinChange(skin.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all duration-100 cursor-pointer select-none ${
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

                  {/* Right side: 3-Color family preview + Checkmark slot */}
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
        </div>
      )}
    </div>
  );
}
