import { useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, signOut, updatePassword } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ruta, useCatalogo, useColeccion, type Categoria, type Usuario } from '../lib/datos';
import type { Grupo } from '../lib/categorias';

const ORIGEN = window.location.origin;

export function Mas({ uid, perfil }: { uid: string; perfil: Usuario }) {
  return (
    <section>
      <p className="rotulo">{perfil.email}</p>
      <Atajos uid={uid} />
      <CambiarClave email={perfil.email} />
      <Categorias uid={uid} />
      {perfil.admin && <Invitaciones />}
      <button className="secundario ancho" onClick={() => signOut(auth)}>Cerrar sesión</button>
    </section>
  );
}

function Atajos({ uid }: { uid: string }) {
  const { cuentasActivas } = useCatalogo(uid);
  const prex = cuentasActivas.find((c) => c.alias === 'prex') ?? cuentasActivas[0];
  const alias = prex?.alias ?? 'prex';
  return (
    <div className="bloque">
      <h2 className="corte">Atajos de iOS</h2>
      <p className="nota-chica">Para cargar con un toque, creá un atajo que abra esta dirección:</p>
      <code className="url">{ORIGEN}/nuevo?cuenta={alias}</code>
      <p className="nota-chica">
        Para pagos con Apple Pay: en Atajos, Automatización, Transacción, elegí la tarjeta y agregá la acción
        Abrir URL con <code>{ORIGEN}/nuevo?cuenta={alias}&amp;origen=wallet&amp;monto=</code> seguido de Monto
        y <code>&amp;comercio=</code> seguido de Comercio.
      </p>
    </div>
  );
}

function CambiarClave({ email }: { email: string }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function cambiar() {
    if (nueva.length < 8) return setAviso({ ok: false, texto: 'La contraseña nueva tiene que tener al menos 8 caracteres.' });
    if (nueva !== repetir) return setAviso({ ok: false, texto: 'Las dos contraseñas nuevas no coinciden.' });
    const user = auth.currentUser;
    if (!user) return;
    setOcupado(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? email, actual));
      await updatePassword(user, nueva);
      setActual(''); setNueva(''); setRepetir('');
      setAviso({ ok: true, texto: 'Listo, tu contraseña cambió.' });
    } catch (e) {
      const codigo = (e as { code?: string }).code ?? '';
      setAviso({
        ok: false,
        texto: codigo.includes('wrong-password') || codigo.includes('invalid-credential')
          ? 'La contraseña actual no es correcta.'
          : codigo.includes('too-many-requests') ? 'Demasiados intentos. Probá en unos minutos.'
            : `No se pudo cambiar: ${codigo || (e as Error).message}`,
      });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="bloque formulario" onSubmit={(e) => { e.preventDefault(); cambiar(); }}>
      <h2 className="corte">Cambiar contraseña</h2>
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <label>Contraseña actual<input type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} /></label>
      <div className="dos-columnas sin-margen">
        <label>Nueva<input type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} /></label>
        <label>Repetir nueva<input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></label>
      </div>
      {aviso && <p className={aviso.ok ? 'exito' : 'aviso'} role="status">{aviso.texto}</p>}
      <button className="primario" disabled={ocupado || !actual || !nueva}>Cambiar contraseña</button>
    </form>
  );
}

const GRUPOS: { valor: Grupo; texto: string }[] = [
  { valor: 'Fijo', texto: 'Gasto fijo' },
  { valor: 'Variable', texto: 'Gasto variable' },
  { valor: 'Ingreso', texto: 'Ingreso' },
  { valor: 'Ahorro', texto: 'Ahorro' },
];

/** Código de dos letras libre a partir del nombre: "Gimnasio" → GI, GM, … */
function nuevoCodigo(nombre: string, usados: Set<string>): string {
  const letras = nombre.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase() || 'XX';
  for (let i = 1; i < letras.length; i++) {
    const c = letras[0] + letras[i];
    if (!usados.has(c)) return c;
  }
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const a of abc) for (const b of abc) if (!usados.has(a + b)) return a + b;
  return 'ZZ';
}

function Categorias({ uid }: { uid: string }) {
  const { categorias } = useCatalogo(uid);
  const [editando, setEditando] = useState<Categoria | 'nueva' | null>(null);
  const visibles = categorias.filter((c) => c.id !== 'TP');

  return (
    <div className="bloque">
      <h2 className="corte">Categorías</h2>
      <p className="nota-chica">Tocá una para cambiarle el nombre, la descripción o el tipo.</p>
      {editando ? (
        <FormCategoria uid={uid} categoria={editando === 'nueva' ? undefined : editando}
          usados={new Set(categorias.map((c) => c.id))} orden={categorias.length} onCerrar={() => setEditando(null)} />
      ) : (
        <>
          <ul className="filas">
            {visibles.map((c) => (
              <li key={c.id}>
                <button className="fila" onClick={() => setEditando(c)}>
                  <span className="codigo">{c.id}</span>
                  <span className="detalle">
                    <span className="comercio">{c.nombre}</span>
                    <span className="cuenta">{GRUPOS.find((g) => g.valor === c.grupo)?.texto ?? c.grupo}{c.incluye && ` · ${c.incluye}`}</span>
                  </span>
                  <span className="cuenta">Editar</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="secundario ancho" onClick={() => setEditando('nueva')}>Agregar categoría</button>
        </>
      )}
    </div>
  );
}

function FormCategoria({ uid, categoria, usados, orden, onCerrar }: {
  uid: string; categoria?: Categoria; usados: Set<string>; orden: number; onCerrar: () => void;
}) {
  const [nombre, setNombre] = useState(categoria?.nombre ?? '');
  const [incluye, setIncluye] = useState(categoria?.incluye ?? '');
  const [grupo, setGrupo] = useState<Grupo>(categoria?.grupo ?? 'Variable');
  const [borrar, setBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (!nombre.trim()) return setError('Poné un nombre.');
    const datos = { nombre: nombre.trim(), incluye: incluye.trim(), grupo };
    if (categoria) await updateDoc(doc(db, ruta(uid, 'categorias', categoria.id)), datos);
    else await setDoc(doc(db, ruta(uid, 'categorias', nuevoCodigo(nombre, usados))), { ...datos, orden });
    onCerrar();
  }

  async function eliminar() {
    if (!categoria) return;
    if (!borrar) return setBorrar(true);
    await deleteDoc(doc(db, ruta(uid, 'categorias', categoria.id)));
    onCerrar();
  }

  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
      <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Gimnasio" /></label>
      <label>Qué incluye<input value={incluye} onChange={(e) => setIncluye(e.target.value)} placeholder="Ej.: cuota, clases, ropa deportiva" /></label>
      <label>Tipo
        <select value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)}>
          {GRUPOS.map((g) => <option key={g.valor} value={g.valor}>{g.texto}</option>)}
        </select>
      </label>
      {borrar && <p className="aviso">Los movimientos que ya tienen esta categoría la conservan con su código ({categoria?.id}). Tocá Borrar otra vez para confirmar.</p>}
      {error && <p className="aviso">{error}</p>}
      <div className="acciones">
        <button type="button" className="secundario" onClick={onCerrar}>Cancelar</button>
        {categoria && <button type="button" className="secundario peligro" onClick={eliminar}>Borrar</button>}
        <button className="primario">Guardar</button>
      </div>
    </form>
  );
}

interface Invitacion { id: string; admin: boolean }

function Invitaciones() {
  const lista = useColeccion<Invitacion>('invitaciones');
  const [email, setEmail] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  async function invitar() {
    const limpio = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) return setAviso('Ese email no parece válido.');
    await setDoc(doc(db, 'invitaciones', limpio), { admin: false, invitadoPor: auth.currentUser?.email ?? '', creado: serverTimestamp() });
    setEmail('');
    setAviso(`Listo. ${limpio} ya puede crear su cuenta en ${ORIGEN.replace('https://', '')}.`);
  }

  return (
    <div className="bloque">
      <h2 className="corte">Invitar personas</h2>
      <p className="nota-chica">Cada persona ve solo sus propias cuentas y movimientos.</p>
      <div className="en-linea">
        <input type="email" placeholder="email@ejemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="primario" onClick={invitar}>Invitar</button>
      </div>
      {aviso && <p className="nota-chica">{aviso}</p>}
      <ul className="filas">
        {lista.items.map((i) => (
          <li key={i.id} className="fila estatica">
            <span className="detalle"><span className="comercio">{i.id}</span>
              <span className="cuenta">{i.admin ? 'administrador' : 'invitado'}</span></span>
            {!i.admin && <button className="enlace" onClick={() => deleteDoc(doc(db, 'invitaciones', i.id))}>Quitar</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
