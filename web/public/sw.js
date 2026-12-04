/**
 * 서비스 워커: 인터넷이 없어도 앱이 열리게 한다
 *
 *  - 화면(index.html): 먼저 서버에서 받고, 받으면 캐시에 넣어 둔다. 서버에 연결할 수 없으면 캐시해 둔 화면을 쓴다
 *    → 배포하면 다음 접속 때 바로 새 화면이 나온다 (캐시를 먼저 쓰면 한 번 더 열어야 바뀐다)
 *  - 빌드한 화면 파일(/assets/이름-해시.js|css): index.html을 캐시에 넣을 때 거기 적힌 파일도 함께 넣고,
 *    더 이상 안 쓰는 예전 파일은 지운다. 이름에 내용 해시가 있어 바뀌지 않으므로 캐시에 있으면 캐시를 쓴다
 *  - 본문 이미지(/img/...)·프로필 이미지(/av/...): 한 번 올린 이미지는 바뀌지 않으므로 캐시에 있으면 캐시를 쓴다
 *  - /api/...: 캐시하지 않는다 (notes는 화면 코드가 IndexedDB에 따로 저장한다)
 *
 *  로그아웃하면 화면 코드가 이미지 캐시(knotes-img)를 지운다.
 *  이 파일을 바꾸면 SHELL 이름의 숫자를 올린다 → 예전 캐시를 지운다.
 */
const SHELL = 'knotes-shell-v4';
const IMG = 'knotes-img';

// index.html과 거기 적힌 /assets/ 파일을 캐시에 넣고, 안 쓰게 된 /assets/ 파일은 지운다
async function cacheShell(res) {
  const html = await res.clone().text();
  const files = [...new Set(html.match(/\/assets\/[\w.-]+\.(?:js|css)/g) || [])];
  const c = await caches.open(SHELL);
  for (const f of files) if (!(await c.match(f, { ignoreVary: true }))) await c.add(f);
  await c.put('/', res);
  for (const k of await c.keys()) {
    const p = new URL(k.url).pathname;
    if (p.startsWith('/assets/') && !files.includes(p)) await c.delete(k);
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil(fetch('/', { cache: 'reload', credentials: 'same-origin' }).then((r) => r.ok && cacheShell(r)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('knotes-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // 화면 열기 (/, /market, /?reset=..., /s/<공유 링크>) — 모두 같은 index.html
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        // cache: 'no-cache' = 브라우저 HTTP 캐시가 있어도 서버에 바뀌었는지 꼭 물어본다 (안 바뀌었으면 304로 가볍게)
        const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'follow' });
        if (res.ok && url.pathname === '/') e.waitUntil(cacheShell(res.clone()).catch(() => {}));
        return res;
      } catch (err) {
        const cached = await caches.match('/', { cacheName: SHELL, ignoreVary: true });
        return cached || Response.error();
      }
    })());
    return;
  }

  // 빌드한 화면 파일
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith((async () => {
      const c = await caches.open(SHELL);
      // Cloudflare가 파일 응답에 "Vary: Origin"을 붙인다. 화면의 <script type="module">은 Origin을 보내므로
      // ignoreVary가 없으면 캐시에 있어도 찾지 못한다 (오프라인에서 화면이 안 뜬다)
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) e.waitUntil(c.put(req, res.clone()));
      return res;
    })());
    return;
  }

  // 본문 이미지, 프로필 이미지
  if (/^\/(img|av)\/[A-Za-z0-9_-]{20,40}$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(IMG);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) e.waitUntil(cache.put(req, res.clone()));
      return res;
    })());
  }
});
