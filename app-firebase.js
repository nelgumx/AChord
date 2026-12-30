import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp,
  writeBatch,
  increment
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const ADMIN_EMAIL = 'hertznel@gmail.com';
const ID_RE = /^[a-zA-Z0-9_\-]+$/;

const LIMITS = {
  TITLE: 160,
  ARTIST: 160,
  TEXT: 50000,
  DISPLAY_NAME: 100,
  EMAIL: 254,
  PLAYLIST_NAME: 100,
  PLAYLIST_NOTE: 300,
  PLAYLIST_SONGS: 100,
  REQ_NOTE: 300,
  COMMENT_NAME: 80,
  COMMENT_TEXT: 500,
  QUIZ_NAME: 80
};

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

let app = null;
let auth = null;
let db = null;
const googleProvider = new GoogleAuthProvider();

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo: (auth?.currentUser?.providerData || []).map((provider) => ({
        providerId: provider.providerId,
        email: provider.email
      }))
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function makeId(prefix = 'id') {
  const rand = (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).slice(2, 12);
  const safe = `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  return safe.slice(0, 128);
}

function safeId(raw, fallbackPrefix = 'song') {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_\-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 128);
  return ID_RE.test(cleaned) ? cleaned : makeId(fallbackPrefix);
}

function clampStr(val, max) {
  return String(val ?? '').slice(0, max);
}

function normalizeTitle(val, fallback = 'Untitled song') {
  const t = clampStr(String(val ?? '').trim(), LIMITS.TITLE);
  return t.length >= 1 ? t : fallback;
}

const state = {
  ready: false,
  user: null,
  isAdmin: false,
  isVerified: false,
  cloudSongs: [],
  usingStarterPreview: false,
  favoriteIds: new Set(),
  songStats: {},
  playlists: [],
  songRequests: [],
  lastProfileSig: ''
};

let listeners = [];
function emit() {
  for (const fn of listeners) {
    try { fn(getPublicState()); } catch (e) { console.error(e); }
  }
}

export function getPublicState() {
  return {
    ready: state.ready,
    user: state.user,
    isAdmin: state.isAdmin,
    isVerified: state.isVerified,
    cloudSongs: state.cloudSongs,
    usingStarterPreview: state.usingStarterPreview,
    favoriteIds: state.favoriteIds,
    songStats: state.songStats,
    playlists: state.playlists,
    songRequests: state.songRequests
  };
}

function friendlyAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/popup-blocked') return 'Sign-in popup was blocked. Please allow popups and try again.';
  if (code === 'auth/operation-not-allowed') return 'Email/password sign-in is not enabled yet in Firebase Console. Use Google sign-in, or enable Email/Password under Authentication → Sign-in method.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'Incorrect email or password.';
  if (code === 'auth/email-already-in-use') return 'An account with this email already exists. Try signing in instead.';
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment and try again.';
  if (code === 'auth/network-request-failed') return 'Network error. Please check your connection.';
  if (code === 'auth/unauthorized-domain') return `Sign-in is not authorized for ${window.location.hostname} yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
  return err?.message || 'Authentication failed. Please try again.';
}

const READ_TIMEOUT_MS = 10000;

function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isOfflineError(error) {
  const code = String(error?.code || '').toLowerCase();
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded' ||
    code === 'offline-timeout' ||
    msg.includes('client is offline') ||
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('timed out')
  );
}

function withTimeout(promise, ms) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Firestore request timed out');
      err.code = 'offline-timeout';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

async function getDocSmart(ref) {
  if (isOffline()) {
    return await getDocFromCache(ref);
  }
  try {
    return await withTimeout(getDoc(ref), READ_TIMEOUT_MS);
  } catch (error) {
    if (isOfflineError(error)) {
      return await getDocFromCache(ref);
    }
    throw error;
  }
}

async function getDocsSmart(q) {
  if (isOffline()) {
    return await getDocsFromCache(q);
  }
  try {
    return await withTimeout(getDocs(q), READ_TIMEOUT_MS);
  } catch (error) {
    if (isOfflineError(error)) {
      return await getDocsFromCache(q);
    }
    throw error;
  }
}

function createDb(firebaseApp, databaseId) {
  try {
    return initializeFirestore(
      firebaseApp,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
      },
      databaseId
    );
  } catch (error) {
    console.warn('Persistent Firestore cache unavailable, falling back to default:', error?.message || error);
    return getFirestore(firebaseApp, databaseId);
  }
}

const syncMeta = {
  songsFromServer: false,
  songsGen: 0,
  statsFromServer: false,
  statsGen: 0,
  userUid: '',
  userFromServer: false,
  userGen: 0
};

async function testConnection() {
  if (isOffline()) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

async function fetchAllBatches(path, orderField, batchSize, mode) {
  const docs = [];
  let lastDoc = null;
  while (true) {
    const q = lastDoc
      ? query(collection(db, path), orderBy(orderField, 'desc'), startAfter(lastDoc), limit(batchSize))
      : query(collection(db, path), orderBy(orderField, 'desc'), limit(batchSize));
    let snap;
    if (mode === 'cache') {
      snap = await getDocsFromCache(q);
    } else if (mode === 'server') {
      snap = await withTimeout(getDocsFromServer(q), READ_TIMEOUT_MS);
    } else {
      snap = await withTimeout(getDocs(q), READ_TIMEOUT_MS);
    }
    docs.push(...snap.docs);
    if (snap.docs.length < batchSize) break;
    lastDoc = snap.docs[snap.docs.length - 1];
  }
  return docs;
}

function mapSongDocs(docs) {
  return docs.map((d) => ({ id: d.id, ...d.data(), isStarter: false }));
}

function mapStatDocs(docs) {
  const next = {};
  for (const d of docs) {
    const n = Math.max(0, Math.floor(Number(d.data()?.favCount) || 0));
    if (n > 0) next[d.id] = n;
  }
  return next;
}

async function loadSongsFromCache() {
  if (syncMeta.songsFromServer) return false;
  const myGen = syncMeta.songsGen;
  try {
    const docs = await fetchAllBatches('songs', 'updatedAt', 200, 'cache');
    if (syncMeta.songsFromServer || myGen !== syncMeta.songsGen) return false;
    if (docs.length === 0) return false;
    state.cloudSongs = mapSongDocs(docs);
    state.usingStarterPreview = false;
    return true;
  } catch (error) {
    if (!isOfflineError(error)) {
      console.warn('Could not read cached songs:', error?.message || error);
    }
    return false;
  }
}

async function loadStatsFromCache() {
  if (syncMeta.statsFromServer) return false;
  const myGen = syncMeta.statsGen;
  try {
    const docs = await fetchAllBatches('songStats', 'favCount', 200, 'cache');
    if (syncMeta.statsFromServer || myGen !== syncMeta.statsGen) return false;
    if (docs.length === 0) return false;
    state.songStats = mapStatDocs(docs);
    return true;
  } catch (error) {
    if (!isOfflineError(error)) {
      console.warn('Could not read cached song stats:', error?.message || error);
    }
    return false;
  }
}

async function refreshSongsFromServer() {
  if (isOffline()) return false;
  const myGen = ++syncMeta.songsGen;
  try {
    const docs = await fetchAllBatches('songs', 'updatedAt', 200, 'server');
    if (myGen !== syncMeta.songsGen) return false;
    const allSongs = mapSongDocs(docs);
    syncMeta.songsFromServer = true;
    state.cloudSongs = allSongs;
    state.usingStarterPreview = allSongs.length === 0;
    return true;
  } catch (error) {
    console.warn('Background songs refresh skipped:', error?.message || error);
    return false;
  }
}

async function refreshStatsFromServer() {
  if (isOffline()) return false;
  const myGen = ++syncMeta.statsGen;
  try {
    const docs = await fetchAllBatches('songStats', 'favCount', 200, 'server');
    if (myGen !== syncMeta.statsGen) return false;
    syncMeta.statsFromServer = true;
    state.songStats = mapStatDocs(docs);
    return true;
  } catch (error) {
    console.warn('Background song stats refresh skipped:', error?.message || error);
    return false;
  }
}

async function refreshPublicFromServer() {
  if (isOffline()) return;
  const [songsRes, statsRes] = await Promise.allSettled([
    refreshSongsFromServer(),
    refreshStatsFromServer()
  ]);
  const updated =
    (songsRes.status === 'fulfilled' && songsRes.value) ||
    (statsRes.status === 'fulfilled' && statsRes.value);
  if (updated) {
    state.ready = true;
    emit();
  }
}

async function loadCloudSongs() {
  const path = 'songs';
  const BATCH_SIZE = 200;
  const myGen = ++syncMeta.songsGen;
  try {
    let docs;
    let fromServer = false;
    if (isOffline()) {
      if (syncMeta.songsFromServer) return;
      docs = await fetchAllBatches(path, 'updatedAt', BATCH_SIZE, 'cache');
    } else {
      try {
        docs = await fetchAllBatches(path, 'updatedAt', BATCH_SIZE, 'server');
        fromServer = true;
      } catch (err) {
        if (!isOfflineError(err)) throw err;
        if (syncMeta.songsFromServer) return;
        docs = await fetchAllBatches(path, 'updatedAt', BATCH_SIZE, 'cache');
      }
    }
    if (myGen !== syncMeta.songsGen) return;
    if (!fromServer && syncMeta.songsFromServer) return;
    const allSongs = mapSongDocs(docs);
    if (fromServer) syncMeta.songsFromServer = true;
    state.cloudSongs = allSongs;
    state.usingStarterPreview = allSongs.length === 0;
  } catch (error) {
    if (isOfflineError(error)) {
      console.warn('Could not load songs offline from cache:', error?.message || error);
      return;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function loadSongStats() {
  const path = 'songStats';
  const BATCH_SIZE = 200;
  const myGen = ++syncMeta.statsGen;
  try {
    let docs;
    let fromServer = false;
    if (isOffline()) {
      if (syncMeta.statsFromServer) return;
      docs = await fetchAllBatches(path, 'favCount', BATCH_SIZE, 'cache');
    } else {
      try {
        docs = await fetchAllBatches(path, 'favCount', BATCH_SIZE, 'server');
        fromServer = true;
      } catch (err) {
        if (!isOfflineError(err)) throw err;
        if (syncMeta.statsFromServer) return;
        docs = await fetchAllBatches(path, 'favCount', BATCH_SIZE, 'cache');
      }
    }
    if (myGen !== syncMeta.statsGen) return;
    if (!fromServer && syncMeta.statsFromServer) return;
    if (fromServer) syncMeta.statsFromServer = true;
    state.songStats = mapStatDocs(docs);
  } catch (error) {
    console.warn('Could not load song favorite counts:', error?.message || error);
  }
}

async function checkAdminRole(user, cacheOnly = false) {
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').toLowerCase() === ADMIN_EMAIL) return true;
  try {
    const ref = doc(db, 'admins', user.uid);
    const snap = cacheOnly ? await getDocFromCache(ref) : await getDocSmart(ref);
    return snap.exists();
  } catch (error) {
    if (!cacheOnly) {
      console.warn('Admin check skipped:', error?.message || error);
    }
    return false;
  }
}

async function ensureUserProfile(user) {
  if (!user || !user.emailVerified || isOffline()) return;
  const email = clampStr(user.email || '', LIMITS.EMAIL);
  const displayName = clampStr(user.displayName || (email ? email.split('@')[0] : 'Player'), LIMITS.DISPLAY_NAME);
  const sig = `${user.uid}|${email}|${displayName}`;
  if (state.lastProfileSig === sig) return;

  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDocSmart(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      const existing = snap.data();
      if (existing.email !== email || existing.displayName !== displayName) {
        await updateDoc(ref, {
          email,
          displayName,
          updatedAt: serverTimestamp()
        });
      }
    }
    state.lastProfileSig = sig;
  } catch (error) {
    if (isOfflineError(error)) {
      console.warn('User profile sync skipped while offline:', error?.message || error);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapPlaylistDocs(docs) {
  return docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      name: String(data.name || ''),
      note: String(data.note || ''),
      songIds: Array.isArray(data.songIds) ? data.songIds.slice(0, LIMITS.PLAYLIST_SONGS) : [],
      ownerId: data.ownerId
    };
  });
}

async function loadUserDataFromCache(user, myGen) {
  if (!user || !user.emailVerified) return false;
  const uid = user.uid;
  if (syncMeta.userFromServer || syncMeta.userUid !== uid || myGen !== syncMeta.userGen) return false;
  const favPath = `users/${uid}/favorites`;
  const plPath = `users/${uid}/playlists`;
  try {
    const [favSnap, plSnap] = await Promise.all([
      getDocsFromCache(query(collection(db, favPath), where('ownerId', '==', uid), limit(200))),
      getDocsFromCache(query(collection(db, plPath), where('ownerId', '==', uid), limit(100)))
    ]);
    if (auth.currentUser?.uid !== uid || syncMeta.userUid !== uid || syncMeta.userFromServer || myGen !== syncMeta.userGen) {
      return false;
    }
    if (favSnap.docs.length === 0 && plSnap.docs.length === 0) return false;
    state.favoriteIds = new Set(favSnap.docs.map((d) => d.id));
    state.playlists = mapPlaylistDocs(plSnap.docs);
    return true;
  } catch (error) {
    if (!isOfflineError(error)) {
      console.warn('Could not read cached user data:', error?.message || error);
    }
    return false;
  }
}

async function refreshUserDataFromServer(user, myGen) {
  if (!user || !user.emailVerified || isOffline()) return false;
  const uid = user.uid;
  const favPath = `users/${uid}/favorites`;
  const plPath = `users/${uid}/playlists`;
  try {
    const [favSnap, plSnap] = await Promise.all([
      withTimeout(getDocsFromServer(query(collection(db, favPath), where('ownerId', '==', uid), limit(200))), READ_TIMEOUT_MS),
      withTimeout(getDocsFromServer(query(collection(db, plPath), where('ownerId', '==', uid), limit(100))), READ_TIMEOUT_MS)
    ]);
    if (auth.currentUser?.uid !== uid || syncMeta.userUid !== uid || myGen !== syncMeta.userGen) {
      return false;
    }
    syncMeta.userFromServer = true;
    state.favoriteIds = new Set(favSnap.docs.map((d) => d.id));
    state.playlists = mapPlaylistDocs(plSnap.docs);
    return true;
  } catch (error) {
    console.warn('Background user data refresh skipped:', error?.message || error);
    return false;
  }
}

async function loadUserData(user) {
  if (!user || !user.emailVerified) {
    state.favoriteIds = new Set();
    state.playlists = [];
    return;
  }
  const uid = user.uid;
  const myGen = ++syncMeta.userGen;
  const favPath = `users/${uid}/favorites`;
  const plPath = `users/${uid}/playlists`;
  const favQ = query(collection(db, favPath), where('ownerId', '==', uid), limit(200));
  const plQ = query(collection(db, plPath), where('ownerId', '==', uid), limit(100));
  try {
    let favSnap;
    let plSnap;
    let fromServer = false;
    if (isOffline()) {
      if (syncMeta.userFromServer) return;
      [favSnap, plSnap] = await Promise.all([getDocsFromCache(favQ), getDocsFromCache(plQ)]);
    } else {
      try {
        [favSnap, plSnap] = await Promise.all([
          withTimeout(getDocsFromServer(favQ), READ_TIMEOUT_MS),
          withTimeout(getDocsFromServer(plQ), READ_TIMEOUT_MS)
        ]);
        fromServer = true;
      } catch (err) {
        if (!isOfflineError(err)) throw err;
        if (syncMeta.userFromServer) return;
        [favSnap, plSnap] = await Promise.all([getDocsFromCache(favQ), getDocsFromCache(plQ)]);
      }
    }
    if (auth.currentUser?.uid !== uid || syncMeta.userUid !== uid || myGen !== syncMeta.userGen) return;
    if (!fromServer && syncMeta.userFromServer) return;
    if (fromServer) syncMeta.userFromServer = true;
    state.favoriteIds = new Set(favSnap.docs.map((d) => d.id));
    state.playlists = mapPlaylistDocs(plSnap.docs);
  } catch (error) {
    if (isOfflineError(error)) {
      console.warn('Could not load user data offline from cache:', error?.message || error);
      return;
    }
    handleFirestoreError(error, OperationType.LIST, `${favPath} | ${plPath}`);
  }
}

async function loadSongRequests() {
  if (!state.isAdmin) {
    state.songRequests = [];
    return;
  }
  const path = 'songRequests';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocsSmart(q);
    state.songRequests = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ''),
        artist: String(data.artist || ''),
        note: String(data.note || ''),
        requestedBy: String(data.requestedBy || ''),
        requesterName: String(data.requesterName || ''),
        requesterEmail: String(data.requesterEmail || ''),
        status: ['pending', 'added', 'declined'].includes(data.status) ? data.status : 'pending',
        createdAt: data.createdAt || null
      };
    });
  } catch (error) {
    console.warn('Could not load song requests:', error?.message || error);
    state.songRequests = [];
  }
}

async function handleAuthChange(user) {
  const nextUid = user ? user.uid : '';
  if (nextUid !== syncMeta.userUid) {
    syncMeta.userUid = nextUid;
    syncMeta.userFromServer = false;
    syncMeta.userGen++;
  }

  state.user = user || null;
  state.isVerified = Boolean(user && user.emailVerified);
  state.isAdmin = false;
  state.favoriteIds = new Set();
  state.playlists = [];
  state.songRequests = [];

  if (user && user.emailVerified) {
    const myGen = ++syncMeta.userGen;
    const hadCachedUserData = !syncMeta.userFromServer
      ? await loadUserDataFromCache(user, myGen)
      : false;

    if (hadCachedUserData) {
      state.isAdmin = await checkAdminRole(user, true);
      state.ready = true;
      emit();

      if (!isOffline()) {
        Promise.allSettled([
          refreshUserDataFromServer(user, myGen),
          checkAdminRole(user, false)
        ]).then(async ([userRes, adminRes]) => {
          if (auth.currentUser?.uid !== user.uid || syncMeta.userUid !== user.uid || myGen !== syncMeta.userGen) {
            return;
          }
          let changed = userRes.status === 'fulfilled' && userRes.value;
          if (adminRes.status === 'fulfilled' && adminRes.value !== state.isAdmin) {
            state.isAdmin = adminRes.value;
            changed = true;
          }
          if (state.isAdmin) {
            await loadSongRequests();
            changed = true;
          }
          if (changed) emit();
        });
        ensureUserProfile(user).catch((err) => {
          console.warn('User profile sync error:', err?.message || err);
        });
      }
      return;
    }

    state.isAdmin = await checkAdminRole(user);
    await loadUserData(user);
    if (state.isAdmin) {
      await loadSongRequests();
    }
  }
  state.ready = true;
  emit();

  if (user && user.emailVerified && !isOffline()) {
    ensureUserProfile(user).catch((err) => {
      console.warn('User profile sync error:', err?.message || err);
    });
  }
}

async function init() {
  const cfgUrl = new URL('./firebase-applet-config.json', import.meta.url);
  const res = await fetch(cfgUrl, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load Firebase config (${res.status}) from ${cfgUrl.pathname}`);
  const cfg = await res.json();
  app = initializeApp(cfg);
  auth = getAuth(app);
  // CRITICAL: always pass firestoreDatabaseId
  db = createDb(app, cfg.firestoreDatabaseId);
  testConnection();

  const [cachedSongs, cachedStats] = await Promise.all([
    loadSongsFromCache(),
    loadStatsFromCache()
  ]);

  if (cachedSongs) {
    state.ready = true;
    emit();
    onAuthStateChanged(auth, async (user) => {
      try {
        await handleAuthChange(user);
      } catch (err) {
        console.error('Auth sync error:', err);
        state.ready = true;
        emit();
      }
    });
    if (!isOffline()) {
      refreshPublicFromServer().catch((err) => {
        console.warn('Background public refresh error:', err?.message || err);
      });
    }
    return;
  }

  try {
    await Promise.all([loadCloudSongs(), loadSongStats()]);
  } catch (err) {
    console.warn('Could not load cloud songs yet:', err);
  }

  onAuthStateChanged(auth, async (user) => {
    try {
      await handleAuthChange(user);
    } catch (err) {
      console.error('Auth sync error:', err);
      state.ready = true;
      emit();
    }
  });
}

// ---------------------------------------------------------
// Public API attached to window.aeCloud
// ---------------------------------------------------------
const aeCloud = {
  LIMITS,
  subscribe(fn) {
    listeners.push(fn);
    if (state.ready) fn(getPublicState());
    return () => { listeners = listeners.filter((x) => x !== fn); };
  },
  getState: getPublicState,

  async refreshSongs() {
    await loadCloudSongs();
    emit();
  },

  async signInGoogle() {
    if (!auth) return { ok: false, error: 'Sign-in service is still loading or unavailable. Refresh the page and try again.' };
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return { ok: true, user: cred.user };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  },

  async signInEmail(email, password) {
    if (!auth) return { ok: false, error: 'Sign-in service is still loading or unavailable. Refresh the page and try again.' };
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      return { ok: true, user: cred.user };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  },

  async signUpEmail(email, password, displayName) {
    if (!auth) return { ok: false, error: 'Sign-in service is still loading or unavailable. Refresh the page and try again.' };
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = clampStr((displayName || '').trim(), LIMITS.DISPLAY_NAME);
      if (cleanName) {
        try { await updateProfile(cred.user, { displayName: cleanName }); } catch (_) {}
      }
      try { await sendEmailVerification(cred.user); } catch (_) {}
      return { ok: true, user: cred.user, needsVerification: !cred.user.emailVerified };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  },

  async resetPassword(email) {
    if (!auth) return { ok: false, error: 'Sign-in service is still loading or unavailable. Refresh the page and try again.' };
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  },

  async resendVerification() {
    if (!auth?.currentUser) return { ok: false, error: 'Not signed in.' };
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  },

  async reloadUser() {
    if (!auth?.currentUser) return { ok: false };
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      await handleAuthChange(auth.currentUser);
      return { ok: true, verified: auth.currentUser.emailVerified };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  },

  async logout() {
    state.lastProfileSig = '';
    if (auth) await signOut(auth);
  },

  async getIdToken() {
    if (!auth?.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  },

  // --- Admin Song CRUD ---
  async createSong({ title, artist, text, id }) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can add songs.');
    const songId = id ? safeId(id, 'song') : makeId('song');
    const payload = {
      title: normalizeTitle(title, 'Untitled song'),
      artist: clampStr(String(artist || '').trim(), LIMITS.ARTIST),
      text: clampStr(String(text || ''), LIMITS.TEXT),
      createdBy: state.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const path = `songs/${songId}`;
    try {
      await setDoc(doc(db, 'songs', songId), payload);
      await loadCloudSongs();
      emit();
      return songId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateSong(songId, { title, artist, text }) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can modify songs.');
    const sid = safeId(songId, 'song');
    const path = `songs/${sid}`;
    try {
      await updateDoc(doc(db, 'songs', sid), {
        title: normalizeTitle(title, 'Untitled song'),
        artist: clampStr(String(artist || '').trim(), LIMITS.ARTIST),
        text: clampStr(String(text || ''), LIMITS.TEXT),
        updatedAt: serverTimestamp()
      });
      const idx = state.cloudSongs.findIndex((s) => s.id === sid);
      if (idx >= 0) {
        syncMeta.songsGen++;
        state.cloudSongs[idx] = {
          ...state.cloudSongs[idx],
          title: normalizeTitle(title, 'Untitled song'),
          artist: clampStr(String(artist || '').trim(), LIMITS.ARTIST),
          text: clampStr(String(text || ''), LIMITS.TEXT)
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteSong(songId) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can delete songs.');
    const sid = safeId(songId, 'song');
    const path = `songs/${sid}`;
    try {
      await deleteDoc(doc(db, 'songs', sid));
      syncMeta.songsGen++;
      state.cloudSongs = state.cloudSongs.filter((s) => s.id !== sid);
      state.usingStarterPreview = state.cloudSongs.length === 0;
      emit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async seedStarterSongs(starterList) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can publish starter songs.');
    const items = (starterList || []).slice(0, 10);
    if (!items.length) return 0;
    const batch = writeBatch(db);
    for (const s of items) {
      const sid = safeId(`starter-${s.title}`, 'starter');
      batch.set(doc(db, 'songs', sid), {
        title: normalizeTitle(s.title, 'Untitled song'),
        artist: clampStr(String(s.artist || '').trim(), LIMITS.ARTIST),
        text: clampStr(String(s.text || ''), LIMITS.TEXT),
        createdBy: state.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    try {
      await batch.commit();
      await loadCloudSongs();
      emit();
      return items.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'songs (starter batch)');
    }
  },

  async importHymnsBatch(hymnList, onProgress) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can import hymns.');
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const existingTitles = new Set(state.cloudSongs.map((s) => norm(s.title)));
    const existingIds = new Set(state.cloudSongs.map((s) => s.id));
    const toAdd = [];
    let skipped = 0;

    for (const h of Array.isArray(hymnList) ? hymnList : []) {
      const title = normalizeTitle(h?.title, '');
      const key = norm(title);
      if (!title || !key || existingTitles.has(key)) {
        skipped++;
        continue;
      }
      let sid = safeId(`hymn-${title}`, 'hymn');
      if (existingIds.has(sid)) {
        skipped++;
        continue;
      }
      existingTitles.add(key);
      existingIds.add(sid);
      toAdd.push({
        id: sid,
        title,
        artist: clampStr(String(h?.artist || '').trim(), LIMITS.ARTIST),
        text: clampStr(String(h?.text || ''), LIMITS.TEXT)
      });
    }

    if (!toAdd.length) return { added: 0, skipped };

    const CHUNK = 20;
    let done = 0;
    for (let i = 0; i < toAdd.length; i += CHUNK) {
      const slice = toAdd.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      for (const s of slice) {
        batch.set(doc(db, 'songs', s.id), {
          title: s.title,
          artist: s.artist,
          text: s.text,
          createdBy: state.user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      try {
        await batch.commit();
        done += slice.length;
        if (typeof onProgress === 'function') onProgress(done, toAdd.length);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'songs (hymns import)');
      }
    }

    await loadCloudSongs();
    emit();
    return { added: done, skipped };
  },

  async updateHymnChordsBatch(updates, onProgress) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can update hymns.');
    const list = (Array.isArray(updates) ? updates : []).filter((u) => u && u.id && typeof u.text === 'string');
    if (!list.length) return { updated: 0 };

    const CHUNK = 20;
    let done = 0;
    for (let i = 0; i < list.length; i += CHUNK) {
      const slice = list.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      for (const u of slice) {
        const sid = safeId(u.id, 'hymn');
        batch.update(doc(db, 'songs', sid), {
          text: clampStr(u.text, LIMITS.TEXT),
          updatedAt: serverTimestamp()
        });
      }
      try {
        await batch.commit();
        done += slice.length;
        if (typeof onProgress === 'function') onProgress(done, list.length);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'songs (hymns chord update)');
      }
    }

    await loadCloudSongs();
    emit();
    return { updated: done };
  },

  // --- User Favorites (atomic with public /songStats/{songId} counter) ---
  async setFavorite(songId, on) {
    if (!state.user || !state.isVerified) throw new Error('Sign in with a verified email to save favorites.');
    const sid = safeId(songId, 'song');
    const uid = state.user.uid;
    const path = `users/${uid}/favorites/${sid}`;
    try {
      const favRef = doc(db, 'users', uid, 'favorites', sid);
      const statRef = doc(db, 'songStats', sid);
      const [favSnap, statSnap] = await Promise.all([getDoc(favRef), getDoc(statRef)]);
      const batch = writeBatch(db);
      let delta = 0;

      if (on) {
        if (favSnap.exists()) {
          state.favoriteIds.add(sid);
          emit();
          return;
        }
        batch.set(favRef, {
          songId: sid,
          ownerId: uid,
          createdAt: serverTimestamp()
        });
        if (statSnap.exists()) {
          batch.update(statRef, { favCount: increment(1), updatedAt: serverTimestamp() });
        } else {
          batch.set(statRef, { songId: sid, favCount: 1, updatedAt: serverTimestamp() });
        }
        delta = 1;
      } else {
        if (!favSnap.exists()) {
          state.favoriteIds.delete(sid);
          emit();
          return;
        }
        batch.delete(favRef);
        if (statSnap.exists() && Number(statSnap.data()?.favCount || 0) > 0) {
          batch.update(statRef, { favCount: increment(-1), updatedAt: serverTimestamp() });
          delta = -1;
        }
      }

      await batch.commit();
      syncMeta.userGen++;
      syncMeta.statsGen++;
      if (on) state.favoriteIds.add(sid);
      else state.favoriteIds.delete(sid);
      const nextCount = Math.max(0, (Number(state.songStats[sid]) || 0) + delta);
      if (nextCount > 0) state.songStats[sid] = nextCount;
      else delete state.songStats[sid];
      emit();
    } catch (error) {
      handleFirestoreError(error, on ? OperationType.CREATE : OperationType.DELETE, path);
    }
  },

  // --- User Playlists ---
  async createPlaylist(name, note = '') {
    if (!state.user || !state.isVerified) throw new Error('Sign in with a verified email to create playlists.');
    const uid = state.user.uid;
    const plId = makeId('pl');
    const cleanName = clampStr(String(name || '').trim(), LIMITS.PLAYLIST_NAME);
    if (!cleanName) throw new Error('Please enter a playlist name.');
    const cleanNote = clampStr(String(note || '').trim(), LIMITS.PLAYLIST_NOTE);
    const path = `users/${uid}/playlists/${plId}`;
    try {
      await setDoc(doc(db, 'users', uid, 'playlists', plId), {
        name: cleanName,
        note: cleanNote,
        songIds: [],
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      syncMeta.userGen++;
      state.playlists.push({ id: plId, name: cleanName, note: cleanNote, songIds: [], ownerId: uid });
      emit();
      return plId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async setPlaylistSong(playlistId, songId, on) {
    if (!state.user || !state.isVerified) throw new Error('Sign in with a verified email to edit playlists.');
    const uid = state.user.uid;
    const pl = state.playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    const sid = safeId(songId, 'song');
    const next = pl.songIds.filter((x) => x !== sid);
    if (on) {
      if (next.length >= LIMITS.PLAYLIST_SONGS) {
        throw new Error(`Playlists can hold up to ${LIMITS.PLAYLIST_SONGS} songs.`);
      }
      next.push(sid);
    }
    const path = `users/${uid}/playlists/${playlistId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'playlists', playlistId), {
        songIds: next,
        updatedAt: serverTimestamp()
      });
      syncMeta.userGen++;
      pl.songIds = next;
      emit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async reorderPlaylist(playlistId, songIds) {
    if (!state.user || !state.isVerified) throw new Error('Sign in with a verified email to edit playlists.');
    const uid = state.user.uid;
    const pl = state.playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    const seen = new Set();
    const next = [];
    for (const rawId of Array.isArray(songIds) ? songIds : []) {
      const sid = safeId(rawId, 'song');
      if (!seen.has(sid) && next.length < LIMITS.PLAYLIST_SONGS) {
        seen.add(sid);
        next.push(sid);
      }
    }
    const path = `users/${uid}/playlists/${playlistId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'playlists', playlistId), {
        songIds: next,
        updatedAt: serverTimestamp()
      });
      syncMeta.userGen++;
      pl.songIds = next;
      emit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deletePlaylist(playlistId) {
    if (!state.user || !state.isVerified) throw new Error('Sign in with a verified email to delete playlists.');
    const uid = state.user.uid;
    const path = `users/${uid}/playlists/${playlistId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'playlists', playlistId));
      syncMeta.userGen++;
      state.playlists = state.playlists.filter((p) => p.id !== playlistId);
      emit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // --- Song Requests ---
  async submitSongRequest({ title, artist = '', note = '' }) {
    if (!state.user || !state.isVerified) {
      throw new Error('Sign in with a verified email to send a song request.');
    }
    const cleanTitle = clampStr(String(title || '').trim(), LIMITS.TITLE);
    if (!cleanTitle) throw new Error('Please enter a song name.');
    const cleanArtist = clampStr(String(artist || '').trim(), LIMITS.ARTIST);
    const cleanNote = clampStr(String(note || '').trim(), LIMITS.REQ_NOTE);
    const reqId = makeId('req');
    const path = `songRequests/${reqId}`;
    const requesterEmail = clampStr(String(state.user.email || ''), LIMITS.EMAIL);
    const requesterName = clampStr(
      String(state.user.displayName || (requesterEmail ? requesterEmail.split('@')[0] : 'Player')).trim(),
      LIMITS.DISPLAY_NAME
    );

    try {
      await setDoc(doc(db, 'songRequests', reqId), {
        title: cleanTitle,
        artist: cleanArtist,
        note: cleanNote,
        requestedBy: state.user.uid,
        requesterName,
        requesterEmail,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      if (state.isAdmin) {
        await loadSongRequests();
        emit();
      }
      return { id: reqId, title: cleanTitle, artist: cleanArtist, note: cleanNote };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async notifySongRequestEmail({ title, artist = '', note = '' }) {
    if (!auth?.currentUser) return { ok: false, emailed: false, mailConfigured: false };
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/request-song', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({ title, artist, note })
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return { ok: false, emailed: false, mailConfigured: false, staticHost: true };
      }
      const data = await res.json();
      return { status: res.status, ...data };
    } catch {
      return { ok: false, emailed: false, mailConfigured: false, networkError: true };
    }
  },

  async refreshSongRequests() {
    if (!state.isAdmin) return [];
    await loadSongRequests();
    emit();
    return state.songRequests;
  },

  async updateSongRequestStatus(reqId, status) {
    if (!state.isAdmin || !state.user) throw new Error('Only admins can update song requests.');
    if (!['pending', 'added', 'declined'].includes(status)) throw new Error('Invalid status.');
    const rid = safeId(reqId, 'req');
    const path = `songRequests/${rid}`;
    try {
      await updateDoc(doc(db, 'songRequests', rid), {
        status,
        updatedAt: serverTimestamp()
      });
      const item = state.songRequests.find((r) => r.id === rid);
      if (item) item.status = status;
      emit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteSongRequest(reqId) {
    if (!state.user || !state.isVerified) throw new Error('Sign in with a verified email to delete requests.');
    const rid = safeId(reqId, 'req');
    const path = `songRequests/${rid}`;
    try {
      await deleteDoc(doc(db, 'songRequests', rid));
      state.songRequests = state.songRequests.filter((r) => r.id !== rid);
      emit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // --- Song Comments & Ratings (1 doc per verified user, no email PII) ---
  async loadSongComments(songId) {
    const sid = safeId(songId, 'song');
    const path = `songs/${sid}/comments`;
    try {
      const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        const rawRating = Number(data.rating);
        const rating = Number.isInteger(rawRating) && rawRating >= 0 && rawRating <= 5 ? rawRating : 0;
        return {
          id: d.id,
          songId: String(data.songId || sid),
          authorId: String(data.authorId || d.id),
          authorName: String(data.authorName || 'Player'),
          rating,
          text: String(data.text || ''),
          updatedAt: data.updatedAt || data.createdAt || null
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveSongComment(songId, { rating = 0, text = '' }) {
    if (!state.user || !state.isVerified) {
      throw new Error('Sign in with a verified email to rate or comment.');
    }
    const sid = safeId(songId, 'song');
    const uid = state.user.uid;
    const cleanRating = Number.isInteger(Number(rating)) ? Math.max(0, Math.min(5, Number(rating))) : 0;
    const cleanText = clampStr(String(text || '').trim(), LIMITS.COMMENT_TEXT);
    if (cleanRating < 1 && !cleanText) {
      throw new Error('Please choose a star rating or write a comment.');
    }
    const rawEmail = String(state.user.email || '');
    const fallbackName = rawEmail.includes('@') ? rawEmail.split('@')[0] : 'Player';
    const authorName = clampStr(String(state.user.displayName || fallbackName).trim() || 'Player', LIMITS.COMMENT_NAME);
    const path = `songs/${sid}/comments/${uid}`;
    const ref = doc(db, 'songs', sid, 'comments', uid);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          authorName,
          rating: cleanRating,
          text: cleanText,
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(ref, {
          songId: sid,
          authorId: uid,
          authorName,
          rating: cleanRating,
          text: cleanText,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      return await aeCloud.loadSongComments(sid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteSongComment(songId, commentId) {
    if (!state.user || !state.isVerified) {
      throw new Error('Sign in with a verified email to delete a comment.');
    }
    const sid = safeId(songId, 'song');
    const cid = safeId(commentId || state.user.uid, 'cmt');
    const path = `songs/${sid}/comments/${cid}`;
    try {
      await deleteDoc(doc(db, 'songs', sid, 'comments', cid));
      return await aeCloud.loadSongComments(sid);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // --- Learn Quiz Leaderboard (1 doc per verified user, no email PII) ---
  async loadQuizLeaderboard() {
    const path = 'quizScores';
    try {
      const q = query(collection(db, path), orderBy('bestScore', 'desc'), limit(50));
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => {
        const data = d.data();
        const bestScore = Math.max(0, Math.min(10, Math.floor(Number(data.bestScore) || 0)));
        const bestStreak = Math.max(0, Math.min(1000, Math.floor(Number(data.bestStreak) || 0)));
        const totalCorrect = Math.max(0, Math.min(100000, Math.floor(Number(data.totalCorrect) || 0)));
        const roundsPlayed = Math.max(1, Math.min(10000, Math.floor(Number(data.roundsPlayed) || 1)));
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Player'),
          bestScore,
          bestStreak,
          totalCorrect,
          roundsPlayed,
          lastMode: ['mixed', 'visual', 'ear'].includes(data.lastMode) ? data.lastMode : 'mixed',
          lastLevel: ['starter', 'majmin', 'all'].includes(data.lastLevel) ? data.lastLevel : 'starter',
          lastInst: ['g', 'u', 'p'].includes(data.lastInst) ? data.lastInst : 'g',
          updatedAt: data.updatedAt || data.createdAt || null
        };
      });
      rows.sort((a, b) =>
        (b.bestScore - a.bestScore) ||
        (b.bestStreak - a.bestStreak) ||
        (b.totalCorrect - a.totalCorrect) ||
        a.displayName.localeCompare(b.displayName)
      );
      return rows.slice(0, 25);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveQuizScore({ roundScore = 0, roundStreak = 0, mode = 'mixed', level = 'starter', inst = 'g' }) {
    if (!state.user || !state.isVerified) {
      throw new Error('Sign in with a verified email to save your score.');
    }
    const uid = state.user.uid;
    const cleanScore = Math.max(0, Math.min(10, Math.floor(Number(roundScore) || 0)));
    const cleanStreak = Math.max(0, Math.min(10, Math.floor(Number(roundStreak) || 0)));
    const cleanMode = ['mixed', 'visual', 'ear'].includes(mode) ? mode : 'mixed';
    const cleanLevel = ['starter', 'majmin', 'all'].includes(level) ? level : 'starter';
    const cleanInst = ['g', 'u', 'p'].includes(inst) ? inst : 'g';
    const rawEmail = String(state.user.email || '');
    const fallbackName = rawEmail.includes('@') ? rawEmail.split('@')[0] : 'Player';
    const displayName = clampStr(String(state.user.displayName || fallbackName).trim() || 'Player', LIMITS.QUIZ_NAME);
    const path = `quizScores/${uid}`;
    const ref = doc(db, 'quizScores', uid);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        const cur = existing.data();
        const nextBestScore = Math.max(Math.min(10, Number(cur.bestScore) || 0), cleanScore);
        const nextBestStreak = Math.max(Math.min(1000, Number(cur.bestStreak) || 0), cleanStreak);
        const nextTotal = Math.min(100000, Math.max(0, Number(cur.totalCorrect) || 0) + cleanScore);
        const nextRounds = Math.min(10000, Math.max(1, Number(cur.roundsPlayed) || 1) + 1);
        await updateDoc(ref, {
          displayName,
          bestScore: nextBestScore,
          bestStreak: nextBestStreak,
          totalCorrect: nextTotal,
          roundsPlayed: nextRounds,
          lastMode: cleanMode,
          lastLevel: cleanLevel,
          lastInst: cleanInst,
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(ref, {
          uid,
          displayName,
          bestScore: cleanScore,
          bestStreak: cleanStreak,
          totalCorrect: cleanScore,
          roundsPlayed: 1,
          lastMode: cleanMode,
          lastLevel: cleanLevel,
          lastInst: cleanInst,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      return await aeCloud.loadQuizLeaderboard();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
};

window.aeCloud = aeCloud;
init().catch((err) => {
  console.error('Failed to initialize Firebase:', err);
  state.ready = true;
  emit();
});
