// Búsqueda de lugares de Girardot con Photon (komoot), un geocodificador libre sobre datos de
// OpenStreetMap que permite buscar mientras se escribe. Se limita a la caja de Girardot.
// El servidor público pide un uso razonable; para producción conviene instalar Photon propio.

export const CAJA_GIRARDOT = { oeste: -74.86, sur: 4.26, este: -74.75, norte: 4.35 };
const URL_PHOTON = 'https://photon.komoot.io/api/';

const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const coincide = (texto, consulta) => sinTildes(texto).includes(sinTildes(consulta));

const TIPOS = { street: 'Calle', house: 'Dirección', locality: 'Sector', district: 'Barrio', city: 'Municipio', other: 'Lugar' };

export async function buscarLugares(consulta, { signal } = {}) {
  const { oeste, sur, este, norte } = CAJA_GIRARDOT;
  const q = new URLSearchParams({ q: consulta, limit: '6', bbox: `${oeste},${sur},${este},${norte}` });
  const res = await fetch(`${URL_PHOTON}?${q}`, { signal });
  if (!res.ok) throw new Error(`Photon respondió ${res.status}`);
  const json = await res.json();
  return (json.features || []).map((f) => {
    const p = f.properties || {};
    const titulo = [p.name || p.street, p.housenumber].filter(Boolean).join(' ') || 'Sin nombre';
    const detalle = [p.name && p.street && p.street !== p.name ? p.street : null, p.district || p.locality, p.city].filter(Boolean).join(', ');
    return {
      tipo: 'lugar',
      id: `${p.osm_type}${p.osm_id}`,
      titulo,
      detalle: detalle || TIPOS[p.type] || 'Lugar',
      etiqueta: TIPOS[p.type] || 'Lugar',
      lat: f.geometry.coordinates[1],
      lon: f.geometry.coordinates[0],
    };
  });
}
