/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Overpass', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        asfalto: { DEFAULT: '#24292E', 2: '#2F353B', 3: '#3B434A', texto: '#C9CFD3' },
        concreto: '#EDEFEE',
        superficie: '#FFFFFF',
        linea: { DEFAULT: '#D9DDDB', fuerte: '#C3C8C5' },
        tinta: { DEFAULT: '#1E2328', 2: '#4E565D', 3: '#737C83' },
        senal: { DEFAULT: '#1D5FAF', oscura: '#174E91', suave: '#E4EDF8', borde: '#B9CFEC' },
        demarcacion: '#F2B300',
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
      boxShadow: { elevado: '0 12px 32px -8px rgba(30,35,40,.28), 0 2px 6px rgba(30,35,40,.12)' },
    },
  },
  plugins: [],
};
