import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// La configuración web de Firebase es pública: la protección la dan las reglas de Firestore.
const firebaseConfig = {
  apiKey: 'AIzaSyAoPzXfmorIpxjry5gV7qvEJRusEZKkJXg',
  authDomain: 'nomo-90bf7.firebaseapp.com',
  projectId: 'nomo-90bf7',
  storageBucket: 'nomo-90bf7.firebasestorage.app',
  messagingSenderId: '747417270850',
  appId: '1:747417270850:web:247370e53ddbd327374bdb',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = 'es'; // mails de verificación y de contraseña en español
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
