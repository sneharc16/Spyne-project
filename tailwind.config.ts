import type { Config } from "tailwindcss";

// Colours, radii and type scale come from src/styles/tokens.css (PRD §0, §9).
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Phones in landscape: little vertical room.
      screens: { short: { raw: "(max-height: 500px) and (orientation: landscape)" } },
      colors: {
        brand: { DEFAULT: "var(--brand)", strong: "var(--brand-strong)", soft: "var(--brand-soft)", tint: "var(--brand-tint)" },
        accent: "var(--accent)",
        info: { DEFAULT: "var(--info)", soft: "var(--info-soft)", strong: "var(--info-strong)" },
        ink: { DEFAULT: "var(--ink)", hero: "var(--ink-hero)" },
        text: "var(--text)",
        muted: "var(--muted)",
        canvas: "var(--canvas)",
        surface: "var(--surface)",
        chip: "var(--chip)",
        line: "var(--border)",
        success: { DEFAULT: "var(--success)", soft: "var(--success-soft)" },
        warning: { DEFAULT: "var(--warning)", soft: "var(--warning-soft)" },
        danger: { DEFAULT: "var(--danger)", soft: "var(--danger-soft)" },
      },
      borderRadius: { card: "var(--radius-card)", "card-lg": "var(--radius-card-lg)", btn: "var(--radius-btn)", pill: "var(--radius-pill)" },
      boxShadow: { card: "var(--shadow-card)" },
      fontFamily: { sans: ["var(--font-sans)"] },
      backgroundImage: { hero: "var(--hero-gradient)", "hero-bold": "var(--hero-gradient-bold)" },
      letterSpacing: { tight: "var(--tracking-tight)", tighter: "var(--tracking-tighter)" },
    },
  },
  plugins: [],
};
export default config;
