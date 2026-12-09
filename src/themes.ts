export type VibrancyEffect = 'mica' | 'acrylic' | 'none';

export interface ThemeDefinition {
  id: string;
  name: string;
  icon: string;
  previewColors: string[];
  acrylicTint: [number, number, number, number]; // RGBA
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'cyber-slate',
    name: 'Cyber Slate',
    icon: '💎',
    previewColors: ['#0b0f17', '#171d2c', '#38bdf8'],
    acrylicTint: [11, 15, 23, 180],
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    icon: '🌌',
    previewColors: ['#1a1b26', '#24283b', '#7aa2f7'],
    acrylicTint: [26, 27, 38, 180],
  },
  {
    id: 'obsidian-studio',
    name: 'Obsidian Steel',
    icon: '📐',
    previewColors: ['#12151b', '#1a1e27', '#10b981'],
    acrylicTint: [18, 21, 27, 180],
  },
  {
    id: 'nordic-frost',
    name: 'Nordic Polar Frost',
    icon: '❄️',
    previewColors: ['#242933', '#2e3440', '#88c0d0'],
    acrylicTint: [36, 41, 51, 180],
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine Dark',
    icon: '🌸',
    previewColors: ['#191724', '#26233a', '#eb6f92'],
    acrylicTint: [25, 23, 36, 180],
  },
  {
    id: 'fluent-dark',
    name: 'Fluent 2 Dark',
    icon: '🪟',
    previewColors: ['#1b1b1e', '#232327', '#60cdff'],
    acrylicTint: [27, 27, 30, 180],
  },
  {
    id: 'night-owl',
    name: 'Night Owl',
    icon: '🦉',
    previewColors: ['#011627', '#0b2942', '#82aaff'],
    acrylicTint: [1, 22, 39, 180],
  },
  {
    id: 'ayu-mirage',
    name: 'Ayu Mirage',
    icon: '🌅',
    previewColors: ['#1f2430', '#262c3a', '#ffcc66'],
    acrylicTint: [31, 36, 48, 180],
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    icon: '🪵',
    previewColors: ['#282828', '#32302f', '#fabd2f'],
    acrylicTint: [40, 40, 40, 180],
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    icon: '☕',
    previewColors: ['#181825', '#1e1e2e', '#cba6f7'],
    acrylicTint: [24, 24, 37, 180],
  },
  {
    id: 'one-dark-pro',
    name: 'One Dark Pro',
    icon: '⚛️',
    previewColors: ['#282c34', '#2c313a', '#61afef'],
    acrylicTint: [40, 44, 52, 180],
  },
  {
    id: 'kanagawa',
    name: 'Kanagawa',
    icon: '🌊',
    previewColors: ['#1f1f28', '#2a2a37', '#7e9cd8'],
    acrylicTint: [31, 31, 40, 180],
  },
];

export const THEME_STORAGE_KEY = 'nteconsole.theme';
export const VIBRANCY_STORAGE_KEY = 'nteconsole.vibrancy';

export function getStoredTheme(): string {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) || 'cyber-slate';
  } catch {
    return 'cyber-slate';
  }
}

export function setStoredTheme(themeId: string): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
    document.documentElement.setAttribute('data-theme', themeId);
    if (document.body) {
      document.body.setAttribute('data-theme', themeId);
    }
  } catch (error) {
    console.error('Failed to store theme', error);
  }
}

export function getStoredVibrancy(): VibrancyEffect {
  try {
    const val = localStorage.getItem(VIBRANCY_STORAGE_KEY);
    if (val === 'acrylic' || val === 'mica' || val === 'none') {
      return val;
    }
    return 'mica';
  } catch {
    return 'mica';
  }
}

export function setStoredVibrancy(effect: VibrancyEffect): void {
  try {
    localStorage.setItem(VIBRANCY_STORAGE_KEY, effect);
    document.documentElement.setAttribute('data-vibrancy', effect);
    if (document.body) {
      document.body.setAttribute('data-vibrancy', effect);
    }
  } catch (error) {
    console.error('Failed to store vibrancy effect', error);
  }
}

export function getThemeAcrylicTint(themeId: string): [number, number, number, number] {
  const theme = THEMES.find((t) => t.id === themeId);
  return theme?.acrylicTint || [11, 15, 23, 180];
}
