/** @type {import('tailwindcss').Config} */
module.exports = {
  // Usar los nuevos nombres de colores y deshabilitar los deprecados
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './styles/globals.css',
    '*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      // Definir explícitamente los colores con nombres actuales para evitar warnings
      colors: {
        // Reemplazos de colores deprecados
        sky: require('tailwindcss/colors').sky,
        stone: require('tailwindcss/colors').stone,
        neutral: require('tailwindcss/colors').neutral,
        gray: require('tailwindcss/colors').gray,
        slate: require('tailwindcss/colors').slate,
      },
      outlineColor: {
        ring: 'var(--ring)',
      },

      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },

      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },

      keyframes: {
        'fade-in': {
          '0%': { opacity: 0 },
          '100%': { opacity: 1 },
        },
        'fade-out': {
          '0%': { opacity: 1 },
          '100%': { opacity: 0 },
        },
        'slide-up': {
          '0%': { transform: 'translateY(20px)', opacity: 0 },
          '100%': { transform: 'translateY(0)', opacity: 1 },
        },
        'slide-down': {
          '0%': { transform: 'translateY(-20px)', opacity: 0 },
          '100%': { transform: 'translateY(0)', opacity: 1 },
        },
        'zoom-in': {
          '0%': { transform: 'scale(0.8)', opacity: 0 },
          '100%': { transform: 'scale(1)', opacity: 1 },
        },
        bounce: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-15px)' },
        },
      },

      animation: {
        'fade-in': 'fade-in 0.4s both',
        'fade-out': 'fade-out 0.4s both',
        'slide-up': 'slide-up 0.5s ease-out both',
        'slide-down': 'slide-down 0.5s ease-out both',
        'zoom-in': 'zoom-in 0.4s ease-out both',
        'bounce-custom': 'bounce 1s infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
