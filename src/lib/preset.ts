import { aCentesimos } from './dinero';

export interface Preset {
  alias?: string;
  monto?: number;
  comercio?: string;
  origen: 'atajo' | 'wallet';
}

/** Lee montos como los manda Wallet o el usuario: "$ 1.234,56", "1234.56", "89,5". */
export function leerMonto(texto: string): number {
  const limpio = texto.replace(/[^\d.,]/g, '');
  if (!limpio) return 0;
  const ultimoPunto = limpio.lastIndexOf('.');
  const ultimaComa = limpio.lastIndexOf(',');
  let entero: string;
  let decimales = '';
  if (ultimoPunto >= 0 && ultimaComa >= 0) {
    const sep = Math.max(ultimoPunto, ultimaComa);
    entero = limpio.slice(0, sep).replace(/[.,]/g, '');
    decimales = limpio.slice(sep + 1);
  } else if (ultimaComa >= 0) {
    entero = limpio.slice(0, ultimaComa).replace(/,/g, '');
    decimales = limpio.slice(ultimaComa + 1);
  } else if (ultimoPunto >= 0 && limpio.length - ultimoPunto - 1 !== 3) {
    entero = limpio.slice(0, ultimoPunto).replace(/\./g, '');
    decimales = limpio.slice(ultimoPunto + 1);
  } else {
    entero = limpio.replace(/\./g, '');
  }
  return aCentesimos(decimales ? `${entero},${decimales}` : entero);
}

/** nomouy.com/nuevo?cuenta=prex&monto=123,50&comercio=Tata&origen=wallet */
export function leerPresetDeUrl(): Preset | null {
  const url = new URL(window.location.href);
  if (url.pathname !== '/nuevo' && !url.searchParams.has('nuevo')) return null;
  const p = url.searchParams;
  window.history.replaceState(null, '', '/');
  return {
    alias: p.get('cuenta')?.toLowerCase() || undefined,
    monto: p.get('monto') ? leerMonto(p.get('monto')!) : undefined,
    comercio: p.get('comercio') || undefined,
    origen: p.get('origen') === 'wallet' ? 'wallet' : 'atajo',
  };
}
