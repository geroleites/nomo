/** Códigos telefónicos de los países de América del Sur. */
export const PAISES = [
  { codigo: 'AR', nombre: 'Argentina', prefijo: '+54' },
  { codigo: 'BO', nombre: 'Bolivia', prefijo: '+591' },
  { codigo: 'BR', nombre: 'Brasil', prefijo: '+55' },
  { codigo: 'CL', nombre: 'Chile', prefijo: '+56' },
  { codigo: 'CO', nombre: 'Colombia', prefijo: '+57' },
  { codigo: 'EC', nombre: 'Ecuador', prefijo: '+593' },
  { codigo: 'GY', nombre: 'Guyana', prefijo: '+592' },
  { codigo: 'PY', nombre: 'Paraguay', prefijo: '+595' },
  { codigo: 'PE', nombre: 'Perú', prefijo: '+51' },
  { codigo: 'SR', nombre: 'Surinam', prefijo: '+597' },
  { codigo: 'UY', nombre: 'Uruguay', prefijo: '+598' },
  { codigo: 'VE', nombre: 'Venezuela', prefijo: '+58' },
] as const;

export const PREFIJO_POR_DEFECTO = '+598';

/** "+598 99123456": número sin el 0 inicial, que se marca solo dentro del país. */
export function armarTelefono(prefijo: string, numero: string): string {
  return `${prefijo} ${numero.replace(/\D/g, '').replace(/^0+/, '')}`;
}

/** Separa un teléfono guardado en prefijo y número. Los viejos sin prefijo se toman como de Uruguay. */
export function separarTelefono(guardado?: string): { prefijo: string; numero: string } {
  const t = (guardado ?? '').trim();
  const pais = [...PAISES].sort((a, b) => b.prefijo.length - a.prefijo.length).find((p) => t.startsWith(p.prefijo));
  if (pais) return { prefijo: pais.prefijo, numero: t.slice(pais.prefijo.length).trim() };
  return { prefijo: PREFIJO_POR_DEFECTO, numero: t };
}

export const telefonoValido = (numero: string) => {
  const n = numero.replace(/\D/g, '').replace(/^0+/, '');
  return n.length >= 6 && n.length <= 12;
};

/** Edad cumplida a hoy desde 'YYYY-MM-DD'. */
export function edad(fecha: string, hoy = new Date()): number {
  const [a, m, d] = fecha.split('-').map(Number);
  let e = hoy.getFullYear() - a;
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) e -= 1;
  return e;
}
