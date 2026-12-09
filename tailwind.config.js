/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Deep obsidian / cyber dark backgrounds
        background: "#080c15",
        surface: "#0e1322",
        surfaceElevated: "#141a2e",
        surfaceHover: "#1a223c",
        surfaceInput: "#0a0e1a",
        
        // Borders
        borderDark: "rgba(255, 255, 255, 0.07)",
        borderLight: "rgba(255, 255, 255, 0.14)",
        borderHighlight: "rgba(0, 229, 255, 0.35)",
        
        // Accents
        accentCyan: "#00e5ff",
        accentBlue: "#2563eb",
        accentIndigo: "#6366f1",
        accentTurquoise: "#00f0be",
        accentPurple: "#8b5cf6",
        accentPink: "#f43f5e",
        accentAmber: "#f59e0b",
        accentEmerald: "#10b981",
        
        // Semantic Ink tokens for crisp readability
        ink: {
          hi: "#f8fafc",      // 95% pure white
          mid: "#94a3b8",     // Slate 400
          low: "#64748b",     // Slate 500
          faint: "#475569",   // Slate 600
        }
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
      spacing: {
        '8.5': '2.125rem', // 34px
      },
      boxShadow: {
        'soft-card': '0 8px 24px -4px rgba(0, 0, 0, 0.4), 0 2px 6px -1px rgba(0, 0, 0, 0.25)',
        'soft-elevated': '0 16px 36px -4px rgba(0, 0, 0, 0.55), 0 4px 12px -2px rgba(0, 0, 0, 0.3)',
        'glow-cyan': '0 0 20px rgba(0, 229, 255, 0.3)',
        'glow-indigo': '0 0 20px rgba(99, 102, 241, 0.3)',
        'inner-bevel': 'inset 0 1px 0 rgba(255, 255, 255, 0.1)',
      }
    },
  },
  plugins: [],
}
