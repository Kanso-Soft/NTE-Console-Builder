import { Keyboard } from 'lucide-react';
import ModalShell from './ModalShell';
import { useI18n } from '../i18n';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
  category: string;
}

export default function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  const { t } = useI18n();

  const shortcuts: ShortcutItem[] = [
    { keys: ['Space'], description: t.shortcutGenerate, category: t.shortcutCatActions },
    { keys: ['Ctrl', 'S'], description: t.shortcutPresets, category: t.shortcutCatActions },
    { keys: ['Ctrl', 'B'], description: t.shortcutSidebar, category: t.shortcutCatActions },
    { keys: ['1'], description: t.shortcutModeEdit, category: t.shortcutCatModes },
    { keys: ['2'], description: t.shortcutModePreview, category: t.shortcutCatModes },
    { keys: ['3'], description: t.shortcutModeGallery, category: t.shortcutCatModes },
    { keys: ['←', '→'], description: t.shortcutNavPrevNext, category: t.shortcutCatNavigation },
    { keys: ['Home', 'End'], description: t.shortcutNavHomeEnd, category: t.shortcutCatNavigation },
    { keys: ['?'], description: t.shortcutHelp, category: t.shortcutCatSystem },
    { keys: ['Esc'], description: t.shortcutEsc, category: t.shortcutCatSystem },
  ];

  const categories = Array.from(new Set(shortcuts.map((s) => s.category)));

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.shortcutsTitle}
      subtitle={t.shortcutsSubtitle}
      icon={<Keyboard size={18} />}
      iconClassName="bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)] shadow-glow-cyan"
      maxWidthClass="max-w-lg"
      closeLabel={t.closeShortcutsAria}
      footer={
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>
            {t.shortcutsPressPart1}{' '}
            <kbd className="font-mono text-[var(--accent-cyan)] font-bold">Esc</kbd>{' '}
            {t.shortcutsPressPart2}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="subtle-button h-8 px-4 rounded-xl font-semibold text-xs"
          >
            {t.shortcutsGotIt}
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {categories.map((category) => (
          <div key={category} className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-cyan)] font-mono">
              {category}
            </p>
            <div className="space-y-1 rounded-xl bg-[var(--surface-card)] p-2">
              {shortcuts.filter((s) => s.category === category).map((shortcut) => (
                <div
                  key={shortcut.description}
                  className="flex items-center justify-between gap-3 py-1.5 px-2 rounded-lg hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <span className="text-sm text-[var(--text-primary)]">{shortcut.description}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {shortcut.keys.map((k) => (
                      <kbd
                        key={k}
                        className="inline-flex h-6 min-w-[24px] items-center justify-center px-2 rounded-md bg-[var(--surface-input)] border border-[var(--border-hover)] text-xs font-mono font-bold text-[var(--accent-cyan)] shadow-sm"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}
