/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    './config/**/*.{js,ts}',
  ],
  theme: {
    extend: {
      colors: {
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

