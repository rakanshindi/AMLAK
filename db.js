// طبقة الاتصال بقاعدة البيانات
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail, signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, collection, query, where, orderBy, limit, onSnapshot, runTransaction } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const cfg = { apiKey: 'AIzaSyA82aMmqzj3v3MnJ-eUbgKaHRLDIDl6-GY', authDomain: 'amlak-f4261.firebaseapp.com', projectId: 'amlak-f4261', messagingSenderId: '1079855720544', appId: '1:1079855720544:web:ddb51c5e7b8b452a39bb05' };
const app = initializeApp(cfg), auth = getAuth(app), db = getFirestore(app);
const ref = path => doc(db, ...path.split('/'));
const late = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))]);

export const DB = {
  onAuth: cb => onAuthStateChanged(auth, u => cb(u && { uid: u.uid, email: u.email })),
  signIn: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
  signInTk: tk => signInWithCustomToken(auth, tk),
  token: () => auth.currentUser.getIdToken(),
  signOut: () => signOut(auth),
  resetMail: email => { auth.languageCode = 'ar'; return sendPasswordResetEmail(auth, email); },
  async setPw(old, pw) {
    const u = auth.currentUser;
    if (old) await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, old));
    await updatePassword(u, pw);
  },
  // حساب جديد بدون ما يطلع المدير من حسابه
  async mkUser(pin) {
    const second = initializeApp(cfg, 'new' + Date.now()), a = getAuth(second);
    const e = 'u' + crypto.randomUUID().replace(/-/g, '') + '@amlak-f4261.firebaseapp.com';
    try { const c = await createUserWithEmailAndPassword(a, e, pin); await signOut(a); return { uid: c.user.uid, e }; }
    finally { deleteApp(second); }
  },
  async get(path) { const s = await late(getDoc(ref(path)), 20000); return s.exists() ? s.data() : null; },
  // cl: [[حقل، عملية، قيمة]] أو {id} لمستند واحد
  listen(col, cl, cb, err) {
    if (cl.id) return onSnapshot(ref(col + '/' + cl.id), s => cb(s.exists() ? { [s.id]: s.data() } : {}), err);
    const q = query(collection(db, col), ...cl.map(c => c[0] === 'last' ? [orderBy(c[1], 'desc'), limit(c[2])] : [where(...c)]).flat());
    return onSnapshot(q, s => { const o = {}; s.forEach(d => o[d.id] = d.data()); cb(o); }, err);
  },
  // كل العمليات تنحفظ مع بعض أو ما ينحفظ شي
  // was: القيمة اللي كانت على الشاشة. إذا غيرها أحد ثاني قبل الحفظ نوقف عشان ما نمسح تعديله
  tx: (ops, same) => late(runTransaction(db, async t => { if (same) { const l = ops.filter(o => o.was), ss = await Promise.all(l.map(o => t.get(ref(o.path)))); l.forEach((o, i) => { const d = ss[i].data() || {}; for (const f in o.was) if (!same(d[f], o.was[f])) throw Object.assign(new Error('changed'), { code: 'changed' }); }); } for (const o of ops) o.op === 'del' ? t.delete(ref(o.path)) : o.op === 'upd' ? t.update(ref(o.path), o.data) : t.set(ref(o.path), o.data); }), 60000),
  async ids(col) { return (await getDocs(collection(db, col))).docs.map(d => d.id); }
};
