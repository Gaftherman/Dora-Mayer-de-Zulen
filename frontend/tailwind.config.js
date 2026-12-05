// Colores de marca por escuela: leen las variables CSS --brand-<nombre>-rgb ("r g b"), que publica
// applyBrandTheme() (src/app/config/brand.config.ts) y que styles.css define por defecto con la paleta de Dora Mayer.
// El canal alpha permite bg-brand-navy/15, border-brand-action/40, etc.
const brandVar = (name) => `rgb(var(--brand-${name}-rgb) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
const plugin = require('tailwindcss/plugin');

module.exports = {
  content: [
    "./src/**/*.{html,ts}"
  ],
  theme: {
    // 'xs' (400 px) lo usa el código; se declara completo para conservar el orden de las media queries.
    screens: { xs: '400px', sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' },
    extend: {
      spacing: { 18: '4.5rem' },
      borderRadius: { xs: '0.125rem' },
      colors: {
        brand: {
          navy: brandVar('navy'),     // #0F296B
          sky: brandVar('sky'),       // #0284C7
          gold: brandVar('gold'),     // #F59E0B
          red: brandVar('red'),       // #DC2626
          fog: brandVar('fog'),       // #F8FAFC
          action: brandVar('action')  // #254EB6
        },
        mayer: {
          // Azul Marino Institucional: títulos, header, fondos oscuros, tradición
          navy: {
            DEFAULT: brandVar('navy'), // #0F296B por defecto
            50: '#F4F6FB',
            100: '#E6EBF5',
            200: '#C7D3EA',
            300: '#9FB3DC',
            400: '#5479C1',
            500: brandVar('navy'),
            600: '#0C2258',
            700: '#091A43',
            800: '#06122F',
            900: '#03091B'
          },
          // Azul Rey: SOLO botones principales, enlaces y estados activos
          royal: {
            DEFAULT: brandVar('action'), // #254EB6 por defecto
            50: '#EEF3FF',
            100: '#DCE7FE',
            200: '#BFD3FD',
            300: '#93B7FA',
            400: '#6093F5',
            500: brandVar('action'),
            // Hover derivado de la acción: se oscurece 12 % y sigue la paleta de la escuela
            600: ({ opacityValue }) =>
              `color-mix(in srgb, rgb(var(--brand-action-rgb) / ${opacityValue ?? 1}) 88%, black)`,
            700: '#173383',
            800: '#122765',
            900: '#0E1D4A'
          },
          // Dorado Oficial: SOLO acentos pequeños (laureles, línea, número destacado)
          gold: {
            DEFAULT: brandVar('gold'), // #F59E0B oficial
            50: '#FFFDF0',
            100: '#FFF9D6',
            200: '#FFF0A8',
            300: '#FFE675',
            400: '#FFD73D',
            500: brandVar('gold'),
            600: '#D49700',
            700: '#A87400'
          },
          // Neutros institucionales derivados del azul marino
          subtle: '#F4F6FB', // fondo alterno sobrio
          text: '#1E2A4A',   // texto principal de alto contraste
          muted: '#475569',  // texto secundario legible
          fog: brandVar('fog')
        }
      },
      fontFamily: {
        serif: ['Merriweather', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        heading: ['Merriweather', 'Georgia', 'serif']
      },
      boxShadow: {
        'xs': '0 1px 2px 0 rgb(0 0 0 / 0.05)',
        'card-soft': '0 4px 16px -2px rgb(var(--brand-navy-rgb) / 0.06)',
        'elevated': '0 12px 28px -6px rgb(var(--brand-navy-rgb) / 0.12)',
        'mayer-soft': '0 8px 24px -4px rgb(var(--brand-navy-rgb) / 0.08)',
        'mayer-card': '0 2px 12px -2px rgb(var(--brand-navy-rgb) / 0.06)',
        'mayer-elevated': '0 16px 36px -8px rgb(var(--brand-navy-rgb) / 0.14)',
        'mayer-gold': '0 4px 16px -2px rgb(var(--brand-gold-rgb) / 0.25)'
      }
    }
  },
  plugins: [
    // Equivalente a outline-hidden de Tailwind 4: oculta el contorno nativo pero lo conserva en modo de alto contraste.
    plugin(({ addUtilities }) => addUtilities({
      '.outline-hidden': { outline: '2px solid transparent', 'outline-offset': '2px' }
    }))
  ]
};
