// Service Worker — FedEx OCR PWA (v3.0)
// 版本號由 version.js 統一管理 (I-1)
importScripts('./version.js');
const CACHE_NAME = `fedex-ocr-${APP_VERSION}`;

// 核心資源：必須全數快取成功，PWA 才能離線運作
const CRITICAL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './version.js',
  './invoice-helpers.js',
  './main.js',
  './manifest.json',
  './assets/fedex-commercial-invoice-form-tw.pdf',
  './assets/fedex-icon.png',
  './assets/icon-192.png',
  './assets/apple-touch-icon.png',
];

// 選用資源：CDN 套件，快取失敗不影響 SW 安裝
const OPTIONAL_CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      console.debug('[SW] 安裝中，快取核心資源...');
      await cache.addAll(CRITICAL_ASSETS);
      await Promise.allSettled(
        OPTIONAL_CDN_ASSETS.map(url =>
          cache.add(url).catch(err =>
            console.warn(`[SW] CDN 資源快取失敗（非致命）: ${url}`, err)
          )
        )
      );
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(cacheNames =>
        Promise.all(
          cacheNames
            .filter(cacheName => cacheName !== CACHE_NAME)
            .map(cacheName => caches.delete(cacheName))
        )
      )
      .then(() => self.clients.claim())
  );
});

// 請求攔截：僅處理 GET；放行非 GET 與 Gemini API 呼叫（絕不干擾 POST 辨識）
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.hostname === 'generativelanguage.googleapis.com') return;
  const isSameOrigin = url.origin === self.location.origin;
  const isAllowedCdn = url.hostname === 'cdn.jsdelivr.net';
  if (!isSameOrigin && !isAllowedCdn) return;

  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(event.request).then(response => {
        if (response) return response;
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      })
    )
  );
});
