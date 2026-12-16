import { conMoneda, formatear, type Moneda } from '../lib/dinero';

export interface Fila { clave: string; etiqueta: string; codigo?: string; valor: number; detalle?: string }

/** Colores de la dirección Celeste, en orden de uso para tortas y barras. */
export const COLORES = ['#1565C8', '#FFC21A', '#F2678A', '#5EC2F2', '#0A2A66', '#2BB673', '#FF8A3D', '#8E7CF0', '#9AA9C2'];

const porcentaje = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

/** Barras horizontales de colores. Valores en centésimos. */
export function Barras({ filas, total, vacio = 'Sin datos.' }: { filas: Fila[]; total?: number; vacio?: string }) {
  if (filas.length === 0) return <p className="vacio">{vacio}</p>;
  const maximo = Math.max(...filas.map((f) => f.valor), 1);
  const suma = total ?? filas.reduce((s, f) => s + f.valor, 0);
  return (
    <ul className="barras">
      {filas.map((f, i) => (
        <li key={f.clave} className={f.codigo ? '' : 'sin-codigo'}>
          {f.codigo && <span className="codigo">{f.codigo}</span>}
          <span className="barra-detalle">
            <span className="barra-texto">
              <span>{f.etiqueta}{f.detalle && <span className="cuenta"> · {f.detalle}</span>}</span>
              <span className="monto">{formatear(f.valor)} <span className="cuenta">{porcentaje(f.valor, suma)}%</span></span>
            </span>
            <span className="barra-pista">
              <span className="barra-valor" style={{ width: `${(Math.max(0, f.valor) / maximo) * 100}%`, background: COLORES[i % (COLORES.length - 1)] }} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Gráfico de torta (anillo) con leyenda. Muestra hasta `maximo` porciones y junta el resto en "Otros".
 * Valores en centésimos; los negativos se ignoran.
 */
export function Torta({ filas, moneda, rotulo = 'Total', maximo = 6, vacio = 'Sin datos.' }: {
  filas: Fila[]; moneda?: Moneda; rotulo?: string; maximo?: number; vacio?: string;
}) {
  const positivas = filas.filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor);
  if (positivas.length === 0) return <p className="vacio">{vacio}</p>;
  const visibles = positivas.slice(0, maximo);
  const resto = positivas.slice(maximo).reduce((s, f) => s + f.valor, 0);
  const porciones = resto > 0 ? [...visibles, { clave: '__otros', etiqueta: 'Otros', valor: resto }] : visibles;
  const total = porciones.reduce((s, f) => s + f.valor, 0);
  const color = (i: number, clave: string) => (clave === '__otros' ? COLORES[COLORES.length - 1] : COLORES[i % (COLORES.length - 1)]);

  const r = 54;
  const c = 2 * Math.PI * r;
  const separacion = porciones.length > 1 ? 2.5 : 0;
  let acumulado = 0;
  const totalTexto = moneda ? conMoneda(total, moneda) : formatear(total);

  return (
    <figure className="torta" style={{ margin: 0 }}>
      <svg viewBox="0 0 140 140" role="img"
        aria-label={`${rotulo}: ${porciones.map((p) => `${p.etiqueta} ${porcentaje(p.valor, total)}%`).join(', ')}`}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="#EDF1F7" strokeWidth="20" />
        {porciones.map((p, i) => {
          const largo = (p.valor / total) * c;
          const trazo = Math.max(largo - separacion, 0.5);
          const el = (
            <circle key={p.clave} cx="70" cy="70" r={r} fill="none" stroke={color(i, p.clave)} strokeWidth="20"
              strokeDasharray={`${trazo} ${c - trazo}`} strokeDashoffset={-acumulado} transform="rotate(-90 70 70)" />
          );
          acumulado += largo;
          return el;
        })}
        <text x="70" y="64" textAnchor="middle" className="torta-centro-rotulo">{rotulo}</text>
        <text x="70" y="83" textAnchor="middle" className="torta-centro-valor"
          style={{ fontSize: totalTexto.length > 11 ? 12 : 15 }}>{totalTexto}</text>
      </svg>
      <ul>
        {porciones.map((p, i) => (
          <li key={p.clave}>
            <span className="punto" style={{ background: color(i, p.clave) }} />
            <span className="nombre">{p.etiqueta}</span>
            <span className="valor">{formatear(p.valor)}</span>
            <span className="porcentaje">{porcentaje(p.valor, total)}%</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export interface Periodo { clave: string; etiqueta: string; gastos: number; ingresos: number }

/** Columnas por mes: ingresos (cielo) y gastos (celeste), con el mes actual en amarillo. */
export function Columnas({ periodos }: { periodos: Periodo[] }) {
  const maximo = Math.max(...periodos.flatMap((p) => [p.gastos, p.ingresos]), 1);
  const alto = 140;
  const ancho = 100 / periodos.length;
  return (
    <figure className="columnas">
      <svg viewBox={`0 0 100 ${alto + 2}`} preserveAspectRatio="none" role="img" aria-label="Ingresos y gastos por mes">
        <line x1="0" x2="100" y1={alto} y2={alto} className="eje" />
        {periodos.map((p, i) => {
          const x = i * ancho;
          const hI = (p.ingresos / maximo) * (alto - 4);
          const hG = (p.gastos / maximo) * (alto - 4);
          const ultimo = i === periodos.length - 1;
          return (
            <g key={p.clave}>
              <rect x={x + ancho * 0.16} y={alto - hI} width={ancho * 0.32} height={hI} rx="0.8" className="col-ingreso" />
              <rect x={x + ancho * 0.52} y={alto - hG} width={ancho * 0.32} height={hG} rx="0.8" className={ultimo ? 'col-gasto actual' : 'col-gasto'} />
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
        <span><i className="muestra actual" /> Gastos de este mes</span>
      </figcaption>
    </figure>
  );
}
