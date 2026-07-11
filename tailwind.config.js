/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,ts,jsx,tsx}', './electron/**/*.{js,ts}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(240 10% 20%)',
        input: 'hsl(240 10% 20%)',
        ring: 'hsl(240 10% 30%)',
        background: 'hsl(240 10% 8%)',
        foreground: 'hsl(0 0% 90%)',
        primary: {
          DEFAULT: 'hsl(26 90% 55%)',
          foreground: 'hsl(0 0% 100%)',
        },
        secondary: {
          DEFAULT: 'hsl(240 10% 15%)',
          foreground: 'hsl(0 0% 90%)',
        },
        muted: {
          DEFAULT: 'hsl(240 10% 15%)',
          foreground: 'hsl(0 0% 60%)',
        },
        accent: {
          DEFAULT: 'hsl(240 10% 18%)',
          foreground: 'hsl(0 0% 90%)',
        },
        card: {
          DEFAULT: 'hsl(240 10% 10%)',
          foreground: 'hsl(0 0% 90%)',
        },
      },
    },
  },
  plugins: [],
}
