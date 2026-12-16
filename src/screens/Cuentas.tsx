import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, doc, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { ruta, TIPOS_CUENTA, useCatalogo, useColeccion, type Cuenta, type Movimiento, type TipoCuenta } from '../lib/datos';
import { aTexto, conMoneda, type Moneda } from '../lib/dinero';
import { claveMes, mesDeClave, sumarMeses } from '../lib/fechas';
import { leerMonto } from '../lib/preset';
import { recalcularSaldo } from '../lib/saldos';
import { mesDePago } from '../lib/tarjetas';
import { Torta } from '../components/Graficos';

const BANCOS = ['Itaú', 'Santander', 'BROU', 'Scotiabank', 'BBVA', 'HSBC', 'Heritage', 'Bandes', 'Mercado Pago', 'Prex', 'Midinero', 'OCA', 'Gletir', 'Efectivo'];

/** Montos con signo: "-12.500,50" o "12500". */
function leerConSigno(texto: string): number {
  const negativo = texto.trim().startsWith('-') || texto.trim().startsWith('−');
  return (negativo ? -1 : 1) * leerMonto(texto);
}

export function Cuentas({ uid }: { uid: string }) {
  const { cuentas } = useCatalogo(uid);
  const [editando, setEditando] = useState<Cuenta | 'nueva' | null>(null);

  // Cuentas creadas antes de que existiera el saldo: se calcula una vez.
  const recalculadas = useRef(new Set<string>());
  useEffect(() => {
    for (const c of cuentas) {
      if (c.saldo === undefined && !recalculadas.current.has(c.id)) {
        recalculadas.current.add(c.id);
        recalcularSaldo(uid, c).catch((e: Error) => console.error(e));
      }
    }
  }, [cuentas, uid]);

  if (editando) {
    return <FormCuenta uid={uid} cuenta={editando === 'nueva' ? undefined : editando}
      orden={cuentas.length} onCerrar={() => setEditando(null)} />;
  }

  const activas = cuentas.filter((c) => c.activa);
  const total = (m: Moneda) => activas.filter((c) => c.moneda === m && c.tipo !== 'credito').reduce((s, c) => s + (c.saldo ?? 0), 0);
  const deuda = (m: Moneda) => activas.filter((c) => c.moneda === m && c.tipo === 'credito').reduce((s, c) => s + (c.saldo ?? 0), 0);

  return (
    <section>
      <div className="destacada">
        <p className="rotulo">Disponible en pesos</p>
        <p className="cifra">{conMoneda(total('UYU'), 'UYU')}</p>
        <div className="destacada-pie">
          <span>Dólares <strong>{conMoneda(total('USD'), 'USD')}</strong></span>
          <span>Cuentas activas <strong>{activas.length}</strong></span>
        </div>
      </div>
      <div className="tarjetas-resumen">
        <div><span className="rotulo">Disponible UYU</span><strong>{conMoneda(total('UYU'), 'UYU')}</strong></div>
        <div><span className="rotulo">Disponible USD</span><strong>{conMoneda(total('USD'), 'USD')}</strong></div>
        <div><span className="rotulo">Deuda tarjetas UYU</span><strong>{conMoneda(-deuda('UYU') || 0, 'UYU')}</strong></div>
        <div><span className="rotulo">Deuda tarjetas USD</span><strong>{conMoneda(-deuda('USD') || 0, 'USD')}</strong></div>
      </div>
      {(['UYU', 'USD'] as const).map((m) => {
        const filas = activas.filter((c) => c.moneda === m && c.tipo !== 'credito' && (c.saldo ?? 0) > 0)
          .map((c) => ({ clave: c.id, etiqueta: c.nombre, valor: c.saldo ?? 0 }));
        return filas.length > 0 && (
          <div className="panel" key={m}>
            <h2 className="panel-titulo">Dónde está tu plata <small>{m}</small></h2>
            <Torta filas={filas} moneda={m} rotulo="Disponible" />
          </div>
        );
      })}

      <h2 className="corte separado">Tus cuentas</h2>
      {cuentas.length === 0 && (
        <p className="vacio">Creá tus cuentas: Itaú, Santander, Mercado Pago, Prex, Gletir y tus tarjetas.</p>
      )}
      <ul className="filas">
        {cuentas.map((c) => (
          <li key={c.id}>
            <button className={c.activa ? 'fila' : 'fila inactiva'} onClick={() => setEditando(c)}>
              <span className="codigo">{c.moneda === 'USD' ? 'US' : 'UY'}</span>
              <span className="detalle">
                <span className="comercio">{c.nombre}</span>
                <span className="cuenta">
                  {[c.institucion, TIPOS_CUENTA[c.tipo], c.inversion && c.tipo !== 'inversion' && 'inversión', c.numeroCuenta && `N.º ${c.numeroCuenta}`, c.ultimos4 && `···${c.ultimos4}`, !c.activa && 'archivada']
                    .filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className={`monto ${(c.saldo ?? 0) < 0 ? 'negativo' : ''}`}>
                {c.saldo === undefined ? '…' : conMoneda(c.saldo, c.moneda)}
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
  const [numeroCuenta, setNumeroCuenta] = useState(cuenta?.numeroCuenta ?? '');
  const [tipo, setTipo] = useState<TipoCuenta>(cuenta?.tipo ?? 'debito');
  const [moneda, setMoneda] = useState<Moneda>(cuenta?.moneda ?? 'UYU');
  const [saldoInicial, setSaldoInicial] = useState(
    cuenta?.saldoInicial ? `${cuenta.saldoInicial < 0 ? '-' : ''}${aTexto(Math.abs(cuenta.saldoInicial))}` : '',
  );
  const [ultimos4, setUltimos4] = useState(cuenta?.ultimos4 ?? '');
  const [alias, setAlias] = useState(cuenta?.alias ?? '');
  const [cierre, setCierre] = useState(String(cuenta?.diaCierre ?? 28));
  const [inversion, setInversion] = useState(cuenta?.inversion ?? cuenta?.tipo === 'inversion');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar() {
    if (!nombre.trim()) return setError('Poné un nombre.');
    if (!institucion.trim()) return setError('Elegí el banco o institución.');
    if (ultimos4 && !/^\d{4}$/.test(ultimos4)) return setError('Los últimos dígitos son 4 números.');
    const inicial = leerConSigno(saldoInicial);
    const datos = {
      nombre: nombre.trim(),
      institucion: institucion.trim(),
      numeroCuenta: numeroCuenta.trim(),
      tipo,
      moneda,
      ultimos4,
      saldoInicial: inicial,
      alias: (alias || nombre).trim().toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''),
      diaCierre: tipo === 'credito' ? Math.min(31, Math.max(1, Number(cierre) || 28)) : null,
      inversion: tipo !== 'credito' && (inversion || tipo === 'inversion'),
    };
    if (cuenta) {
      const ajuste = inicial - (cuenta.saldoInicial ?? 0);
      await updateDoc(doc(db, ruta(uid, 'cuentas', cuenta.id)), {
        ...datos, ...(cuenta.saldo !== undefined ? { saldo: cuenta.saldo + ajuste } : {}),
      });
    } else {
      await addDoc(collection(db, ruta(uid, 'cuentas')), { ...datos, saldo: inicial, activa: true, orden });
    }
    onCerrar();
  }

  async function archivar() {
    if (!cuenta) return;
    await updateDoc(doc(db, ruta(uid, 'cuentas', cuenta.id)), { activa: !cuenta.activa });
    onCerrar();
  }

  async function recalcular() {
    if (!cuenta) return;
    const saldo = await recalcularSaldo(uid, cuenta);
    setAviso(`Saldo recalculado: ${conMoneda(saldo, cuenta.moneda)}`);
  }

  return (
    <section className="formulario angosto">
      <h2 className="panel-titulo">{cuenta ? 'Editar cuenta' : 'Nueva cuenta'}</h2>
      <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Itaú caja de ahorro pesos" /></label>
      <label>Banco o institución
        <input list="bancos" value={institucion} onChange={(e) => setInstitucion(e.target.value)} placeholder="Ej.: Itaú" />
        <datalist id="bancos">{BANCOS.map((b) => <option key={b} value={b} />)}</datalist>
      </label>
      <label>Número de cuenta<input inputMode="numeric" value={numeroCuenta} onChange={(e) => setNumeroCuenta(e.target.value)} /></label>
      <div className="dos-columnas sin-margen">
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
      </div>
      <label>{tipo === 'credito' ? 'Deuda inicial (en negativo, ej.: -12.500)' : 'Saldo inicial'}
        <input inputMode="decimal" value={saldoInicial} onChange={(e) => setSaldoInicial(e.target.value)} placeholder="0" />
      </label>
      <div className="dos-columnas sin-margen">
        <label>Últimos 4 de la tarjeta
          <input inputMode="numeric" maxLength={4} value={ultimos4} onChange={(e) => setUltimos4(e.target.value.replace(/\D/g, ''))} />
        </label>
        {tipo === 'credito' ? (
          <label>Día de cierre<input inputMode="numeric" value={cierre} onChange={(e) => setCierre(e.target.value.replace(/\D/g, ''))} /></label>
        ) : (
          <label>Nombre para Atajos<input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="Ej.: prex" /></label>
        )}
      </div>
      {tipo !== 'credito' && (
        <label className="casilla">
          <input type="checkbox" checked={inversion || tipo === 'inversion'} disabled={tipo === 'inversion'}
            onChange={(e) => setInversion(e.target.checked)} />
          Es cuenta de inversión: aparece en el portafolio y su saldo cuenta como efectivo para invertir (Gletir, fondo de Itaú, cuenta remunerada)
        </label>
      )}
      {cuenta?.saldo !== undefined && (
        <p className="nota-chica">Saldo actual: {conMoneda(cuenta.saldo, cuenta.moneda)}. Se mueve solo con cada gasto, ingreso y transferencia.</p>
      )}
      {error && <p className="aviso">{error}</p>}
      {aviso && <p className="nota-chica">{aviso}</p>}
      <div className="acciones">
        <button className="secundario" onClick={onCerrar}>Cancelar</button>
        {cuenta && <button className="secundario" onClick={archivar}>{cuenta.activa ? 'Archivar' : 'Reactivar'}</button>}
        <button className="primario" onClick={guardar}>Guardar</button>
      </div>
      {cuenta && <button className="enlace" onClick={recalcular}>Recalcular saldo desde los movimientos</button>}
    </section>
  );
}
