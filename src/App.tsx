import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import { ruta, useDoc, type Movimiento, type Usuario } from './lib/datos';
import { CATEGORIAS_INICIALES } from './lib/categorias';
import { leerPresetDeUrl, type Preset } from './lib/preset';
import { Entrar, ErrorPerfil, REGISTRO, Verificar } from './screens/Entrar';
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
  // Registro abierto: la invitación ya no es obligatoria, solo marca quién es administrador.
  const invitacion = await getDoc(doc(db, 'invitaciones', email)).catch(() => null);
  const registro = JSON.parse(localStorage.getItem(REGISTRO) ?? '{}');
  const batch = writeBatch(db);
  batch.set(doc(db, ruta(user.uid)), {
    nombre: registro.nombre || user.displayName || email.split('@')[0],
    apellido: registro.apellido ?? '',
    cedula: registro.cedula ?? '',
    celular: registro.celular ?? '',
    fechaNacimiento: registro.fechaNacimiento ?? '',
    email,
    admin: invitacion?.exists() ? invitacion.data().admin === true : false,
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

  if (error) return <ErrorPerfil mensaje={error} onReintentar={() => setError(null)} />;
  if (!perfil) return <div className="cargando">nomo</div>;
  return <Principal uid={user.uid} perfil={perfil} />;
}

const SECCIONES = [
  { id: 'inicio', nombre: 'Inicio', icono: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { id: 'movimientos', nombre: 'Movimientos', icono: 'M4 7h16M4 12h16M4 17h10' },
  { id: 'cuentas', nombre: 'Cuentas', icono: 'M3 6h18v12H3zM3 10h18M7 15h4' },
  { id: 'inversiones', nombre: 'Inversiones', icono: 'M4 18l5-6 4 3 7-9M15 6h5v5' },
  { id: 'metricas', nombre: 'Métricas', icono: 'M12 3a9 9 0 1 0 9 9h-9zM15 3.5A9 9 0 0 1 20.5 9H15z' },
  { id: 'perfil', nombre: 'Perfil', icono: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6' },
  { id: 'ajustes', nombre: 'Ajustes', icono: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1' },
] as const;

function Icono({ d }: { d: string }) {
  return (
    <svg className="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}
type Seccion = (typeof SECCIONES)[number]['id'];

export function Principal({ uid, perfil }: { uid: string; perfil: Usuario }) {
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
        <span className="cabecera-titulo">{nombreSeccion}</span>
        <span className="marca-chica">nomo<span>.</span></span>
      </header>

      <nav className={menuAbierto ? 'menu abierto' : 'menu'} aria-label="Secciones">
        <p className="marca menu-marca">nomo<span>.</span></p>
        <ol>
          {SECCIONES.map((s) => (
            <li key={s.id}>
              <button className={seccion === s.id ? 'activa' : ''} onClick={() => ir(s.id)} aria-current={seccion === s.id ? 'page' : undefined}>
                <Icono d={s.icono} />{s.nombre}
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
                <span><strong>Completá tu perfil</strong> con cédula, fecha de nacimiento y teléfono</span>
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

      <button className="cargar-flotante" aria-label="Cargar movimiento" onClick={() => setEdicion({ modo: 'nuevo' })}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>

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
