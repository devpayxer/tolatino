// 23 dic (Br-2; plan §5, regla 2) · Los servicios sugeridos de Bienes Raíces (docs/diseno/plan/catalogo-bienes-raices.md) pasan por la misma revisión que lo que escribe un negocio, antes de
// cargarse. Uso: node pruebas/e2e/br2-sugeridos.cjs (solo la base, solo lee)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  try {
    const V = cargarApp('apps/web/lib/vivienda-justa.ts', { 'apps/web/lib/db.ts': { db: () => C } });
    const filas = fs.readFileSync(path.join(ENT.RAIZ, 'docs/diseno/plan/catalogo-bienes-raices.md'), 'utf8').split('\n').filter((l) => /^\| \d+ \|/.test(l)).map((l) => l.split('|').slice(2, -1).map((x) => x.trim()));
    ok(filas.length === 315, `son los 315 sugeridos (${filas.length})`);
    const mal = [];
    for (const f of [...filas, ['Cuarto solo para mujeres', 'Women only room', 'Control de la prueba']]) {
      const es = [f[0], ...f.slice(2)], en = [f[1]], x = await V.revisarTexto(es, en, C); if (x || V.varianteDudosa([...es, ...en])) mal.push(f[0]);
    }
    ok(mal.length === 1 && mal[0] === 'Cuarto solo para mujeres', `ninguno prefiere ni excluye a nadie; el de control sí se caza (${mal.join(' · ')})`);
    console.log('OK br2-sugeridos');
  } finally { await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
