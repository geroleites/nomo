import { useEffect, useMemo, useState } from 'react';
import { limit, orderBy, serverTimestamp, Timestamp } from 'firebase/firestore';
import { borrarMovimiento, guardarMovimiento } from '../lib/saldos';
import { leerMonto, type Preset } from '../lib/preset';
import { ruta, TIPOS_CUENTA, useCatalogo, useColeccion, type Movimiento, type TipoMovimiento } from '../lib/datos';
import { aTexto, conMoneda, SIMBOLO } from '../lib/dinero';
import { mesDeClave } from '../lib/fechas';
import { mesDePago } from '../lib/tarjetas';

const ULTIMA_CUENTA = 'nomo.ultimaCuenta';
const TERCEROS = '__terceros';
const aDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface Props {
  uid: string;
  movimiento?: Movimiento;
  preset?: Preset;
  onCerrar: () => void;
}

const TITULOS: Record<TipoMovimiento, [string, string]> = {
  gasto: ['Nuevo gasto', 'Editar gasto'], ingreso: ['Nuevo ingreso', 'Editar ingreso'], transferencia: ['Nueva transferencia', 'Editar transferencia'],
};

export function Carga({ uid, movimiento, preset, onCerrar }: Props) {
  const { cuentasActivas, cuentas, categorias, cargando } = useCatalogo(uid);
  const recientes = useColeccion<Movimiento>(ruta(uid, 'movimientos'), [orderBy('fecha', 'desc'), limit(150)]);

  const [tipo, setTipo] = useState<TipoMovimiento>(movimiento?.tipo ?? 'gasto');
  const [cuentaId, setCuentaId] = useState(movimiento?.cuentaId ?? '');
  const [monto, setMonto] = useState(movimiento ? aTexto(movimiento.monto) : preset?.monto ? aTexto(preset.monto) : '');
  const [dia, setDia] = useState(aDia(movimiento ? movimiento.fecha.toDate() : new Date()));
  const [categoria, setCategoria] = useState(movimiento?.tipo === 'transferencia' ? '' : movimiento?.categoria ?? '');
  const [comentario, setComentario] = useState(movimiento?.comercio ?? preset?.comercio ?? '');
  const [destinoId, setDestinoId] = useState(
    movimiento?.tipo === 'transferencia' ? movimiento.cuentaDestinoId || TERCEROS : '',
  );
  const [destinatario, setDestinatario] = useState(movimiento?.destinatario ?? '');
  const [montoDestino, setMontoDestino] = useState(movimiento?.montoDestino ? aTexto(movimiento.montoDestino) : '');
  const [borrar, setBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mientras la hoja está abierta, la página de atrás no se desplaza.
  useEffect(() => {
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previo; };
  }, []);

  // Cuenta por defecto: la del atajo, la última usada o la primera.
  useEffect(() => {
    if (cuentaId || cargando || cuentasActivas.length === 0) return;
    const porAlias = preset?.alias && cuentasActivas.find((c) => c.alias === preset.alias);
    const ultima = cuentasActivas.find((c) => c.id === localStorage.getItem(ULTIMA_CUENTA));
    setCuentaId((porAlias || ultima || cuentasActivas[0]).id);
  }, [cargando, cuentasActivas, cuentaId, preset]);

  // Si el comentario coincide con un comercio ya usado, se sugiere su categoría.
  useEffect(() => {
    if (movimiento || categoria || !comentario.trim() || tipo === 'transferencia') return;
    const previo = recientes.items.find((m) => m.tipo === tipo && m.comercio.toLowerCase() === comentario.trim().toLowerCase());
    if (previo) setCategoria(previo.categoria);
  }, [comentario, recientes.items, movimiento, categoria, tipo]);

  const cuenta = cuentas.find((c) => c.id === cuentaId);
  const destino = destinoId && destinoId !== TERCEROS ? cuentas.find((c) => c.id === destinoId) : undefined;
  const entreMonedas = tipo === 'transferencia' && !!cuenta && !!destino && cuenta.moneda !== destino.moneda;

  const opcionesCategoria = useMemo(() => {
    const usos = new Map<string, number>();
    for (const m of recientes.items) usos.set(m.categoria, (usos.get(m.categoria) ?? 0) + 1);
    return categorias
      .filter((c) => c.id !== 'TP')
      .filter((c) => (tipo === 'ingreso' ? c.grupo === 'Ingreso' || c.id === 'OT' : c.grupo !== 'Ingreso'))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [categorias, recientes.items, tipo]);

  // Las cuentas que ya no están activas pero usa este movimiento siguen apareciendo.
  const listaCuentas = cuentas.filter((c) => c.activa || c.id === movimiento?.cuentaId || c.id === movimiento?.cuentaDestinoId);
  const etiquetaCuenta = (id: string) => {
    const c = cuentas.find((x) => x.id === id)!;
    return `${c.nombre} · ${c.moneda === 'USD' ? 'US$' : '$'} · ${TIPOS_CUENTA[c.tipo]}`;
  };

  function cambiarTipo(t: TipoMovimiento) {
    setTipo(t);
    setError(null);
    if (t === 'transferencia') setCategoria('');
    else if (!opcionesCategoria.some((c) => c.id === categoria)) setCategoria('');
  }

  function guardar() {
    const centesimos = leerMonto(monto);
    if (!cuenta) return setError(tipo === 'transferencia' ? 'Elegí la cuenta emisora.' : 'Elegí la cuenta.');
    if (!(centesimos > 0)) return setError('Poné el monto.');
    if (!dia) return setError('Poné la fecha.');
    if (tipo !== 'transferencia' && !categoria) return setError('Elegí una categoría.');
    if (tipo === 'transferencia') {
      if (!destinoId) return setError('Elegí a dónde fue la transferencia.');
      if (destinoId === cuentaId) return setError('La cuenta destino tiene que ser otra.');
      if (destinoId === TERCEROS && !destinatario.trim()) return setError('Poné a quién le transferiste.');
      if (entreMonedas && !leerMonto(montoDestino)) return setError(`Poné cuánto llegó en ${destino!.moneda}.`);
    }
    // Se mantiene la hora original al editar; si es nuevo y es hoy, la hora actual.
    const base = movimiento ? movimiento.fecha.toDate() : new Date();
    const [a, m, d] = dia.split('-').map(Number);
    const f = new Date(a, m - 1, d, base.getHours(), base.getMinutes(), base.getSeconds());
    const transferencia = tipo === 'transferencia';
    const datos = {
      fecha: Timestamp.fromDate(f),
      monto: centesimos,
      moneda: cuenta.moneda,
      tipo,
      cuentaId,
      cuentaDestinoId: transferencia && destino ? destino.id : null,
      montoDestino: entreMonedas ? leerMonto(montoDestino) : null,
      destinatario: transferencia && destinoId === TERCEROS ? destinatario.trim() : null,
      comercio: comentario.trim(),
      categoria: transferencia ? 'TP' : categoria,
      nota: movimiento?.nota ?? '',
      estado: 'confirmado' as const,
      pagaEn: cuenta.tipo === 'credito' && tipo === 'gasto' ? mesDePago(f, cuenta.diaCierre ?? 28) : null,
    };
    const completos = movimiento
      ? { ...datos, editado: serverTimestamp() }
      : { ...datos, origen: preset?.origen ?? 'manual', creado: serverTimestamp() };
    // Sin esperar: con la caché local queda guardado al instante y los saldos se ajustan en el mismo lote.
    guardarMovimiento(uid, completos as never, movimiento).catch((e: Error) => console.error(e));
    localStorage.setItem(ULTIMA_CUENTA, cuentaId);
    onCerrar();
  }

  function eliminar() {
    if (!movimiento) return;
    if (!borrar) return setBorrar(true);
    borrarMovimiento(uid, movimiento).catch((e: Error) => console.error(e));
    onCerrar();
  }

  const pagoTarjeta = cuenta?.tipo === 'credito' && tipo === 'gasto' && dia
    ? mesDeClave(mesDePago(new Date(`${dia}T12:00:00`), cuenta.diaCierre ?? 28)) : null;

  return (
    <div className="hoja" role="dialog" aria-modal="true" aria-label={movimiento ? 'Editar movimiento' : 'Nuevo movimiento'}>
      <header className="hoja-cabecera">
        <h1 className="hoja-titulo">{TITULOS[tipo][movimiento ? 1 : 0]}</h1>
        <button className="cerrar" onClick={onCerrar} aria-label="Cerrar">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>

      <div className="segmentos" role="tablist" aria-label="Tipo de movimiento">
        {(['gasto', 'ingreso', 'transferencia'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tipo === t} className={tipo === t ? 'activo' : ''} onClick={() => cambiarTipo(t)}>
            {t === 'gasto' ? 'Gasto' : t === 'ingreso' ? 'Ingreso' : 'Transferencia'}
          </button>
        ))}
      </div>

      {cuentasActivas.length === 0 && !cargando ? (
        <p className="vacio">Primero creá una cuenta en la sección Cuentas.</p>
      ) : (
        <form className="formulario tarjeta-formulario" onSubmit={(e) => { e.preventDefault(); guardar(); }} noValidate>
          <label>{tipo === 'transferencia' ? 'Cuenta emisora' : tipo === 'ingreso' ? 'Cuenta donde entra' : 'Cuenta de donde sale'}
            <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
              <option value="" disabled>Elegí una cuenta</option>
              {listaCuentas.map((c) => <option key={c.id} value={c.id}>{etiquetaCuenta(c.id)}</option>)}
            </select>
          </label>
          {pagoTarjeta && <p className="nota-chica sin-margen">Con tarjeta de crédito: se paga en {pagoTarjeta}.</p>}

          {tipo === 'transferencia' && (
            <>
              <label>Cuenta destino
                <select value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
                  <option value="" disabled>Elegí el destino</option>
                  {listaCuentas.filter((c) => c.id !== cuentaId).map((c) => (
                    <option key={c.id} value={c.id}>{etiquetaCuenta(c.id)}</option>
                  ))}
                  <option value={TERCEROS}>A otra persona o cuenta de terceros</option>
                </select>
              </label>
              {destinoId === TERCEROS && (
                <label>A quién le transferiste
                  <input value={destinatario} onChange={(e) => setDestinatario(e.target.value)} placeholder="Ej.: Juan Pérez, alquiler, BROU 001234" />
                </label>
              )}
            </>
          )}

          <label>Monto
            <span className="campo-monto">
              <span className="prefijo" aria-hidden="true">{cuenta ? SIMBOLO[cuenta.moneda] : '$'}</span>
              <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0,00"
                aria-label={`Monto en ${cuenta?.moneda ?? 'UYU'}`} />
            </span>
          </label>

          {entreMonedas && (
            <label>Llegó a {destino!.nombre}
              <span className="campo-monto">
                <span className="prefijo" aria-hidden="true">{SIMBOLO[destino!.moneda]}</span>
                <input inputMode="decimal" value={montoDestino} onChange={(e) => setMontoDestino(e.target.value)} placeholder="0,00" />
              </span>
            </label>
          )}

          <label>Fecha<input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>

          {tipo !== 'transferencia' && (
            <label>Categoría
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                <option value="" disabled>Elegí una categoría</option>
                {opcionesCategoria.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>
          )}

          <label>Comentarios
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2}
              placeholder={tipo === 'gasto' ? 'Ej.: Tienda Inglesa, compra del mes' : tipo === 'ingreso' ? 'Ej.: sueldo de diciembre' : 'Ej.: pago del alquiler'} />
          </label>

          {movimiento && (
            <p className="nota-chica sin-margen">
              Al guardar se recalculan los saldos de las cuentas involucradas.
              {movimiento.origen !== 'manual' && ` Este movimiento vino de ${movimiento.origen === 'mail' ? 'un mail del banco' : 'un atajo'}.`}
            </p>
          )}
          {error && <p className="aviso" role="alert">{error}</p>}

          <div className="acciones">
            {movimiento && (
              <button type="button" className="secundario peligro" onClick={eliminar}>{borrar ? 'Tocá de nuevo para borrar' : 'Borrar'}</button>
            )}
            <button type="submit" className="primario">{movimiento ? 'Guardar cambios' : 'Guardar'}</button>
          </div>
          {cuenta && monto && leerMonto(monto) > 0 && (
            <p className="nota-chica sin-margen centrado">
              {tipo === 'gasto' ? 'Sale' : tipo === 'ingreso' ? 'Entra' : 'Se transfiere'} {conMoneda(leerMonto(monto), cuenta.moneda)}
              {tipo === 'ingreso' ? ' a ' : ' de '}{cuenta.nombre}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
