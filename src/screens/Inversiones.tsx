import { useState } from 'react';
import { doc, orderBy, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { ruta, TIPOS_CUENTA, useCatalogo, useColeccion, type Cuenta } from '../lib/datos';
import { aTexto, conMoneda, formatear, type Moneda } from '../lib/dinero';
import { leerMonto } from '../lib/preset';
import { borrarOperacion, guardarOperacion } from '../lib/saldos';
import {
  calcularTotal, INSTRUMENTOS, posiciones, type Instrumento, type Operacion, type Posicion, type PrecioActual,
} from '../lib/inversiones';
import { Torta, type Fila } from '../components/Graficos';

const fecha = (d: Date) => d.toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: '2-digit' });
/** "1.234,5" → 1234.5; "0.5" → 0.5 (un solo punto se toma como decimal). */
function leerDecimal(t: string): number {
  const limpio = t.trim().replace(/[^\d.,]/g, '');
  if (limpio.includes(',')) return Number(limpio.replace(/\./g, '').replace(',', '.')) || 0;
  return (limpio.split('.').length > 2 ? Number(limpio.replace(/\./g, '')) : Number(limpio)) || 0;
}
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1).replace('.', ',')}%`;
const numero = (n: number) => String(n).replace('.', ',');
export const esDeInversion = (c: Cuenta) => c.inversion === true || c.tipo === 'inversion';

export function Inversiones({ uid }: { uid: string }) {
  const ops = useColeccion<Operacion>(ruta(uid, 'operaciones'), [orderBy('fecha', 'desc')]);
  const precios = useColeccion<PrecioActual>(ruta(uid, 'precios'));
  const { cuentas, cuenta } = useCatalogo(uid);
  const [moneda, setMoneda] = useState<Moneda>('USD');
  const [form, setForm] = useState<Operacion | 'nueva' | null>(null);
  const [precioDe, setPrecioDe] = useState<string | null>(null);

  const cuentasInversion = cuentas.filter((c) => c.activa && esDeInversion(c));

  if (form) {
    return <FormOperacion uid={uid} op={form === 'nueva' ? undefined : form} cuentas={cuentasInversion}
      todas={cuentas} onCerrar={() => setForm(null)} />;
  }

  const todas = posiciones(ops.items, precios.items).filter((p) => p.moneda === moneda);
  const abiertas = todas.filter((p) => p.cantidad > 0);
  const deMoneda = cuentasInversion.filter((c) => c.moneda === moneda);
  const efectivo = deMoneda.reduce((s, c) => s + (c.saldo ?? 0), 0);
  const enInstrumentos = abiertas.reduce((s, p) => s + p.valor, 0);
  const costo = abiertas.reduce((s, p) => s + p.costo, 0);
  const noRealizado = enInstrumentos - costo;
  const realizado = todas.reduce((s, p) => s + p.realizado, 0);
  const comCompra = todas.reduce((s, p) => s + p.comisionesCompra, 0);
  const comVenta = todas.reduce((s, p) => s + p.comisionesVenta, 0);
  const rendimiento = costo ? (noRealizado / costo) * 100 : 0;
  const sinPrecio = abiertas.filter((p) => p.precioActual === undefined).length;

  // Agrupa posiciones por la cuenta donde están (las viejas sin cuenta, por plataforma).
  const grupos = new Map<string, { titulo: string; detalle: string; efectivo: number; posiciones: Posicion[] }>();
  for (const c of deMoneda) {
    grupos.set(c.id, { titulo: c.nombre, detalle: `${c.institucion} · ${TIPOS_CUENTA[c.tipo]}`, efectivo: c.saldo ?? 0, posiciones: [] });
  }
  for (const p of todas) {
    const clave = p.cuentaId ?? `plataforma:${p.plataforma}`;
    if (!grupos.has(clave)) {
      const c = p.cuentaId ? cuenta(p.cuentaId) : undefined;
      grupos.set(clave, {
        titulo: c?.nombre ?? p.plataforma, detalle: c ? 'Cuenta archivada o no marcada como de inversión' : 'Sin cuenta asignada: editá la operación para elegirla',
        efectivo: 0, posiciones: [],
      });
    }
    grupos.get(clave)!.posiciones.push(p);
  }
  const listaGrupos = [...grupos.entries()].map(([clave, g]) => ({
    clave, ...g, total: g.efectivo + g.posiciones.filter((p) => p.cantidad > 0).reduce((s, p) => s + p.valor, 0),
  })).sort((a, b) => b.total - a.total);

  const agrupar = (clave: (p: Posicion) => string, conEfectivo = false): Fila[] => {
    const m = new Map<string, number>();
    for (const p of abiertas) m.set(clave(p), (m.get(clave(p)) ?? 0) + p.valor);
    if (conEfectivo && efectivo > 0) m.set('Efectivo en cuentas', (m.get('Efectivo en cuentas') ?? 0) + efectivo);
    return [...m.entries()].map(([k, v]) => ({ clave: k, etiqueta: k, valor: v }));
  };

  // Comisiones por cuenta
  const comisionesPorCuenta = new Map<string, { compra: number; venta: number }>();
  for (const p of todas) {
    const nombre = (p.cuentaId && cuenta(p.cuentaId)?.nombre) || p.plataforma;
    const c = comisionesPorCuenta.get(nombre) ?? { compra: 0, venta: 0 };
    c.compra += p.comisionesCompra;
    c.venta += p.comisionesVenta;
    comisionesPorCuenta.set(nombre, c);
  }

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
        <p className="cifra">{conMoneda(enInstrumentos + efectivo, moneda)}</p>
        <div className="destacada-pie">
          <span>Instrumentos <strong>{conMoneda(enInstrumentos, moneda)}</strong></span>
          <span>Efectivo <strong>{conMoneda(efectivo, moneda)}</strong></span>
          {costo > 0 && <span>Rendimiento <strong>{pct(rendimiento)}</strong></span>}
        </div>
        {sinPrecio > 0 && <p className="comparacion">{sinPrecio} {sinPrecio === 1 ? 'posición sin precio actual, se valúa' : 'posiciones sin precio actual, se valúan'} al costo.</p>}
      </div>

      {cuentasInversion.length === 0 && (
        <div className="senal">
          <span>Para armar el portafolio, en <strong>Cuentas</strong> creá o editá tus cuentas de inversión (Gletir, el fondo de Itaú, la cuenta remunerada de Mercado Pago o Prex) y marcá “Es cuenta de inversión”.</span>
        </div>
      )}

      <div className="tarjetas-resumen">
        <div><span className="rotulo">Invertido (costo)</span><strong>{conMoneda(costo, moneda)}</strong></div>
        <div><span className="rotulo">Ganancia no realizada</span><strong className={noRealizado < 0 ? 'negativo' : 'positivo'}>{conMoneda(noRealizado, moneda)}</strong></div>
        <div><span className="rotulo">Ganancia realizada</span><strong className={realizado < 0 ? 'negativo' : 'positivo'}>{conMoneda(realizado, moneda)}</strong></div>
        <div><span className="rotulo">Efectivo en cuentas</span><strong>{conMoneda(efectivo, moneda)}</strong></div>
        <div><span className="rotulo">Comisiones pagadas</span><strong className={comCompra + comVenta > 0 ? 'negativo' : ''}>{conMoneda(comCompra + comVenta, moneda)}</strong></div>
        <div><span className="rotulo">Posiciones abiertas</span><strong>{abiertas.length}</strong></div>
      </div>

      <button className="primario ancho" onClick={() => setForm('nueva')}>Agregar compra o venta</button>

      <div className="grilla-paneles">
        <div className="panel">
          <h2 className="panel-titulo">Por cuenta <small>{moneda}</small></h2>
          <Torta filas={listaGrupos.map((g) => ({ clave: g.clave, etiqueta: g.titulo, valor: g.total }))}
            moneda={moneda} rotulo="Portafolio" vacio="Sin cuentas de inversión en esta moneda." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Por tipo de instrumento <small>{moneda}</small></h2>
          <Torta filas={agrupar((p) => p.instrumento, true)} moneda={moneda} rotulo="Portafolio" vacio="Sin posiciones ni efectivo." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Por activo <small>{moneda}</small></h2>
          <Torta filas={agrupar((p) => p.activo)} moneda={moneda} rotulo="Instrumentos" vacio="Sin posiciones abiertas." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Comisiones pagadas <small>{moneda}</small></h2>
          <Torta filas={[
            { clave: 'compra', etiqueta: 'Comisiones de compra', valor: comCompra },
            { clave: 'venta', etiqueta: 'Comisiones de venta', valor: comVenta },
          ]} moneda={moneda} rotulo="Comisiones" vacio="Todavía no pagaste comisiones en esta moneda." />
        </div>
      </div>

      {comisionesPorCuenta.size > 0 && (
        <div className="panel">
          <h2 className="panel-titulo">Comisiones por cuenta <small>no suman al portafolio</small></h2>
          <div className="cuadro" role="table" aria-label="Comisiones por cuenta">
            <div className="cuadro-fila cuadro-cabecera" role="row">
              <span role="columnheader">Cuenta</span><span role="columnheader">Compra</span>
              <span role="columnheader">Venta</span><span role="columnheader">Total</span>
            </div>
            {[...comisionesPorCuenta.entries()].map(([nombre, c]) => (
              <div className="cuadro-fila" role="row" key={nombre}>
                <span role="cell">{nombre}</span><span role="cell">{formatear(c.compra)}</span>
                <span role="cell">{formatear(c.venta)}</span><span role="cell"><strong>{formatear(c.compra + c.venta)}</strong></span>
              </div>
            ))}
            <div className="cuadro-fila cuadro-total" role="row">
              <span role="cell">Total</span><span role="cell">{formatear(comCompra)}</span>
              <span role="cell">{formatear(comVenta)}</span><span role="cell">{conMoneda(comCompra + comVenta, moneda)}</span>
            </div>
          </div>
        </div>
      )}

      <h2 className="corte separado">Detalle por cuenta</h2>
      {listaGrupos.length === 0 && <p className="vacio">Cargá tu primera compra para ver el portafolio.</p>}
      {listaGrupos.map((g) => (
        <div className="panel" key={g.clave}>
          <h2 className="panel-titulo">{g.titulo} <small>{conMoneda(g.total, moneda)}</small></h2>
          <p className="nota-chica sin-margen">{g.detalle}</p>
          <ul className="filas">
            {cuenta(g.clave) && (
              <li className="fila estatica">
                <span className="codigo">$</span>
                <span className="detalle"><span className="comercio">Efectivo</span><span className="cuenta">Disponible en la cuenta, sin invertir</span></span>
                <span className="monto">{conMoneda(g.efectivo, moneda)}</span>
              </li>
            )}
            {g.posiciones.map((p) => (
              <li key={p.clave} className="posicion">
                <div className="fila estatica">
                  <span className="codigo">{p.activo.slice(0, 4)}</span>
                  <span className="detalle">
                    <span className="comercio">{p.activo} <span className="cuenta">· {p.instrumento}</span></span>
                    <span className="cuenta">
                      {p.cantidad > 0
                        ? `${numero(p.cantidad)} u. · costo prom. ${numero(Math.round((p.costo / p.cantidad)) / 100)}`
                        : 'Posición cerrada'}
                      {p.precioActual !== undefined && p.cantidad > 0 && ` · precio ${numero(p.precioActual)}`}
                    </span>
                  </span>
                  <span className="monto">
                    {p.cantidad > 0 ? conMoneda(p.valor, p.moneda) : '—'}
                    <span className={`cuenta bloque-linea ${p.noRealizado + p.realizado < 0 ? 'negativo' : 'positivo'}`}>
                      {conMoneda(p.cantidad > 0 ? p.noRealizado + p.realizado : p.realizado, p.moneda)}
                    </span>
                  </span>
                </div>
                {p.cantidad > 0 && (precioDe === p.clave ? (
                  <form className="en-linea" onSubmit={(e) => { e.preventDefault(); guardarPrecio(p.precioClave, (e.currentTarget.elements.namedItem('precio') as HTMLInputElement).value); }}>
                    <input name="precio" inputMode="decimal" placeholder={`Precio actual en ${p.moneda}`} autoFocus />
                    <button className="primario">Guardar</button>
                  </form>
                ) : (
                  <button className="enlace" onClick={() => setPrecioDe(p.clave)}>Actualizar precio actual</button>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <h2 className="corte separado">Operaciones</h2>
      <div className="tabla tabla-operaciones">
        <div className="tabla-cabecera" aria-hidden="true">
          <span>Fecha</span><span>Activo</span><span>Cant. × valor</span><span className="derecha">Total</span>
        </div>
        {ops.items.length === 0 && <p className="nota-chica">Todavía no hay operaciones.</p>}
        {ops.items.map((o) => (
          <button key={o.id} className="tabla-fila" onClick={() => setForm(o)}>
            <span className="tabla-fecha">{fecha(o.fecha.toDate())}</span>
            <span className="tabla-concepto">
              <span className="codigo">{o.tipo === 'compra' ? 'CO' : 'VE'}</span>
              <span className="comercio">{o.activo} <span className="cuenta">· {(o.cuentaId && cuenta(o.cuentaId)?.nombre) || o.plataforma}</span></span>
            </span>
            <span className="tabla-medio">{numero(o.cantidad)} × {numero(o.precio)}{o.comision ? ` + com. ${formatear(o.comision)}` : ''}</span>
            <span className={`monto derecha ${o.tipo === 'venta' ? 'ingreso' : ''}`}>
              {o.tipo === 'compra' ? '−' : '+'}{conMoneda(o.montoTotal, o.moneda)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function FormOperacion({ uid, op, cuentas, todas, onCerrar }: {
  uid: string; op?: Operacion; cuentas: Cuenta[]; todas: Cuenta[]; onCerrar: () => void;
}) {
  const hoy = new Date();
  const [tipo, setTipo] = useState<Operacion['tipo']>(op?.tipo ?? 'compra');
  const [dia, setDia] = useState((op?.fecha.toDate() ?? hoy).toISOString().slice(0, 10));
  const [instrumento, setInstrumento] = useState<Instrumento>(op?.instrumento ?? 'Acción');
  const [activo, setActivo] = useState(op?.activo ?? '');
  const [cantidad, setCantidad] = useState(op ? numero(op.cantidad) : '');
  const [precio, setPrecio] = useState(op ? numero(op.precio) : '');
  const [comision, setComision] = useState(op ? aTexto(op.comision) : '');
  const [cuentaId, setCuentaId] = useState(op?.cuentaId ?? (cuentas.length === 1 ? cuentas[0].id : ''));
  const [nota, setNota] = useState(op?.nota ?? '');
  const [error, setError] = useState<string | null>(null);
  const [borrar, setBorrar] = useState(false);

  // La cuenta de la operación aunque ya no esté marcada como de inversión.
  const opciones = op?.cuentaId && !cuentas.some((c) => c.id === op.cuentaId)
    ? [...cuentas, ...todas.filter((c) => c.id === op.cuentaId)] : cuentas;
  const cuenta = opciones.find((c) => c.id === cuentaId);
  const moneda: Moneda = cuenta?.moneda ?? op?.moneda ?? 'USD';

  const q = leerDecimal(cantidad);
  const p = leerDecimal(precio);
  const c = leerMonto(comision);
  const bruto = Math.round(q * p * 100);
  const total = calcularTotal(tipo, q, p, c);

  async function guardar() {
    if (!cuenta) return setError('Elegí la cuenta de inversión.');
    if (!activo.trim()) return setError('Poné el activo (ticker o nombre).');
    if (!(q > 0) || !(p > 0)) return setError('Cantidad y valor tienen que ser mayores a cero.');
    const datos = {
      fecha: Timestamp.fromDate(new Date(`${dia}T12:00:00`)),
      tipo, instrumento, activo: activo.trim().toUpperCase(), cantidad: q, precio: p, comision: c,
      montoTotal: total, moneda, cuentaId: cuenta.id, plataforma: cuenta.nombre, nota: nota.trim(),
    };
    await guardarOperacion(uid, op ? datos : { ...datos, creado: serverTimestamp() }, op);
    onCerrar();
  }

  async function eliminar() {
    if (!op) return;
    if (!borrar) return setBorrar(true);
    await borrarOperacion(uid, op);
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
      <label>Cuenta de inversión
        <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
          <option value="" disabled>{opciones.length ? 'Elegí la cuenta' : 'No hay cuentas de inversión'}</option>
          {opciones.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {x.moneda === 'USD' ? 'US$' : '$'}</option>)}
        </select>
      </label>
      {opciones.length === 0 && <p className="aviso">Primero, en Cuentas, marcá cuáles son de inversión (por ejemplo Gletir).</p>}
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
        <label>Valor por unidad ({moneda})<input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} /></label>
      </div>
      <label>Comisión ({moneda})<input inputMode="decimal" value={comision} onChange={(e) => setComision(e.target.value)} placeholder="0" /></label>
      <div className="total-operacion">
        <span className="rotulo">{tipo === 'compra' ? 'Sale de la cuenta' : 'Entra a la cuenta'}</span>
        <strong className="cifra-chica">{conMoneda(total, moneda)}</strong>
        <span className="nota-chica sin-margen">
          {conMoneda(bruto, moneda)} van al portafolio{tipo === 'venta' ? ' (salen de la posición)' : ''}; {conMoneda(c, moneda)} de comisión se registran aparte.
          {tipo === 'venta' && ' La plata queda como efectivo en la cuenta hasta que la transfieras.'}
        </span>
      </div>
      <label>Nota<input value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      {error && <p className="aviso">{error}</p>}
      <div className="acciones">
        <button className="secundario" onClick={onCerrar}>Cancelar</button>
        {op && <button className="secundario peligro" onClick={eliminar}>{borrar ? 'Tocá de nuevo' : 'Borrar'}</button>}
        <button className="primario" onClick={guardar}>Guardar</button>
      </div>
    </section>
  );
}
