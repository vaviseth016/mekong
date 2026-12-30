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
        background: "rgb(var(--ch-background) / <alpha-value>)",
        foreground: "rgb(var(--ch-foreground) / <alpha-value>)",
        card: {
          DEFAULT: "rgb(var(--ch-card) / <alpha-value>)",
          foreground: "rgb(var(--ch-card-foreground) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "rgb(var(--ch-muted) / <alpha-value>)",
          foreground: "rgb(var(--ch-muted-foreground) / <alpha-value>)",
        },
        border: "rgb(var(--ch-border) / <alpha-value>)",
        "border-strong": "rgb(var(--ch-border-strong) / <alpha-value>)",
        header: {
          DEFAULT: "rgb(var(--ch-header-bg) / <alpha-value>)",
          foreground: "rgb(var(--ch-header-fg) / <alpha-value>)",
        },
        primary: {
          DEFAULT: "rgb(var(--ch-primary) / <alpha-value>)",
          hover: "rgb(var(--ch-primary-hover) / <alpha-value>)",
          foreground: "rgb(var(--ch-primary-foreground) / <alpha-value>)",
        },
        price: "rgb(var(--ch-price) / <alpha-value>)",
        cta: {
          DEFAULT: "rgb(var(--ch-cta) / <alpha-value>)",
          hover: "rgb(var(--ch-cta-hover) / <alpha-value>)",
          foreground: "rgb(var(--ch-cta-foreground) / <alpha-value>)",
        },
        "accent-gold": "rgb(var(--ch-accent-gold) / <alpha-value>)",
        verified: {
          DEFAULT: "rgb(var(--ch-verified) / <alpha-value>)",
          soft: "rgb(var(--ch-verified-soft) / <alpha-value>)",
          "soft-fg": "rgb(var(--ch-verified-soft-fg) / <alpha-value>)",
        },
        chip: {
          bg: "rgb(var(--ch-chip-bg) / <alpha-value>)",
          fg: "rgb(var(--ch-chip-fg) / <alpha-value>)",
        },
        promo: {
          soft: "rgb(var(--ch-promo-soft) / <alpha-value>)",
          "soft-fg": "rgb(var(--ch-promo-soft-fg) / <alpha-value>)",
        },
        telegram: {
          DEFAULT: "rgb(var(--ch-telegram) / <alpha-value>)",
          foreground: "rgb(var(--ch-telegram-foreground) / <alpha-value>)",
        },
        warning: {
          bg: "rgb(var(--ch-warning-bg) / <alpha-value>)",
          border: "rgb(var(--ch-warning-border) / <alpha-value>)",
          fg: "rgb(var(--ch-warning-fg) / <alpha-value>)",
        },
        destructive: {
          DEFAULT: "rgb(var(--ch-destructive) / <alpha-value>)",
          hover: "rgb(var(--ch-destructive-hover) / <alpha-value>)",
          foreground: "rgb(var(--ch-destructive-foreground) / <alpha-value>)",
          soft: "rgb(var(--ch-destructive-soft) / <alpha-value>)",
          "soft-fg": "rgb(var(--ch-destructive-soft-fg) / <alpha-value>)",
        },
        ring: "rgb(var(--ch-ring) / <alpha-value>)",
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
