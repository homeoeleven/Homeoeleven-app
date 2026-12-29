/** Palette taken from the HOMEO ELEVEN logo. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Figtree', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50: '#EEF4FC', 100: '#DCE9F9', 200: '#B9D3F3', 400: '#4D9AEA', 600: '#1F6FD0', 700: '#1A5BAB', 800: '#164A8A', 900: '#123A6C' },
        gold: { 100: '#FEF3CC', 500: '#F5B400', 700: '#9A7000' },
        ink: { DEFAULT: '#14243B', soft: '#52627A', faint: '#8493A8' },
        surface: '#F5F8FC',
      },
    },
  },
  plugins: [],
}
