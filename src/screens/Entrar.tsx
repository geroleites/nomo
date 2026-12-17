import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import { cedulaValida, formatearCedula } from '../lib/cedula';
import { armarTelefono, edad, PAISES, PREFIJO_POR_DEFECTO, telefonoValido } from '../lib/telefono';
import { Torta } from '../components/Graficos';

export const REGISTRO = 'nomo.registro';

const MENSAJES: Record<string, string> = {
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese email. Probá entrar.',
  'auth/weak-password': 'La contraseña necesita al menos 8 caracteres.',
  'auth/invalid-email': 'Ese email no parece válido.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
  'auth/network-request-failed': 'No hay conexión. Revisá internet y probá de nuevo.',
  'nomo/nombre': 'Completá nombre y apellido.',
  'nomo/cedula': 'La cédula no es válida. Revisá el dígito verificador.',
  'nomo/nacimiento': 'Revisá la fecha de nacimiento.',
  'nomo/telefono': 'Completá un número de teléfono válido.',
  'nomo/clave': 'La contraseña necesita al menos 8 caracteres.',
};
const mensaje = (e: unknown) => MENSAJES[(e as { code?: string }).code ?? ''] ?? 'Algo falló. Probá de nuevo.';
const hoyISO = () => new Date().toISOString().slice(0, 10);

type Modo = 'entrar' | 'crear';

function Icono({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

const FUNCIONES: { titulo: string; texto: string; icono: string; tono: string }[] = [
  {
    titulo: 'Todas tus cuentas juntas',
    texto: 'Bancos, billeteras, efectivo y cuentas de inversión, en pesos y en dólares. Cada gasto, ingreso o transferencia mueve el saldo solo.',
    icono: 'M3 6h18v12H3zM3 10h18M7 15h4', tono: 'celeste',
  },
  {
    titulo: 'Tarjetas de crédito claras',
    texto: 'Cada compra cuenta como gasto el día que la hacés, y ves cuánto vas a pagar en cada resumen según el día de cierre.',
    icono: 'M2 7h20v10H2zM2 11h20M6 15h3', tono: 'sol',
  },
  {
    titulo: 'Cargar es cuestión de segundos',
    texto: 'Cuenta, monto, fecha, categoría y listo. En iPhone, con un atajo o al pagar con Apple Pay se abre ya completo.',
    icono: 'M12 5v14M5 12h14', tono: 'rosa',
  },
  {
    titulo: 'Gráficos que se entienden',
    texto: 'Tortas por categoría y medio de pago, ingresos y gastos de los últimos 12 meses, y dónde más gastás.',
    icono: 'M12 3a9 9 0 1 0 9 9h-9zM15 3.5A9 9 0 0 1 20.5 9H15z', tono: 'cielo',
  },
  {
    titulo: 'Tu portafolio de inversiones',
    texto: 'Acciones, ETF, bonos, fondos y cuentas remuneradas, ordenados por cuenta, con el efectivo que tenés sin invertir y la ganancia de cada posición.',
    icono: 'M4 18l5-6 4 3 7-9M15 6h5v5', tono: 'verde',
  },
  {
    titulo: 'Comisiones a la vista',
    texto: 'Lo que pagás de comisión al comprar y al vender se registra aparte, para que sepas cuánto te cuesta invertir.',
    icono: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6', tono: 'marino',
  },
  {
    titulo: 'Categorías a tu medida',
    texto: 'Arrancás con un set pensado para Uruguay (súper, hogar, servicios, vehículo, salud…) y lo cambiás cuando quieras.',
    icono: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', tono: 'celeste',
  },
  {
    titulo: 'Tus números en Excel',
    texto: 'Filtrá por mes, cuenta, categoría o texto y descargá exactamente esos movimientos en una planilla.',
    icono: 'M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6', tono: 'sol',
  },
  {
    titulo: 'Como una app, sin tiendas',
    texto: 'Se instala en la pantalla de inicio del celular desde el navegador, se adapta a cualquier pantalla y sigue andando sin conexión.',
    icono: 'M7 2h10v20H7zM11 18h2', tono: 'rosa',
  },
];

const PASOS = [
  { titulo: 'Creá tu cuenta', texto: 'Completás tus datos y confirmás tu mail con el link que te mandamos.' },
  { titulo: 'Agregá tus cuentas', texto: 'Itaú, Santander, Mercado Pago, Prex, efectivo, tarjetas: cada una con su saldo de hoy.' },
  { titulo: 'Cargá y mirá', texto: 'Anotás tus movimientos y Nomo arma los saldos, los resúmenes de tarjeta y los gráficos.' },
];

export function Entrar() {
  const [modo, setModo] = useState<Modo>(() => (window.location.hash === '#crear' ? 'crear' : 'entrar'));
  const irA = (m: Modo) => {
    setModo(m);
    history.replaceState(null, '', `#${m}`);
    document.getElementById('acceso')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="sitio">
      <header className="sitio-cabecera">
        <a className="marca-chica" href="#" aria-label="Nomo, inicio">nomo<span>.</span></a>
        <nav className="sitio-nav" aria-label="Secciones">
          <a href="#funciones">Funciones</a>
          <a href="#como">Cómo funciona</a>
          <a href="#seguridad">Seguridad</a>
        </nav>
        <div className="sitio-botones">
          <button className="secundario chico" onClick={() => irA('entrar')}>Entrar</button>
          <button className="primario chico" onClick={() => irA('crear')}>Crear cuenta</button>
        </div>
      </header>

      <section className="heroe">
        <div className="heroe-texto">
          <p className="etiqueta">Finanzas personales, hecho en Uruguay</p>
          <h1>Tu plata, clara y en un solo lugar.</h1>
          <p className="bajada">
            Nomo junta tus cuentas, tarjetas e inversiones, en pesos y en dólares, y te muestra en qué se va tu plata
            con gráficos simples. Desde el celular o la compu.
          </p>
          <div className="heroe-botones">
            <button className="primario" onClick={() => irA('crear')}>Crear mi cuenta</button>
            <button className="secundario" onClick={() => irA('entrar')}>Ya tengo cuenta</button>
          </div>
        </div>
        <Muestra />
      </section>

      <section id="funciones" className="sitio-seccion">
        <h2>Todo lo que hace Nomo</h2>
        <p className="sitio-bajada">Pensado para cómo manejamos la plata acá: varias cuentas, tarjetas que cierran a fin de mes y ahorros en dólares.</p>
        <div className="funciones">
          {FUNCIONES.map((f) => (
            <article key={f.titulo} className="funcion">
              <span className={`funcion-icono tono-${f.tono}`}><Icono d={f.icono} /></span>
              <h3>{f.titulo}</h3>
              <p>{f.texto}</p>
            </article>
          ))}
        </div>
        <p className="proximamente">
          <strong>Próximamente:</strong> carga automática a partir de los avisos por mail de tu banco (Itaú, Santander y Mercado Pago).
        </p>
      </section>

      <section id="como" className="sitio-seccion">
        <h2>Cómo funciona</h2>
        <ol className="pasos">
          {PASOS.map((p, i) => (
            <li key={p.titulo}>
              <span className="paso-numero">{i + 1}</span>
              <h3>{p.titulo}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="seguridad" className="sitio-seccion seguridad">
        <div>
          <h2>Tus datos son solo tuyos</h2>
          <p className="sitio-bajada">Cada persona ve únicamente sus cuentas y movimientos.</p>
        </div>
        <ul>
          <li><Icono d="M20 6L9 17l-5-5" />Verificamos tu mail antes de abrir la cuenta.</li>
          <li><Icono d="M20 6L9 17l-5-5" />Nunca te pedimos las claves de tu banco: los datos los cargás vos.</li>
          <li><Icono d="M20 6L9 17l-5-5" />Tu información se guarda cifrada en servidores de Google (Firebase).</li>
          <li><Icono d="M20 6L9 17l-5-5" />Podés cambiar tu contraseña cuando quieras desde Ajustes.</li>
        </ul>
      </section>

      <section id="acceso" className="sitio-seccion acceso">
        <Acceso modo={modo} setModo={setModo} />
      </section>

      <footer className="sitio-pie">
        <span className="marca-chica">nomo<span>.</span></span>
        <span>Finanzas personales · Uruguay · {new Date().getFullYear()}</span>
      </footer>
    </div>
  );
}

/** Pantalla de ejemplo para la portada: datos ilustrativos. */
function Muestra() {
  return (
    <div className="vista-ejemplo" aria-label="Ejemplo de la pantalla de inicio de Nomo" role="img">
      <div className="destacada">
        <p className="rotulo">Gastado en diciembre</p>
        <p className="cifra">$ 64.650</p>
        <p className="comparacion">12% menos que noviembre</p>
      </div>
      <div className="panel">
        <p className="panel-titulo">Gastos por categoría</p>
        <Torta moneda="UYU" rotulo="Gastado" filas={[
          { clave: 'h', etiqueta: 'Hogar', valor: 2020000 },
          { clave: 's', etiqueta: 'Supermercado', valor: 1610000 },
          { clave: 'v', etiqueta: 'Vehículo', valor: 1350000 },
          { clave: 'f', etiqueta: 'Salud', valor: 1010000 },
          { clave: 'o', etiqueta: 'Ocio', valor: 475000 },
        ]} />
      </div>
      <span className="vista-ejemplo-nota">Datos de ejemplo</span>
    </div>
  );
}

function Acceso({ modo, setModo }: { modo: Modo; setModo: (m: Modo) => void }) {
  return (
    <div className="acceso-tarjeta">
      <div className="segmentos" role="tablist" aria-label="Acceso">
        <button role="tab" aria-selected={modo === 'entrar'} className={modo === 'entrar' ? 'activo' : ''} onClick={() => setModo('entrar')}>Entrar</button>
        <button role="tab" aria-selected={modo === 'crear'} className={modo === 'crear' ? 'activo' : ''} onClick={() => setModo('crear')}>Crear cuenta</button>
      </div>
      {modo === 'entrar' ? <FormEntrar /> : <FormCrear />}
    </div>
  );
}

function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return <label>{etiqueta}{children}{ayuda && <span className="ayuda">{ayuda}</span>}</label>;
}

function CampoClave({ valor, onCambio, nueva }: { valor: string; onCambio: (v: string) => void; nueva?: boolean }) {
  const [ver, setVer] = useState(false);
  return (
    <label>Contraseña
      <span className="campo-clave">
        <input type={ver ? 'text' : 'password'} autoComplete={nueva ? 'new-password' : 'current-password'}
          value={valor} onChange={(e) => onCambio(e.target.value)} required minLength={nueva ? 8 : 6} />
        <button type="button" className="ver-clave" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
          {ver ? 'Ocultar' : 'Ver'}
        </button>
      </span>
      {nueva && <span className="ayuda">Al menos 8 caracteres.</span>}
    </label>
  );
}

function FormEntrar() {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setAviso(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), clave);
    } catch (err) {
      setAviso({ ok: false, texto: mensaje(err) });
    } finally {
      setOcupado(false);
    }
  }

  async function olvide() {
    if (!email.trim()) return setAviso({ ok: false, texto: 'Escribí tu email y tocá de nuevo "Olvidé mi contraseña".' });
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAviso({ ok: true, texto: 'Te mandamos un mail para cambiar la contraseña.' });
    } catch (err) {
      setAviso({ ok: false, texto: mensaje(err) });
    }
  }

  return (
    <form onSubmit={enviar} className="formulario">
      <h2 className="acceso-titulo">Entrá a tu cuenta</h2>
      <Campo etiqueta="Email">
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Campo>
      <CampoClave valor={clave} onCambio={setClave} />
      {aviso && <p className={aviso.ok ? 'exito' : 'aviso'} role="status">{aviso.texto}</p>}
      <button className="primario" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
      <button type="button" className="enlace centrado" onClick={olvide}>Olvidé mi contraseña</button>
    </form>
  );
}

function FormCrear() {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [cedula, setCedula] = useState('');
  const [nacimiento, setNacimiento] = useState('');
  const [prefijo, setPrefijo] = useState(PREFIJO_POR_DEFECTO);
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setAviso(null);
    try {
      if (!nombre.trim() || !apellido.trim()) throw { code: 'nomo/nombre' };
      if (!cedulaValida(cedula)) throw { code: 'nomo/cedula' };
      if (!nacimiento || nacimiento > hoyISO() || edad(nacimiento) > 120) throw { code: 'nomo/nacimiento' };
      if (!telefonoValido(telefono)) throw { code: 'nomo/telefono' };
      if (clave.length < 8) throw { code: 'nomo/clave' };
      // Se guardan hasta que se cree el perfil, después de confirmar el email.
      localStorage.setItem(REGISTRO, JSON.stringify({
        nombre: nombre.trim(), apellido: apellido.trim(), cedula: formatearCedula(cedula),
        fechaNacimiento: nacimiento, celular: armarTelefono(prefijo, telefono),
      }));
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), clave);
      await sendEmailVerification(cred.user);
    } catch (err) {
      setAviso(mensaje(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar} className="formulario" noValidate>
      <h2 className="acceso-titulo">Creá tu cuenta</h2>
      <div className="dos-columnas sin-margen">
        <Campo etiqueta="Nombre"><input autoComplete="given-name" value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
        <Campo etiqueta="Apellido"><input autoComplete="family-name" value={apellido} onChange={(e) => setApellido(e.target.value)} /></Campo>
      </div>
      <div className="dos-columnas sin-margen">
        <Campo etiqueta="Cédula"><input inputMode="numeric" placeholder="1.234.567-8" value={cedula} onChange={(e) => setCedula(e.target.value)} /></Campo>
        <Campo etiqueta="Fecha de nacimiento"><input type="date" autoComplete="bday" max={hoyISO()} value={nacimiento} onChange={(e) => setNacimiento(e.target.value)} /></Campo>
      </div>
      <Campo etiqueta="Teléfono">
        <span className="campo-telefono">
          <select value={prefijo} onChange={(e) => setPrefijo(e.target.value)} aria-label="Código de país">
            {PAISES.map((p) => <option key={p.codigo} value={p.prefijo}>{p.nombre} {p.prefijo}</option>)}
          </select>
          <input type="tel" autoComplete="tel-national" inputMode="tel" placeholder="99 123 456" value={telefono}
            onChange={(e) => setTelefono(e.target.value)} aria-label="Número de teléfono" />
        </span>
      </Campo>
      <Campo etiqueta="Email">
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Campo>
      <CampoClave valor={clave} onCambio={setClave} nueva />
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
      <button className="primario" disabled={ocupado}>{ocupado ? 'Creando la cuenta…' : 'Crear cuenta'}</button>
      <p className="nota-chica sin-margen centrado">Te vamos a mandar un mail para verificar tu cuenta.</p>
    </form>
  );
}

export function Verificar({ user, onVerificado }: { user: User; onVerificado: () => void }) {
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  // Si confirma en otra pestaña o en el celular, se detecta solo al volver.
  useEffect(() => {
    const revisar = async () => {
      await user.reload().catch(() => {});
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        onVerificado();
      }
    };
    const alVolver = () => { if (document.visibilityState === 'visible') revisar(); };
    document.addEventListener('visibilitychange', alVolver);
    const intervalo = setInterval(revisar, 5000);
    return () => { document.removeEventListener('visibilitychange', alVolver); clearInterval(intervalo); };
  }, [user, onVerificado]);

  async function comprobar() {
    await user.reload();
    if (auth.currentUser?.emailVerified) {
      await auth.currentUser.getIdToken(true); // refresca el token para que las reglas lo vean verificado
      onVerificado();
    } else {
      setAviso({ ok: false, texto: 'Todavía no figura verificado. Abrí el link del mail y volvé a tocar.' });
    }
  }

  async function reenviar() {
    try {
      await sendEmailVerification(user);
      setAviso({ ok: true, texto: 'Listo, te lo reenviamos. Revisá también la carpeta de spam o promociones.' });
    } catch (err) {
      setAviso({ ok: false, texto: mensaje(err) });
    }
  }

  return (
    <div className="portada">
      <h1 className="marca">nomo<span>.</span></h1>
      <div className="formulario">
        <h2 className="acceso-titulo">Verificá tu mail</h2>
        <p className="bajada sin-margen">Te mandamos un mail a <strong>{user.email}</strong>. Abrí el link para confirmar que es tuyo y volvé acá.</p>
        {aviso && <p className={aviso.ok ? 'exito' : 'aviso'} role="status">{aviso.texto}</p>}
        <button className="primario" onClick={comprobar}>Ya lo confirmé</button>
      </div>
      <div className="enlaces">
        <button className="enlace" onClick={reenviar}>Reenviar el mail</button>
        <button className="enlace" onClick={() => signOut(auth)}>Usar otro mail</button>
      </div>
    </div>
  );
}

export function ErrorPerfil({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div className="portada">
      <h1 className="marca">nomo<span>.</span></h1>
      <p className="bajada">No se pudo preparar tu cuenta. Detalle: {mensaje}</p>
      <button className="primario" onClick={onReintentar}>Reintentar</button>
      <div className="enlaces">
        <button className="enlace" onClick={() => signOut(auth)}>Salir</button>
      </div>
    </div>
  );
}
