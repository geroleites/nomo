export type Moneda = 'UYU' | 'USD';

export const SIMBOLO: Record<Moneda, string> = { UYU: '$', USD: 'US$' };

const fmt = new Intl.NumberFormat('es-UY', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fmt2 = new Intl.NumberFormat('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Los montos se guardan en centésimos enteros. */
export function formatear(centesimos: number, opciones: { decimales?: boolean } = {}): string {
  const valor = centesimos / 100;
  return (opciones.decimales ? fmt2 : fmt).format(valor);
}

export function conMoneda(centesimos: number, moneda: Moneda): string {
  return `${SIMBOLO[moneda]} ${formatear(centesimos)}`;
}

/** Convierte lo tipeado en el teclado ("1234,5") a centésimos. */
export function aCentesimos(texto: string): number {
  if (!texto) return 0;
  const [entero, dec = ''] = texto.split(',');
  return Number(entero || '0') * 100 + Number((dec + '00').slice(0, 2));
}

/** Convierte centésimos al formato del teclado. */
export function aTexto(centesimos: number): string {
  const entero = Math.floor(centesimos / 100);
  const dec = centesimos % 100;
  return dec ? `${entero},${String(dec).padStart(2, '0').replace(/0$/, '')}` : String(entero);
}
