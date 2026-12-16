import { useEffect, useMemo, useState } from 'react';
import { limit, orderBy, serverTimestamp, Timestamp } from 'firebase/firestore';
import { borrarMovimiento, guardarMovimiento } from '../lib/saldos';
import { leerMonto } from '../lib/preset';
import { ruta, useCatalogo, useColeccion, type Movimiento, type TipoMovimiento } from '../lib/datos';
import { aCentesimos, aTexto, SIMBOLO } from '../lib/dinero';
import { aInputFecha, mesDeClave } from '../lib/fechas';
import { mesDePago } from '../lib/tarjetas';
import type { Preset } from '../lib/preset';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'];
const ULTIMA_CUENTA = 'nomo.ultimaCuenta';

interface Props {
  uid: string;
  movimiento?: Movimiento;
  preset?: Preset;
  onCerrar: () => void;
}

export function Carga({ uid, movimiento, preset, onCerrar }: Props) {
  const { cuentasActivas, cuentas, categorias, cargando } = useCatalogo(uid);
  const recientes = useColeccion<Movimiento>(ruta(uid, 'movimientos'), [orderBy('fecha', 'desc'), limit(150)]);

  const [tipo, setTipo] = useState<TipoMovimiento>(movimiento?.tipo ?? 'gasto');
  const [monto, setMonto] = useState(movimiento ? aTexto(movimiento.monto) : preset?.monto ? aTexto(preset.monto) : '');
  const [cuentaId, setCuentaId] = useState(movimiento?.cuentaId ?? '');
  const [destinoId, setDestinoId] = useState(movimiento?.cuentaDestinoId ?? '');
  const [montoDestino, setMontoDestino] = useState(movimiento?.montoDestino ? aTexto(movimiento.montoDestino) : '');
  const [categoria, setCategoria] = useState(movimiento?.categoria ?? '');
  const [comercio, setComercio] = useState(movimiento?.comercio ?? preset?.comercio ?? '');
  const [nota, setNota] = useState(movimiento?.nota ?? '');
  const [fecha, setFecha] = useState(aInputFecha(movimiento ? movimiento.fecha.toDate() : new Date()));
  const [borrar, setBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Cuenta por defecto: la del atajo, la última usada o la primera.
  useEffect(() => {
    if (cuentaId || cargando || cuentasActivas.length === 0) return;
    const porAlias = preset?.alias && cuentasActivas.find((c) => c.alias === preset.alias);
    const ultima = cuentasActivas.find((c) => c.id === localStorage.getItem(ULTIMA_CUENTA));
    setCuentaId((porAlias || ultima || cuentasActivas[0]).id);
  }, [cargando, cuentasActivas, cuentaId, preset]);

  const cuenta = cuentas.find((c) => c.id === cuentaId);
  const destino = cuentas.find((c) => c.id === destinoId);
  const entreMonedas = tipo === 'transferencia' && !!cuenta && !!destino && cuenta.moneda !== destino.moneda;

  // Categorías más usadas primero; si el comercio ya se usó, se sugiere su categoría.
  const ordenCategorias = useMemo(() => {
    const usos = new Map<string, number>();
    for (const m of recientes.items) usos.set(m.categoria, (usos.get(m.categoria) ?? 0) + 1);
    return categorias
      .filter((c) => c.id !== 'TP')
      .filter((c) => (tipo === 'ingreso' ? c.grupo === 'Ingreso' || c.id === 'OT' : c.grupo !== 'Ingreso'))
      .sort((a, b) => (usos.get(b.id) ?? 0) - (usos.get(a.id) ?? 0) || a.orden - b.orden);
  }, [categorias, recientes.items, tipo]);

  useEffect(() => {
    if (movimiento || categoria || !comercio) return;
    const previo = recientes.items.find((m) => m.comercio.toLowerCase() === comercio.trim().toLowerCase());
    if (previo) setCategoria(previo.categoria);
  }, [comercio, recientes.items, movimiento, categoria]);

  function tecla(t: string) {
    setMonto((m) => {
      if (t === '⌫') return m.slice(0, -1);
      if (t === ',') return m.includes(',') ? m : (m || '0') + ',';
      if (m.includes(',') && m.split(',')[1].length >= 2) return m;
      if (m === '0') return t;
      return (m + t).slice(0, 12);
    });
  }

  async function guardar() {
    const centesimos = aCentesimos(monto);
    if (!centesimos) return setError('Falta el monto.');
    if (!cuenta) return setError('Elegí una cuenta.');
    if (tipo === 'transferencia' && (!destinoId || destinoId === cuentaId)) return setError('Elegí la cuenta destino.');
    if (tipo !== 'transferencia' && !categoria) return setError('Elegí una categoría.');
    if (entreMonedas && !leerMonto(montoDestino)) return setError(`Falta cuánto llegó en ${destino!.moneda}.`);
    const f = new Date(fecha);
    const datos = {
      fecha: Timestamp.fromDate(f),
      monto: centesimos,
      moneda: cuenta.moneda,
      tipo,
      cuentaId,
      cuentaDestinoId: tipo === 'transferencia' ? destinoId : null,
      montoDestino: entreMonedas ? leerMonto(montoDestino) : null,
      comercio: comercio.trim(),
      categoria: tipo === 'transferencia' ? 'TP' : categoria,
      nota: nota.trim(),
      estado: 'confirmado' as const,
      pagaEn: cuenta.tipo === 'credito' && tipo === 'gasto' ? mesDePago(f, cuenta.diaCierre ?? 28) : null,
    };
    setGuardando(true);
    // Sin await: con la caché local el guardado es instantáneo y se sincroniza solo.
    const datosCompletos = movimiento
      ? { ...datos, editado: serverTimestamp() }
      : { ...datos, origen: preset?.origen ?? 'manual', creado: serverTimestamp() };
    guardarMovimiento(uid, datosCompletos as never, movimiento).catch((e: Error) => console.error(e));
    localStorage.setItem(ULTIMA_CUENTA, cuentaId);
    onCerrar();
  }

  async function eliminar() {
    if (!movimiento) return;
    if (!borrar) return setBorrar(true);
    borrarMovimiento(uid, movimiento).catch((e: Error) => console.error(e));
    onCerrar();
  }

  const pagoTarjeta = cuenta?.tipo === 'credito' && tipo === 'gasto' && fecha
    ? mesDeClave(mesDePago(new Date(fecha), cuenta.diaCierre ?? 28)) : null;

  return (
    <div className="hoja" role="dialog" aria-label={movimiento ? 'Editar movimiento' : 'Cargar movimiento'}>
      <header className="hoja-cabecera">
        <button className="enlace" onClick={onCerrar}>Cancelar</button>
        <div className="segmentos" role="tablist">
          {(['gasto', 'ingreso', 'transferencia'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tipo === t} className={tipo === t ? 'activo' : ''}
              onClick={() => { setTipo(t); setCategoria(''); }}>
              {t === 'gasto' ? 'Gasto' : t === 'ingreso' ? 'Ingreso' : 'Transferencia'}
            </button>
          ))}
        </div>
      </header>

      {cuentasActivas.length === 0 && !cargando ? (
        <p className="vacio">Primero creá una cuenta en la sección Cuentas.</p>
      ) : (
        <>
          <p className="cifra cifra-carga" aria-live="polite">
            <span className="simbolo">{cuenta ? SIMBOLO[cuenta.moneda] : '$'}</span> {monto || '0'}
          </p>

          <div className="chips" aria-label="Cuenta">
            {cuentasActivas.map((c) => (
              <button key={c.id} className={c.id === cuentaId ? 'chip activo' : 'chip'} onClick={() => setCuentaId(c.id)}>
                {c.nombre}
              </button>
            ))}
          </div>
          {pagoTarjeta && <p className="nota-chica">Se paga en {pagoTarjeta}</p>}

          {tipo === 'transferencia' ? (
            <>
              <p className="rotulo">HACIA</p>
              <div className="chips" aria-label="Cuenta destino">
                {cuentasActivas.filter((c) => c.id !== cuentaId).map((c) => (
                  <button key={c.id} className={c.id === destinoId ? 'chip activo' : 'chip'} onClick={() => setDestinoId(c.id)}>
                    {c.nombre}
                  </button>
                ))}
              </div>
              {entreMonedas && (
                <label className="separado">Llegó en {destino!.moneda}
                  <input inputMode="decimal" value={montoDestino} onChange={(e) => setMontoDestino(e.target.value)}
                    placeholder={`Monto en ${destino!.moneda}`} />
                </label>
              )}
            </>
          ) : (
            <div className="categorias" aria-label="Categoría">
              {ordenCategorias.map((c) => (
                <button key={c.id} className={c.id === categoria ? 'cat activo' : 'cat'} onClick={() => setCategoria(c.id)}>
                  <span className="codigo">{c.id}</span>
                  <span>{c.nombre}</span>
                </button>
              ))}
            </div>
          )}

          <div className="teclado">
            {TECLAS.map((t) => (
              <button key={t} onClick={() => tecla(t)} aria-label={t === '⌫' ? 'Borrar' : t}>{t}</button>
            ))}
          </div>

          <details className="mas-datos" open={!!movimiento}>
            <summary>Comercio, fecha y nota</summary>
            <label>Comercio o detalle
              <input value={comercio} onChange={(e) => setComercio(e.target.value)} placeholder="Ej.: Tata Pocitos" />
            </label>
            <label>Fecha y hora
              <input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </label>
            <label>Nota
              <input value={nota} onChange={(e) => setNota(e.target.value)} />
            </label>
          </details>

          {error && <p className="aviso">{error}</p>}
          <div className="acciones">
            {movimiento && (
              <button className="secundario" onClick={eliminar}>{borrar ? 'Tocá de nuevo para borrar' : 'Borrar'}</button>
            )}
            <button className="primario" onClick={guardar} disabled={guardando}>Guardar</button>
          </div>
        </>
      )}
    </div>
  );
}
