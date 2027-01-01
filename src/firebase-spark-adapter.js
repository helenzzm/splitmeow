/**
 * Firebase Spark Cloud Adapter for Splitmeow
 * Real Google-account-linked friend requests, friend invite links,
 * confirmed friendships, 1-on-1 direct ledgers, and group invites.
 */

const CONFIG_KEY = 'splitmeow_firebase_cfg';
const FB_VERSION = '11.3.1';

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

export function buildPairId(uidA, uidB) {
  return [String(uidA), String(uidB)].sort().join('_');
}

export function resolveAuthDomain() {
  return 'splitmeow.firebaseapp.com';
}

export function getSavedFirebaseConfig() {
  const authDomain = resolveAuthDomain();
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg && cfg.apiKey && cfg.authDomain && cfg.projectId) {
        return { ...cfg, authDomain };
      }
    }
  } catch {}
  return { ...DEFAULT_FIREBASE_CONFIG, authDomain };
}

function buildErrorInfo(err, operationType, path, auth) {
  const user = auth?.currentUser;
  return {
    error: err?.message || String(err),
    operationType,
    path,
    authInfo: user ? { userId: user.uid, email: user.email } : { userId: null, email: null },
  };
}

function cleanDisplayName(user) {
  const raw = user?.displayName || user?.email?.split('@')[0] || '用户';
  return String(raw).trim().slice(0, 80) || '用户';
}

export class FirebaseSparkAdapter {
  constructor(config) {
    this.config = config;
    this.app = null;
    this.auth = null;
    this.db = null;
    this.fbAuth = null;
    this.fbStore = null;
    this.unsubs = [];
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
    await fbAuth.getRedirectResult(this.auth).catch(() => {});
  }

  clearSubscriptions() {
    this.unsubs.forEach((u) => {
      try { u(); } catch {}
    });
    this.unsubs = [];
  }

  onAuthChange(cb) {
    return this.fbAuth.onAuthStateChanged(this.auth, cb);
  }

  async signInWithGoogle({ selectAccount = false } = {}) {
    const provider = new this.fbAuth.GoogleAuthProvider();
    if (selectAccount) {
      provider.setCustomParameters({ prompt: 'select_account' });
    }
    const host = globalThis.location?.hostname || '';
    const isSameOriginAuth = host === this.config.authDomain;
    const isIosStandalone =
      globalThis.navigator?.standalone === true
      || (globalThis.matchMedia?.('(display-mode: standalone)').matches
        && /iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || ''));

    if (isSameOriginAuth && isIosStandalone) {
      await this.fbAuth.signInWithRedirect(this.auth, provider);
      return null;
    }

    try {
      const res = await this.fbAuth.signInWithPopup(this.auth, provider);
      return res.user;
    } catch (err) {
      const code = err?.code || '';
      if (
        isSameOriginAuth
        && (code === 'auth/popup-blocked'
          || code === 'auth/operation-not-supported-in-this-environment'
          || code === 'auth/cancelled-popup-request')
      ) {
        await this.fbAuth.signInWithRedirect(this.auth, provider);
        return null;
      }
      throw err;
    }
  }

  async signOut() {
    this.clearSubscriptions();
    await this.fbAuth.signOut(this.auth);
  }

  /**
   * Registers the signed-in Google user's profile and verified email lookup entry.
   */
  async ensureUserProfile(user) {
    if (!user?.uid || !user?.email) return;
    const nowIso = new Date().toISOString();
    const emailLower = user.email.trim().toLowerCase();
    const displayName = cleanDisplayName(user);

    await Promise.all([
      this.fbStore.setDoc(this.fbStore.doc(this.db, 'users', user.uid), {
        uid: user.uid,
        displayName,
        email: emailLower,
        updatedAt: nowIso,
      }),
      this.fbStore.setDoc(this.fbStore.doc(this.db, 'emailLookup', emailLower), {
        uid: user.uid,
        displayName,
        updatedAt: nowIso,
      }),
    ]);
  }

  /**
   * Subscribe to all real-time streams for the authenticated user:
   * ledgers, confirmed friendships, incoming/outgoing friend requests,
   * pending friend invite links, and incoming group invites.
   */
  subscribeUserData(uid, callbacks) {
    this.clearSubscriptions();
    const {
      onLedgers,
      onFriendships,
      onIncomingRequests,
      onOutgoingRequests,
      onSentFriendInvites,
      onGroupInvites,
      onError,
    } = callbacks;

    const listen = (queryObj, pathLabel, handler) => {
      const unsub = this.fbStore.onSnapshot(
        queryObj,
        (snap) => handler(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => {
          const info = buildErrorInfo(err, 'list', pathLabel, this.auth);
          console.error('FirestoreErrorInfo', JSON.stringify(info));
          onError?.(err, info);
        }
      );
      this.unsubs.push(unsub);
    };

    listen(
      this.fbStore.query(
        this.fbStore.collection(this.db, 'ledgers'),
        this.fbStore.where('memberUids', 'array-contains', uid)
      ),
      'ledgers',
      (rows) => {
        rows.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
        onLedgers?.(rows);
      }
    );

    listen(
      this.fbStore.query(
        this.fbStore.collection(this.db, 'friendships'),
        this.fbStore.where('uids', 'array-contains', uid)
      ),
      'friendships',
      (rows) => onFriendships?.(rows)
    );

    listen(
      this.fbStore.query(
        this.fbStore.collection(this.db, 'friendRequests'),
        this.fbStore.where('toUid', '==', uid)
      ),
      'friendRequests',
      (rows) => onIncomingRequests?.(rows.filter((r) => r.status === 'pending'))
    );

    listen(
      this.fbStore.query(
        this.fbStore.collection(this.db, 'friendRequests'),
        this.fbStore.where('fromUid', '==', uid)
      ),
      'friendRequests',
      (rows) => onOutgoingRequests?.(rows.filter((r) => r.status === 'pending'))
    );

    listen(
      this.fbStore.query(
        this.fbStore.collection(this.db, 'friendInvites'),
        this.fbStore.where('fromUid', '==', uid)
      ),
      'friendInvites',
      (rows) => onSentFriendInvites?.(rows.filter((r) => r.reusable === true || !r.usedBy))
    );

    listen(
      this.fbStore.query(
        this.fbStore.collection(this.db, 'groupInvites'),
        this.fbStore.where('toUid', '==', uid)
      ),
      'groupInvites',
      (rows) => onGroupInvites?.(rows.filter((r) => r.status === 'pending'))
    );
  }

  /**
   * Look up a registered Splitmeow user by exact Google email.
   * Returns { found: true, uid, displayName } or { found: false }.
   */
  async lookupUserByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      throw new Error('请输入有效的 Google 邮箱地址');
    }
    const snap = await this.fbStore.getDoc(this.fbStore.doc(this.db, 'emailLookup', clean));
    if (!snap.exists()) return { found: false, email: clean };
    const data = snap.data();
    return { found: true, uid: data.uid, displayName: data.displayName, email: clean };
  }

  /**
   * Send a real friend request to a registered Splitmeow user.
   */
  async sendFriendRequest(currentUser, target, currency = 'USD') {
    if (target.uid === currentUser.uid) throw new Error('不能添加自己为好友');
    const pairId = buildPairId(currentUser.uid, target.uid);
    const existingFriendship = await this.fbStore.getDoc(this.fbStore.doc(this.db, 'friendships', pairId));
    if (existingFriendship.exists()) throw new Error('你们已经是好友了');

    const nowIso = new Date().toISOString();
    const requestId = `${currentUser.uid}_${target.uid}`;
    const ref = this.fbStore.doc(this.db, 'friendRequests', requestId);
    const existingReq = await this.fbStore.getDoc(ref);

    if (existingReq.exists()) {
      const st = existingReq.data().status;
      if (st === 'pending') throw new Error('已经发送过好友申请，等待对方同意');
      if (st === 'declined') {
        await this.fbStore.updateDoc(ref, { status: 'pending', updatedAt: nowIso });
        return requestId;
      }
    }

    await this.fbStore.setDoc(ref, {
      id: requestId,
      fromUid: currentUser.uid,
      fromName: cleanDisplayName(currentUser),
      fromEmail: currentUser.email.trim().toLowerCase(),
      toUid: target.uid,
      toName: String(target.displayName || '朋友').slice(0, 80),
      currency: currency || 'USD',
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return requestId;
  }

  /**
   * Accept an incoming friend request: marks accepted, creates mutual friendship,
   * and creates the real 2-account 1-on-1 direct ledger immediately.
   */
  async acceptFriendRequest(req, currentUser) {
    const nowIso = new Date().toISOString();
    const pairId = buildPairId(req.fromUid, currentUser.uid);
    const directLedgerId = generateSecureId('dir');
    const myName = cleanDisplayName(currentUser);
    const friendName = String(req.fromName || '好友').slice(0, 80);

    const uids = [req.fromUid, currentUser.uid].sort();
    const memberMap = {
      [req.fromUid]: { id: req.fromUid, name: friendName, color: '#2563eb' },
      [currentUser.uid]: { id: currentUser.uid, name: myName, color: '#0f766e' },
    };
    const members = uids.map((id) => memberMap[id]);

    // 1. Mark request accepted
    await this.fbStore.updateDoc(this.fbStore.doc(this.db, 'friendRequests', req.id), {
      status: 'accepted',
      updatedAt: nowIso,
    });

    // 2. Create confirmed friendship with proof of accepted request
    const friendshipRef = this.fbStore.doc(this.db, 'friendships', pairId);
    const existingFs = await this.fbStore.getDoc(friendshipRef);
    let finalLedgerId = directLedgerId;

    if (existingFs.exists()) {
      finalLedgerId = existingFs.data().directLedgerId;
    } else {
      await this.fbStore.setDoc(friendshipRef, {
        id: pairId,
        uids,
        members,
        directLedgerId,
        createdBy: currentUser.uid,
        createdAt: nowIso,
        proofType: 'request',
        proofId: req.id,
      });

      // 3. Create 1-on-1 direct ledger bound to both real Google UIDs
      await this.fbStore.setDoc(this.fbStore.doc(this.db, 'ledgers', directLedgerId), {
        id: directLedgerId,
        type: 'direct',
        name: `${friendName} & ${myName}`.slice(0, 80),
        icon: 'direct',
        currency: req.currency || 'USD',
        inviteCode: generateInviteCode('DM'),
        friendshipId: pairId,
        createdBy: currentUser.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
        memberUids: uids,
        members,
        joinProofs: {},
        expenses: [],
        settlements: [],
        activity: [
          {
            id: `act_${Date.now()}`,
            summary: `${myName} 与 ${friendName} 已成为好友并开通 1 对 1 账本`,
            timestamp: nowIso.slice(0, 10),
          },
        ],
      });
    }

    return finalLedgerId;
  }

  async declineFriendRequest(reqId) {
    await this.fbStore.updateDoc(this.fbStore.doc(this.db, 'friendRequests', reqId), {
      status: 'declined',
      updatedAt: new Date().toISOString(),
    });
  }

  async cancelFriendRequest(reqId) {
    await this.fbStore.deleteDoc(this.fbStore.doc(this.db, 'friendRequests', reqId));
  }

  /**
   * Create a reusable personal friend invite link revocable anytime by owner.
   */
  async createFriendInviteLink(currentUser, currency = 'USD') {
    const code = generateInviteCode('FR');
    const nowIso = new Date().toISOString();
    await this.fbStore.setDoc(this.fbStore.doc(this.db, 'friendInvites', code), {
      code,
      fromUid: currentUser.uid,
      fromName: cleanDisplayName(currentUser),
      currency: currency || 'USD',
      reusable: true,
      usedBy: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return code;
  }

  async revokeFriendInvite(code) {
    await this.fbStore.deleteDoc(this.fbStore.doc(this.db, 'friendInvites', code));
  }

  /**
   * Claim a friend invite link (reusable or legacy single-use):
   * creates mutual friendship and the real 2-account 1-on-1 direct ledger immediately.
   */
  async claimFriendInvite(code, currentUser) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const invRef = this.fbStore.doc(this.db, 'friendInvites', cleanCode);
    const invSnap = await this.fbStore.getDoc(invRef);
    if (!invSnap.exists()) throw new Error('好友邀请链接无效或已撤销');

    const inv = invSnap.data();
    const isReusable = inv.reusable === true;
    if (inv.fromUid === currentUser.uid) throw new Error('这是你自己发出的好友邀请链接');
    if (!isReusable && inv.usedBy && inv.usedBy !== currentUser.uid) {
      throw new Error('该好友邀请链接已被使用');
    }

    const pairId = buildPairId(inv.fromUid, currentUser.uid);
    const friendshipRef = this.fbStore.doc(this.db, 'friendships', pairId);
    const existingFs = await this.fbStore.getDoc(friendshipRef);
    if (existingFs.exists()) {
      return existingFs.data().directLedgerId;
    }

    const nowIso = new Date().toISOString();
    const directLedgerId = generateSecureId('dir');
    const myName = cleanDisplayName(currentUser);
    const friendName = String(inv.fromName || '好友').slice(0, 80);
    const uids = [inv.fromUid, currentUser.uid].sort();
    const memberMap = {
      [inv.fromUid]: { id: inv.fromUid, name: friendName, color: '#2563eb' },
      [currentUser.uid]: { id: currentUser.uid, name: myName, color: '#0f766e' },
    };
    const members = uids.map((id) => memberMap[id]);

    if (!isReusable && !inv.usedBy) {
      await this.fbStore.updateDoc(invRef, { usedBy: currentUser.uid, updatedAt: nowIso });
    }

    await this.fbStore.setDoc(friendshipRef, {
      id: pairId,
      uids,
      members,
      directLedgerId,
      createdBy: currentUser.uid,
      createdAt: nowIso,
      proofType: 'invite',
      proofId: cleanCode,
    });

    await this.fbStore.setDoc(this.fbStore.doc(this.db, 'ledgers', directLedgerId), {
      id: directLedgerId,
      type: 'direct',
      name: `${friendName} & ${myName}`.slice(0, 80),
      icon: 'direct',
      currency: inv.currency || 'USD',
      inviteCode: generateInviteCode('DM'),
      friendshipId: pairId,
      createdBy: currentUser.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
      memberUids: uids,
      members,
      joinProofs: {},
      expenses: [],
      settlements: [],
      activity: [
        {
          id: `act_${Date.now()}`,
          summary: `${myName} 通过邀请链接与 ${friendName} 成为好友`,
          timestamp: nowIso.slice(0, 10),
        },
      ],
    });

    return directLedgerId;
  }

  /**
   * Save a ledger (create group or update expenses/settlements on any ledger).
   */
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
      icon: String(ledger.icon || (ledger.type === 'direct' ? 'direct' : 'trip')).slice(0, 16),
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
    if (ledger.friendshipId) payload.friendshipId = ledger.friendshipId;

    await this.fbStore.setDoc(this.fbStore.doc(this.db, 'ledgers', ledger.id), payload);

    if (ledger.type === 'group' && createdBy === currentUid) {
      await this.fbStore.setDoc(this.fbStore.doc(this.db, 'invites', inviteCode), {
        ledgerId: ledger.id,
        createdBy: currentUid,
        updatedAt: nowIso,
      });
    }

    Object.assign(ledger, payload);
  }

  /**
   * Directly add a confirmed mutual friend into a group ledger without requiring confirmation.
   * Verified server-side by firestore.rules isAddConfirmedFriendUpdate().
   */
  async addConfirmedFriendToGroup(ledgerId, friend) {
    if (!ledgerId || !friend?.uid || !friend?.friendshipId) {
      throw new Error('缺少好友信息');
    }
    const ledgerRef = this.fbStore.doc(this.db, 'ledgers', ledgerId);
    const friendName = String(friend.name || '好友').trim().slice(0, 80) || '好友';
    const colors = ['#2563eb', '#7c3aed', '#db2777', '#ea580c', '#0891b2', '#16a34a'];
    const colorIdx = [...friend.uid].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % colors.length;
    await this.fbStore.updateDoc(ledgerRef, {
      memberUids: this.fbStore.arrayUnion(friend.uid),
      members: this.fbStore.arrayUnion({ id: friend.uid, name: friendName, color: colors[colorIdx] }),
      [`joinProofs.${friend.uid}`]: friend.friendshipId,
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * Send an in-app group invite to a confirmed real friend.
   */
  async sendGroupInvite(ledger, friendUid, friendshipId, currentUser) {
    const nowIso = new Date().toISOString();
    const inviteId = `${ledger.id}_${friendUid}`;
    await this.fbStore.setDoc(this.fbStore.doc(this.db, 'groupInvites', inviteId), {
      id: inviteId,
      ledgerId: ledger.id,
      ledgerName: String(ledger.name || '').slice(0, 80),
      ledgerIcon: String(ledger.icon || 'trip').slice(0, 16),
      inviteCode: ledger.inviteCode,
      fromUid: currentUser.uid,
      fromName: cleanDisplayName(currentUser),
      toUid: friendUid,
      friendshipId,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  async acceptGroupInvite(groupInvite, currentUser) {
    await this.joinGroupByInviteCode(groupInvite.inviteCode, currentUser);
    await this.fbStore.updateDoc(this.fbStore.doc(this.db, 'groupInvites', groupInvite.id), {
      status: 'accepted',
      updatedAt: new Date().toISOString(),
    });
    return groupInvite.ledgerId;
  }

  async declineGroupInvite(groupInviteId) {
    await this.fbStore.updateDoc(this.fbStore.doc(this.db, 'groupInvites', groupInviteId), {
      status: 'declined',
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * Join a group ledger by invite code using joinProofs verification.
   */
  async joinGroupByInviteCode(inviteCode, user) {
    const code = String(inviteCode || '').trim().toUpperCase();
    if (!code) throw new Error('请输入邀请码');
    const inviteSnap = await this.fbStore.getDoc(this.fbStore.doc(this.db, 'invites', code));
    if (!inviteSnap.exists()) throw new Error('邀请码无效或已过期');

    const { ledgerId } = inviteSnap.data();
    const ledgerRef = this.fbStore.doc(this.db, 'ledgers', ledgerId);
    const displayName = cleanDisplayName(user);

    await this.fbStore.updateDoc(ledgerRef, {
      memberUids: this.fbStore.arrayUnion(user.uid),
      members: this.fbStore.arrayUnion({ id: user.uid, name: displayName, color: '#2563eb' }),
      [`joinProofs.${user.uid}`]: code,
      updatedAt: new Date().toISOString(),
    });
    return ledgerId;
  }

  /**
   * Record an anonymous aggregate visit counter and one-time new-user counter.
   * Never stores any user name, email, or ledger data in analytics collections.
   */
  async recordAnalyticsVisit(user) {
    if (!user?.uid) return;
    const sessionKey = `splitmeow_visit_${user.uid}`;
    if (sessionStorage.getItem(sessionKey)) return;

    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const markerRef = this.fbStore.doc(this.db, 'analyticsUserMarkers', user.uid);
    const summaryRef = this.fbStore.doc(this.db, 'analytics', 'summary');
    const dailyRef = this.fbStore.doc(this.db, 'analyticsDaily', today);

    const markerSnap = await this.fbStore.getDoc(markerRef);
    const isNewUser = !markerSnap.exists();
    const userDelta = isNewUser ? 1 : 0;

    const batch = this.fbStore.writeBatch(this.db);
    if (isNewUser) {
      batch.set(markerRef, {
        counted: true,
        createdAt: nowIso,
      });
    }
    batch.set(
      summaryRef,
      {
        totalUsers: this.fbStore.increment(userDelta),
        totalVisits: this.fbStore.increment(1),
        updatedAt: nowIso,
      },
      { merge: true }
    );
    batch.set(
      dailyRef,
      {
        date: today,
        visits: this.fbStore.increment(1),
        newUsers: this.fbStore.increment(userDelta),
        updatedAt: nowIso,
      },
      { merge: true }
    );
    await batch.commit();

    sessionStorage.setItem(sessionKey, '1');
  }

  /**
   * Admin-only read of aggregate summary & recent daily counts.
   * Strictly enforced server-side by firestore.rules isAdmin().
   */
  async fetchAdminStats(limitDays = 14) {
    const summarySnap = await this.fbStore.getDoc(this.fbStore.doc(this.db, 'analytics', 'summary'));
    const summary = summarySnap.exists()
      ? summarySnap.data()
      : { totalUsers: 0, totalVisits: 0, updatedAt: null };

    const dailyQuery = this.fbStore.query(
      this.fbStore.collection(this.db, 'analyticsDaily'),
      this.fbStore.orderBy('date', 'desc'),
      this.fbStore.limit(limitDays)
    );
    const dailySnap = await this.fbStore.getDocs(dailyQuery);
    const daily = dailySnap.docs.map((d) => d.data()).reverse();

    return { summary, daily };
  }
}
