import { limit, orderBy, Timestamp, where } from 'firebase/firestore';
import { ruta, totalesGasto, useCatalogo, useColeccion, type Movimiento } from '../lib/datos';
import { conMoneda, formatear } from '../lib/dinero';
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
  const { cuenta, categoria } = useCatalogo(uid);

  const delMes = dosMeses.items.filter((m) => m.fecha.toDate() >= inicio);
  const anteriorAlDia = dosMeses.items.filter((m) => {
    const f = m.fecha.toDate();
    return f < inicio && f <= mismoDiaAnterior;
  });
  const total = totalesGasto(delMes);
  const totalAnterior = totalesGasto(anteriorAlDia);
  const variacion = totalAnterior.UYU > 0 ? Math.round(((total.UYU - totalAnterior.UYU) / totalAnterior.UYU) * 100) : null;
  const porRevisar = recientes.items.filter((m) => m.estado === 'revisar').length;

  const grupos: { dia: string; movs: Movimiento[] }[] = [];
  for (const m of recientes.items) {
    const dia = encabezadoDia(m.fecha.toDate(), ahora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === dia) ultimo.movs.push(m);
    else grupos.push({ dia, movs: [m] });
  }

  return (
    <section>
      <p className="rotulo">{nombreMes(ahora.getMonth()).toUpperCase()} · GASTADO</p>
      <p className="cifra">$ {formatear(total.UYU)}</p>
      {total.USD > 0 && <p className="cifra-chica">+ {conMoneda(total.USD, 'USD')}</p>}
      <p className="comparacion">
        {variacion === null
          ? 'Sin datos del mes pasado para comparar'
          : `${Math.abs(variacion)}% ${variacion <= 0 ? 'menos' : 'más'} que ${nombreMes(inicioAnterior.getMonth())} al día ${ahora.getDate()}`}
      </p>

      {porRevisar > 0 && (
        <div className="senal">
          <strong>{porRevisar} {porRevisar === 1 ? 'movimiento' : 'movimientos'} por revisar</strong>
        </div>
      )}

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
                        {m.tipo === 'transferencia' && ` → ${cuenta(m.cuentaDestinoId)?.nombre ?? '?'}`}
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
