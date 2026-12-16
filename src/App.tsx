import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import { ruta, useDoc, type Movimiento, type Usuario } from './lib/datos';
import { CATEGORIAS_INICIALES } from './lib/categorias';
import { leerPresetDeUrl, type Preset } from './lib/preset';
import { Entrar, ErrorPerfil, REGISTRO, SinInvitacion, Verificar } from './screens/Entrar';
import { Hoy } from './screens/Hoy';
import { Movimientos } from './screens/Movimientos';
import { Inversiones } from './screens/Inversiones';
import { Metricas } from './screens/Metricas';
import { Perfil, perfilCompleto } from './screens/Perfil';
import { Cuentas } from './screens/Cuentas';
import { Mas } from './screens/Mas';
import { Carga } from './screens/Carga';

type Edicion = { modo: 'nuevo'; preset?: Preset } | { modo: 'editar'; mov: Movimiento } | null;

const presetInicial = leerPresetDeUrl();

async function crearPerfil(user: User): Promise<void> {
  const email = (user.email ?? '').toLowerCase();
  const invitacion = await getDoc(doc(db, 'invitaciones', email));
  if (!invitacion.exists()) throw new Error('sin-invitacion');
  const registro = JSON.parse(localStorage.getItem(REGISTRO) ?? '{}');
  const batch = writeBatch(db);
  batch.set(doc(db, ruta(user.uid)), {
    nombre: registro.nombre || user.displayName || email.split('@')[0],
    apellido: registro.apellido ?? '',
    cedula: registro.cedula ?? '',
    celular: registro.celular ?? '',
    email,
    admin: invitacion.data().admin === true,
    monedaPrincipal: 'UYU',
    creado: serverTimestamp(),
  });
  CATEGORIAS_INICIALES.forEach((c, i) => {
    batch.set(doc(db, ruta(user.uid, 'categorias', c.codigo)), {
      nombre: c.nombre, incluye: c.incluye, grupo: c.grupo, orden: i,
    });
  });
  await batch.commit();
  localStorage.removeItem(REGISTRO);
}

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [verificado, setVerificado] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    setVerificado(!!u?.emailVerified);
  }), []);

  if (user === undefined) return <div className="cargando">nomo</div>;
  if (!user) return <Entrar />;
  if (!verificado) return <Verificar user={user} onVerificado={() => setVerificado(true)} />;
  return <ConPerfil user={user} />;
}

function ConPerfil({ user }: { user: User }) {
  const { data: perfil, cargando } = useDoc<Usuario>(ruta(user.uid));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cargando || perfil || error) return;
    crearPerfil(user).catch((e: Error) => setError(e.message));
  }, [cargando, perfil, error, user]);

  useEffect(() => {
    const actual = (user.email ?? '').toLowerCase();
    if (perfil && actual && perfil.email !== actual) updateDoc(doc(db, ruta(user.uid)), { email: actual }).catch(() => {});
  }, [perfil, user]);

  if (error === 'sin-invitacion') return <SinInvitacion email={user.email ?? ''} />;
  if (error) return <ErrorPerfil mensaje={error} onReintentar={() => setError(null)} />;
  if (!perfil) return <div className="cargando">nomo</div>;
  return <Principal uid={user.uid} perfil={perfil} />;
}

const SECCIONES = [
  { id: 'inicio', nombre: 'Inicio' },
  { id: 'movimientos', nombre: 'Movimientos' },
  { id: 'cuentas', nombre: 'Cuentas' },
  { id: 'inversiones', nombre: 'Inversiones' },
  { id: 'metricas', nombre: 'Métricas' },
  { id: 'perfil', nombre: 'Perfil' },
  { id: 'ajustes', nombre: 'Ajustes' },
] as const;
type Seccion = (typeof SECCIONES)[number]['id'];

function Principal({ uid, perfil }: { uid: string; perfil: Usuario }) {
  const [seccion, setSeccion] = useState<Seccion>('inicio');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [edicion, setEdicion] = useState<Edicion>(presetInicial ? { modo: 'nuevo', preset: presetInicial } : null);
  const abrirMovimiento = (mov: Movimiento) => setEdicion({ modo: 'editar', mov });
  const ir = (s: Seccion) => { setSeccion(s); setMenuAbierto(false); window.scrollTo(0, 0); };
  const nombreSeccion = SECCIONES.find((s) => s.id === seccion)!.nombre;

  return (
    <div className="marco">
      <header className="cabecera">
        <button className="hamburguesa" aria-label="Abrir menú" aria-expanded={menuAbierto} onClick={() => setMenuAbierto(true)}>
          <span /><span /><span />
        </button>
        <span className="cabecera-titulo">{nombreSeccion.toUpperCase()}</span>
        <span className="marca-chica">nomo<span>.</span></span>
      </header>

      <nav className={menuAbierto ? 'menu abierto' : 'menu'} aria-label="Secciones">
        <p className="marca menu-marca">nomo<span>.</span></p>
        <ol>
          {SECCIONES.map((s, i) => (
            <li key={s.id}>
              <button className={seccion === s.id ? 'activa' : ''} onClick={() => ir(s.id)}>
                <span className="numero">{String(i + 1).padStart(2, '0')}</span>{s.nombre}
              </button>
            </li>
          ))}
        </ol>
        <div className="menu-pie">
          <span>{[perfil.nombre, perfil.apellido].filter(Boolean).join(' ')}</span>
          <button className="enlace" onClick={() => signOut(auth)}>Cerrar sesión</button>
        </div>
      </nav>
      {menuAbierto && <div className="velo" onClick={() => setMenuAbierto(false)} />}

      <main className="contenido">
        {seccion === 'inicio' && (
          <>
            {!perfilCompleto(perfil) && (
              <button className="senal ancho-total" onClick={() => ir('perfil')}>
                <strong>Completá tu perfil</strong> con cédula y celular
              </button>
            )}
            <Hoy uid={uid} onAbrir={abrirMovimiento} />
          </>
        )}
        {seccion === 'movimientos' && <Movimientos uid={uid} onAbrir={abrirMovimiento} />}
        {seccion === 'cuentas' && <Cuentas uid={uid} />}
        {seccion === 'inversiones' && <Inversiones uid={uid} />}
        {seccion === 'metricas' && <Metricas uid={uid} />}
        {seccion === 'perfil' && <Perfil uid={uid} perfil={perfil} />}
        {seccion === 'ajustes' && <Mas uid={uid} perfil={perfil} />}
      </main>

      <button className="cargar-flotante" aria-label="Cargar movimiento" onClick={() => setEdicion({ modo: 'nuevo' })}>+</button>

      {edicion && (
        <Carga
          uid={uid}
          movimiento={edicion.modo === 'editar' ? edicion.mov : undefined}
          preset={edicion.modo === 'nuevo' ? edicion.preset : undefined}
          onCerrar={() => setEdicion(null)}
        />
      )}
    </div>
  );
}
