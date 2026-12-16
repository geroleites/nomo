import { formatear } from '../lib/dinero';

export interface Fila { clave: string; etiqueta: string; codigo?: string; valor: number; detalle?: string }

/** Barras horizontales: la primera en naranja, el resto en tinta. Valores en centésimos. */
export function Barras({ filas, total, vacio = 'Sin datos.' }: { filas: Fila[]; total?: number; vacio?: string }) {
  if (filas.length === 0) return <p className="vacio">{vacio}</p>;
  const maximo = Math.max(...filas.map((f) => f.valor), 1);
  const suma = total ?? filas.reduce((s, f) => s + f.valor, 0);
  return (
    <ul className="barras">
      {filas.map((f) => (
        <li key={f.clave} className={f.codigo ? '' : 'sin-codigo'}>
          {f.codigo && <span className="codigo">{f.codigo}</span>}
          <span className="barra-detalle">
            <span className="barra-texto">
              <span>{f.etiqueta}{f.detalle && <span className="cuenta"> · {f.detalle}</span>}</span>
              <span className="monto">{formatear(f.valor)} <span className="cuenta">{suma ? Math.round((f.valor / suma) * 100) : 0}%</span></span>
            </span>
            <span className="barra-pista"><span className="barra-valor" style={{ width: `${(Math.max(0, f.valor) / maximo) * 100}%` }} /></span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export interface Periodo { clave: string; etiqueta: string; gastos: number; ingresos: number }

/** Columnas por mes: ingresos (contorno) y gastos (tinta), con el mes actual en naranja. */
export function Columnas({ periodos }: { periodos: Periodo[] }) {
  const maximo = Math.max(...periodos.flatMap((p) => [p.gastos, p.ingresos]), 1);
  const alto = 140;
  const ancho = 100 / periodos.length;
  return (
    <figure className="columnas">
      <svg viewBox={`0 0 100 ${alto + 18}`} preserveAspectRatio="none" role="img" aria-label="Ingresos y gastos por mes">
        <line x1="0" x2="100" y1={alto} y2={alto} className="eje" />
        {periodos.map((p, i) => {
          const x = i * ancho;
          const hI = (p.ingresos / maximo) * (alto - 4);
          const hG = (p.gastos / maximo) * (alto - 4);
          const ultimo = i === periodos.length - 1;
          return (
            <g key={p.clave}>
              <rect x={x + ancho * 0.18} y={alto - hI} width={ancho * 0.3} height={hI} className="col-ingreso" />
              <rect x={x + ancho * 0.52} y={alto - hG} width={ancho * 0.3} height={hG} className={ultimo ? 'col-gasto actual' : 'col-gasto'} />
            </g>
          );
        })}
      </svg>
      <div className="columnas-etiquetas">
        {periodos.map((p) => <span key={p.clave}>{p.etiqueta}</span>)}
      </div>
      <figcaption className="leyenda">
        <span><i className="muestra ingreso" /> Ingresos</span>
        <span><i className="muestra gasto" /> Gastos</span>
      </figcaption>
    </figure>
  );
}
