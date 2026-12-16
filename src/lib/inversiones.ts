import type { Timestamp } from 'firebase/firestore';
import type { Moneda } from './dinero';

export const INSTRUMENTOS = ['Acción', 'ETF', 'Bono', 'Letra (LRM)', 'Fondo de inversión', 'Plazo fijo', 'Cripto', 'Otro'] as const;
export type Instrumento = (typeof INSTRUMENTOS)[number];

export interface Operacion {
  id: string;
  fecha: Timestamp;
  tipo: 'compra' | 'venta';
  instrumento: Instrumento;
  activo: string; // ticker o nombre, en mayúsculas
  cantidad: number;
  precio: number; // por unidad, en la moneda de la operación
  comision: number; // centésimos
  montoTotal: number; // centésimos: compra = cantidad × precio + comisión; venta = cantidad × precio − comisión
  moneda: Moneda;
  plataforma: string;
  nota: string;
}

export interface PrecioActual {
  id: string; // `${activo}|${moneda}`
  precio: number;
  actualizado: Timestamp;
}

export const claveActivo = (activo: string, moneda: Moneda) => `${activo}|${moneda}`;

export function calcularTotal(tipo: Operacion['tipo'], cantidad: number, precio: number, comisionCent: number): number {
  const bruto = Math.round(cantidad * precio * 100);
  return tipo === 'compra' ? bruto + comisionCent : bruto - comisionCent;
}

export interface Posicion {
  clave: string;
  activo: string;
  instrumento: Instrumento;
  moneda: Moneda;
  plataformas: Set<string>;
  cantidad: number;
  costo: number; // centésimos, costo promedio de lo que se tiene
  realizado: number; // ganancia o pérdida ya realizada por ventas
  comisiones: number;
  aportado: number; // compras − ventas
  precioActual?: number;
  valor: number; // a precio actual si hay, si no al costo
  noRealizado: number;
  operaciones: number;
}

/** Posiciones por activo con costo promedio ponderado. */
export function posiciones(ops: Operacion[], precios: PrecioActual[]): Posicion[] {
  const mapa = new Map<string, Posicion>();
  const ordenadas = [...ops].sort((a, b) => a.fecha.toMillis() - b.fecha.toMillis());
  for (const o of ordenadas) {
    const clave = claveActivo(o.activo, o.moneda);
    const p = mapa.get(clave) ?? {
      clave, activo: o.activo, instrumento: o.instrumento, moneda: o.moneda, plataformas: new Set<string>(),
      cantidad: 0, costo: 0, realizado: 0, comisiones: 0, aportado: 0, valor: 0, noRealizado: 0, operaciones: 0,
    };
    p.plataformas.add(o.plataforma);
    p.comisiones += o.comision;
    p.operaciones += 1;
    p.instrumento = o.instrumento;
    if (o.tipo === 'compra') {
      p.cantidad += o.cantidad;
      p.costo += o.montoTotal;
      p.aportado += o.montoTotal;
    } else {
      const proporcion = p.cantidad > 0 ? Math.min(1, o.cantidad / p.cantidad) : 0;
      const costoVendido = Math.round(p.costo * proporcion);
      p.realizado += o.montoTotal - costoVendido;
      p.costo -= costoVendido;
      p.cantidad = Math.max(0, p.cantidad - o.cantidad);
      p.aportado -= o.montoTotal;
    }
    mapa.set(clave, p);
  }
  for (const p of mapa.values()) {
    p.precioActual = precios.find((x) => x.id === p.clave)?.precio;
    p.valor = p.precioActual !== undefined ? Math.round(p.cantidad * p.precioActual * 100) : p.costo;
    p.noRealizado = p.valor - p.costo;
  }
  return [...mapa.values()].sort((a, b) => b.valor - a.valor);
}
