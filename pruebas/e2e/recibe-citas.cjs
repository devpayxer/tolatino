// H-2 (23 dic) · La clase «nadie recibe citas»: un negocio cuyo equipo no tiene hoy a nadie que las reciba no enseña «Reservar» (llevaba a un
// calendario sin horas): su ficha ofrece llamar y su panel dice qué falta. Las cinco categorías con citas.
//   A · La regla (lib/recibe-citas.ts) contra la base, en una transacción que se deshace: activo, visible, sin ocultar y marcado; y en Salud y
//       Profesionales, si alguien del negocio tiene licencia vigente, solo cuentan quienes la tienen.
//   B · En el navegador: la ficha (teléfono y computadora) ofrece «Llamar» y no «Reservar»; el panel avisa. Todo vuelve a como estaba.
// Uso: node pruebas/e2e/recibe-citas.cjs (con la app servida)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(ENT.B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const NEGOCIOS = [['NEG-BELL', 'barberia-el-primo'], ['NEG-SALUD', 'centro-medico-quisqueya'], ['NEG-PRO', 'multiservicios-la-patria'], ['NEG-AUTO', 'quisqueya-auto-repair'], ['NEG-HOGAR', 'plomeria-rodriguez']];
const CAP = process.env.CAPTURAS || path.join(ENT.S, 'cap');

(async () => {
  console.log('A · La regla');
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  try {
    await C.query('begin');
    const R = cargarApp('apps/web/lib/recibe-citas.ts', { 'apps/web/lib/db.ts': { db: () => C } });
    const poner = async (b, sets) => C.query(`update business_members set ${sets} where business_id = $1`, [b]);
    for (const [cat, b] of NEGOCIOS) {
      await poner(b, `takes_bookings = false`);
      ok((await R.alguienRecibe(C, b)) === false && (await R.faltaParaRecibir(C, b)) === 'nadie', `${cat}: sin nadie marcado, nadie recibe`);
      const m = (await C.query(`insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings) values ($1, 'staff', 'Prueba Recibe', 'active', true, true) returning id::text`, [b])).rows[0].id;
      await C.query(`delete from licenses where business_id = $1 and member_id is not null`, [b]);
      ok((await R.alguienRecibe(C, b)) === true && (await R.faltaParaRecibir(C, b)) === null, `${cat}: con una persona marcada, sí`);
      for (const [que, sets] of [['oculta en la página', 'show_on_page = false'], ['que ya no está', `status = 'removed'`]]) {
        await C.query('savepoint x');
        try { await C.query(`update business_members set ${sets} where id = $1`, [m]); ok((await R.alguienRecibe(C, b)) === false, `${cat}: ${que}, no cuenta`); }
        catch (e) { ok(false, `${cat}: ${que}`, e.message); }
        await C.query('rollback to savepoint x');
      }
    }
  } finally { await C.query('rollback'); await C.end(); }

  console.log('B · La ficha y el panel');
  const br = await chromium.launch(), err = [];
  try {
    for (const [cat, b] of NEGOCIOS) {
      const antes = sql(`select coalesce(string_agg(id::text, ','), '') from business_members where business_id = '${b}' and takes_bookings`);
      const tel = sql(`select coalesce(u.phone, '') from business_members m join users u on u.id = m.user_id where m.business_id = '${b}' and m.kind = 'owner' limit 1`).replace(/^\+1/, '');
      sql(`update business_members set takes_bookings = false where business_id = '${b}'`);
      try {
        for (const [ancho, ctx] of [['390', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['1440', { viewport: { width: 1440, height: 900 } }]]) {
          for (const es of ancho === '390' ? [true, false] : [true]) {
            const c = await br.newContext(ctx); if (!es) await c.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
            const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${b} ${e.message}`));
            await p.goto(`${ENT.B}/n/${b}?tab=svc`, { waitUntil: 'networkidle' });
            const llamar = await p.getByText(es ? /^Llamar$/ : /^Call$/).filter({ visible: true }).count();
            const reservar = await p.getByRole('button', { name: es ? /^(Reservar|Agendar)/ : /^(Book|Schedule)/ }).filter({ visible: true }).count();
            ok(llamar > 0 && reservar === 0, `${cat} ${ancho} ${es ? 'ES' : 'EN'}: la ficha ofrece llamar y no reservar`, { llamar, reservar });
            // En computadora, además de la cabecera, la columna de Belleza ofrece llamar (antes quedaba solo el texto).
            if (cat === 'NEG-BELL' && ancho === '1440') ok(await p.locator('aside').getByRole('button', { name: /^Llamar$/ }).filter({ visible: true }).count() === 1, 'la columna de la barbería ofrece llamar');
            await p.screenshot({ path: path.join(CAP, `recibe-${cat}-${ancho}-${es ? 'es' : 'en'}.png`) });
            await c.close();
          }
        }
        if (tel) {
          const c = await br.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }), p = await c.newPage();
          await entrar(p, tel); await p.goto(`${ENT.B}/panel/${b}/hoy`, { waitUntil: 'networkidle' });
          const aviso = p.getByText(/Nadie de tu equipo recibe citas/).first();
          ok(await aviso.isVisible().catch(() => false), `${cat}: el panel dice qué falta`);
          await p.screenshot({ path: path.join(CAP, `recibe-panel-${cat}.png`) });
          await c.close();
        } else console.log(`  (sin dueño con teléfono en ${b}: panel no mirado)`);
      } finally { sql(`update business_members set takes_bookings = true where id::text = any(string_to_array('${antes}', ','))`); }
    }
    ok(!err.length, 'sin errores en la página', err);
  } finally { await br.close(); }
  console.log(`${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
