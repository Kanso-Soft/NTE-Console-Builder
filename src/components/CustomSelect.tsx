import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { useI18n } from '../i18n';

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: (string | SelectOption)[];
  placeholder?: string;
  width?: string;
  align?: 'left' | 'right';
  className?: string;
  disabled?: boolean;
  centerValue?: boolean;
  fontMono?: boolean;
}

export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder,
  width = 'w-full',
  align = 'left',
  className = '',
  disabled = false,
  centerValue = false,
  fontMono = false,
}: CustomSelectProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const resolvedPlaceholder = placeholder ?? t.selectPlaceholder;

  const normalizedOptions: SelectOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );

  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  // Close when clicking outside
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

  const handleSelect = useCallback(
    (optValue: string) => {
      onChange(optValue);
      setIsOpen(false);
    },
    [onChange],
  );

  return (
    <div ref={containerRef} className={`relative inline-block ${width} ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex h-8 w-full items-center ${
          centerValue ? 'justify-between px-2' : 'justify-between px-2.5'
        } rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-input)] text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--border-hover)] hover:bg-[var(--surface-hover)] focus-visible:border-[var(--accent-cyan)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/50 active:scale-[0.99] select-none ${
          isOpen ? 'border-[var(--border-accent)] ring-1 ring-[var(--accent-cyan)]/40 bg-[var(--surface-card)]' : ''
        } ${disabled ? 'opacity-40 pointer-events-none' : 'cursor-pointer'}`}
      >
        {centerValue && <div className="w-4 shrink-0" aria-hidden="true" />}
        <span
          className={`min-w-0 flex-1 truncate ${
            centerValue
              ? 'text-center font-mono font-bold text-[var(--text-primary)] text-xs'
              : fontMono
              ? 'text-left font-mono text-xs'
              : 'text-left font-sans text-xs'
          } leading-none`}
        >
          {selectedOption ? (
            selectedOption.label
          ) : (
            <span className="text-[var(--text-muted)] font-sans">{resolvedPlaceholder}</span>
          )}
        </span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
            centerValue ? 'w-4' : ''
          } ${isOpen ? 'rotate-180 text-[var(--accent-cyan)]' : ''}`}
        />
      </button>

      {/* Dropdown Menu Popup */}
      {isOpen && (
        <div
          className={`absolute z-50 mt-1 max-h-56 min-w-full overflow-y-auto rounded-xl border border-[var(--border-hover)] bg-[var(--surface-elevated)] p-1 shadow-soft-elevated backdrop-blur-xl custom-scrollbar ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ minWidth: 'max(100%, 120px)' }}
        >
          {normalizedOptions.length === 0 ? (
            <div className="px-3 py-2 text-center text-xs text-[var(--text-muted)]">{t.noOptions}</div>
          ) : (
            normalizedOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors duration-100 cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] font-bold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check size={12} className="shrink-0 text-[var(--accent-cyan)]" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
