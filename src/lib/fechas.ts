const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export const nombreMes = (m: number) => MESES[m];

/** 'YYYY-MM' */
export function claveMes(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function mesDeClave(clave: string): string {
  const [a, m] = clave.split('-').map(Number);
  return `${MESES[m - 1]} ${a}`;
}

export function sumarMeses(clave: string, n: number): string {
  const [a, m] = clave.split('-').map(Number);
  return claveMes(new Date(a, m - 1 + n, 1));
}

export function inicioDeMes(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function mismoDia(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function encabezadoDia(d: Date, hoy = new Date()): string {
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  const base = `${DIAS[d.getDay()]} ${d.getDate()}`;
  if (mismoDia(d, hoy)) return `Hoy, ${base}`;
  if (mismoDia(d, ayer)) return `Ayer, ${base}`;
  const texto = `${base} de ${MESES[d.getMonth()]}`;
  return texto[0].toUpperCase() + texto.slice(1);
}

/** Valor para <input type="datetime-local"> en hora local. */
export function aInputFecha(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
