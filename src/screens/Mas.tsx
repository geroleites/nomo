import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useCatalogo, useColeccion, type Usuario } from '../lib/datos';
import { entregarArchivo, exportarExcel } from '../lib/exportar';
import { inicioDeMes } from '../lib/fechas';

const aInput = (d: Date) => d.toISOString().slice(0, 10);
const ORIGEN = window.location.origin;

export function Mas({ uid, perfil }: { uid: string; perfil: Usuario }) {
  return (
    <section>
      <p className="rotulo">{perfil.email.toUpperCase()}</p>
      <Exportar uid={uid} />
      <Atajos uid={uid} />
      <Categorias uid={uid} />
      {perfil.admin && <Invitaciones />}
      <button className="secundario ancho" onClick={() => signOut(auth)}>Cerrar sesión</button>
    </section>
  );
}

function Exportar({ uid }: { uid: string }) {
  const hoy = new Date();
  const [desde, setDesde] = useState(aInput(new Date(hoy.getFullYear(), 0, 1)));
  const [hasta, setHasta] = useState(aInput(hoy));
  const [estado, setEstado] = useState<string | null>(null);

  async function exportar() {
    setEstado('Armando el archivo…');
    try {
      const fin = new Date(`${hasta}T00:00:00`);
      fin.setDate(fin.getDate() + 1);
      const archivo = await exportarExcel(uid, new Date(`${desde}T00:00:00`), fin);
      await entregarArchivo(archivo);
      setEstado(null);
    } catch (e) {
      setEstado(`No se pudo exportar: ${(e as Error).message}`);
    }
  }

  return (
    <div className="bloque">
      <h2 className="corte">EXPORTAR A EXCEL</h2>
      <div className="dos-columnas">
        <label>Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label>Hasta<input type="date" value={hasta} max={aInput(hoy)} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      <div className="chips">
        <button className="chip" onClick={() => { setDesde(aInput(inicioDeMes(hoy))); setHasta(aInput(hoy)); }}>Este mes</button>
        <button className="chip" onClick={() => { setDesde(aInput(new Date(hoy.getFullYear(), 0, 1))); setHasta(aInput(hoy)); }}>Este año</button>
        <button className="chip" onClick={() => { setDesde('2000-01-01'); setHasta(aInput(hoy)); }}>Todo</button>
      </div>
      {estado && <p className="nota-chica">{estado}</p>}
      <button className="primario ancho" onClick={exportar}>Exportar .xlsx</button>
    </div>
  );
}

function Atajos({ uid }: { uid: string }) {
  const { cuentasActivas } = useCatalogo(uid);
  const prex = cuentasActivas.find((c) => c.alias === 'prex') ?? cuentasActivas[0];
  const alias = prex?.alias ?? 'prex';
  return (
    <div className="bloque">
      <h2 className="corte">ATAJOS DE IOS</h2>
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

function Categorias({ uid }: { uid: string }) {
  const { categorias } = useCatalogo(uid);
  return (
    <details className="bloque">
      <summary className="corte">CATEGORÍAS ({categorias.length})</summary>
      <ul className="filas">
        {categorias.map((c) => (
          <li key={c.id} className="fila estatica">
            <span className="codigo">{c.id}</span>
            <span className="detalle">
              <span className="comercio">{c.nombre}</span>
              <span className="cuenta">{c.incluye}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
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
      <h2 className="corte">INVITAR PERSONAS</h2>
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
