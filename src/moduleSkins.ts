export interface ModuleSkin {
  id: string;
  name: string;
  icon: string;
  description: string;
  // [Type 2, Type 3, Type 4] sample colors for swatches
  previewColors: [string, string, string];
  // 12 hex colors matching SHAPES (0..1: Type 2, 2..7: Type 3, 8..11: Type 4)
  colors: string[];
  badgeStyles: {
    2: string;
    3: string;
    4: string;
  };
}

export const DEFAULT_MODULE_SKIN_ID = 'cyber-matrix';

export const MODULE_SKINS: ModuleSkin[] = [
  {
    id: 'cyber-matrix',
    name: 'Cyber Matrix',
    icon: '💎',
    description: 'Electric Sky Blue, Lush Emerald & Royal Amethyst',
    previewColors: ['#38bdf8', '#10b981', '#c084fc'],
    colors: [
      // Type 2 (2 cells) — Sky & Sapphire
      '#38bdf8', // 0 (1x2): Sky Blue
      '#0284c7', // 1 (2x1): Ocean Sapphire
      // Type 3 (3 cells) — Emerald & Mint
      '#10b981', // 2 (1x3): Luminous Emerald
      '#059669', // 3 (3x1): Deep Jade
      '#34d399', // 4 (L1): Spring Mint
      '#047857', // 5 (L2): Forest Emerald
      '#2dd4bf', // 6 (C1): Radiant Seafoam
      '#0f766e', // 7 (C2): Deep Marine Teal
      // Type 4 (4 cells) — Violet & Amethyst
      '#c084fc', // 8 (4x1): Radiant Orchid
      '#8b5cf6', // 9 (1x4): Royal Violet
      '#d946ef', // 10 (Z): Electric Amethyst
      '#7c3aed', // 11 (S): Deep Velvet Violet
    ],
    badgeStyles: {
      2: 'bg-sky-500/15 text-sky-400',
      3: 'bg-emerald-500/15 text-emerald-400',
      4: 'bg-purple-500/15 text-purple-400',
    },
  },
  {
    id: 'tokyo-synth',
    name: 'Tokyo Synthwave',
    icon: '🌌',
    description: 'Neon Flamingo Rose, Electric Cyan & Sunset Gold',
    previewColors: ['#fb7185', '#22d3ee', '#fbbf24'],
    colors: [
      // Type 2 (2 cells) — Flamingo Rose
      '#fb7185', // 0 (1x2): Vivid Rose
      '#e11d48', // 1 (2x1): Deep Crimson Rose
      // Type 3 (3 cells) — Electric Cyan & Blue
      '#22d3ee', // 2 (1x3): Neon Cyan
      '#0891b2', // 3 (3x1): Deep Aqua
      '#38bdf8', // 4 (L1): Glacial Sky
      '#0284c7', // 5 (L2): Deep Cerulean
      '#06b6d4', // 6 (C1): Cyan Glow
      '#0e7490', // 7 (C2): Marine Cyan
      // Type 4 (4 cells) — Sunset Gold & Amber
      '#fbbf24', // 8 (4x1): Radiant Gold
      '#d97706', // 9 (1x4): Amber Topaz
      '#f59e0b', // 10 (Z): Sunset Ochre
      '#b45309', // 11 (S): Burnished Bronze
    ],
    badgeStyles: {
      2: 'bg-rose-500/15 text-rose-400',
      3: 'bg-cyan-500/15 text-cyan-400',
      4: 'bg-amber-500/15 text-amber-400',
    },
  },
  {
    id: 'nordic-aurora',
    name: 'Nordic Aurora',
    icon: '❄️',
    description: 'Polar Frost Ice, Borealis Pine & Deep Ultramarine',
    previewColors: ['#a5f3fc', '#4ade80', '#818cf8'],
    colors: [
      // Type 2 (2 cells) — Polar Glacial Ice
      '#a5f3fc', // 0 (1x2): Glacial Frost
      '#38bdf8', // 1 (2x1): Arctic Blue
      // Type 3 (3 cells) — Aurora Borealis Green
      '#4ade80', // 2 (1x3): Aurora Lime
      '#16a34a', // 3 (3x1): Scandinavian Pine
      '#86efac', // 4 (L1): Spring Lichen
      '#15803d', // 5 (L2): Forest Fjord
      '#22c55e', // 6 (C1): Northern Spruce
      '#14532d', // 7 (C2): Midnight Taiga
      // Type 4 (4 cells) — Arctic Midnight Ultramarine
      '#818cf8', // 8 (4x1): Soft Indigo
      '#4f46e5', // 9 (1x4): Royal Ultramarine
      '#6366f1', // 10 (Z): Polar Iris
      '#3730a3', // 11 (S): Abyssal Deep Sea
    ],
    badgeStyles: {
      2: 'bg-cyan-500/15 text-cyan-300',
      3: 'bg-green-500/15 text-green-400',
      4: 'bg-indigo-500/15 text-indigo-400',
    },
  },
  {
    id: 'solar-ember',
    name: 'Solar Ember',
    icon: '🌋',
    description: 'Molten Gold, Terracotta Magma & Royal Plum',
    previewColors: ['#fde047', '#f87171', '#c084fc'],
    colors: [
      // Type 2 (2 cells) — Molten Gold & Sun
      '#fde047', // 0 (1x2): Bright Solar
      '#ca8a04', // 1 (2x1): Ochre Amber
      // Type 3 (3 cells) — Terracotta Magma & Coral
      '#f87171', // 2 (1x3): Coral Flame
      '#dc2626', // 3 (3x1): Volcanic Crimson
      '#fb923c', // 4 (L1): Amber Magma
      '#c2410c', // 5 (L2): Rust Terracotta
      '#ef4444', // 6 (C1): Molten Ruby
      '#991b1b', // 7 (C2): Deep Basalt Red
      // Type 4 (4 cells) — Royal Plum & Basalt Violet
      '#c084fc', // 8 (4x1): Amethyst Bloom
      '#7e22ce', // 9 (1x4): Deep Imperial Plum
      '#a855f7', // 10 (Z): Velvet Violet
      '#581c87', // 11 (S): Midnight Blackberry
    ],
    badgeStyles: {
      2: 'bg-yellow-500/15 text-yellow-400',
      3: 'bg-red-500/15 text-red-400',
      4: 'bg-purple-500/15 text-purple-400',
    },
  },
  {
    id: 'rose-sunset',
    name: 'Rosé Sunset',
    icon: '🌸',
    description: 'Vintage Peony Rose, Sage Herb & Soft Lavender',
    previewColors: ['#f472b6', '#a3e635', '#c4b5fd'],
    colors: [
      // Type 2 (2 cells) — Vintage Peony Rose
      '#f472b6', // 0 (1x2): Pastel Peony
      '#db2777', // 1 (2x1): Deep Damask Rose
      // Type 3 (3 cells) — Sage & Meadow Herb
      '#a3e635', // 2 (1x3): Crisp Meadow
      '#65a30d', // 3 (3x1): Olive Sage
      '#bef264', // 4 (L1): Tender Grass
      '#4d7c0f', // 5 (L2): Evergreen Moss
      '#84cc16', // 6 (C1): Herbal Green
      '#3f6212', // 7 (C2): Ancient Oak
      // Type 4 (4 cells) — Soft Lavender & Lilac
      '#c4b5fd', // 8 (4x1): French Lavender
      '#7c3aed', // 9 (1x4): Royal Lilac
      '#a78bfa', // 10 (Z): Soft Iris
      '#5b21b6', // 11 (S): Twilight Shadow
    ],
    badgeStyles: {
      2: 'bg-pink-500/15 text-pink-400',
      3: 'bg-lime-500/15 text-lime-400',
      4: 'bg-violet-500/15 text-violet-400',
    },
  },
  {
    id: 'obsidian-titanium',
    name: 'Obsidian Titanium',
    icon: '📐',
    description: 'Platinum Silver, Tactical Slate & Laser Cyan Accent',
    previewColors: ['#cbd5e1', '#64748b', '#38bdf8'],
    colors: [
      // Type 2 (2 cells) — Platinum Silver
      '#f1f5f9', // 0 (1x2): Pure Platinum
      '#94a3b8', // 1 (2x1): Frosted Silver
      // Type 3 (3 cells) — Tactical Slate & Steel
      '#64748b', // 2 (1x3): Medium Steel
      '#334155', // 3 (3x1): Gunmetal Steel
      '#cbd5e1', // 4 (L1): Brushed Aluminum
      '#1e293b', // 5 (L2): Dark Slate
      '#475569', // 6 (C1): Carbon Slate
      '#0f172a', // 7 (C2): Obsidian Black
      // Type 4 (4 cells) — High-Vibrancy Laser Cyan Accent
      '#38bdf8', // 8 (4x1): Laser Cyan
      '#0284c7', // 9 (1x4): Deep Electric Blue
      '#00f2fe', // 10 (Z): Neon Pulse
      '#0369a1', // 11 (S): Oceanic Sapphire
    ],
    badgeStyles: {
      2: 'bg-slate-300/15 text-slate-300',
      3: 'bg-slate-600/20 text-slate-400',
      4: 'bg-cyan-500/15 text-cyan-400',
    },
  },
  {
    id: 'candy-arcade',
    name: 'Candy Arcade',
    icon: '🍬',
    description: 'Mint Bubblegum, Juicy Tangerine & Grape Berry',
    previewColors: ['#2dd4bf', '#fb923c', '#e879f9'],
    colors: [
      // Type 2 (2 cells) — Mint Bubblegum
      '#2dd4bf', // 0 (1x2): Mint Candy
      '#0d9488', // 1 (2x1): Deep Sea Mint
      // Type 3 (3 cells) — Juicy Tangerine & Mango
      '#fb923c', // 2 (1x3): Sweet Mango
      '#ea580c', // 3 (3x1): Fresh Tangerine
      '#fdba74', // 4 (L1): Peach Sorbet
      '#c2410c', // 5 (L2): Blood Orange
      '#f97316', // 6 (C1): Apricot Glaze
      '#9a3412', // 7 (C2): Caramel Orange
      // Type 4 (4 cells) — Grape Berry Soda
      '#e879f9', // 8 (4x1): Berry Soda
      '#a21caf', // 9 (1x4): Blackberry Grape
      '#f0abfc', // 10 (Z): Cotton Candy
      '#701a75', // 11 (S): Deep Plum Jam
    ],
    badgeStyles: {
      2: 'bg-teal-500/15 text-teal-400',
      3: 'bg-orange-500/15 text-orange-400',
      4: 'bg-fuchsia-500/15 text-fuchsia-400',
    },
  },
];

export function getModuleSkin(skinId?: string): ModuleSkin {
  return MODULE_SKINS.find((s) => s.id === skinId) || MODULE_SKINS[0];
}
