// Configura el proyecto de Firebase de Nomo con una cuenta de servicio.
// Lo corre el workflow "Firebase"; es idempotente y se puede repetir.
//
//   GOOGLE_APPLICATION_CREDENTIALS  ruta al JSON de la cuenta de servicio
//   ADMIN_EMAIL                     email del administrador (se guarda como secret, no en el repo)
import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getSecurityRules } from 'firebase-admin/security-rules';

const PROYECTO = 'nomo-90bf7';
const DOMINIOS = ['nomouy.com', 'www.nomouy.com', `${PROYECTO}.web.app`, `${PROYECTO}.firebaseapp.com`];
// Todo usuario de Authentication creado antes de esto es de la versión anterior y se borra.
const CORTE_VERSION_ANTERIOR = new Date('2026-12-16T18:45:00Z');

const cuenta = JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
const credencial = cert(cuenta);
initializeApp({ credential: credencial, projectId: PROYECTO });
const auth = getAuth();
const db = getFirestore();

async function publicarReglas() {
  const fuente = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const ruleset = await getSecurityRules().releaseFirestoreRulesetFromSource(fuente);
  console.log(`Firestore: reglas publicadas (${ruleset.name})`);
}

async function configurarAuthentication() {
  const { access_token: token } = await credencial.getAccessToken();
  const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROYECTO}/config`;
  const actual = await fetch(base, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
  if (actual.error) throw new Error(`No se pudo leer la configuración de Authentication: ${actual.error.message}`);
  const dominios = [...new Set([...(actual.authorizedDomains ?? []), ...DOMINIOS])];
  const r = await fetch(`${base}?updateMask=signIn.email.enabled,signIn.email.passwordRequired,authorizedDomains`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ signIn: { email: { enabled: true, passwordRequired: true } }, authorizedDomains: dominios }),
  });
  if (!r.ok) throw new Error(`No se pudo actualizar Authentication: ${await r.text()}`);
  console.log(`Authentication: email y contraseña habilitado; dominios autorizados: ${dominios.join(', ')}`);
}

async function borrarUsuariosAnteriores() {
  const viejos = [];
  let pagina;
  do {
    const res = await auth.listUsers(1000, pagina);
    for (const u of res.users) if (new Date(u.metadata.creationTime) < CORTE_VERSION_ANTERIOR) viejos.push(u.uid);
    pagina = res.pageToken;
  } while (pagina);
  if (viejos.length) await auth.deleteUsers(viejos);
  console.log(`Authentication: ${viejos.length} usuarios de la versión anterior borrados`);
}

async function borrarDatosAnteriores() {
  const users = db.collection('users');
  const hay = !(await users.limit(1).get()).empty;
  if (hay) await db.recursiveDelete(users);
  console.log(hay ? 'Firestore: colección users de la versión anterior borrada' : 'Firestore: no quedaban datos anteriores');
}

async function invitarAdministrador() {
  const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (!email) return console.log('Sin ADMIN_EMAIL: no se crea la invitación de administrador');
  await db.doc(`invitaciones/${email}`).set(
    { admin: true, invitadoPor: 'configuracion', creado: FieldValue.serverTimestamp() },
    { merge: true },
  );
  console.log('Firestore: invitación de administrador lista');
}

await publicarReglas();
await configurarAuthentication();
await borrarUsuariosAnteriores();
await borrarDatosAnteriores();
await invitarAdministrador();
