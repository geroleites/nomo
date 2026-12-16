import { useState } from 'react';
import { addDoc, collection, doc, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { ruta, TIPOS_CUENTA, useCatalogo, useColeccion, type Cuenta, type Movimiento, type TipoCuenta } from '../lib/datos';
import { conMoneda, type Moneda } from '../lib/dinero';
import { claveMes, mesDeClave, sumarMeses } from '../lib/fechas';
import { mesDePago } from '../lib/tarjetas';

export function Cuentas({ uid }: { uid: string }) {
  const { cuentas } = useCatalogo(uid);
  const [editando, setEditando] = useState<Cuenta | 'nueva' | null>(null);

  if (editando) {
    return <FormCuenta uid={uid} cuenta={editando === 'nueva' ? undefined : editando}
      orden={cuentas.length} onCerrar={() => setEditando(null)} />;
  }

  return (
    <section>
      <p className="rotulo">CUENTAS Y TARJETAS</p>
      {cuentas.length === 0 && (
        <p className="vacio">Creá tus cuentas: Itaú débito, Itaú Visa, Santander débito, Santander Visa, Mercado Pago, Prex y Gletir.</p>
      )}
      <ul className="filas">
        {cuentas.map((c) => (
          <li key={c.id}>
            <button className={c.activa ? 'fila' : 'fila inactiva'} onClick={() => setEditando(c)}>
              <span className="codigo">{c.moneda === 'USD' ? 'US' : 'UY'}</span>
              <span className="detalle">
                <span className="comercio">{c.nombre}</span>
                <span className="cuenta">
                  {TIPOS_CUENTA[c.tipo]}{c.ultimos4 ? ` · ${c.ultimos4}` : ''}{!c.activa ? ' · archivada' : ''}
                </span>
              </span>
            </button>
            {c.tipo === 'credito' && c.activa && <ResumenTarjeta uid={uid} cuenta={c} />}
          </li>
        ))}
      </ul>
      <button className="secundario ancho" onClick={() => setEditando('nueva')}>Agregar cuenta</button>
    </section>
  );
}

function ResumenTarjeta({ uid, cuenta }: { uid: string; cuenta: Cuenta }) {
  const hoy = new Date();
  const abierto = mesDePago(hoy, cuenta.diaCierre ?? 28);
  const cerrado = sumarMeses(abierto, -1);
  const anio = hoy.getFullYear();
  const meses = Array.from({ length: 12 }, (_, i) => claveMes(new Date(anio, i + 1, 1)));
  const movs = useColeccion<Movimiento>(
    ruta(uid, 'movimientos'),
    [where('cuentaId', '==', cuenta.id), where('pagaEn', 'in', [...new Set([...meses, cerrado, abierto])])],
    `${cuenta.id}-${abierto}`,
  );
  const suma = (filtro: (m: Movimiento) => boolean) => movs.items.filter(filtro).reduce((s, m) => s + m.monto, 0);
  const anual = suma((m) => m.fecha.toDate().getFullYear() === anio);

  return (
    <dl className="tarjeta-resumen">
      <div><dt>Resumen cerrado, se paga en {mesDeClave(cerrado)}</dt><dd>{conMoneda(suma((m) => m.pagaEn === cerrado), cuenta.moneda)}</dd></div>
      <div><dt>Resumen abierto, se paga en {mesDeClave(abierto)}</dt><dd>{conMoneda(suma((m) => m.pagaEn === abierto), cuenta.moneda)}</dd></div>
      <div><dt>Consumos con esta tarjeta en {anio}</dt><dd>{conMoneda(anual, cuenta.moneda)}</dd></div>
    </dl>
  );
}

function FormCuenta({ uid, cuenta, orden, onCerrar }: { uid: string; cuenta?: Cuenta; orden: number; onCerrar: () => void }) {
  const [nombre, setNombre] = useState(cuenta?.nombre ?? '');
  const [institucion, setInstitucion] = useState(cuenta?.institucion ?? '');
  const [tipo, setTipo] = useState<TipoCuenta>(cuenta?.tipo ?? 'debito');
  const [moneda, setMoneda] = useState<Moneda>(cuenta?.moneda ?? 'UYU');
  const [ultimos4, setUltimos4] = useState(cuenta?.ultimos4 ?? '');
  const [alias, setAlias] = useState(cuenta?.alias ?? '');
  const [cierre, setCierre] = useState(String(cuenta?.diaCierre ?? 28));
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (!nombre.trim()) return setError('Poné un nombre.');
    if (ultimos4 && !/^\d{4}$/.test(ultimos4)) return setError('Los últimos dígitos son 4 números.');
    const datos = {
      nombre: nombre.trim(),
      institucion: institucion.trim(),
      tipo,
      moneda,
      ultimos4,
      alias: (alias || nombre).trim().toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''),
      diaCierre: tipo === 'credito' ? Math.min(31, Math.max(1, Number(cierre) || 28)) : null,
    };
    if (cuenta) await updateDoc(doc(db, ruta(uid, 'cuentas', cuenta.id)), datos);
    else await addDoc(collection(db, ruta(uid, 'cuentas')), { ...datos, activa: true, orden });
    onCerrar();
  }

  async function archivar() {
    if (!cuenta) return;
    await updateDoc(doc(db, ruta(uid, 'cuentas', cuenta.id)), { activa: !cuenta.activa });
    onCerrar();
  }

  return (
    <section className="formulario">
      <p className="rotulo">{cuenta ? 'EDITAR CUENTA' : 'NUEVA CUENTA'}</p>
      <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Itaú Visa" /></label>
      <label>Institución<input value={institucion} onChange={(e) => setInstitucion(e.target.value)} placeholder="Ej.: Itaú" /></label>
      <label>Tipo
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoCuenta)}>
          {Object.entries(TIPOS_CUENTA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Moneda
        <select value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}>
          <option value="UYU">Pesos (UYU)</option>
          <option value="USD">Dólares (USD)</option>
        </select>
      </label>
      <label>Últimos 4 dígitos de la tarjeta o cuenta
        <input inputMode="numeric" maxLength={4} value={ultimos4} onChange={(e) => setUltimos4(e.target.value.replace(/\D/g, ''))} />
      </label>
      {tipo === 'credito' && (
        <label>Día de cierre<input inputMode="numeric" value={cierre} onChange={(e) => setCierre(e.target.value.replace(/\D/g, ''))} /></label>
      )}
      <label>Nombre corto para Atajos de iOS
        <input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="Ej.: prex" />
      </label>
      {error && <p className="aviso">{error}</p>}
      <div className="acciones">
        <button className="secundario" onClick={onCerrar}>Cancelar</button>
        {cuenta && <button className="secundario" onClick={archivar}>{cuenta.activa ? 'Archivar' : 'Reactivar'}</button>}
        <button className="primario" onClick={guardar}>Guardar</button>
      </div>
    </section>
  );
}
