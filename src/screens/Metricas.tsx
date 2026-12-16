import { useState } from 'react';
import { orderBy, Timestamp, where } from 'firebase/firestore';
import { ruta, useCatalogo, useColeccion, type Movimiento } from '../lib/datos';
import { conMoneda, type Moneda } from '../lib/dinero';
import { claveMes, nombreMes } from '../lib/fechas';
import { posiciones, type Operacion, type PrecioActual } from '../lib/inversiones';
import { Barras, Columnas, Torta, type Periodo } from '../components/Graficos';

const pct = (n: number) => `${Math.round(n)}%`;

export function Metricas({ uid }: { uid: string }) {
  const hoy = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1);
  const [moneda, setMoneda] = useState<Moneda>('UYU');
  const movs = useColeccion<Movimiento>(
    ruta(uid, 'movimientos'), [where('fecha', '>=', Timestamp.fromDate(desde)), orderBy('fecha')], desde.toISOString(),
  );
  const ops = useColeccion<Operacion>(ruta(uid, 'operaciones'));
  const precios = useColeccion<PrecioActual>(ruta(uid, 'precios'));
  const { cuentas, categoria, cuenta } = useCatalogo(uid);

  const de = movs.items.filter((m) => m.moneda === moneda);
  const gastos = de.filter((m) => m.tipo === 'gasto');
  const ingresos = de.filter((m) => m.tipo === 'ingreso');

  // Últimos 12 meses
  const periodos: Periodo[] = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - 11 + i, 1);
    const clave = claveMes(d);
    const delMes = (lista: Movimiento[]) => lista.filter((m) => claveMes(m.fecha.toDate()) === clave).reduce((s, m) => s + m.monto, 0);
    return { clave, etiqueta: nombreMes(d.getMonth()).slice(0, 3), gastos: delMes(gastos), ingresos: delMes(ingresos) };
  });
  const conDatos = periodos.filter((p) => p.gastos || p.ingresos);
  const actual = periodos.at(-1)!;
  const anterior = periodos.at(-2)!;
  const promedioMensual = conDatos.length ? Math.round(conDatos.reduce((s, p) => s + p.gastos, 0) / conDatos.length) : 0;
  const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  const porDia = Math.round(actual.gastos / hoy.getDate());
  const proyeccion = porDia * diasMes;
  const ahorroMes = actual.ingresos ? ((actual.ingresos - actual.gastos) / actual.ingresos) * 100 : null;
  const totIngresos = conDatos.reduce((s, p) => s + p.ingresos, 0);
  const ahorro12 = totIngresos ? ((totIngresos - conDatos.reduce((s, p) => s + p.gastos, 0)) / totIngresos) * 100 : null;
  const variacion = anterior.gastos ? ((actual.gastos - anterior.gastos) / anterior.gastos) * 100 : null;

  // Patrimonio: cuentas (incluye el efectivo de las de inversión), menos tarjetas, más instrumentos
  const activas = cuentas.filter((c) => c.activa && c.moneda === moneda);
  const liquido = activas.filter((c) => c.tipo !== 'credito').reduce((s, c) => s + (c.saldo ?? 0), 0);
  const deuda = activas.filter((c) => c.tipo === 'credito').reduce((s, c) => s + (c.saldo ?? 0), 0);
  const portafolio = posiciones(ops.items, precios.items).filter((p) => p.moneda === moneda && p.cantidad > 0).reduce((s, p) => s + p.valor, 0);

  // Este año
  const delAnio = gastos.filter((m) => m.fecha.toDate().getFullYear() === hoy.getFullYear());
  const agrupar = (clave: (m: Movimiento) => string) => {
    const mapa = new Map<string, number>();
    for (const m of delAnio) mapa.set(clave(m), (mapa.get(clave(m)) ?? 0) + m.monto);
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]);
  };
  const porCategoria = agrupar((m) => m.categoria).map(([k, v]) => ({ clave: k, codigo: k, etiqueta: categoria(k)?.nombre ?? k, valor: v }));
  const porComercio = agrupar((m) => m.comercio.trim() || '(sin detalle)').slice(0, 10).map(([k, v]) => ({ clave: k, etiqueta: k, valor: v }));
  const porMedio = agrupar((m) => m.cuentaId).map(([k, v]) => ({ clave: k, etiqueta: cuenta(k)?.nombre ?? 'Cuenta borrada', valor: v }));
  const porGrupo = agrupar((m) => categoria(m.categoria)?.grupo ?? 'Variable').map(([k, v]) => ({ clave: k, etiqueta: k === 'Fijo' ? 'Gastos fijos' : k === 'Variable' ? 'Gastos variables' : k, valor: v }));

  return (
    <section>
      <div className="destacada">
        <div className="fila-titulo">
          <p className="rotulo">Patrimonio neto</p>
          <div className="segmentos chico">
            {(['UYU', 'USD'] as const).map((m) => (
              <button key={m} className={moneda === m ? 'activo' : ''} onClick={() => setMoneda(m)}>{m}</button>
            ))}
          </div>
        </div>
        <p className="cifra">{conMoneda(liquido + deuda + portafolio, moneda)}</p>
        <div className="destacada-pie">
          <span>Cuentas <strong>{conMoneda(liquido, moneda)}</strong></span>
          <span>Tarjetas <strong>{conMoneda(deuda, moneda)}</strong></span>
          <span>Instrumentos <strong>{conMoneda(portafolio, moneda)}</strong></span>
        </div>
      </div>

      <div className="tarjetas-resumen">
        <div><span className="rotulo">Gastado este mes</span><strong>{conMoneda(actual.gastos, moneda)}</strong></div>
        <div><span className="rotulo">Proyección del mes</span><strong>{conMoneda(proyeccion, moneda)}</strong></div>
        <div><span className="rotulo">Gasto por día</span><strong>{conMoneda(porDia, moneda)}</strong></div>
        <div><span className="rotulo">Vs. mes anterior</span><strong className={variacion !== null && variacion > 0 ? 'negativo' : 'positivo'}>{variacion === null ? '—' : `${variacion > 0 ? '+' : ''}${pct(variacion)}`}</strong></div>
        <div><span className="rotulo">Promedio mensual</span><strong>{conMoneda(promedioMensual, moneda)}</strong></div>
        <div><span className="rotulo">Ahorro este mes</span><strong>{ahorroMes === null ? '—' : pct(ahorroMes)}</strong></div>
        <div><span className="rotulo">Ahorro 12 meses</span><strong>{ahorro12 === null ? '—' : pct(ahorro12)}</strong></div>
        <div><span className="rotulo">Movimientos 12 meses</span><strong>{de.length}</strong></div>
      </div>

      <div className="panel">
        <h2 className="panel-titulo">Ingresos y gastos <small>últimos 12 meses</small></h2>
        <Columnas periodos={periodos} />
      </div>

      <div className="grilla-paneles">
        <div className="panel">
          <h2 className="panel-titulo">Gastos por categoría <small>{hoy.getFullYear()}</small></h2>
          <Torta filas={porCategoria} moneda={moneda} rotulo="Gastado" maximo={7} vacio="Sin gastos este año." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Fijos y variables <small>{hoy.getFullYear()}</small></h2>
          <Torta filas={porGrupo} moneda={moneda} rotulo="Gastado" vacio="Sin gastos este año." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Por medio de pago <small>{hoy.getFullYear()}</small></h2>
          <Torta filas={porMedio} moneda={moneda} rotulo="Gastado" vacio="Sin gastos este año." />
        </div>
        <div className="panel">
          <h2 className="panel-titulo">Dónde más gastás <small>{hoy.getFullYear()}</small></h2>
          <Barras filas={porComercio} vacio="Sin gastos este año." />
        </div>
      </div>
    </section>
  );
}
