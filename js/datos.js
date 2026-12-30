// Dos almacenes con la misma interfaz: Firestore (real) y local (demo).
import { VERSION_FIREBASE as V, CLAVE_APPCHECK } from './config.js';
export const COLECCIONES = ['movimientos','cuentas','deudas','metas','recurrentes','ajustes'];
const vacio = () => ({ ...Object.fromEntries(COLECCIONES.map(c => [c, []])), retos: [] });
export const nuevoId = () => crypto.randomUUID();

export async function almacenDemo(alCambiar) {
  let d = JSON.parse(localStorage.getItem('dinova-demo') || 'null');
  if (!d) d = { ...vacio(), ...await (await fetch('demo/demo.json')).json() };
  d.retos ??= [];
  const emitir = () => { localStorage.setItem('dinova-demo', JSON.stringify(d)); alCambiar(d); };
  emitir();
  return {
    correo: 'yo@demo.mx',
    async crearReto(r) { d.retos.push({ ...r, id: nuevoId(), miembros: ['yo@demo.mx', ...r.miembros], m0: [], m1: [] }); emitir(); },
    async marcar(id, lado, n, poner, detalle) { const r = d.retos.find(x => x.id === id), f = 'f' + lado[1]; r[lado] = r[lado].filter(x => x !== n); r[f] ??= {}; delete r[f][n]; if (poner) { r[lado].push(n); r[f][n] = detalle; } emitir(); },
    async borrarReto(id) { d.retos = d.retos.filter(x => x.id !== id); emitir(); },
    async guardar(col, item) { const x = { ...item, id: item.id || nuevoId() }; d[col] = [...d[col].filter(y => y.id !== x.id), x]; emitir(); },
    async borrar(col, id) { d[col] = d[col].filter(y => y.id !== id); emitir(); },
  };
}

export async function iniciarFirebase() {
  const res = await fetch('/__/firebase/init.json').catch(() => null);
  if (!res?.ok) return null;
  const cfg = await res.json();
  const base = `https://www.gstatic.com/firebasejs/${V}/firebase-`;
  const [{ initializeApp }, auth, fs] = await Promise.all(['app','auth','firestore'].map(m => import(base + m + '.js')));
  const app = initializeApp(cfg);
  if (CLAVE_APPCHECK) {
    const ac = await import(base + 'app-check.js');
    ac.initializeAppCheck(app, { provider: new ac.ReCaptchaV3Provider(CLAVE_APPCHECK), isTokenAutoRefreshEnabled: true });
  }
  const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
  const a = auth.getAuth(app);
  a.languageCode = 'es'; // correos de Firebase en español
  return {
    observar: cb => auth.onAuthStateChanged(a, cb),
    entrar: () => auth.signInWithPopup(a, new auth.GoogleAuthProvider()),
    entrarCorreo: (correo, clave) => auth.signInWithEmailAndPassword(a, correo, clave),
    crear: async (correo, clave) => { const { user } = await auth.createUserWithEmailAndPassword(a, correo, clave); await auth.sendEmailVerification(user); },
    recuperar: correo => auth.sendPasswordResetEmail(a, correo),
    verificar: u => auth.sendEmailVerification(u),
    salir: () => auth.signOut(a),
    almacen(u, alCambiar, alError) {
      const uid = u.uid, correo = u.email.toLowerCase();
      const d = vacio();
      const quitar = COLECCIONES.map(c => fs.onSnapshot(fs.collection(db, 'usuarios', uid, c), s => { d[c] = s.docs.map(x => ({ ...x.data(), id: x.id })); alCambiar(d); }, alError));
      quitar.push(fs.onSnapshot(fs.query(fs.collection(db, 'retos'), fs.where('miembros', 'array-contains', correo)), s => { d.retos = s.docs.map(x => ({ ...x.data(), id: x.id })); alCambiar(d); }, alError));
      // Sin conexión la promesa no resuelve hasta sincronizar: no se espera.
      return {
        async guardar(col, item) { const { id = nuevoId(), ...resto } = item; fs.setDoc(fs.doc(db, 'usuarios', uid, col, id), resto).catch(alError); },
        async borrar(col, id) { fs.deleteDoc(fs.doc(db, 'usuarios', uid, col, id)).catch(alError); },
        correo,
        async crearReto(r) { fs.setDoc(fs.doc(db, 'retos', nuevoId()), { ...r, miembros: [correo, ...r.miembros], m0: [], m1: [] }).catch(alError); },
        async marcar(id, lado, n, poner, detalle) { fs.updateDoc(fs.doc(db, 'retos', id), { [lado]: (poner ? fs.arrayUnion : fs.arrayRemove)(n), [`f${lado[1]}.${n}`]: poner ? detalle : fs.deleteField() }).catch(alError); },
        async borrarReto(id) { fs.deleteDoc(fs.doc(db, 'retos', id)).catch(alError); },
        cerrar: () => quitar.forEach(q => q()),
      };
    },
  };
}
