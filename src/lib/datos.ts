import { useEffect, useState } from 'react';
import {
  collection, doc, onSnapshot, query, Timestamp, type QueryConstraint, type DocumentData,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { Moneda } from './dinero';
import type { Grupo } from './categorias';

export type TipoCuenta = 'debito' | 'credito' | 'billetera' | 'inversion' | 'efectivo';
export type TipoMovimiento = 'gasto' | 'ingreso' | 'transferencia';
export type Origen = 'manual' | 'atajo' | 'wallet' | 'mail' | 'importacion';

export const TIPOS_CUENTA: Record<TipoCuenta, string> = {
  debito: 'Débito',
  credito: 'Tarjeta de crédito',
  billetera: 'Billetera',
  inversion: 'Inversión',
  efectivo: 'Efectivo',
};

export interface Usuario {
  nombre: string;
  apellido?: string;
  cedula?: string;
  celular?: string; // con código de país: "+598 99123456"
  fechaNacimiento?: string; // 'YYYY-MM-DD'
  email: string;
  admin: boolean;
  monedaPrincipal: Moneda;
}

export interface Cuenta {
  id: string;
  nombre: string;
  institucion: string; // banco o institución
  numeroCuenta?: string;
  tipo: TipoCuenta;
  moneda: Moneda;
  ultimos4: string;
  alias: string; // usado por los Atajos de iOS: nomouy.com/nuevo?cuenta=prex
  diaCierre?: number;
  diaVencimiento?: number;
  inversion?: boolean; // aparece en el portafolio: su saldo es efectivo disponible para invertir
  saldoInicial?: number; // centésimos
  saldo?: number; // centésimos: saldo inicial + ingresos − gastos ± transferencias
  activa: boolean;
  orden: number;
}

export interface Categoria {
  id: string; // el código de dos letras
  nombre: string;
  incluye: string;
  grupo: Grupo;
  orden: number;
}

export interface Movimiento {
  id: string;
  fecha: Timestamp;
  monto: number; // centésimos, siempre positivo
  moneda: Moneda;
  tipo: TipoMovimiento;
  cuentaId: string;
  cuentaDestinoId?: string;
  montoDestino?: number; // transferencias entre monedas distintas
  destinatario?: string; // transferencias a terceros: a quién se le giró
  comercio: string;
  categoria: string;
  nota: string;
  origen: Origen;
  estado: 'confirmado' | 'revisar';
  pagaEn?: string; // 'YYYY-MM' para consumos con tarjeta de crédito
}

export const ruta = (uid: string, ...partes: string[]) => ['usuarios', uid, ...partes].join('/');

export function useDoc<T>(path: string | null): { data: T | null; cargando: boolean } {
  const [estado, setEstado] = useState<{ data: T | null; cargando: boolean }>({ data: null, cargando: true });
  useEffect(() => {
    if (!path) return;
    return onSnapshot(
      doc(db, path),
      (s) => {
        // Un "no existe" que viene solo de la caché local no es definitivo: se espera al servidor.
        if (!s.exists() && s.metadata.fromCache && navigator.onLine) return;
        setEstado({ data: s.exists() ? (s.data() as T) : null, cargando: false });
      },
      () => setEstado({ data: null, cargando: false }),
    );
  }, [path]);
  return estado;
}

export function useColeccion<T extends { id: string }>(
  path: string | null,
  restricciones: QueryConstraint[] = [],
  clave = '',
): { items: T[]; cargando: boolean; error: string | null } {
  const [estado, setEstado] = useState<{ items: T[]; cargando: boolean; error: string | null }>({
    items: [], cargando: true, error: null,
  });
  useEffect(() => {
    if (!path) return;
    const q = query(collection(db, path), ...restricciones);
    return onSnapshot(
      q,
      (s) => setEstado({
        items: s.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T),
        cargando: false,
        error: null,
      }),
      (e) => setEstado({ items: [], cargando: false, error: e.message }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, clave]);
  return estado;
}

export function useCatalogo(uid: string) {
  const cuentas = useColeccion<Cuenta>(ruta(uid, 'cuentas'));
  const categorias = useColeccion<Categoria>(ruta(uid, 'categorias'));
  const ordenadas = [...cuentas.items].sort((a, b) => a.orden - b.orden);
  return {
    cuentas: ordenadas,
    cuentasActivas: ordenadas.filter((c) => c.activa),
    categorias: [...categorias.items].sort((a, b) => a.orden - b.orden),
    cuenta: (id?: string) => cuentas.items.find((c) => c.id === id),
    categoria: (id?: string) => categorias.items.find((c) => c.id === id),
    cargando: cuentas.cargando || categorias.cargando,
  };
}

/** Suma de gastos por moneda (las transferencias propias no cuentan). */
export function totalesGasto(movs: Movimiento[]): Record<Moneda, number> {
  const t: Record<Moneda, number> = { UYU: 0, USD: 0 };
  for (const m of movs) if (m.tipo === 'gasto') t[m.moneda] += m.monto;
  return t;
}
