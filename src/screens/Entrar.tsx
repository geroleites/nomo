import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import { cedulaValida, formatearCedula } from '../lib/cedula';

export const REGISTRO = 'nomo.registro';

const MENSAJES: Record<string, string> = {
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese email. Probá entrar.',
  'auth/weak-password': 'La contraseña necesita al menos 6 caracteres.',
  'auth/invalid-email': 'Ese email no parece válido.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
  'nomo/nombre': 'Completá nombre y apellido.',
  'nomo/cedula': 'La cédula no es válida. Revisá el dígito verificador.',
  'nomo/celular': 'Completá un número de celular válido.',
};
const mensaje = (e: unknown) => MENSAJES[(e as { code?: string }).code ?? ''] ?? 'Algo falló. Probá de nuevo.';

export function Entrar() {
  const [modo, setModo] = useState<'entrar' | 'crear'>('entrar');
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [cedula, setCedula] = useState('');
  const [celular, setCelular] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setAviso(null);
    try {
      if (modo === 'entrar') {
        await signInWithEmailAndPassword(auth, email.trim(), clave);
      } else {
        if (!nombre.trim() || !apellido.trim()) throw { code: 'nomo/nombre' };
        if (!cedulaValida(cedula)) throw { code: 'nomo/cedula' };
        if (celular.replace(/\D/g, '').length < 8) throw { code: 'nomo/celular' };
        // Se guardan hasta que se cree el perfil, después de confirmar el email.
        localStorage.setItem(REGISTRO, JSON.stringify({
          nombre: nombre.trim(), apellido: apellido.trim(), cedula: formatearCedula(cedula), celular: celular.trim(),
        }));
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), clave);
        await sendEmailVerification(cred.user);
      }
    } catch (err) {
      setAviso(mensaje(err));
    } finally {
      setOcupado(false);
    }
  }

  async function olvide() {
    if (!email) return setAviso('Escribí tu email y tocá de nuevo.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAviso('Te mandamos un mail para cambiar la contraseña.');
    } catch (err) {
      setAviso(mensaje(err));
    }
  }

  return (
    <div className="portada">
      <h1 className="marca">nomo<span>.</span></h1>
      <p className="bajada">Tus gastos, cuentas e inversiones, casi sin tipear.</p>
      <form onSubmit={enviar} className="formulario">
        {modo === 'crear' && (
          <>
            <div className="dos-columnas sin-margen">
              <label>Nombre<input autoComplete="given-name" value={nombre} onChange={(e) => setNombre(e.target.value)} required /></label>
              <label>Apellido<input autoComplete="family-name" value={apellido} onChange={(e) => setApellido(e.target.value)} required /></label>
            </div>
            <label>Cédula<input inputMode="numeric" placeholder="1.234.567-8" value={cedula} onChange={(e) => setCedula(e.target.value)} required /></label>
            <label>Celular<input type="tel" autoComplete="tel" placeholder="099 123 456" value={celular} onChange={(e) => setCelular(e.target.value)} required /></label>
          </>
        )}
        <label>Email
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>Contraseña
          <input type="password" autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            value={clave} onChange={(e) => setClave(e.target.value)} required minLength={6} />
        </label>
        {aviso && <p className="aviso">{aviso}</p>}
        <button className="primario" disabled={ocupado}>{modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}</button>
      </form>
      <div className="enlaces">
        <button className="enlace" onClick={() => setModo(modo === 'entrar' ? 'crear' : 'entrar')}>
          {modo === 'entrar' ? 'Tengo una invitación: crear cuenta' : 'Ya tengo cuenta: entrar'}
        </button>
        {modo === 'entrar' && <button className="enlace" onClick={olvide}>Olvidé mi contraseña</button>}
      </div>
    </div>
  );
}

export function Verificar({ user, onVerificado }: { user: User; onVerificado: () => void }) {
  const [aviso, setAviso] = useState<string | null>(null);

  async function comprobar() {
    await user.reload();
    if (auth.currentUser?.emailVerified) {
      await auth.currentUser.getIdToken(true); // refresca el token para que las reglas lo vean verificado
      onVerificado();
    } else {
      setAviso('Todavía no figura verificado. Abrí el link del mail y volvé a tocar.');
    }
  }

  async function reenviar() {
    try {
      await sendEmailVerification(user);
      setAviso('Listo, te lo reenviamos.');
    } catch (err) {
      setAviso(mensaje(err));
    }
  }

  return (
    <div className="portada">
      <h1 className="marca">nomo<span>.</span></h1>
      <p className="bajada">Te mandamos un mail a <strong>{user.email}</strong>. Abrí el link para confirmar que es tuyo.</p>
      {aviso && <p className="aviso">{aviso}</p>}
      <button className="primario" onClick={comprobar}>Ya lo confirmé</button>
      <div className="enlaces">
        <button className="enlace" onClick={reenviar}>Reenviar el mail</button>
        <button className="enlace" onClick={() => signOut(auth)}>Salir</button>
      </div>
    </div>
  );
}

export function SinInvitacion({ email }: { email: string }) {
  return (
    <div className="portada">
      <h1 className="marca">nomo<span>.</span></h1>
      <p className="bajada">{email} todavía no tiene invitación. Pedile a quien administra Nomo que te invite y volvé a entrar.</p>
      <button className="primario" onClick={() => signOut(auth)}>Salir</button>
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
