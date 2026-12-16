import { collection, getDocs, orderBy, query, Timestamp, where } from 'firebase/firestore';
import writeExcelFile from 'write-excel-file/browser';
import { db } from '../firebase';
import { ruta, TIPOS_CUENTA, type Categoria, type Cuenta, type Movimiento } from './datos';

/** Arma un .xlsx con movimientos, cuentas y categorías, en el propio dispositivo. */
export async function exportarExcel(uid: string, desde: Date, hasta: Date): Promise<File> {
  const [movsSnap, cuentasSnap, catsSnap] = await Promise.all([
    getDocs(query(
      collection(db, ruta(uid, 'movimientos')),
      where('fecha', '>=', Timestamp.fromDate(desde)),
      where('fecha', '<', Timestamp.fromDate(hasta)),
      orderBy('fecha'),
    )),
    getDocs(collection(db, ruta(uid, 'cuentas'))),
    getDocs(collection(db, ruta(uid, 'categorias'))),
  ]);
  const p = (d: Date) => d.toISOString().slice(0, 10);
  return libroExcel(
    movsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Movimiento),
    cuentasSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Cuenta),
    catsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Categoria),
    `nomo_${p(desde)}_${p(new Date(hasta.getTime() - 1))}.xlsx`,
  );
}

/** Arma el .xlsx a partir de listas ya cargadas (por ejemplo, los movimientos filtrados). */
export async function libroExcel(movs: Movimiento[], cuentas: Cuenta[], cats: Categoria[], nombre: string): Promise<File> {
  const nombreCuenta = (id?: string) => cuentas.find((c) => c.id === id)?.nombre ?? '';
  const nombreCat = (id: string) => cats.find((c) => c.id === id)?.nombre ?? id;
  const negrita = { fontWeight: 'bold' as const };
  // Las columnas mezclan tipos (fecha, texto, número) y el tipado de la librería no lo infiere bien.
  const escribir = writeExcelFile as unknown as (hojas: unknown[]) => { toBlob(): Promise<Blob> };
  const blob = await escribir([
    {
      sheet: 'Movimientos',
      objects: [...movs].sort((a, b) => a.fecha.toMillis() - b.fecha.toMillis()),
      columns: [
        { header: { value: 'Fecha', ...negrita }, width: 18, format: 'dd/mm/yyyy hh:mm', value: (m: Movimiento) => m.fecha.toDate() },
        { header: { value: 'Tipo', ...negrita }, width: 13, value: (m: Movimiento) => m.tipo },
        { header: { value: 'Cuenta', ...negrita }, width: 20, value: (m: Movimiento) => nombreCuenta(m.cuentaId) },
        { header: { value: 'Cuenta destino', ...negrita }, width: 20, value: (m: Movimiento) => m.destinatario || nombreCuenta(m.cuentaDestinoId) },
        { header: { value: 'Comercio', ...negrita }, width: 28, value: (m: Movimiento) => m.comercio },
        { header: { value: 'Categoría', ...negrita }, width: 22, value: (m: Movimiento) => nombreCat(m.categoria) },
        { header: { value: 'Moneda', ...negrita }, width: 8, value: (m: Movimiento) => m.moneda },
        { header: { value: 'Monto', ...negrita }, width: 14, format: '#,##0.00', value: (m: Movimiento) => (m.tipo === 'gasto' ? -1 : 1) * m.monto / 100 },
        { header: { value: 'Se paga en', ...negrita }, width: 11, value: (m: Movimiento) => m.pagaEn ?? '' },
        { header: { value: 'Nota', ...negrita }, width: 30, value: (m: Movimiento) => m.nota },
        { header: { value: 'Origen', ...negrita }, width: 10, value: (m: Movimiento) => m.origen },
      ],
    },
    {
      sheet: 'Cuentas',
      objects: cuentas,
      columns: [
        { header: { value: 'Nombre', ...negrita }, width: 22, value: (c: Cuenta) => c.nombre },
        { header: { value: 'Institución', ...negrita }, width: 16, value: (c: Cuenta) => c.institucion },
        { header: { value: 'Tipo', ...negrita }, width: 18, value: (c: Cuenta) => TIPOS_CUENTA[c.tipo] },
        { header: { value: 'Moneda', ...negrita }, width: 8, value: (c: Cuenta) => c.moneda },
        { header: { value: 'Últimos 4', ...negrita }, width: 10, value: (c: Cuenta) => c.ultimos4 },
        { header: { value: 'Activa', ...negrita }, width: 8, value: (c: Cuenta) => (c.activa ? 'sí' : 'no') },
      ],
    },
    {
      sheet: 'Categorías',
      objects: [...cats].sort((a, b) => a.orden - b.orden),
      columns: [
        { header: { value: 'Código', ...negrita }, width: 8, value: (c: Categoria) => c.id },
        { header: { value: 'Nombre', ...negrita }, width: 24, value: (c: Categoria) => c.nombre },
        { header: { value: 'Grupo', ...negrita }, width: 10, value: (c: Categoria) => c.grupo },
        { header: { value: 'Incluye', ...negrita }, width: 50, value: (c: Categoria) => c.incluye },
      ],
    },
  ]).toBlob();
  return new File([blob], nombre, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** En iPhone abre la hoja de compartir (Guardar en Archivos, Mail); si no, descarga. */
export async function entregarArchivo(archivo: File): Promise<void> {
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: archivo.name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = archivo.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
