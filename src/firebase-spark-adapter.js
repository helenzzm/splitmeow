/**
 * Path 1 ($0, No-Credit-Card) Firebase Spark Cloud Adapter for Splitmeow
 * Uses Firebase Auth (Google Sign-In) + Cloud Firestore (Spark free tier, no credit card).
 */

const CONFIG_KEY = 'splitmeow_firebase_cfg';
const FB_VERSION = '11.3.1';

// Public Firebase Web App configuration for project "splitmeow" (Spark free plan).
// Security is enforced server-side by Google Sign-In + firestore.rules, not by hiding this config.
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA4SMuJdWaIMSNQEGJlwknmk8hONF9xKYY',
  authDomain: 'splitmeow.firebaseapp.com',
  projectId: 'splitmeow',
  storageBucket: 'splitmeow.firebasestorage.app',
  messagingSenderId: '86165670711',
  appId: '1:86165670711:web:84efe9c26fc766f312a8b2',
};

export function generateSecureId(prefix = 'ldg') {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
  }
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(24);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) suffix += alphabet[bytes[i] % alphabet.length];
  return `${prefix}_${suffix}`;
}

export function generateInviteCode(prefix = 'SM') {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < bytes.length; i++) code += alphabet[bytes[i] % alphabet.length];
  return `${prefix}-${code}`;
}

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg && cfg.apiKey && cfg.authDomain && cfg.projectId) return cfg;
    }
  } catch {}
  return DEFAULT_FIREBASE_CONFIG;
}

export function saveFirebaseConfig(configObj) {
  if (!configObj?.apiKey || !configObj?.authDomain || !configObj?.projectId) {
    throw new Error('Firebase 配置缺少 apiKey、authDomain 或 projectId');
  }
  localStorage.setItem(CONFIG_KEY, JSON.stringify(configObj));
}

export function clearFirebaseConfig() {
  localStorage.removeItem(CONFIG_KEY);
}

function buildErrorInfo(err, operationType, path, auth) {
  const user = auth?.currentUser;
  return {
    error: err?.message || String(err),
    operationType,
    path,
    authInfo: user
      ? { userId: user.uid, email: user.email }
      : { userId: null, email: null },
  };
}

export class FirebaseSparkAdapter {
  constructor(config) {
    this.config = config;
    this.app = null;
    this.auth = null;
    this.db = null;
    this.fbAuth = null;
    this.fbStore = null;
    this.unsubscribe = null;
  }

  async init() {
    const [fbApp, fbAuth, fbStore] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-firestore.js`),
    ]);
    this.fbAuth = fbAuth;
    this.fbStore = fbStore;
    this.app = fbApp.getApps().length ? fbApp.getApp() : fbApp.initializeApp(this.config);
    this.auth = fbAuth.getAuth(this.app);
    this.db = fbStore.getFirestore(this.app);
  }

  onAuthChange(cb) {
    return this.fbAuth.onAuthStateChanged(this.auth, cb);
  }

  async signInWithGoogle() {
    const provider = new this.fbAuth.GoogleAuthProvider();
    const res = await this.fbAuth.signInWithPopup(this.auth, provider);
    return res.user;
  }

  async signOut() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    await this.fbAuth.signOut(this.auth);
  }

  subscribeLedgers(uid, onUpdate, onError) {
    if (this.unsubscribe) this.unsubscribe();
    const q = this.fbStore.query(
      this.fbStore.collection(this.db, 'ledgers'),
      this.fbStore.where('memberUids', 'array-contains', uid)
    );
    this.unsubscribe = this.fbStore.onSnapshot(
      q,
      (snap) => {
        const ledgers = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
        onUpdate(ledgers);
      },
      (err) => {
        const info = buildErrorInfo(err, 'list', 'ledgers', this.auth);
        console.error('FirestoreErrorInfo', JSON.stringify(info));
        onError?.(err, info);
      }
    );
    return this.unsubscribe;
  }

  async saveLedger(ledger, currentUid) {
    const nowIso = new Date().toISOString();
    const createdBy = ledger.createdBy || currentUid;
    const memberUids = Array.isArray(ledger.memberUids) && ledger.memberUids.length
      ? [...ledger.memberUids]
      : [currentUid];
    const inviteCode = ledger.inviteCode && ledger.inviteCode.length >= 8
      ? ledger.inviteCode
      : generateInviteCode(ledger.type === 'direct' ? 'DM' : 'GP');

    const payload = {
      id: ledger.id,
      type: ledger.type,
      name: String(ledger.name || '').slice(0, 80),
      icon: String(ledger.icon || (ledger.type === 'direct' ? '👤' : '✈️')).slice(0, 16),
      currency: ledger.currency || 'USD',
      inviteCode,
      createdBy,
      createdAt: ledger.createdAt || nowIso,
      updatedAt: nowIso,
      memberUids,
      members: ledger.members || [],
      joinProofs: ledger.joinProofs && typeof ledger.joinProofs === 'object' ? ledger.joinProofs : {},
      expenses: ledger.expenses || [],
      settlements: ledger.settlements || [],
      activity: ledger.activity || [],
    };

    try {
      await this.fbStore.setDoc(this.fbStore.doc(this.db, 'ledgers', ledger.id), payload);
    } catch (err) {
      const info = buildErrorInfo(err, 'write', `ledgers/${ledger.id}`, this.auth);
      console.error('FirestoreErrorInfo', JSON.stringify(info));
      throw err;
    }

    if (createdBy === currentUid) {
      try {
        await this.fbStore.setDoc(this.fbStore.doc(this.db, 'invites', inviteCode), {
          ledgerId: ledger.id,
          createdBy: currentUid,
          updatedAt: nowIso,
        });
      } catch (err) {
        const info = buildErrorInfo(err, 'write', `invites/${inviteCode}`, this.auth);
        console.error('FirestoreErrorInfo', JSON.stringify(info));
      }
    }

    Object.assign(ledger, payload);
  }

  async joinByInviteCode(inviteCode, user) {
    const code = String(inviteCode || '').trim().toUpperCase();
    if (!code) throw new Error('请输入邀请码');
    const inviteSnap = await this.fbStore.getDoc(this.fbStore.doc(this.db, 'invites', code));
    if (!inviteSnap.exists()) throw new Error('邀请码无效或已过期');

    const { ledgerId } = inviteSnap.data();
    const ledgerRef = this.fbStore.doc(this.db, 'ledgers', ledgerId);
    const displayName = String(user.displayName || user.email?.split('@')[0] || '新朋友').trim().slice(0, 80) || '新朋友';
    try {
      await this.fbStore.updateDoc(ledgerRef, {
        memberUids: this.fbStore.arrayUnion(user.uid),
        members: this.fbStore.arrayUnion({ id: user.uid, name: displayName, color: '#2563eb' }),
        [`joinProofs.${user.uid}`]: code,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const info = buildErrorInfo(err, 'update', `ledgers/${ledgerId}`, this.auth);
      console.error('FirestoreErrorInfo', JSON.stringify(info));
      throw err;
    }
    return ledgerId;
  }
}
