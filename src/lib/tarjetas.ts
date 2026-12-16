import { claveMes } from './fechas';

/**
 * Mes en que se paga un consumo con tarjeta de crédito ('YYYY-MM').
 * Una compra hasta el día de cierre (inclusive) entra en el resumen que cierra ese mes
 * y se paga el mes siguiente; después del cierre, se paga dentro de dos meses.
 */
export function mesDePago(fechaCompra: Date, diaCierre = 28): string {
  const desfase = fechaCompra.getDate() <= diaCierre ? 1 : 2;
  return claveMes(new Date(fechaCompra.getFullYear(), fechaCompra.getMonth() + desfase, 1));
}
