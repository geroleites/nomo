import { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, orderBy, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { ruta, useColeccion } from '../lib/datos';
import { aTexto, conMoneda, formatear, type Moneda } from '../lib/dinero';
import { leerMonto } from '../lib/preset';
import {
  calcularTotal, INSTRUMENTOS, posiciones, type Instrumento, type Operacion, type PrecioActual,
} from '../lib/inversiones';
import { Barras, Torta, type Fila } from '../components/Graficos';

const PLATAFORMAS = ['Gletir', 'Itaú', 'Santander', 'BROU', 'Interactive Brokers', 'Binance', 'Otro'];
const fecha = (d: Date) => d.toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: '2-digit' });
/** "1.234,5" → 1234.5; "0.5" → 0.5 (un solo punto se toma como decimal). */
function leerDecimal(t: string): number {
  const limpio = t.trim().replace(/[^\d.,]/g, '');
  if (limpio.includes(',')) return Number(limpio.replace(/\./g, '').replace(',', '.')) || 0;
  return (limpio.split('.').length > 2 ? Number(limpio.replace(/\./g, '')) : Number(limpio)) || 0;
}
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1).replace('.', ',')}%`;

export function Inversiones({ uid }: { uid: string }) {
  const ops = useColeccion<Operacion>(ruta(uid, 'operaciones'), [orderBy('fecha', 'desc')]);
  const precios = useColeccion<PrecioActual>(ruta(uid, 'precios'));
  const [moneda, setMoneda] = useState<Moneda>('USD');
  const [form, setForm] = useState<Operacion | 'nueva' | null>(null);
  const [precioDe, setPrecioDe] = useState<string | null>(null);

  if (form) {
    return <FormOperacion uid={uid} op={form === 'nueva' ? undefined : form} onCerrar={() => setForm(null)} />;
  }

  const todas = posiciones(ops.items, precios.items).filter((p) => p.moneda === moneda);
  const abiertas = todas.filter((p) => p.cantidad > 0);
  const valor = abiertas.reduce((s, p) => s + p.valor, 0);
  const costo = abiertas.reduce((s, p) => s + p.costo, 0);
  const noRealizado = valor - costo;
  const realizado = todas.reduce((s, p) => s + p.realizado, 0);
  const comisiones = todas.reduce((s, p) => s + p.comisiones, 0);
  const aportado = todas.reduce((s, p) => s + p.aportado, 0);
  const rendimiento = costo ? (noRealizado / costo) * 100 : 0;
  const sinPrecio = abiertas.filter((p) => p.precioActual === undefined).length;

  const agrupar = (clave: (p: (typeof abiertas)[number]) => string): Fila[] => {
    const m = new Map<string, number>();
    for (const p of abiertas) m.set(clave(p), (m.get(clave(p)) ?? 0) + p.valor);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ clave: k, etiqueta: k, valor: v }));
  };

  async function guardarPrecio(clave: string, texto: string) {
    const precio = leerDecimal(texto);
    if (precio > 0) await setDoc(doc(db, ruta(uid, 'precios', clave)), { precio, actualizado: serverTimestamp() });
    setPrecioDe(null);
  }

  return (
    <section>
      <div className="destacada">
        <div className="fila-titulo">
          <p className="rotulo">Valor del portafolio</p>
          <div className="segmentos chico">
            {(['USD', 'UYU'] as const).map((m) => (
              <button key={m} className={moneda === m ? 'activo' : ''} onClick={() => setMoneda(m)}>{m}</button>
            ))}
          </div>
        </div>
        <p className="cifra">{conMoneda(valor, moneda)}</p>
        <p className="comparacion">
          {costo ? `${pct(rendimiento)} sobre lo invertido` : 'Todavía no hay posiciones en esta moneda'}
          {sinPrecio > 0 && ` · ${sinPrecio} sin precio actual (se valúan al costo)`}
        </p>
      </div>

      <div className="tarjetas-resumen">
        <div><span className="rotulo">Invertido (costo)</span><strong>{conMoneda(costo, moneda)}</strong></div>
        <div><span className="rotulo">Ganancia no realizada</span><strong className={noRealizado < 0 ? 'negativo' : 'positivo'}>{conMoneda(noRealizado, moneda)}</strong></div>
        <div><span className="rotulo">Ganancia realizada</span><strong className={realizado < 0 ? 'negativo' : 'positivo'}>{conMoneda(realizado, moneda)}</strong></div>
        <div><span className="rotulo">Aportes netos</span><strong>{conMoneda(aportado, moneda)}</strong></div>
        <div><span className="rotulo">Comisiones pagadas</span><strong>{conMoneda(comisiones, moneda)}</strong></div>
        <div><span className="rotulo">Posiciones abiertas</span><strong>{abiertas.length}</strong></div>
      </div>

      <button className="primario ancho" onClick={() => setForm('nueva')}>Agregar compra o venta</button>

      <div className="grilla-paneles">
        <div className="panel">
          <h2 className="panel-titulo">Por tipo de instrumento <small>{moneda}</small></h2>
          <Torta filas={agrupar((p) => p.instrumento)} moneda={moneda} rotulo="Portafolio" vacio="Sin posiciones abiertas." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Por activo <small>{moneda}</small></h2>
          <Torta filas={agrupar((p) => p.activo)} moneda={moneda} rotulo="Portafolio" vacio="Sin posiciones abiertas." />
        </div>
      </div>
      <div className="panel">
        <h2 className="panel-titulo">Por plataforma</h2>
        <Barras filas={agrupar((p) => [...p.plataformas].join(', '))} vacio="Sin posiciones abiertas." />
      </div>

      <h2 className="corte separado">Posiciones</h2>
      {todas.length === 0 && <p className="vacio">Cargá tu primera compra para ver el portafolio.</p>}
      <ul className="filas">
        {todas.map((p) => (
          <li key={p.clave} className="posicion">
            <div className="fila estatica">
              <span className="codigo">{p.activo.slice(0, 4)}</span>
              <span className="detalle">
                <span className="comercio">{p.activo} <span className="cuenta">· {p.instrumento}</span></span>
                <span className="cuenta">
                  {p.cantidad > 0
                    ? `${formatear(Math.round(p.cantidad * 100))} u. · costo prom. ${formatear(Math.round((p.costo / p.cantidad)))}`
                    : 'Posición cerrada'}
                  {p.precioActual !== undefined && ` · precio ${String(p.precioActual).replace('.', ',')}`}
                </span>
              </span>
              <span className="monto">
                {conMoneda(p.valor, p.moneda)}
                <span className={`cuenta bloque-linea ${p.noRealizado + p.realizado < 0 ? 'negativo' : 'positivo'}`}>
                  {conMoneda(p.noRealizado + p.realizado, p.moneda)}
                </span>
              </span>
            </div>
            {p.cantidad > 0 && (precioDe === p.clave ? (
              <form className="en-linea" onSubmit={(e) => { e.preventDefault(); guardarPrecio(p.clave, (e.currentTarget.elements.namedItem('precio') as HTMLInputElement).value); }}>
                <input name="precio" inputMode="decimal" placeholder={`Precio actual en ${p.moneda}`} autoFocus />
                <button className="primario">Guardar</button>
              </form>
            ) : (
              <button className="enlace" onClick={() => setPrecioDe(p.clave)}>Actualizar precio actual</button>
            ))}
          </li>
        ))}
      </ul>

      <h2 className="corte separado">Operaciones</h2>
      <div className="tabla tabla-operaciones">
        <div className="tabla-cabecera" aria-hidden="true">
          <span>Fecha</span><span>Activo</span><span>Cant. × valor</span><span className="derecha">Total</span>
        </div>
        {ops.items.map((o) => (
          <button key={o.id} className="tabla-fila" onClick={() => setForm(o)}>
            <span className="tabla-fecha">{fecha(o.fecha.toDate())}</span>
            <span className="tabla-concepto">
              <span className="codigo">{o.tipo === 'compra' ? 'CO' : 'VE'}</span>
              <span className="comercio">{o.activo} <span className="cuenta">· {o.plataforma}</span></span>
            </span>
            <span className="tabla-medio">{String(o.cantidad).replace('.', ',')} × {String(o.precio).replace('.', ',')}</span>
            <span className={`monto derecha ${o.tipo === 'venta' ? 'ingreso' : ''}`}>
              {o.tipo === 'compra' ? '−' : '+'}{conMoneda(o.montoTotal, o.moneda)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function FormOperacion({ uid, op, onCerrar }: { uid: string; op?: Operacion; onCerrar: () => void }) {
  const hoy = new Date();
  const [tipo, setTipo] = useState<Operacion['tipo']>(op?.tipo ?? 'compra');
  const [dia, setDia] = useState((op?.fecha.toDate() ?? hoy).toISOString().slice(0, 10));
  const [instrumento, setInstrumento] = useState<Instrumento>(op?.instrumento ?? 'Acción');
  const [activo, setActivo] = useState(op?.activo ?? '');
  const [cantidad, setCantidad] = useState(op ? String(op.cantidad).replace('.', ',') : '');
  const [precio, setPrecio] = useState(op ? String(op.precio).replace('.', ',') : '');
  const [comision, setComision] = useState(op ? aTexto(op.comision) : '');
  const [moneda, setMoneda] = useState<Moneda>(op?.moneda ?? 'USD');
  const [plataforma, setPlataforma] = useState(op?.plataforma ?? 'Gletir');
  const [nota, setNota] = useState(op?.nota ?? '');
  const [totalManual, setTotalManual] = useState(op ? aTexto(op.montoTotal) : '');
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [borrar, setBorrar] = useState(false);

  const q = leerDecimal(cantidad);
  const p = leerDecimal(precio);
  const c = leerMonto(comision);
  const calculado = calcularTotal(tipo, q, p, c);
  const total = manual ? leerMonto(totalManual) : calculado;

  async function guardar() {
    if (!activo.trim()) return setError('Poné el activo (ticker o nombre).');
    if (!(q > 0) || !(p > 0)) return setError('Cantidad y valor tienen que ser mayores a cero.');
    const datos = {
      fecha: Timestamp.fromDate(new Date(`${dia}T12:00:00`)),
      tipo, instrumento, activo: activo.trim().toUpperCase(), cantidad: q, precio: p, comision: c,
      montoTotal: total, moneda, plataforma: plataforma.trim(), nota: nota.trim(),
    };
    if (op) await updateDoc(doc(db, ruta(uid, 'operaciones', op.id)), datos);
    else await addDoc(collection(db, ruta(uid, 'operaciones')), { ...datos, creado: serverTimestamp() });
    onCerrar();
  }

  async function eliminar() {
    if (!op) return;
    if (!borrar) return setBorrar(true);
    await deleteDoc(doc(db, ruta(uid, 'operaciones', op.id)));
    onCerrar();
  }

  return (
    <section className="formulario angosto">
      <h2 className="panel-titulo">{op ? 'Editar operación' : 'Nueva operación'}</h2>
      <div className="segmentos">
        {(['compra', 'venta'] as const).map((t) => (
          <button key={t} className={tipo === t ? 'activo' : ''} onClick={() => setTipo(t)}>{t === 'compra' ? 'Compra' : 'Venta'}</button>
        ))}
      </div>
      <div className="dos-columnas sin-margen">
        <label>Fecha<input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
        <label>Tipo de instrumento
          <select value={instrumento} onChange={(e) => setInstrumento(e.target.value as Instrumento)}>
            {INSTRUMENTOS.map((i) => <option key={i}>{i}</option>)}
          </select>
        </label>
      </div>
      <label>Activo (ticker o nombre)<input value={activo} onChange={(e) => setActivo(e.target.value)} placeholder="Ej.: SPY, AAPL, Bono global 2031" /></label>
      <div className="dos-columnas sin-margen">
        <label>Cantidad<input inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></label>
        <label>Valor por unidad<input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} /></label>
      </div>
      <div className="dos-columnas sin-margen">
        <label>Comisión<input inputMode="decimal" value={comision} onChange={(e) => setComision(e.target.value)} placeholder="0" /></label>
        <label>Moneda
          <select value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}>
            <option value="USD">Dólares (USD)</option>
            <option value="UYU">Pesos (UYU)</option>
          </select>
        </label>
      </div>
      <label>Plataforma de compra
        <input list="plataformas" value={plataforma} onChange={(e) => setPlataforma(e.target.value)} />
        <datalist id="plataformas">{PLATAFORMAS.map((x) => <option key={x} value={x} />)}</datalist>
      </label>
      <div className="total-operacion">
        <span className="rotulo">Monto total de {tipo === 'compra' ? 'compra' : 'venta'}</span>
        {manual ? (
          <input inputMode="decimal" value={totalManual} onChange={(e) => setTotalManual(e.target.value)} />
        ) : (
          <strong className="cifra-chica">{conMoneda(calculado, moneda)}</strong>
        )}
        <span className="nota-chica">
          {tipo === 'compra' ? 'Cantidad × valor + comisión' : 'Cantidad × valor − comisión'}.{' '}
          <button className="enlace" onClick={() => { setManual(!manual); setTotalManual(aTexto(calculado)); }}>
            {manual ? 'Calcular solo' : 'Escribirlo a mano'}
          </button>
        </span>
      </div>
      <label>Nota<input value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      {error && <p className="aviso">{error}</p>}
      <div className="acciones">
        <button className="secundario" onClick={onCerrar}>Cancelar</button>
        {op && <button className="secundario" onClick={eliminar}>{borrar ? 'Tocá de nuevo' : 'Borrar'}</button>}
        <button className="primario" onClick={guardar}>Guardar</button>
      </div>
    </section>
  );
}
