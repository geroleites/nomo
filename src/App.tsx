import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import { ruta, useDoc, type Movimiento, type Usuario } from './lib/datos';
import { CATEGORIAS_INICIALES } from './lib/categorias';
import { leerPresetDeUrl, type Preset } from './lib/preset';
import { Entrar, ErrorPerfil, SinInvitacion, Verificar } from './screens/Entrar';
import { Hoy } from './screens/Hoy';
import { Mes } from './screens/Mes';
import { Cuentas } from './screens/Cuentas';
import { Mas } from './screens/Mas';
import { Carga } from './screens/Carga';

type Pestana = 'hoy' | 'mes' | 'cuentas' | 'mas';
type Edicion = { modo: 'nuevo'; preset?: Preset } | { modo: 'editar'; mov: Movimiento } | null;

const presetInicial = leerPresetDeUrl();

async function crearPerfil(user: User): Promise<void> {
  const email = (user.email ?? '').toLowerCase();
  const invitacion = await getDoc(doc(db, 'invitaciones', email));
  if (!invitacion.exists()) throw new Error('sin-invitacion');
  const batch = writeBatch(db);
  batch.set(doc(db, ruta(user.uid)), {
    nombre: user.displayName || email.split('@')[0],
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

  if (error === 'sin-invitacion') return <SinInvitacion email={user.email ?? ''} />;
  if (error) return <ErrorPerfil mensaje={error} onReintentar={() => setError(null)} />;
  if (!perfil) return <div className="cargando">nomo</div>;
  return <Principal uid={user.uid} perfil={perfil} />;
}

function Principal({ uid, perfil }: { uid: string; perfil: Usuario }) {
  const [pestana, setPestana] = useState<Pestana>('hoy');
  const [edicion, setEdicion] = useState<Edicion>(presetInicial ? { modo: 'nuevo', preset: presetInicial } : null);

  return (
    <div className="marco">
      <main className="contenido">
        {pestana === 'hoy' && <Hoy uid={uid} onAbrir={(mov) => setEdicion({ modo: 'editar', mov })} />}
        {pestana === 'mes' && <Mes uid={uid} />}
        {pestana === 'cuentas' && <Cuentas uid={uid} />}
        {pestana === 'mas' && <Mas uid={uid} perfil={perfil} />}
      </main>
      <nav className="barra" aria-label="Secciones">
        <button className={pestana === 'hoy' ? 'activa' : ''} onClick={() => setPestana('hoy')}>Hoy</button>
        <button className={pestana === 'mes' ? 'activa' : ''} onClick={() => setPestana('mes')}>Mes</button>
        <button className="cargar" aria-label="Cargar movimiento" onClick={() => setEdicion({ modo: 'nuevo' })}>+</button>
        <button className={pestana === 'cuentas' ? 'activa' : ''} onClick={() => setPestana('cuentas')}>Cuentas</button>
        <button className={pestana === 'mas' ? 'activa' : ''} onClick={() => setPestana('mas')}>Más</button>
      </nav>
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
