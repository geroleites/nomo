import { useState } from 'react';
import { sendPasswordResetEmail, verifyBeforeUpdateEmail } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ruta, type Usuario } from '../lib/datos';
import { cedulaValida, formatearCedula } from '../lib/cedula';
import { armarTelefono, edad, PAISES, separarTelefono, telefonoValido } from '../lib/telefono';

export function Perfil({ uid, perfil }: { uid: string; perfil: Usuario }) {
  const [nombre, setNombre] = useState(perfil.nombre ?? '');
  const [apellido, setApellido] = useState(perfil.apellido ?? '');
  const [cedula, setCedula] = useState(perfil.cedula ?? '');
  const telefonoGuardado = separarTelefono(perfil.celular);
  const [prefijo, setPrefijo] = useState(telefonoGuardado.prefijo);
  const [celular, setCelular] = useState(telefonoGuardado.numero);
  const [nacimiento, setNacimiento] = useState(perfil.fechaNacimiento ?? '');
  const [email, setEmail] = useState(perfil.email);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar() {
    if (!nombre.trim() || !apellido.trim()) return setAviso('Completá nombre y apellido.');
    if (!cedulaValida(cedula)) return setAviso('La cédula no es válida. Revisá el dígito verificador.');
    if (!nacimiento || nacimiento > new Date().toISOString().slice(0, 10) || edad(nacimiento) > 120) return setAviso('Revisá la fecha de nacimiento.');
    if (!telefonoValido(celular)) return setAviso('Completá un número de teléfono válido.');
    await updateDoc(doc(db, ruta(uid)), {
      nombre: nombre.trim(), apellido: apellido.trim(), cedula: formatearCedula(cedula),
      celular: armarTelefono(prefijo, celular), fechaNacimiento: nacimiento,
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
      <label>Fecha de nacimiento<input type="date" max={new Date().toISOString().slice(0, 10)} value={nacimiento} onChange={(e) => setNacimiento(e.target.value)} /></label>
      <label>Teléfono
        <span className="campo-telefono">
          <select value={prefijo} onChange={(e) => setPrefijo(e.target.value)} aria-label="Código de país">
            {PAISES.map((p) => <option key={p.codigo} value={p.prefijo}>{p.nombre} {p.prefijo}</option>)}
          </select>
          <input type="tel" inputMode="tel" placeholder="99 123 456" value={celular} onChange={(e) => setCelular(e.target.value)} aria-label="Número de teléfono" />
        </span>
      </label>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {aviso && <p className={/^(Datos guardados|Te mandamos)/.test(aviso) ? 'exito' : 'aviso'} role="status">{aviso}</p>}
      <div className="acciones">
        <button className="secundario" onClick={cambiarClave}>Cambiar contraseña</button>
        <button className="primario" onClick={guardar}>Guardar</button>
      </div>
    </section>
  );
}

export const perfilCompleto = (p: Usuario) => !!(p.nombre && p.apellido && p.cedula && p.celular && p.fechaNacimiento);
