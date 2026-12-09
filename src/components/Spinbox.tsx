import React, { memo, useState, useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useI18n } from '../i18n';

interface SpinboxProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  width?: string;
  disabled?: boolean;
}

function Spinbox({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  width = "w-[92px]",
  disabled = false,
}: SpinboxProps) {
  const { t } = useI18n();
  const [localValue, setLocalValue] = useState(String(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setLocalValue(String(value));
    }
  }, [value]);

  const handleDec = () => {
    if (disabled) return;
    onChange(Math.max(min, value - step));
  };

  const handleInc = () => {
    if (disabled) return;
    onChange(Math.min(max, value + step));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalValue(e.target.value);
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    const parsed = parseInt(localValue, 10);
    if (isNaN(parsed) || localValue.trim() === '') {
      onChange(min);
      setLocalValue(String(min));
    } else {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(clamped);
      setLocalValue(String(clamped));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleInc();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleDec();
    }
  };

  const isMin = value <= min;
  const isMax = value >= max;

  return (
    <div
      className={`inline-flex items-center h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-input)] transition-all duration-150 hover:border-[var(--border-hover)] focus-within:border-[var(--accent-cyan)] focus-within:ring-1 focus-within:ring-[var(--accent-cyan)]/50 ${width} ${
        disabled ? 'opacity-40 pointer-events-none' : ''
      }`}
    >
      <button
        type="button"
        onClick={handleDec}
        disabled={isMin || disabled}
        aria-label={t.spinboxDecreaseAria}
        className={`w-7 h-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:bg-[var(--surface-hover)] border-r border-[var(--border-subtle)] transition-colors shrink-0 ${
          isMin ? 'opacity-20 cursor-not-allowed hover:bg-transparent hover:text-[var(--text-muted)]' : 'cursor-pointer active:scale-95'
        }`}
      >
        <Minus size={13} strokeWidth={2.5} />
      </button>

      <input
        type="text"
        inputMode="numeric"
        value={localValue}
        onChange={handleInputChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        className="w-full min-w-0 bg-transparent text-center font-mono text-sm font-bold text-[var(--text-primary)] outline-none tabular-nums px-1 leading-none"
      />

      <button
        type="button"
        onClick={handleInc}
        disabled={isMax || disabled}
        aria-label={t.spinboxIncreaseAria}
        className={`w-7 h-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:bg-[var(--surface-hover)] border-l border-[var(--border-subtle)] transition-colors shrink-0 ${
          isMax ? 'opacity-20 cursor-not-allowed hover:bg-transparent hover:text-[var(--text-muted)]' : 'cursor-pointer active:scale-95'
        }`}
      >
        <Plus size={13} strokeWidth={2.5} />
      </button>
    </div>
  );
}

export default memo(Spinbox);
