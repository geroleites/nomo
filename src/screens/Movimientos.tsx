import { useMemo, useState } from 'react';
import { orderBy, Timestamp, where } from 'firebase/firestore';
import { ruta, useCatalogo, useColeccion, type Movimiento, type TipoMovimiento } from '../lib/datos';
import { conMoneda, formatear, type Moneda } from '../lib/dinero';
import { nombreMes } from '../lib/fechas';
import { entregarArchivo, libroExcel } from '../lib/exportar';
import { Torta } from '../components/Graficos';

const aInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fechaCorta = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

export function Movimientos({ uid, onAbrir }: { uid: string; onAbrir: (m: Movimiento) => void }) {
  const hoy = new Date();
  const [desfase, setDesfase] = useState(0);
  const [personalizado, setPersonalizado] = useState(false);
  const [desde, setDesde] = useState(aInput(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
  const [hasta, setHasta] = useState(aInput(hoy));
  const [tipo, setTipo] = useState<TipoMovimiento | ''>('');
  const [cuentaId, setCuentaId] = useState('');
  const [categoria, setCategoria] = useState('');
  const [texto, setTexto] = useState('');
  const [moneda, setMoneda] = useState<Moneda>('UYU');
  const [exportando, setExportando] = useState(false);

  const inicio = personalizado ? new Date(`${desde}T00:00:00`) : new Date(hoy.getFullYear(), hoy.getMonth() + desfase, 1);
  const fin = personalizado
    ? new Date(new Date(`${hasta}T00:00:00`).getTime() + 864e5)
    : new Date(hoy.getFullYear(), hoy.getMonth() + desfase + 1, 1);

  const movs = useColeccion<Movimiento>(
    ruta(uid, 'movimientos'),
    [where('fecha', '>=', Timestamp.fromDate(inicio)), where('fecha', '<', Timestamp.fromDate(fin)), orderBy('fecha', 'desc')],
    `${inicio.getTime()}-${fin.getTime()}`,
  );
  const { cuentas, categorias, cuenta, categoria: cat } = useCatalogo(uid);

  const filtrados = useMemo(() => {
    const q = texto.trim().toLowerCase();
    return movs.items.filter((m) =>
      (!tipo || m.tipo === tipo)
      && (!cuentaId || m.cuentaId === cuentaId || m.cuentaDestinoId === cuentaId)
      && (!categoria || m.categoria === categoria)
      && (!q || `${m.comercio} ${m.nota}`.toLowerCase().includes(q)));
  }, [movs.items, tipo, cuentaId, categoria, texto]);

  const deMoneda = filtrados.filter((m) => m.moneda === moneda);
  const gastos = deMoneda.filter((m) => m.tipo === 'gasto');
  const totalGastos = gastos.reduce((s, m) => s + m.monto, 0);
  const totalIngresos = deMoneda.filter((m) => m.tipo === 'ingreso').reduce((s, m) => s + m.monto, 0);
  const conCredito = gastos.filter((m) => m.pagaEn).reduce((s, m) => s + m.monto, 0);
  const porCat = new Map<string, number>();
  for (const m of gastos) porCat.set(m.categoria, (porCat.get(m.categoria) ?? 0) + m.monto);
  const medios = new Map<string, number>();
  for (const m of gastos) medios.set(m.cuentaId, (medios.get(m.cuentaId) ?? 0) + m.monto);
  const porMedio = [...medios.entries()].map(([k, v]) => ({ clave: k, etiqueta: cuenta(k)?.nombre ?? 'Cuenta borrada', valor: v }));
  const mayor = [...porCat.entries()].sort((a, b) => b[1] - a[1])[0];
  const mayorGasto = gastos.reduce<Movimiento | null>((a, m) => (!a || m.monto > a.monto ? m : a), null);

  const titulo = personalizado
    ? `${desde.split('-').reverse().join('/')} al ${hasta.split('-').reverse().join('/')}`
    : `${nombreMes(inicio.getMonth())} ${inicio.getFullYear()}`;

  async function exportar() {
    setExportando(true);
    try {
      const archivo = await libroExcel(filtrados, cuentas, categorias,
        `nomo_movimientos_${aInput(inicio)}_${aInput(new Date(fin.getTime() - 1))}.xlsx`);
      await entregarArchivo(archivo);
    } finally {
      setExportando(false);
    }
  }

  const hayFiltros = tipo || cuentaId || categoria || texto;

  return (
    <section>
      <div className="navegador-mes">
        {!personalizado && <button className="enlace" onClick={() => setDesfase(desfase - 1)} aria-label="Mes anterior">‹</button>}
        <p className="rotulo">{titulo[0].toUpperCase() + titulo.slice(1)}</p>
        {!personalizado && <button className="enlace" onClick={() => setDesfase(desfase + 1)} disabled={desfase >= 0} aria-label="Mes siguiente">›</button>}
      </div>

      <div className="tarjetas-resumen">
        <div><span className="rotulo">Gastos</span><strong>{conMoneda(totalGastos, moneda)}</strong></div>
        <div><span className="rotulo">Ingresos</span><strong>{conMoneda(totalIngresos, moneda)}</strong></div>
        <div><span className="rotulo">Neto</span><strong className={totalIngresos - totalGastos < 0 ? 'negativo' : ''}>{conMoneda(totalIngresos - totalGastos, moneda)}</strong></div>
        <div><span className="rotulo">Transacciones</span><strong>{deMoneda.length}</strong></div>
        <div><span className="rotulo">Gasto promedio</span><strong>{conMoneda(gastos.length ? Math.round(totalGastos / gastos.length) : 0, moneda)}</strong></div>
        <div><span className="rotulo">Con tarjeta de crédito</span><strong>{conMoneda(conCredito, moneda)}</strong></div>
        <div><span className="rotulo">Categoría principal</span><strong className="texto-tarjeta">{mayor ? `${cat(mayor[0])?.nombre ?? mayor[0]}` : '—'}</strong></div>
        <div><span className="rotulo">Mayor gasto</span><strong className="texto-tarjeta">{mayorGasto ? `${mayorGasto.comercio || cat(mayorGasto.categoria)?.nombre} · ${formatear(mayorGasto.monto)}` : '—'}</strong></div>
      </div>

      <div className="grilla-paneles">
        <div className="panel">
          <h2 className="panel-titulo">Gastos por categoría <small>{moneda}</small></h2>
          <Torta filas={[...porCat.entries()].map(([k, v]) => ({ clave: k, etiqueta: cat(k)?.nombre ?? k, valor: v }))}
            moneda={moneda} rotulo="Gastos" vacio="Sin gastos en este período." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Gastos por medio de pago <small>{moneda}</small></h2>
          <Torta filas={porMedio} moneda={moneda} rotulo="Gastos" vacio="Sin gastos en este período." />
        </div>
      </div>

      <details className="filtros" open={!!hayFiltros || personalizado}>
        <summary className="corte">Filtros y moneda{hayFiltros ? ' · activos' : ''}</summary>
        <div className="segmentos chico">
          {(['UYU', 'USD'] as const).map((m) => (
            <button key={m} className={moneda === m ? 'activo' : ''} onClick={() => setMoneda(m)}>{m}</button>
          ))}
        </div>
        <label className="casilla"><input type="checkbox" checked={personalizado} onChange={(e) => setPersonalizado(e.target.checked)} /> Rango de fechas personalizado</label>
        {personalizado && (
          <div className="dos-columnas sin-margen">
            <label>Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
            <label>Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
          </div>
        )}
        <div className="dos-columnas sin-margen">
          <label>Tipo
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimiento | '')}>
              <option value="">Todos</option>
              <option value="gasto">Gastos</option>
              <option value="ingreso">Ingresos</option>
              <option value="transferencia">Transferencias</option>
            </select>
          </label>
          <label>Medio de pago
            <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
              <option value="">Todos</option>
              {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </label>
        </div>
        <div className="dos-columnas sin-margen">
          <label>Categoría
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Todas</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.nombre}</option>)}
            </select>
          </label>
          <label>Buscar<input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Comercio o nota" /></label>
        </div>
        {hayFiltros && (
          <button className="enlace" onClick={() => { setTipo(''); setCuentaId(''); setCategoria(''); setTexto(''); }}>Limpiar filtros</button>
        )}
      </details>

      <button className="secundario ancho" onClick={exportar} disabled={exportando || filtrados.length === 0}>
        {exportando ? 'Armando el archivo…' : `Descargar Excel (${filtrados.length} movimientos)`}
      </button>

      {movs.error && <p className="aviso">No se pudieron leer los movimientos: {movs.error}</p>}
      {!movs.cargando && filtrados.length === 0 && <p className="vacio">No hay movimientos con estos filtros.</p>}

      <div className="tabla">
        <div className="tabla-cabecera" aria-hidden="true">
          <span>Fecha</span><span>Concepto</span><span>Medio de pago</span><span className="derecha">Monto</span>
        </div>
        {filtrados.map((m) => {
          const signo = m.tipo === 'ingreso' ? '+' : m.tipo === 'gasto' ? '−' : '';
          return (
            <button key={m.id} className="tabla-fila" onClick={() => onAbrir(m)}>
              <span className="tabla-fecha">{fechaCorta(m.fecha.toDate())}</span>
              <span className="tabla-concepto">
                <span className="codigo">{m.categoria}</span>
                <span className="comercio">{m.comercio || cat(m.categoria)?.nombre || 'Sin detalle'}</span>
              </span>
              <span className="tabla-medio">
                {cuenta(m.cuentaId)?.nombre ?? '—'}
                {m.tipo === 'transferencia' && ` → ${m.destinatario || cuenta(m.cuentaDestinoId)?.nombre || '?'}`}
              </span>
              <span className={`monto derecha ${m.tipo}`}>{signo}{m.moneda === 'USD' ? 'US$ ' : ''}{formatear(m.monto)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
