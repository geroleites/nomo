import { useState } from 'react';
import { orderBy, Timestamp, where } from 'firebase/firestore';
import { ruta, useCatalogo, useColeccion, type Movimiento } from '../lib/datos';
import { formatear, type Moneda } from '../lib/dinero';
import { nombreMes } from '../lib/fechas';

export function Mes({ uid }: { uid: string }) {
  const hoy = new Date();
  const [desfase, setDesfase] = useState(0);
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() + desfase, 1);
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + desfase + 1, 1);
  const [moneda, setMoneda] = useState<Moneda>('UYU');

  const movs = useColeccion<Movimiento>(
    ruta(uid, 'movimientos'),
    [where('fecha', '>=', Timestamp.fromDate(inicio)), where('fecha', '<', Timestamp.fromDate(fin)), orderBy('fecha')],
    inicio.toISOString(),
  );
  const { categoria } = useCatalogo(uid);

  const deMoneda = movs.items.filter((m) => m.moneda === moneda);
  const gastos = deMoneda.filter((m) => m.tipo === 'gasto');
  const ingresos = deMoneda.filter((m) => m.tipo === 'ingreso').reduce((s, m) => s + m.monto, 0);
  const totalGastos = gastos.reduce((s, m) => s + m.monto, 0);
  const credito = gastos.filter((m) => m.pagaEn).reduce((s, m) => s + m.monto, 0);

  const porCategoria = new Map<string, number>();
  for (const m of gastos) porCategoria.set(m.categoria, (porCategoria.get(m.categoria) ?? 0) + m.monto);
  const filas = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
  const maximo = filas[0]?.[1] ?? 1;
  const ahorro = ingresos > 0 ? Math.round(((ingresos - totalGastos) / ingresos) * 100) : null;

  return (
    <section>
      <div className="navegador-mes">
        <button className="enlace" onClick={() => setDesfase(desfase - 1)} aria-label="Mes anterior">‹</button>
        <p className="rotulo">{nombreMes(inicio.getMonth()).toUpperCase()} {inicio.getFullYear()}</p>
        <button className="enlace" onClick={() => setDesfase(desfase + 1)} disabled={desfase >= 0} aria-label="Mes siguiente">›</button>
      </div>
      <div className="segmentos chico">
        {(['UYU', 'USD'] as const).map((m) => (
          <button key={m} className={moneda === m ? 'activo' : ''} onClick={() => setMoneda(m)}>{m}</button>
        ))}
      </div>

      <p className="cifra">{moneda === 'USD' ? 'US$' : '$'} {formatear(totalGastos)}</p>
      <dl className="resumen">
        <div><dt>Ingresos</dt><dd>{formatear(ingresos)}</dd></div>
        <div><dt>Ahorro</dt><dd>{ahorro === null ? '—' : `${ahorro}%`}</dd></div>
        <div><dt>Con crédito</dt><dd>{formatear(credito)}</dd></div>
      </dl>

      <h2 className="corte">POR CATEGORÍA</h2>
      {filas.length === 0 && <p className="vacio">Sin gastos en {moneda} este mes.</p>}
      <ul className="barras">
        {filas.map(([cod, monto]) => (
          <li key={cod}>
            <span className="codigo">{cod}</span>
            <span className="barra-detalle">
              <span className="barra-texto">
                <span>{categoria(cod)?.nombre ?? cod}</span>
                <span className="monto">{formatear(monto)}</span>
              </span>
              <span className="barra-pista"><span className="barra-valor" style={{ width: `${(monto / maximo) * 100}%` }} /></span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
