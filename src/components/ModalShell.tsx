import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconClassName?: string;
  maxWidthClass?: string;
  closeLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Canonical desktop modal shell implementing consistent backdrop, viewport
 * ceiling (85vh / 90vw), fixed header/footer, scrollable body, and >= 32px close target.
 */
export default function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  iconClassName = 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] border-[var(--border-accent)]',
  maxWidthClass = 'max-w-xl',
  closeLabel,
  footer,
  children,
}: ModalShellProps) {
  const { t } = useI18n();
  if (!isOpen) return null;
  const resolvedCloseLabel = closeLabel ?? t.closeModalAria;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidthClass} max-w-[90vw] max-h-[85vh] flex flex-col bg-[var(--surface-base)] shadow-soft-elevated rounded-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 bg-[var(--surface-card)] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}>
              {icon}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                {title}
              </h2>
              {subtitle && (
                <p className="truncate text-xs text-[var(--text-secondary)]">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            className="icon-button h-8 w-8 shrink-0"
            aria-label={resolvedCloseLabel}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5">
          {children}
        </div>

        {/* Optional Fixed Footer */}
        {footer && (
          <div className="shrink-0 bg-[var(--surface-card)] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
