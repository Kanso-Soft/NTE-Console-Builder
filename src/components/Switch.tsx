import React from 'react';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export default function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: SwitchProps) {
  const handleClick = () => {
    if (!disabled) {
      onChange(!checked);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(!checked);
    }
  };

  return (
    <div
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`group flex items-center justify-between gap-3 select-none cursor-pointer outline-none ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      }`}
    >
      {(label || description) && (
        <div className="flex flex-col min-w-0 pr-2">
          {label && (
            <span className="text-sm font-semibold text-slate-200 group-hover:text-white transition-colors truncate">
              {label}
            </span>
          )}
          {description && (
            <span className="text-xs text-slate-400 font-normal leading-tight mt-0.5">
              {description}
            </span>
          )}
        </div>
      )}

      {/* Modern Switch Track & Thumb */}
      <div
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 border ${
          checked
            ? 'bg-[var(--accent-cyan)]/30 border-[var(--border-accent)] shadow-[0_0_10px_rgba(56,189,248,0.2)]'
            : 'bg-[var(--surface-input)] border-[var(--border-subtle)] group-hover:border-[var(--border-hover)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full transition-all duration-200 shadow-sm ${
            checked
              ? 'translate-x-[18px] bg-[var(--accent-cyan)]'
              : 'translate-x-1 bg-[var(--text-muted)] group-hover:bg-[var(--text-secondary)]'
          }`}
        />
      </div>
    </div>
  );
}
