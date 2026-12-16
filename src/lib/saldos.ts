import {
  collection, doc, getDocs, increment, query, updateDoc, where, writeBatch, type DocumentReference,
} from 'firebase/firestore';
import { db } from '../firebase';
import { ruta, type Cuenta, type Movimiento } from './datos';
import { efectoEnEfectivo, type Operacion } from './inversiones';

type DatosMovimiento = Omit<Movimiento, 'id'>;
type Efecto = Map<string, number>;

/** Cuánto mueve un movimiento el saldo de cada cuenta, en centésimos. */
export function efecto(m: Pick<Movimiento, 'tipo' | 'monto' | 'cuentaId' | 'cuentaDestinoId' | 'montoDestino'>): Efecto {
  const e: Efecto = new Map();
  const sumar = (id: string | undefined, v: number) => { if (id) e.set(id, (e.get(id) ?? 0) + v); };
  if (m.tipo === 'gasto') sumar(m.cuentaId, -m.monto);
  else if (m.tipo === 'ingreso') sumar(m.cuentaId, m.monto);
  else {
    sumar(m.cuentaId, -m.monto);
    sumar(m.cuentaDestinoId, m.montoDestino ?? m.monto);
  }
  return e;
}

function diferencia(nuevo: Efecto, viejo: Efecto): Efecto {
  const d: Efecto = new Map(nuevo);
  for (const [id, v] of viejo) d.set(id, (d.get(id) ?? 0) - v);
  return d;
}

/**
 * Guarda (o edita) un movimiento y ajusta los saldos de las cuentas en el mismo lote.
 * No espera la respuesta del servidor: con la caché local queda guardado al instante.
 */
export function guardarMovimiento(uid: string, datos: Partial<DatosMovimiento>, previo?: Movimiento): Promise<void> {
  const batch = writeBatch(db);
  let ref: DocumentReference;
  if (previo) {
    ref = doc(db, ruta(uid, 'movimientos', previo.id));
    batch.update(ref, datos);
  } else {
    ref = doc(collection(db, ruta(uid, 'movimientos')));
    batch.set(ref, datos);
  }
  const nuevo = efecto({ ...previo, ...datos } as Movimiento);
  const viejo = previo ? efecto(previo) : new Map<string, number>();
  for (const [cuentaId, delta] of diferencia(nuevo, viejo)) {
    if (delta) batch.update(doc(db, ruta(uid, 'cuentas', cuentaId)), { saldo: increment(delta) });
  }
  return batch.commit();
}

export function borrarMovimiento(uid: string, m: Movimiento): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, ruta(uid, 'movimientos', m.id)));
  for (const [cuentaId, delta] of efecto(m)) {
    if (delta) batch.update(doc(db, ruta(uid, 'cuentas', cuentaId)), { saldo: increment(-delta) });
  }
  return batch.commit();
}

/** Recalcula el saldo desde cero: saldo inicial más todos los movimientos de la cuenta. */
export async function recalcularSaldo(uid: string, cuenta: Cuenta): Promise<number> {
  const col = collection(db, ruta(uid, 'movimientos'));
  const [desde, hacia, ops] = await Promise.all([
    getDocs(query(col, where('cuentaId', '==', cuenta.id))),
    getDocs(query(col, where('cuentaDestinoId', '==', cuenta.id))),
    getDocs(query(collection(db, ruta(uid, 'operaciones')), where('cuentaId', '==', cuenta.id))),
  ]);
  let saldo = cuenta.saldoInicial ?? 0;
  const vistos = new Set<string>();
  for (const d of [...desde.docs, ...hacia.docs]) {
    if (vistos.has(d.id)) continue;
    vistos.add(d.id);
    saldo += efecto(d.data() as Movimiento).get(cuenta.id) ?? 0;
  }
  for (const d of ops.docs) saldo += efectoEnEfectivo(d.data() as Operacion);
  await updateDoc(doc(db, ruta(uid, 'cuentas', cuenta.id)), { saldo });
  return saldo;
}

type DatosOperacion = Omit<Operacion, 'id'>;

/** Guarda (o edita) una compra o venta y mueve el efectivo de su cuenta de inversión en el mismo lote. */
export function guardarOperacion(uid: string, datos: DatosOperacion & Record<string, unknown>, previo?: Operacion): Promise<void> {
  const batch = writeBatch(db);
  const ref = previo ? doc(db, ruta(uid, 'operaciones', previo.id)) : doc(collection(db, ruta(uid, 'operaciones')));
  if (previo) batch.update(ref, datos);
  else batch.set(ref, datos);
  const deltas = new Map<string, number>();
  if (datos.cuentaId) deltas.set(datos.cuentaId, efectoEnEfectivo(datos));
  if (previo?.cuentaId) deltas.set(previo.cuentaId, (deltas.get(previo.cuentaId) ?? 0) - efectoEnEfectivo(previo));
  for (const [cuentaId, delta] of deltas) {
    if (delta) batch.update(doc(db, ruta(uid, 'cuentas', cuentaId)), { saldo: increment(delta) });
  }
  return batch.commit();
}

export function borrarOperacion(uid: string, o: Operacion): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, ruta(uid, 'operaciones', o.id)));
  if (o.cuentaId) batch.update(doc(db, ruta(uid, 'cuentas', o.cuentaId)), { saldo: increment(-efectoEnEfectivo(o)) });
  return batch.commit();
}
