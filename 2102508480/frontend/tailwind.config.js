/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#F2F1FE',
          100: '#E5E3FD',
          200: '#CCC8FB',
          300: '#A78BFA',
          400: '#8B7CF6',
          500: '#6257E8',
          600: '#4F44D6',
          700: '#3F35B5',
          800: '#332C91',
          900: '#2A2575',
        },
        surface: {
          light: '#F7F7FC',
          card: '#FFFFFF',
          lavender: '#EFEFFC',
          dark: '#15162B',
          darkCard: '#1D1F3A',
          darkElevated: '#25284A',
        },
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(21, 22, 43, 0.06), 0 2px 6px -1px rgba(21, 22, 43, 0.04)',
        glow: '0 8px 30px -4px rgba(98, 87, 232, 0.28)',
      },
    },
  },
  plugins: [],
};
