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
  plataforma: string; // nombre de la cuenta de inversión (o plataforma, en operaciones viejas)
  cuentaId?: string; // cuenta de inversión de la app: su saldo es el efectivo disponible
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

/** Cuánto mueve el efectivo de la cuenta: la compra lo baja (precio + comisión), la venta lo sube (precio − comisión). */
export function efectoEnEfectivo(o: Pick<Operacion, 'tipo' | 'montoTotal'>): number {
  return o.tipo === 'compra' ? -o.montoTotal : o.montoTotal;
}

export interface Posicion {
  clave: string; // cuenta|activo|moneda
  precioClave: string; // activo|moneda, para el precio actual
  cuentaId?: string;
  plataforma: string;
  activo: string;
  instrumento: Instrumento;
  moneda: Moneda;
  cantidad: number;
  costo: number; // centésimos: cantidad × precio de compra, sin comisiones
  realizado: number; // ganancia o pérdida por ventas, sin comisiones
  comisionesCompra: number;
  comisionesVenta: number;
  precioActual?: number;
  valor: number; // a precio actual si hay, si no al costo
  noRealizado: number;
  operaciones: number;
}

/**
 * Posiciones por cuenta y activo, con costo promedio ponderado.
 * Las comisiones no forman parte del costo ni del valor: son plata que ya se fue y se muestran aparte.
 */
export function posiciones(ops: Operacion[], precios: PrecioActual[]): Posicion[] {
  const mapa = new Map<string, Posicion>();
  const ordenadas = [...ops].sort((a, b) => a.fecha.toMillis() - b.fecha.toMillis());
  for (const o of ordenadas) {
    const donde = o.cuentaId || `plataforma:${o.plataforma}`;
    const clave = `${donde}|${o.activo}|${o.moneda}`;
    const p = mapa.get(clave) ?? {
      clave, precioClave: claveActivo(o.activo, o.moneda), cuentaId: o.cuentaId, plataforma: o.plataforma,
      activo: o.activo, instrumento: o.instrumento, moneda: o.moneda,
      cantidad: 0, costo: 0, realizado: 0, comisionesCompra: 0, comisionesVenta: 0, valor: 0, noRealizado: 0, operaciones: 0,
    };
    const bruto = Math.round(o.cantidad * o.precio * 100);
    p.operaciones += 1;
    p.instrumento = o.instrumento;
    p.plataforma = o.plataforma;
    if (o.tipo === 'compra') {
      p.cantidad += o.cantidad;
      p.costo += bruto;
      p.comisionesCompra += o.comision;
    } else {
      const proporcion = p.cantidad > 0 ? Math.min(1, o.cantidad / p.cantidad) : 0;
      const costoVendido = Math.round(p.costo * proporcion);
      p.realizado += bruto - costoVendido;
      p.costo -= costoVendido;
      p.cantidad = Math.max(0, p.cantidad - o.cantidad);
      p.comisionesVenta += o.comision;
    }
    mapa.set(clave, p);
  }
  for (const p of mapa.values()) {
    p.precioActual = precios.find((x) => x.id === p.precioClave)?.precio;
    p.valor = p.precioActual !== undefined ? Math.round(p.cantidad * p.precioActual * 100) : p.costo;
    p.noRealizado = p.valor - p.costo;
  }
  return [...mapa.values()].sort((a, b) => b.valor - a.valor);
}
