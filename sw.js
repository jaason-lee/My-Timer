// 오프라인 상태(비행기 모드)에서도 앱이 정상 구동되도록 리소스를 기기에 내장 저장하는 서비스 워커 코드
const CACHE_NAME = 'visual-timer-v1';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((response) => response || fetch(e.request))
  );
});