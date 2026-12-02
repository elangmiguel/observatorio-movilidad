/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Overpass', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        asfalto: { DEFAULT: '#111111', 2: '#1C1C1C', 3: '#2A2A2A', texto: '#CFCFCF' },
        concreto: '#F2F2F2',
        superficie: '#FFFFFF',
        linea: { DEFAULT: '#DEDEDE', fuerte: '#C8C8C8' },
        tinta: { DEFAULT: '#141414', 2: '#4A4A4A', 3: '#747474' },
        senal: { DEFAULT: '#D6001C', oscura: '#A80016', suave: '#FDECEE', borde: '#F3B3BB' },
        demarcacion: '#FFFFFF',
        sev: { 1: '#E39A7F', 2: '#C8553A', 3: '#86281A' },
        estado: { ok: '#0CA30C', okTexto: '#006300', aviso: '#FAB219', avisoTexto: '#7A5200', critico: '#D03B3B', neutro: '#8A9298' },
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1.05rem' }],
        sm: ['0.8125rem', { lineHeight: '1.2rem' }],
        base: ['0.875rem', { lineHeight: '1.35rem' }],
        md: ['1rem', { lineHeight: '1.5rem' }],
        lg: ['1.25rem', { lineHeight: '1.65rem' }],
        xl: ['1.5625rem', { lineHeight: '1.95rem' }],
        '2xl': ['2rem', { lineHeight: '2.3rem' }],
        '3xl': ['2.75rem', { lineHeight: '3rem' }],
      },
      borderRadius: { control: '6px', panel: '10px' },
      boxShadow: { elevado: '0 12px 32px -8px rgba(0,0,0,.30), 0 2px 6px rgba(0,0,0,.14)' },
    },
  },
  plugins: [],
};
