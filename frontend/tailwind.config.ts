import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--color-background)",
        foreground: "var(--color-foreground)",
        card: {
          DEFAULT: "var(--color-card)",
          foreground: "var(--color-card-foreground)",
        },
        muted: {
          DEFAULT: "var(--color-muted)",
          foreground: "var(--color-muted-foreground)",
        },
        border: "var(--color-border)",
        "border-strong": "var(--color-border-strong)",
        header: {
          DEFAULT: "var(--color-header-bg)",
          foreground: "var(--color-header-fg)",
        },
        primary: {
          DEFAULT: "var(--color-primary)",
          hover: "var(--color-primary-hover)",
          foreground: "var(--color-primary-foreground)",
        },
        price: "var(--color-price)",
        cta: {
          DEFAULT: "var(--color-cta)",
          hover: "var(--color-cta-hover)",
          foreground: "var(--color-cta-foreground)",
        },
        "accent-gold": "var(--color-accent-gold)",
        verified: {
          DEFAULT: "var(--color-verified)",
          soft: "var(--color-verified-soft)",
          "soft-fg": "var(--color-verified-soft-fg)",
        },
        chip: {
          bg: "var(--color-chip-bg)",
          fg: "var(--color-chip-fg)",
        },
        promo: {
          soft: "var(--color-promo-soft)",
          "soft-fg": "var(--color-promo-soft-fg)",
        },
        telegram: "var(--color-telegram)",
        warning: {
          bg: "var(--color-warning-bg)",
          border: "var(--color-warning-border)",
          fg: "var(--color-warning-fg)",
        },
        destructive: {
          DEFAULT: "var(--color-destructive)",
          foreground: "var(--color-destructive-foreground)",
        },
        ring: "var(--color-ring)",
      },
      fontFamily: {
        sans: [
          "var(--font-noto-sans-khmer)",
          "var(--font-inter)",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
      borderRadius: {
        card: "var(--card-radius)",
        btn: "var(--btn-radius)",
        chip: "var(--chip-radius)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
      },
      minHeight: {
        touch: "var(--btn-height-touch)",
      },
      minWidth: {
        touch: "var(--btn-height-touch)",
      },
    },
  },
  plugins: [],
};

export default config;
