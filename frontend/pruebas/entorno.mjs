// Entorno mínimo de navegador para correr la lógica del frontend en Node (sin DOM).
export function prepararNavegador(claves = {}) {
  const datos = { ...claves };
  globalThis.localStorage = {
    getItem: (k) => datos[k] ?? null,
    setItem: (k, v) => { datos[k] = String(v); },
    removeItem: (k) => { delete datos[k]; },
  };
  globalThis.window = { location: { hash: '', protocol: 'http:', origin: 'http://localhost', pathname: '/' }, addEventListener() {}, removeEventListener() {} };
}

export const src = (ruta) => new URL(`../src/${ruta}`, import.meta.url).href;
