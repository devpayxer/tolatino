// 9w-11p · Un OSRM de mentira para servir la app en el sandbox (la ruta la mide el SERVIDOR; sin OSRM no hay cotización): círculo máximo × 1.25, 11 m/s.
// Uso: node pruebas/lib/osrm-mentira.cjs [puerto]   (por defecto el de pruebas/lib/puertos.cjs: 5611 con el servidor en :3100, el de OSRM_URL en
// pruebas/servir/servir.sh). Solo pruebas; solo escucha en 127.0.0.1.
const http = require('http');
const RT = 6371008.8, rad = (g) => (g * Math.PI) / 180;
const metros = (a, b) => { const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2; return 2 * RT * Math.asin(Math.min(1, Math.sqrt(h))) * 1.25; };
http.createServer((req, res) => {
  const r = /^\/route\/v1\/driving\/([^?]+)\?/.exec(req.url || '');
  if (!r) { res.writeHead(503); return res.end(); }
  const pts = r[1].split(';').map((p) => p.split(',').map(Number));
  const legs = pts.slice(1).map((p, i) => { const d = metros(pts[i], p); return { distance: d, duration: d / 11 }; });
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ code: 'Ok', routes: [{ distance: legs.reduce((a, l) => a + l.distance, 0), legs }] }));
}).listen(Number(process.argv[2] || require('./puertos.cjs').resolver().p.osrm), '127.0.0.1');
