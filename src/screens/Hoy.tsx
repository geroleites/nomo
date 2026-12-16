import { limit, orderBy, Timestamp, where } from 'firebase/firestore';
import { ruta, totalesGasto, useCatalogo, useColeccion, type Movimiento } from '../lib/datos';
import { conMoneda, formatear, type Moneda } from '../lib/dinero';
import { Torta } from '../components/Graficos';
import { encabezadoDia, inicioDeMes, nombreMes } from '../lib/fechas';

export function Hoy({ uid, onAbrir }: { uid: string; onAbrir: (m: Movimiento) => void }) {
  const ahora = new Date();
  const inicio = inicioDeMes(ahora);
  const inicioAnterior = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const mismoDiaAnterior = new Date(ahora.getFullYear(), ahora.getMonth() - 1, ahora.getDate(), 23, 59, 59);

  const recientes = useColeccion<Movimiento>(ruta(uid, 'movimientos'), [orderBy('fecha', 'desc'), limit(80)]);
  const dosMeses = useColeccion<Movimiento>(
    ruta(uid, 'movimientos'),
    [where('fecha', '>=', Timestamp.fromDate(inicioAnterior))],
    inicioAnterior.toISOString(),
  );
  const { cuenta, categoria, cuentas } = useCatalogo(uid);

  const delMes = dosMeses.items.filter((m) => m.fecha.toDate() >= inicio);
  const anteriorAlDia = dosMeses.items.filter((m) => {
    const f = m.fecha.toDate();
    return f < inicio && f <= mismoDiaAnterior;
  });
  const total = totalesGasto(delMes);
  const totalAnterior = totalesGasto(anteriorAlDia);
  const variacion = (m: Moneda) => (totalAnterior[m] > 0 ? Math.round(((total[m] - totalAnterior[m]) / totalAnterior[m]) * 100) : null);
  const porRevisar = recientes.items.filter((m) => m.estado === 'revisar').length;
  const ingresos = (mon: Moneda) => delMes.filter((m) => m.tipo === 'ingreso' && m.moneda === mon).reduce((s, m) => s + m.monto, 0);
  const saldoDe = (mon: Moneda, credito: boolean) => cuentas
    .filter((c) => c.activa && c.moneda === mon && (c.tipo === 'credito') === credito)
    .reduce((s, c) => s + (c.saldo ?? 0), 0);
  const filasCategoria = (mon: Moneda) => {
    const mapa = new Map<string, number>();
    for (const m of delMes) if (m.tipo === 'gasto' && m.moneda === mon) mapa.set(m.categoria, (mapa.get(m.categoria) ?? 0) + m.monto);
    return [...mapa.entries()].map(([k, v]) => ({ clave: k, etiqueta: categoria(k)?.nombre ?? k, valor: v }));
  };
  const hayDolares = total.USD > 0 || ingresos('USD') > 0 || cuentas.some((c) => c.activa && c.moneda === 'USD');
  const monedas: Moneda[] = hayDolares ? ['UYU', 'USD'] : ['UYU'];
  const comparar = (m: Moneda) => {
    const v = variacion(m);
    return v === null ? 'sin datos del mes pasado' : `${Math.abs(v)}% ${v <= 0 ? 'menos' : 'más'} que ${nombreMes(inicioAnterior.getMonth())} al día ${ahora.getDate()}`;
  };

  const grupos: { dia: string; movs: Movimiento[] }[] = [];
  for (const m of recientes.items) {
    const dia = encabezadoDia(m.fecha.toDate(), ahora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === dia) ultimo.movs.push(m);
    else grupos.push({ dia, movs: [m] });
  }

  return (
    <section>
      <div className="destacada">
        <p className="rotulo">Gastado en {nombreMes(ahora.getMonth())}</p>
        <div className="por-moneda">
          {monedas.map((m) => (
            <div key={m}>
              <span className="moneda-etiqueta">{m === 'UYU' ? 'Pesos' : 'Dólares'}</span>
              <p className="cifra">{conMoneda(total[m], m)}</p>
              <p className="comparacion">{comparar(m)}</p>
            </div>
          ))}
        </div>
      </div>

      {porRevisar > 0 && (
        <div className="senal">
          <strong>{porRevisar} {porRevisar === 1 ? 'movimiento' : 'movimientos'} por revisar</strong>
        </div>
      )}

      {monedas.map((m) => (
        <div key={m}>
          <h2 className="corte separado">{m === 'UYU' ? 'Pesos ($)' : 'Dólares (US$)'}</h2>
          <div className="tarjetas-resumen">
            <div><span className="rotulo">Ingresos del mes</span><strong>{conMoneda(ingresos(m), m)}</strong></div>
            <div><span className="rotulo">Gastos del mes</span><strong>{conMoneda(total[m], m)}</strong></div>
            <div><span className="rotulo">Ahorro del mes</span><strong className={ingresos(m) - total[m] < 0 ? 'negativo' : ''}>{conMoneda(ingresos(m) - total[m], m)}</strong></div>
            <div><span className="rotulo">Disponible en cuentas</span><strong>{conMoneda(saldoDe(m, false), m)}</strong></div>
          </div>
          {saldoDe(m, true) !== 0 && <p className="nota-chica">Deuda de tarjetas en {m === 'UYU' ? 'pesos' : 'dólares'}: {conMoneda(-saldoDe(m, true), m)}</p>}
        </div>
      ))}

      <div className="grilla-paneles">
        {monedas.map((m) => (
          <div className="panel" key={m}>
            <h2 className="panel-titulo">Gastos por categoría <small>{m === 'UYU' ? 'pesos' : 'dólares'} · {nombreMes(ahora.getMonth())}</small></h2>
            <Torta filas={filasCategoria(m)} moneda={m} rotulo="Gastado"
              vacio={`Todavía no hay gastos en ${m === 'UYU' ? 'pesos' : 'dólares'} este mes.`} />
          </div>
        ))}
      </div>

      <h2 className="corte separado">Últimos movimientos</h2>
      {recientes.error && <p className="aviso">No se pudieron leer los movimientos: {recientes.error}</p>}
      {!recientes.cargando && recientes.items.length === 0 && (
        <p className="vacio">Todavía no hay movimientos. Tocá + para cargar el primero, o creá tus cuentas en Cuentas.</p>
      )}

      {grupos.map((g) => (
        <div key={g.dia} className="dia">
          <h2 className="corte">{g.dia}</h2>
          <ul className="filas">
            {g.movs.map((m) => {
              const cta = cuenta(m.cuentaId);
              const signo = m.tipo === 'ingreso' ? '+' : m.tipo === 'gasto' ? '−' : '';
              return (
                <li key={m.id}>
                  <button className="fila" onClick={() => onAbrir(m)}>
                    <span className="codigo">{m.categoria || '··'}</span>
                    <span className="detalle">
                      <span className="comercio">{m.comercio || categoria(m.categoria)?.nombre || 'Sin detalle'}</span>
                      <span className="cuenta">
                        {cta?.nombre ?? 'Cuenta borrada'}
                        {m.tipo === 'transferencia' && ` → ${m.destinatario || cuenta(m.cuentaDestinoId)?.nombre || '?'}`}
                        {m.estado === 'revisar' && ' · por revisar'}
                      </span>
                    </span>
                    <span className={`monto ${m.tipo}`}>
                      {signo}{m.moneda === 'USD' ? 'US$ ' : ''}{formatear(m.monto)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
