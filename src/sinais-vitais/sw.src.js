/* Service worker: abre o formulário sem rede. Rede primeiro para a página (apanha versões novas),
   cache como recurso. Nunca toca nos pedidos ao Apps Script (outra origem). */
"use strict";
var CACHE = "hcsv-{{VERSAO}}";
var BASE = ["./", "./index.html", "./visita/index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("hcsv-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    /* duas páginas: cada uma guarda-se no seu sítio */
    var pagina = /\/visita\//.test(url.pathname) ? "./visita/index.html" : "./index.html";
    e.respondWith(fetch(req).then(function (res) {
      var copia = res.clone();
      caches.open(CACHE).then(function (c) { c.put(pagina, copia); });
      return res;
    }).catch(function () { return caches.match(pagina); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (r) { return r || fetch(req); }));
});
