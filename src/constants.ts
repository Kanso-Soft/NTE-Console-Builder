export interface Shape {
  id: number;
  name: string;
  type: number;
  variant: number;
  cells: [number, number][];
}

export const SHAPES: Shape[] = [
  // Type II (2 cells)
  { id: 0, name: "Type 2-1", type: 2, variant: 1, cells: [[0, 0], [0, 1]] },
  { id: 1, name: "Type 2-2", type: 2, variant: 2, cells: [[0, 0], [1, 0]] },
  // Type III (3 cells)
  { id: 2, name: "Type 3-1", type: 3, variant: 1, cells: [[0, 0], [0, 1], [0, 2]] },
  { id: 3, name: "Type 3-2", type: 3, variant: 2, cells: [[0, 0], [1, 0], [2, 0]] },
  { id: 4, name: "Type 3-3", type: 3, variant: 3, cells: [[0, 0], [1, 0], [0, 1]] },
  { id: 5, name: "Type 3-4", type: 3, variant: 4, cells: [[1, 0], [0, 1], [1, 1]] },
  { id: 6, name: "Type 3-5", type: 3, variant: 5, cells: [[0, 0], [0, 1], [1, 1]] },
  { id: 7, name: "Type 3-6", type: 3, variant: 6, cells: [[0, 0], [1, 0], [1, 1]] },
  // Type IV (4 cells)
  { id: 8, name: "Type 4-1", type: 4, variant: 1, cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: 9, name: "Type 4-2", type: 4, variant: 2, cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { id: 10, name: "Type 4-3", type: 4, variant: 3, cells: [[1, 0], [1, 1], [0, 1], [0, 2]] },
  { id: 11, name: "Type 4-4", type: 4, variant: 4, cells: [[0, 1], [1, 1], [1, 0], [2, 0]] },
];

export const COLORS = [
  // Type 2 (2 cells) — Electric Sky Blue & Ocean Sapphire
  "#38bdf8", // Shape 0 (1x2): Sky Blue
  "#0284c7", // Shape 1 (2x1): Ocean Sapphire

  // Type 3 (3 cells) — Emerald, Mint & Teal Family
  "#10b981", // Shape 2 (1x3): Luminous Emerald
  "#059669", // Shape 3 (3x1): Deep Jade
  "#34d399", // Shape 4 (L-shape 1): Spring Mint
  "#047857", // Shape 5 (L-shape 2): Forest Emerald
  "#2dd4bf", // Shape 6 (Corner 1): Radiant Seafoam
  "#0f766e", // Shape 7 (Corner 2): Deep Marine Teal

  // Type 4 (4 cells) — Violet, Orchid & Amethyst Family
  "#c084fc", // Shape 8 (4x1): Radiant Orchid
  "#8b5cf6", // Shape 9 (1x4): Royal Violet
  "#d946ef", // Shape 10 (Z-shape): Electric Amethyst
  "#7c3aed", // Shape 11 (S-shape): Deep Velvet Violet
];
