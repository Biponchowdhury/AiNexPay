/** @type {import('tailwindcss').Config} */

// Theme colors are CSS variables (see src/index.css) holding "R G B" triplets, so every
// utility (bg-ink/10, text-accent, border-ok/30 ...) switches with the active theme.
const themed = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    './config/**/*.{js,ts}',
  ],
  theme: {
    extend: {
      colors: {
        // Text and overlays: white in dark mode, dark navy in light mode.
        ink: themed('ink'),
        // Secondary and tertiary text, tuned per theme for contrast.
        fg2: 'rgb(var(--ink) / var(--fg2-alpha))',
        fg3: 'rgb(var(--ink) / var(--fg3-alpha))',
        // Surfaces.
        base: themed('base'),
        panel: themed('panel'),
        inset: themed('inset'),
        field: themed('field'),
        // Accents and semantic status colors (readable on both backgrounds).
        accent: themed('accent'),
        accent2: themed('accent2'),
        ok: themed('ok'),
        warn: themed('warn'),
        bad: themed('bad'),
        navy: {
          950: '#060A1C',
          900: '#0A1030',
          800: '#0F1740',
          700: '#17214F',
          600: '#222E66',
        },
        brand: {
          blue: '#5B8CFF',
          violet: '#8B6CFF',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
}
