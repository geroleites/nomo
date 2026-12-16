import { useState } from 'react';
import { sendPasswordResetEmail, verifyBeforeUpdateEmail } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ruta, type Usuario } from '../lib/datos';
import { cedulaValida, formatearCedula } from '../lib/cedula';

export function Perfil({ uid, perfil }: { uid: string; perfil: Usuario }) {
  const [nombre, setNombre] = useState(perfil.nombre ?? '');
  const [apellido, setApellido] = useState(perfil.apellido ?? '');
  const [cedula, setCedula] = useState(perfil.cedula ?? '');
  const [celular, setCelular] = useState(perfil.celular ?? '');
  const [email, setEmail] = useState(perfil.email);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar() {
    if (!nombre.trim() || !apellido.trim()) return setAviso('Completá nombre y apellido.');
    if (!cedulaValida(cedula)) return setAviso('La cédula no es válida. Revisá el dígito verificador.');
    if (celular.replace(/\D/g, '').length < 8) return setAviso('Completá un número de celular válido.');
    await updateDoc(doc(db, ruta(uid)), {
      nombre: nombre.trim(), apellido: apellido.trim(), cedula: formatearCedula(cedula), celular: celular.trim(),
    });
    const nuevoEmail = email.trim().toLowerCase();
    if (nuevoEmail !== perfil.email && auth.currentUser) {
      await verifyBeforeUpdateEmail(auth.currentUser, nuevoEmail);
      return setAviso(`Datos guardados. Para cambiar el email, abrí el link que mandamos a ${nuevoEmail}.`);
    }
    setAviso('Datos guardados.');
  }

  async function cambiarClave() {
    await sendPasswordResetEmail(auth, perfil.email);
    setAviso(`Te mandamos un mail a ${perfil.email} para cambiar la contraseña.`);
  }

  return (
    <section className="formulario angosto">
      <h2 className="panel-titulo">Tus datos</h2>
      <p className="cifra-chica">{[perfil.nombre, perfil.apellido].filter(Boolean).join(' ')}</p>
      <div className="dos-columnas sin-margen">
        <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
        <label>Apellido<input value={apellido} onChange={(e) => setApellido(e.target.value)} /></label>
      </div>
      <label>Cédula<input inputMode="numeric" placeholder="1.234.567-8" value={cedula} onChange={(e) => setCedula(e.target.value)} /></label>
      <label>Celular<input type="tel" placeholder="099 123 456" value={celular} onChange={(e) => setCelular(e.target.value)} /></label>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {aviso && <p className={/^(Datos guardados|Te mandamos)/.test(aviso) ? 'exito' : 'aviso'} role="status">{aviso}</p>}
      <div className="acciones">
        <button className="secundario" onClick={cambiarClave}>Cambiar contraseña</button>
        <button className="primario" onClick={guardar}>Guardar</button>
      </div>
    </section>
  );
}

export const perfilCompleto = (p: Usuario) => !!(p.nombre && p.apellido && p.cedula && p.celular);
