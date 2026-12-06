// 6 dic (9w-12n2) · Tres restos del dinero del reparto en el Super Admin, contra la base de pruebas con los archivos REALES (dinero-alertas.ts) y la pantalla servida:
//   A. El filtro «repartidor» de las alertas muestra también la gateway_review de un pago al repartidor (sujeto driver_payouts:<id>) y sigue sin mostrar lo de
//      otra área; la página sale del índice parcial nuevo money_alerts_del_repartidor_12n2 (0303), no del de 0300.
//   B. «Resolver a mano» no se ofrece sobre el dinero propio de quien mira (la devolución de un tramo y la reversión de un pago de su propia persona); sí sobre lo ajeno.
//   C. Un rol de una ciudad con pocos pagos: la corrida del lunes y los «Cobrar ahora» salen de los índices por (ciudad, semana) y (ciudad, día) (EXPLAIN con
//      ANALYZE, con muchos pagos de otras ciudades alrededor), no del de todas las ciudades.
//   D. (pantalla, 390 y 1440, ES y EN) las filas de la corrida: «1 pago» / «2 cobros» y en inglés «1 payout» / «2 charges», sin mezclar idiomas.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12n2.cjs  (con correr.mjs --servir). Capturas en $ADM9W12N2_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
void hidratado;

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12n2-${require('crypto').randomBytes(24).toString('hex')}`;
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W12N2_CAPTURAS ? `${process.env.ADM9W12N2_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { B: DB, suelta, v1, atrasar, uIndep, uFijo, admin } = X;
    const DA = cargar('apps/web/lib/dinero-alertas.ts', { './db': DB, './avisos': { avisarMuchos: async () => true, avisar: async () => true } });
    const suf = Date.now();
    // Como adm9w12h3: los pagos se escriben con `atrasar` (el interruptor del dinero sigue apagado de fábrica; no se manda nada a Stripe).
    const pago = async (u, ciudad, clase, semana, monto, n, estado = 'paid') => {
      await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated, reversed_at)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, case when $8 = 'reversed' then now() end)`, [u, ciudad, clase, semana, monto, clase === 'instant' ? 150 : 0, `acct_sim_12n2-${suf}`, estado, clase === 'weekly' ? `weekly:${u}:${semana}` : `n2-${suf}-${n}`]);
      return (await v1(`select id::text from driver_payouts where idempotency_key = $1`, [clase === 'weekly' ? `weekly:${u}:${semana}` : `n2-${suf}-${n}`])).id;
    };

    console.log('A. El filtro «repartidor» y la gateway_review de un pago al repartidor');
    const p1 = await (async () => { await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated)
      values ($1, 'hzl', 'weekly', '2099-W07', 3000, 0, $2, 'created', $3, true)`, [uIndep, `acct_sim_12n2-${suf}`, `weekly:${uIndep}:2099-W07`]); return (await v1(`select id::text from driver_payouts where idempotency_key = $1`, [`weekly:${uIndep}:2099-W07`])).id; })();
    const det = { es: 'Stripe tiene dos transferencias (prueba)', en: 'Stripe has two transfers (test)' };
    await DA.alertar('gateway_review', `driver_payouts:${p1}`, { monto: 3000, ciudad: 'hzl', detalle: det });
    await DA.alertar('gateway_review', `subscription_charges:9${String(suf).slice(-8)}`, { monto: 500, ciudad: 'hzl', detalle: { es: 'otra área (prueba)', en: 'another area (test)' } });
    const ST = { id: admin, cities: [], role: 'admin', puede: () => true };
    const sR = (await DA.alertasDinero(ST, true, null, 50, 14, 'repartidor')).filas.map((x) => x.sujeto);
    const sT = (await DA.alertasDinero(ST, true, null, 200, 14)).filas.map((x) => x.sujeto);
    ok(sR.includes(`driver_payouts:${p1}`), 'el filtro «repartidor» trae la gateway_review de un pago al repartidor');
    ok(!sR.some((s) => s.startsWith('subscription_charges:')) && sT.some((s) => s.startsWith('subscription_charges:')), 'y no trae lo de otra área (la lista de todo sí lo ve)');
    await suelta(`set local enable_seqscan = off`);
    const plan = (await suelta(`explain select a.id from money_alerts a where ${DA.SOLO_REPARTIDOR} order by a.id desc limit 21`)).rows.map((x) => x['QUERY PLAN']).join(' ');
    await suelta(`set local enable_seqscan = on`);
    ok(/money_alerts_del_repartidor_12n2/.test(plan), `la página sale del índice nuevo money_alerts_del_repartidor_12n2 (${plan.slice(0, 100)}…)`);
    ok((await v1(`select (pg_get_indexdef('money_alerts_del_repartidor_12n2'::regclass) ~ 'gateway_review') as t`)).t === true, 'y ese índice cubre la gateway_review del pago (la expresión es la misma)');

    console.log('\nB. «Resolver a mano» no se ofrece sobre el dinero propio');
    // Una reversión pendiente de un pago de quien mira (admin) y otra de otra persona (uFijo): la lista ofrece «Resolver a mano» solo en la ajena.
    const revDe = async (u, n, semana) => {
      const id = await pago(u, 'hzl', 'weekly', semana, 1000, n, 'reversed');
      await atrasar(`insert into driver_payout_reversals (payout_id, city_id, transfer_id, amount_cents, idem_key, status, attempts, sent_at, last_sent_at) values ($1::bigint, 'hzl', $2, 1000, 'drvrev-' || $1, 'pending', 1, now() - interval '1 hour', now() - interval '1 hour')`, [id, `tr_sim_12n2_${n}_${suf}`]);
      const rid = (await v1(`select id::text from driver_payout_reversals where payout_id = $1::bigint`, [id])).id;
      await DA.alertar('transfer_reversal_stuck', `driver_payout_reversals:${rid}`, { monto: 1000, ciudad: 'hzl', detalle: { es: `Reversión ${n} (prueba)`, en: `Reversal ${n} (test)` } });
      return rid;
    };
    const rPropia = await revDe(admin, 'propia', '2099-W20'), rAjena = await revDe(uFijo, 'ajena', '2099-W21');
    const fs2 = (await DA.alertasDinero(ST, true, null, 100, 14, 'repartidor')).filas;
    const fP = fs2.find((x) => x.sujeto === `driver_payout_reversals:${rPropia}`), fA = fs2.find((x) => x.sujeto === `driver_payout_reversals:${rAjena}`);
    ok(!!fP && !!fA, 'las dos reversiones salen en la lista del repartidor');
    ok(fA?.aMano === true && fP?.aMano === false && fP?.suya === true, '«Resolver a mano» se ofrece sobre la ajena y no sobre la de quien mira (suya)');
    const nP = await DA.notaAlerta(ST, fP.id, 'resuelta_a_mano', 'Prueba: no debería poder').catch((e) => ({ ok: false, msg: String(e?.message ?? e) }));
    ok(nP && nP.ok === false, 'y el servidor la rechaza igual (la lista y el servidor coinciden)');

    console.log('\nC. Un rol de una ciudad con pocos pagos: el índice por (ciudad, semana) y (ciudad, día)');
    // Muchos pagos de otra ciudad (rdg) alrededor; los de hzl, pocos. Estadísticas al día para que el plan sea el de verdad.
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated)
      select $1::uuid, 'rdg', 'weekly', (1000 + g / 52)::text || '-W' || lpad((1 + (g % 52))::text, 2, '0'), 1000, 0, 'acct_sim_12n2', 'paid', 'weekly:' || $1::text || ':' || (1000 + g / 52)::text || '-W' || lpad((1 + (g % 52))::text, 2, '0'), true from generate_series(1, 6000) g`, [uFijo]);
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated, created_at)
      select $1::uuid, 'rdg', 'instant', null, 1000, 150, 'acct_sim_12n2', 'paid', 'n2-rdgi-' || $2::text || '-' || g, true, now() - (g || ' hours')::interval from generate_series(1, 6000) g`, [uFijo, String(suf)]);
    await suelta(`analyze driver_payouts`);
    const exp = async (q, p) => (await suelta(`explain (analyze, buffers off, timing off) ${q}`, p)).rows.map((x) => x['QUERY PLAN']).join('\n');
    // Las consultas son las REALES: se sacan tal cual de corridasYCobros (admin-reparto-9w.ts) y corren con sus parámetros reales (ciudades del rol, sin cursor).
    const fuente = require('fs').readFileSync(require('path').join(ENT.RAIZ, 'apps/web/lib/admin-reparto-9w.ts'), 'utf8');
    const cuerpo = fuente.slice(fuente.indexOf('export async function corridasYCobros'));
    const sqls = [...cuerpo.slice(0, cuerpo.indexOf('\n}\n')).matchAll(/db\(\)\.query<\w+>\(\s*`([^`]+)`/g)].map((m) => m[1]);
    ok(sqls.length === 2 && /p\.kind = 'weekly'/.test(sqls[0]) && /p\.kind = 'instant'/.test(sqls[1]), 'saqué del archivo de la app las dos consultas reales de corridasYCobros');
    const pc = await exp(sqls[0], [['hzl'], null]);
    const pd = await exp(sqls[1], [['hzl'], null]);
    console.log(`    EXPLAIN corrida (hzl):\n      ${pc.split('\n').slice(0, 6).join('\n      ')}`);
    console.log(`    EXPLAIN cobros (hzl):\n      ${pd.split('\n').slice(0, 6).join('\n      ')}`);
    ok(/driver_payouts_corrida_ciudad_semana/.test(pc), 'la corrida de una ciudad usa driver_payouts_corrida_ciudad_semana');
    ok(/driver_payouts_instante_ciudad_dia/.test(pd), 'los «Cobrar ahora» de una ciudad usan driver_payouts_instante_ciudad_dia');
    const filas = (s) => Math.max(...[...s.matchAll(/rows=(\d+)/g)].map((m) => Number(m[1])), 0);
    const lc = pc.split('\n').filter((l) => /Index/.test(l)), ld = pd.split('\n').filter((l) => /Index/.test(l));
    ok(lc.length >= 1 && filas(lc.join('\n')) < 100, 'y recorre solo las filas de su ciudad (no las 6000 de las otras)');
    ok(ld.length >= 1 && filas(ld.join('\n')) < 100, 'lo mismo con los «Cobrar ahora»');

    console.log('\nD. Las filas de la corrida, en la pantalla');
    // Una semana con UN pago y un día con UN cobro; otra semana con DOS pagos y un día con DOS cobros.
    await pago(uIndep, 'hzl', 'weekly', '2099-W08', 4000, 'w1');
    // «Cobrar ahora»: un día con UN cobro y otro con DOS en hzl, en el futuro lejano para que salgan en la primera página (las otras 6000 son de rdg y de ayer hacia atrás).
    for (const [n, dias] of [['c1', 400], ['c2', 401], ['c3', 401]])
      await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, status, idempotency_key, simulated, created_at)
        values ($1, 'hzl', 'instant', null, 1000, 150, $2, 'paid', $3, true, now() + ($4 || ' days')::interval)`, [uIndep, `acct_sim_12n2-${suf}`, `n2-${suf}-${n}`, String(dias)]);
    await pago(uIndep, 'hzl', 'weekly', '2099-W09', 4000, 'w2'); await pago(uFijo, 'hzl', 'weekly', '2099-W09', 2500, 'w3');
    await X.publicar();
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    for (const [nom, corto, o, en] of [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, false],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }, false],
      ['teléfono en inglés', 'tel-en', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }, true],
      ['computadora en inglés', 'esc-en', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'en-US' }, true]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      if (en) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      await pg.goto(ENT.B + '/admin/repartidores/pagos');
      const visto = await espera(async () => /2099-W08/.test(await txt()));
      await pg.screenshot({ path: `${OUT}pagos-corrida-${corto}.png`, fullPage: true });
      const t = await txt();
      const w8 = t.slice(t.indexOf('2099-W08'), t.indexOf('2099-W08') + 90), w9 = t.slice(t.indexOf('2099-W09'), t.indexOf('2099-W09') + 90);
      ok(visto && (en ? /1 payout\b/ : /1 pago\b/).test(w8) && (en ? /2 payouts\b/ : /2 pagos\b/).test(w9), `la corrida: ${en ? '«1 payout» y «2 payouts»' : '«1 pago» y «2 pagos»'} (${w8.slice(0, 40)} | ${w9.slice(0, 40)})`);
      const ini = t.indexOf(en ? "EVERY MONDAY'S RUN" : 'CORRIDA DE CADA LUNES');
      ok(ini >= 0, `encontré el título de la corrida (${en ? "EVERY MONDAY'S RUN" : 'CORRIDA DE CADA LUNES'})`);
      const seccion = ini >= 0 ? t.slice(ini) : '';
      ok(en ? /\b1 charge\b/.test(seccion) && /\b2 charges\b/.test(seccion) : /\b1 cobro\b/.test(seccion) && /\b2 cobros\b/.test(seccion), en ? 'los «Cobrar ahora»: «1 charge» y «2 charges»' : 'los «Cobrar ahora»: «1 cobro» y «2 cobros»');
      if (en) ok(seccion.length > 300 && !/\b\d+ (pagos?|cobros?|fallidos?|pagados)\b/.test(seccion.slice(0, 900)), 'en inglés, las filas de la corrida no traen palabras en español');
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll horizontal');
      await ctx.close();
    }
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  finally { if (br) await br.close(); await X.cerrar(); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
