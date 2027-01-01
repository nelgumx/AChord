// Pre-cache app shell & required external assets for offline launch; never cache /api/ or Firebase/Google APIs
const CACHE_NAME = 'aechord-v68';

const GOOGLE_FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;700&family=Poppins:wght@400;600;700&family=Courier+Prime:wght@400;700&display=swap';

const APP_ASSETS = [
  './',
  './index.html',
  './styles.css?v=11',
  './manifest.json',
  './icon.png?v=5',
  './intro-chord.mp3?v=2',
  './firebase-applet-config.json',
  './hymns-catalog.js?v=4',
  './chord-sound.js?v=2',
  './learn.js?v=5',
  './app-firebase.js?v=13'
];

const EXTERNAL_ASSETS = [
  'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js',
  GOOGLE_FONTS_CSS,
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'
];

function isCacheableExternal(url) {
  const host = url.hostname;
  if (host === 'www.gstatic.com') {
    return url.pathname.startsWith('/firebasejs/');
  }
  return (
    host === 'fonts.googleapis.com' ||
    host === 'fonts.gstatic.com' ||
    host === 'cdnjs.cloudflare.com' ||
    host === 'cdn.jsdelivr.net'
  );
}

async function cacheFontFilesFromCss(cache, cssText) {
  const fontUrls = [...new Set(cssText.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [])];
  await Promise.allSettled(
    fontUrls.map(async (fontUrl) => {
      try {
        const res = await fetch(fontUrl, { mode: 'cors' });
        if (res && res.ok) await cache.put(fontUrl, res);
      } catch (_) {}
    })
  );
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        APP_ASSETS.map(async (assetUrl) => {
          const req = new Request(assetUrl, { cache: 'no-store' });
          const res = await fetch(req);
          if (!res.ok) throw new Error(`Failed to cache ${assetUrl}: ${res.status}`);
          await cache.put(assetUrl, res);
        })
      );

      await Promise.allSettled(
        EXTERNAL_ASSETS.map(async (extUrl) => {
          try {
            const res = await fetch(extUrl, { mode: 'cors' });
            if (!res || !res.ok) return;
            const cssClone = extUrl === GOOGLE_FONTS_CSS ? res.clone() : null;
            await cache.put(extUrl, res);
            if (cssClone) {
              const cssText = await cssClone.text();
              await cacheFontFilesFromCss(cache, cssText);
            }
          } catch (_) {}
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;

  let url;
  try {
    url = new URL(e.request.url);
  } catch (_) {
    return;
  }

  const basePath = new URL('./', self.location.href).pathname;
  const isSameOrigin = url.origin === self.location.origin;

  if (isSameOrigin) {
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith(basePath + 'api/') ||
      url.pathname.endsWith('/sw.js')
    ) {
      return;
    }

    e.respondWith(
      fetch(e.request, { cache: 'no-store' })
        .then((r) => {
          if (r && r.status === 200) {
            const c = r.clone();
            caches.open(CACHE_NAME).then((x) => x.put(e.request, c)).catch(() => {});
          }
          return r;
        })
        .catch(async () => {
          const cached = await caches.match(e.request);
          if (cached) return cached;
          if (e.request.mode === 'navigate') {
            return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
          }
          return Response.error();
        })
    );
    return;
  }

  if (!isCacheableExternal(url)) return;

  if (url.hostname === 'fonts.googleapis.com') {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          if (r && (r.ok || r.type === 'opaque')) {
            const c = r.clone();
            const cssClone = r.ok ? r.clone() : null;
            caches.open(CACHE_NAME).then(async (cache) => {
              await cache.put(e.request, c);
              if (cssClone) {
                const cssText = await cssClone.text();
                await cacheFontFilesFromCss(cache, cssText);
              }
            }).catch(() => {});
          }
          return r;
        })
        .catch(async () => (await caches.match(e.request, { ignoreVary: true })) || Response.error())
    );
    return;
  }

  e.respondWith(
    caches.match(e.request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetch(e.request)
        .then((r) => {
          if (r && (r.ok || r.type === 'opaque')) {
            const c = r.clone();
            caches.open(CACHE_NAME).then((x) => x.put(e.request, c)).catch(() => {});
          }
          return r;
        })
        .catch(() => Response.error());
    })
  );
});
