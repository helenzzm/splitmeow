/**
 * Path 1 ($0, No-Credit-Card) Firebase Spark Cloud Adapter
 * Uses Firebase Auth (Google Sign-In) + Cloud Firestore (Spark free tier, no credit card).
 */

const CONFIG_KEY = 'splitmeow_firebase_cfg';
const FB_VERSION = '11.3.1';

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (cfg && cfg.apiKey && cfg.authDomain && cfg.projectId) return cfg;
  } catch {
    return null;
  }
  return null;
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
        const ledgers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onUpdate(ledgers);
      },
      (err) => onError?.(err)
    );
    return this.unsubscribe;
  }

  async saveLedger(ledger, currentUid) {
    const memberUids = Array.isArray(ledger.memberUids) && ledger.memberUids.length
      ? [...new Set([...ledger.memberUids, currentUid])]
      : [currentUid];
    const ledgerRef = this.fbStore.doc(this.db, 'ledgers', ledger.id);
    await this.fbStore.setDoc(
      ledgerRef,
      {
        ...ledger,
        memberUids,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    if (ledger.inviteCode) {
      const inviteRef = this.fbStore.doc(this.db, 'invites', ledger.inviteCode);
      await this.fbStore.setDoc(
        inviteRef,
        {
          ledgerId: ledger.id,
          createdBy: currentUid,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }
  }

  async joinByInviteCode(inviteCode, user) {
    const code = String(inviteCode || '').trim().toUpperCase();
    if (!code) throw new Error('请输入邀请码');
    const inviteSnap = await this.fbStore.getDoc(this.fbStore.doc(this.db, 'invites', code));
    if (!inviteSnap.exists()) throw new Error('邀请码无效或已过期');

    const { ledgerId } = inviteSnap.data();
    const ledgerRef = this.fbStore.doc(this.db, 'ledgers', ledgerId);
    const displayName = user.displayName || user.email?.split('@')[0] || '新朋友';
    await this.fbStore.updateDoc(ledgerRef, {
      memberUids: this.fbStore.arrayUnion(user.uid),
      members: this.fbStore.arrayUnion({ id: user.uid, name: displayName, color: '#2563eb' }),
      updatedAt: new Date().toISOString(),
    });
    return ledgerId;
  }
}
