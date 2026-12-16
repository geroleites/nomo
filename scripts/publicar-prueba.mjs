// Publica dist/ en Firebase Hosting (nomo-90bf7.web.app), la versión de prueba privada.
// Usa la API REST de Hosting con la cuenta de servicio, sin firebase-tools.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { cert } from 'firebase-admin/app';

const SITIO = 'nomo-90bf7';
const PROYECTO = 'nomo-90bf7';
const API = 'https://firebasehosting.googleapis.com/v1beta1';
const DIST = new URL('../dist/', import.meta.url).pathname;

const credencial = cert(JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8')));
const { access_token: token } = await credencial.getAccessToken();

async function api(metodo, url, cuerpo) {
  const r = await fetch(url.startsWith('http') ? url : `${API}/${url}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${metodo} ${url} → ${r.status}: ${texto}`);
  return texto ? JSON.parse(texto) : {};
}

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}

// El sitio por defecto existe desde que se usa Hosting; si no, se crea.
try {
  await api('GET', `sites/${SITIO}`);
} catch (e) {
  console.log(`Hosting: no se pudo leer el sitio (${e.message.slice(0, 300)})`);
  try {
    await api('POST', `projects/${PROYECTO}/sites?siteId=${SITIO}`, {});
    console.log(`Hosting: sitio ${SITIO} creado`);
  } catch (e2) {
    if (!e2.message.includes('→ 409')) throw e2;
  }
}

const version = await api('POST', `sites/${SITIO}/versions`, {
  config: {
    rewrites: [{ glob: '**', path: '/index.html' }],
    headers: [
      { glob: '**', headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
      { glob: '/sw.js', headers: { 'Cache-Control': 'no-cache' } },
      { glob: '**/*.@(html|webmanifest)', headers: { 'Cache-Control': 'no-cache' } },
      { glob: '/', headers: { 'Cache-Control': 'no-cache' } },
      { glob: '/registerSW.js', headers: { 'Cache-Control': 'no-cache' } },
      { glob: '/assets/**', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
    ],
  },
});

const porHash = new Map();
const mapa = {};
for (const p of archivos(DIST)) {
  const ruta = '/' + relative(DIST, p).split('\\').join('/');
  if (ruta === '/CNAME' || ruta === '/404.html') continue;
  const gz = gzipSync(readFileSync(p), { level: 9 });
  const hash = createHash('sha256').update(gz).digest('hex');
  mapa[ruta] = hash;
  porHash.set(hash, gz);
}

const { uploadRequiredHashes = [], uploadUrl } = await api('POST', `${version.name}:populateFiles`, { files: mapa });
for (const hash of uploadRequiredHashes) {
  const r = await fetch(`${uploadUrl}/${hash}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
    body: porHash.get(hash),
  });
  if (!r.ok) throw new Error(`Subida ${hash} → ${r.status}: ${await r.text()}`);
}
await api('PATCH', `${version.name}?update_mask=status`, { status: 'FINALIZED' });
await api('POST', `sites/${SITIO}/releases?versionName=${version.name}`, {});
console.log(`Hosting: ${Object.keys(mapa).length} archivos publicados en https://${SITIO}.web.app`);
