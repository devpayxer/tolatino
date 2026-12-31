// 27 dic · El código del servidor que carga una prueba entra a la base con el rol de la app (tolatino_app), como servido; la prueba, con el dueño. Si esto se pierde, a una
// función le puede faltar un permiso y las pruebas salen verdes. Mira los dos cargadores (cargar, cargarApp), los tres nombres del doble y quién pide (RLS).
// Precondiciones: la base sembrada; sin servidor web. Uso: node pruebas/e2e/rol-de-la-app.cjs. Escribe «✓ …» o «✗ …» por comprobación.
const { cargar, cargarApp, baseDelCodigo, conRolDeLaApp } = require('../lib/ts-servidor.cjs');
let mal = 0; const ok = (c, m, x) => { if (!c) mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || x === undefined ? '' : ` → ${JSON.stringify(x)}`}`); };
const quien = async (B) => (await B.db().query('select current_user as u')).rows[0].u;
(async () => {
  const D = cargar('apps/web/lib/db.ts'), E = cargarApp('apps/web/lib/db.ts');
  ok((await quien(D)) !== 'tolatino_app' && (await quien(E)) !== 'tolatino_app', 'la prueba entra con el dueño, por los dos cargadores');
  ok((await quien(baseDelCodigo(D))) === 'tolatino_app' && (await quien(baseDelCodigo(E))) === 'tolatino_app', 'el código entra con el rol de la app, por los dos cargadores');
  for (const [n, A] of [['cargar', cargar('apps/web/lib/acceso-db.ts', { './db': D })], ['cargarApp', cargarApp('apps/web/lib/acceso-db.ts', { 'apps/web/lib/db.ts': D })], ['cargarApp, sin pasarle la base', cargarApp('apps/web/lib/acceso-db.ts')]]) {
    const r = await A.qAcceso({ sistema: 'prueba' }, 'select current_user as u, acceso_ve_todo() as v');
    ok(r.rows[0].u === 'tolatino_app' && r.rows[0].v === true, `un archivo del servidor con ${n}: rol de la app, y quién pide va firmado`, r.rows[0]);
  }
  const cobros = (await D.db().query('select count(*)::int as n from payments')).rows[0].n, sin = (await baseDelCodigo(D).db().query('select count(*)::int as n from payments')).rows[0].n;
  ok(cobros === 0 || sin === 0, 'sin decir quién pide, el código no ve ni un cobro; la prueba sí', { cobros, sin });
  const doble = require('../lib/acceso-doble.cjs'); ok(conRolDeLaApp(baseDelCodigo(D)) && !conRolDeLaApp(D) && !conRolDeLaApp({ db: () => null }), 'una base de mentira de la prueba se respeta: no se cambia por la real');
  const X = doble(baseDelCodigo(D)); await X.txAcceso({ sistema: 'prueba' }, async (c) => ok((await c.query('select acceso_ve_todo() as v')).rows[0].v === true && X.declarados[0] === 'sistema:prueba', 'el doble de «quién pide», con la base real, firma de verdad y lo apunta'));
  const D3 = cargar('apps/web/lib/db.ts'); D3.db = () => 'cambiada'; ok(baseDelCodigo(D3).db() === 'cambiada', 'lo que la prueba le cambia a su base también lo ve el código');
  console.log(mal ? `✗ rol-de-la-app: ${mal} mal` : '✓ rol-de-la-app'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.log(`  ✗ excepción: ${e.stack}`); process.exit(1); });
