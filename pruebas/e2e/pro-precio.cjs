// 24 dic · El precio del Pro que aceptó quien lo paga (1001) y el Pro solo en la web (decisión KF).
//  A) lib/suscripcion.ts REAL contra la base, con una pasarela y unos avisos de mentira y tres precios de fábrica (30, 40 y 20 dólares): se cobra lo que se vio; la
//     subida se avisa a quien paga y vale desde el cobro que se le dijo; sin aviso no sube; la bajada entra sola; la prueba y el anual; cambio de quien paga.
//  B) En el navegador, web y dentro de la app de Negocios: la web enseña lo que se paga y la subida; la app dice qué plan tienes, deja cancelar y ver recibos, y en
//     Free no enseña precio, ni oferta, ni camino de compra en ninguna sección, ni en el alta.
// Uso: PRUEBAS_URL=… node pruebas/e2e/pro-precio.cjs   (deja a sabor-dominicano como lo encontró)
const ENT = require('../lib/entorno.cjs');
const { modosDelSandbox } = require('../lib/pasarela-mentira.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { chromium, devices } = require('playwright');
const crypto = require('crypto'), fs = require('fs');
const B = ENT.B, CAP = ENT.S + '/cap/', BIZ = 'sabor-dominicano', TEL = '5705550133', DIA = 864e5;
let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 400)}`); } };

const D = cargar('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const RUN = crypto.randomBytes(4).toString('hex'), MIOS = `ppr-${RUN}-`;
// Los avisos de subida: solo los de esta corrida quedan (los demás negocios de la base no se tocan); `falla` = el aviso no quedó.
const A = { subidas: [], falla: false };
const avisos = { avisarMuchos: async () => undefined, avisarNegocio: async () => undefined,
  avisar: async (u, k, v, o) => { if (k !== 'pro_sube' || !String(o.href).includes(MIOS) || A.falla) return false; A.subidas.push({ u: String(u), v, llave: o.unaVez }); return true; } };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos });
const P = { modo: () => 'simulador', ...modosDelSandbox(), cobros: [],
  async cobrarDirecto(x) { this.cobros.push(x); return { ok: true, id: `pi_fake_ppr_${crypto.randomBytes(6).toString('hex')}` }; },
  cliente: async () => null, intento: async () => null, liberar: async () => ({ ok: true }), buscarCobro: async () => ({ ok: false }) };
const K = cargar('apps/web/lib/consulta-pasarela.ts', { './db': D, './cobros': {}, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas });
const correos = [];
const con = (usd) => cargar('apps/web/lib/suscripcion.ts', { './video-archivo': { conciliarPronto: () => undefined }, './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './db': D,
  './pagos/pasarela': { pasarela: P, registrarAccion: async () => undefined }, './plan': { PRECIO_PRO: usd, AVISO_SUBIDA_DIAS: 30 }, './avisos': avisos, './barrido-uno': cargar('apps/web/lib/barrido-uno.ts', { './db': D }),
  './correo/recibos': { reciboPro: async () => undefined, avisoSubePro: async (...x) => { correos.push(x); } }, './dinero-alertas': alertas, './consulta-pasarela': K });
const S30 = con(30), S40 = con(40), S20 = con(20);
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const persona = async (pm) => { const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Precio') returning id::text`, [await telNuevo()])).id;
  await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [u, pm]); return u; };
let nn = 0;
const negocio = async () => { const b = `${MIOS}${++nn}`, pm = `pm_fake_ppr_${RUN}_${nn}`, u = await persona(pm);
  await db.query(`insert into businesses (id, city_id, category_id, name, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, $3::uuid)`, [b, `Precio ${RUN} ${nn}`, u]); return { b, u, pm }; };
const fila = (b) => q1(`select status, price_cents as p, price_next_cents as sig, price_next_from as desde, current_period_end as fin, cycle from subscriptions where business_id = $1`, [b]);
const cobrado = async (b) => (await db.query(`select amount_cents as m from subscription_events where business_id = $1 and kind = 'charged' order by id`, [b])).rows.map((x) => x.m);
const activo = async (o = {}) => { const x = await negocio(); await db.query(`insert into subscriptions (business_id, status, cycle, payer_user_id, card_pm, price_cents, current_period_end) values ($1, $2, $3, $4, $5, $6, now() + make_interval(days => $7::int))`,
  [x.b, o.st ?? 'active', o.ciclo ?? 'month', x.u, x.pm, o.p ?? 3000, o.dias ?? 12]); return x; };
let vz = 0; // cada vencimiento, su propio segundo: el período es la llave del cobro
const vence = (b, sube = false) => db.query(`update subscriptions set current_period_end = now() - make_interval(secs => $2::int)${sube ? ", price_next_from = now() - interval '1 hour'" : ''} where business_id = $1`, [b, 1800 - 60 * ++vz]);

(async () => {
  let br;
  try {
    console.log('A1 · Se cobra lo que se vio, y eso queda aceptado');
    { const x = await negocio();
      const r0 = await S40.seguirConPro(x.b, x.u, x.pm, 'month', { total: 3000 });
      ok(!r0.ok && !(await fila(x.b)) && !P.cobros.length, 'el precio cambió mientras elegía: no se guarda ni se cobra nada', r0);
      ok(!(await S30.seguirConPro(x.b, x.u, x.pm, 'month', undefined)).ok && !P.cobros.length, 'sin el monto que vio: tampoco');
      const r = await S30.seguirConPro(x.b, x.u, x.pm, 'month', { total: 3000 }), f = await fila(x.b);
      ok(r.ok && f.status === 'active' && f.p === 3000 && String(await cobrado(x.b)) === '3000', 'volver a Pro: se cobra 30.00 y queda aceptado', { r, f });
      await vence(x.b); await S40.procesar(x.b);
      ok(String(await cobrado(x.b)) === '3000,3000', 'sube el precio sin aviso: renueva a lo aceptado', await cobrado(x.b));
      await vence(x.b); await S20.procesar(x.b);
      ok(String(await cobrado(x.b)) === '3000,3000,2000' && (await fila(x.b)).p === 2000, 'una bajada entra sola en el próximo cobro', await cobrado(x.b)); }

    console.log('A2 · La subida: avisada 30 días antes, desde el cobro que se dijo');
    { const x = await activo(), otro = await activo({ st: 'canceling' }), lejos = await activo({ ciclo: 'year', p: 30000, dias: 200 }), cerca = await activo({ ciclo: 'year', p: 30000, dias: 40 });
      A.falla = true; await S40.avisarSubidasPro(); ok((await fila(x.b)).sig === null, 'el aviso no quedó: la subida no se anota');
      A.falla = false; await S40.avisarSubidasPro(); await S40.avisarSubidasPro();
      const mio = A.subidas.filter((z) => z.u === x.u), f = await fila(x.b), pl = await S40.planDe(x.b);
      ok(mio.length === 1 && mio[0].v.antes === '$30' && mio[0].v.monto === '$40', 'un solo aviso, a quien paga, con lo de hoy y lo nuevo', mio);
      ok(correos.filter((c) => c[0] === x.b).length === 1, 'y un correo');
      ok(f.sig === 4000 && f.desde - Date.now() > 29.9 * DIA && pl.cobro === 3000 && pl.sube?.monto === 4000 && Date.parse(pl.sube.dia) - Date.now() >= 30 * DIA, 'Tu plan: el próximo cobro es 30.00 y dice desde qué día son 40.00', { f, pl });
      ok(!A.subidas.some((z) => z.u === otro.u) && !A.subidas.some((z) => z.u === lejos.u), 'quien ya pidió Free y el anual que renueva en 200 días: nada todavía');
      const fc = await fila(cerca.b), pc = await S40.planDe(cerca.b);
      ok(fc.sig === 40000 && Math.abs(Date.parse(pc.sube?.dia) - fc.fin.getTime()) < 1000 && pc.cobro === 40000, 'el anual que renueva en 40 días: avisado para esa renovación', { fc, pc });
      await vence(x.b); await S40.procesar(x.b);
      ok(String(await cobrado(x.b)) === '3000' && (await fila(x.b)).sig === 4000, 'el cobro de antes de esa fecha sale a 30.00 y el aviso sigue en pie', await cobrado(x.b));
      await vence(x.b, true); await S40.procesar(x.b);
      const g = await fila(x.b); ok(String(await cobrado(x.b)) === '3000,4000' && g.p === 4000 && g.sig === null, 'desde la fecha avisada: 40.00, y queda aceptado', { g, c: await cobrado(x.b) });
      const y = await activo(); await S40.avisarSubidasPro(); await vence(y.b, true); await S20.procesar(y.b);
      ok(String(await cobrado(y.b)) === '2000', 'avisada la subida, el precio bajó antes: se cobra el de hoy, nunca más', await cobrado(y.b)); }

    console.log('A3 · Cambia la tarjeta o quien paga');
    { const x = await activo(); await S40.avisarSubidasPro(); const pm2 = `pm_fake_ppr_${RUN}_b`;
      await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated) values ($1, $2, 'visa', '1111', '12/30', true)`, [x.u, pm2]);
      const r = await S40.seguirConPro(x.b, x.u, pm2, 'month', undefined), f = await fila(x.b);
      ok(r.ok && f.p === 3000 && f.sig === 4000, 'otra tarjeta de la misma persona: su precio y su aviso siguen', { r, f });
      const pm3 = `pm_fake_ppr_${RUN}_c`, u3 = await persona(pm3); await db.query(`update businesses set owner_user_id = $2::uuid where id = $1`, [x.b, u3]); await S40.seguirConPro(x.b, u3, pm3, 'month', undefined);
      ok((await fila(x.b)).sig === null, 'paga otra persona: el aviso a la anterior no cuenta');
      await S40.avisarSubidasPro(); ok(A.subidas.filter((z) => z.u === u3).length === 1 && (await fila(x.b)).sig === 4000, 'y a ella se le avisa con su plazo'); }

    console.log('A4 · La prueba');
    { const x = await negocio(); await db.query(`insert into subscriptions (business_id, status, trial_started_at, trial_ends_at, payer_user_id) values ($1, 'trial', now() - interval '20 days', now() + interval '10 days', $2)`, [x.b, x.u]);
      ok((await fila(x.b)).p === null, 'sin tarjeta nadie aceptó ningún precio');
      const r = await S30.seguirConPro(x.b, x.u, x.pm, 'month', { total: 3000 }); ok(r.ok && (await fila(x.b)).p === 3000 && !(await cobrado(x.b)).length, 'elige seguir: aceptó 30.00 y no se cobra nada', r);
      const pl = await S40.planDe(x.b); ok(pl.cobro === 3000 && pl.precios.month === 3000 && pl.precios.year === 40000, 'sube antes del primer cobro: el suyo sigue siendo 30.00', pl);
      await db.query(`update subscriptions set trial_ends_at = now() - interval '1 minute' where business_id = $1`, [x.b]); await S40.procesar(x.b);
      ok(String(await cobrado(x.b)) === '3000', 'el primer cobro es el que vio', await cobrado(x.b)); }
    { const x = await activo({ st: 'past_due', dias: -1 }); const pl = await S40.planDe(x.b);
      ok(pl.cobro === 3000 && !(await S40.seguirConPro(x.b, x.u, x.pm, 'month', { total: 2000 })).ok, 'cobro fallido: enseña lo suyo y sin ese monto no cobra', pl);
      const r = await S40.seguirConPro(x.b, x.u, x.pm, 'month', { total: 3000 }); ok(r.ok && String(await cobrado(x.b)) === '3000', 'con lo que vio: se cobra eso', r); }

    console.log('A5 · Salir con el cobro fallido, y un cobro en camino');
    { const x = await activo({ st: 'past_due', dias: -1 }); await db.query(`insert into subscription_charges (business_id, city_id, period_start, cycle, amount_cents, pm, payer_user_id, idem_key) values ($1, 'hzl', now(), 'month', 3000, $2, $3, $4)`, [x.b, x.pm, x.u, `ppr-${RUN}-a`]);
      const n0 = P.cobros.length, r = await S30.pasarAFree(x.b, x.u); await S30.procesar(x.b);
      ok(r.ok && (await fila(x.b)).status === 'ended' && P.cobros.length === n0 && !(await q1(`select 1 as si from subscription_charges where business_id = $1 and status = 'pending'`, [x.b])), 'pasa a Free hoy, sin más intentos ni cobros pendientes', r);
      const y = await activo({ st: 'past_due', dias: -1 }); await db.query(`insert into subscription_charges (business_id, city_id, period_start, cycle, amount_cents, pm, payer_user_id, idem_key) values ($1, 'hzl', now(), 'month', 3000, $2, $3, $4)`, [y.b, y.pm, y.u, `ppr-${RUN}-b`]); await db.query(`update subscription_charges set sent_at = now() where business_id = $1`, [y.b]);
      ok(!(await S30.pasarAFree(y.b, y.u)).ok && (await fila(y.b)).status === 'past_due', 'con un cobro ya mandado al banco: se dice y se espera a que termine');
      const n1 = P.cobros.length, z = await S20.seguirConPro(y.b, y.u, y.pm, 'month', { total: 2000 }); ok(!z.ok && P.cobros.length === n1, 'ese cobro es por más de lo que vio: este toque no lo manda', z);
      const w = await negocio(); await db.query(`insert into subscriptions (business_id, status, cycle, payer_user_id, card_pm, price_cents, ended_at) values ($1, 'ended', 'month', $2, $3, 3000, now() - interval '1 day')`, [w.b, w.u, w.pm]);
      await db.query(`insert into subscription_charges (business_id, city_id, period_start, cycle, amount_cents, pm, payer_user_id, idem_key) values ($1, 'hzl', now(), 'month', 3000, $2, $3, $4)`, [w.b, w.pm, w.u, `ppr-${RUN}-c`]);
      const v = await S20.seguirConPro(w.b, w.u, w.pm, 'month', { total: 2000 }); ok(v.ok && String(await cobrado(w.b)) === '2000', 'uno anotado y sin mandar por más: se cierra y se cobra lo que vio', { v, c: await cobrado(w.b) });
      const k = await activo(); await db.query(`update subscriptions set price_cents = null where business_id = $1`, [k.b]); await db.query(`insert into subscription_charges (business_id, city_id, period_start, cycle, amount_cents, pm, payer_user_id, idem_key) values ($1, 'hzl', now() - interval '18 days', 'month', 3000, $2, $3, $4)`, [k.b, k.pm, k.u, `ppr-${RUN}-d`]); await db.query(`update subscription_charges set status = 'done', stripe_pi = $2 where business_id = $1`, [k.b, `pi_fake_ppr_${RUN}_d`]);
      await S40.avisarSubidasPro(); const f = await fila(k.b); ok(f.p === 3000 && f.sig === 4000, 'sin precio anotado: toma el de su último cobro y se le avisa igual', f); }

    console.log('B · Web y app de Negocios');
    fs.mkdirSync(CAP, { recursive: true });
    const antes = await q1(`select to_jsonb(s) as s from subscriptions s where business_id = $1`, [BIZ]), plan0 = (await q1(`select plan from business_stats_cache where business_id = $1`, [BIZ])).plan;
    const PED = (await q1(`select id::text from users where phone = '+1${TEL}'`)).id, pmP = `pm_fake_ppr_${RUN}_p`;
    await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated) values ($1, $2, 'visa', '4242', '12/30', true)`, [PED, pmP]);
    try {
      await db.query(`delete from subscriptions where business_id = $1`, [BIZ]);
      await db.query(`insert into subscriptions (business_id, status, cycle, payer_user_id, card_pm, price_cents, price_next_cents, price_next_from, current_period_end) values ($1, 'active', 'month', $2, $3, 1200, 1499, now() + interval '30 days', now() + interval '12 days')`, [BIZ, PED, pmP]);
      await db.query(`update business_stats_cache set plan = 'pro' where business_id = $1`, [BIZ]);
      br = await chromium.launch();
      const entrar = async (o) => { const p = await (await br.newContext(o)).newPage(); await p.goto(B + '/entrar'); await db.query('delete from otp_codes');
        const api = (u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
        const a = await api('/api/cuenta/codigo', { telefono: TEL }); await api('/api/cuenta/verificar', { telefono: TEL, codigo: a.codigoPrueba }); return p; };
      const tel = devices['iPhone 13'], web = await entrar(tel), app = await entrar({ ...tel, userAgent: tel.userAgent + ' TLApp/negocio/ios/1.0.0 (101)' }), desk = await entrar({ viewport: { width: 1360, height: 900 } });
      const U = `${B}/panel/${BIZ}`, texto = async (p) => (await p.locator('body').innerText()).replace(/^Pro · \$[\d.,]+$/gm, ''); // los recibos sí se ven en la app
      for (const [n, p] of [['m', web], ['d', desk]]) { await p.goto(`${U}/cobros/plan`); await p.getByText(/tu plan cuesta \$14\.99/).first().waitFor(); const t = await texto(p);
        ok(/\$12\/mes/.test(t), `web (${n}): enseña los 12.00 que paga y la subida a 14.99`, t.slice(0, 300)); await p.screenshot({ path: `${CAP}ppr-web-pro-${n}.png`, fullPage: true }); }
      await app.goto(`${U}/cobros/plan`); await app.getByRole('button', { name: 'Pasar a Free' }).first().waitFor(); let t = await texto(app);
      ok(/El precio de tu plan cambia desde el cobro del/.test(t) && !/cuesta|\$14\.99|\$12|Cambiar la tarjeta|anual/i.test(t), 'app: qué plan tienes, que el precio cambia y desde cuándo; sin montos ni compra', t); await app.screenshot({ path: `${CAP}ppr-app-pro-m.png`, fullPage: true });
      await app.getByRole('button', { name: 'Pasar a Free' }).first().click(); await app.getByRole('button', { name: 'Sí, pasar a Free' }).first().waitFor(); await app.screenshot({ path: `${CAP}ppr-app-salir-m.png`, fullPage: true });
      await app.getByRole('button', { name: 'Sí, pasar a Free' }).first().click(); await app.getByText(/pasas a Free/).first().waitFor();
      ok((await fila(BIZ)).status === 'canceling', 'app: cancelar sí se puede, con su confirmación');
      await db.query(`update subscriptions set status = 'ended', ended_at = now(), current_period_end = null where business_id = $1`, [BIZ]); await db.query(`update business_stats_cache set plan = 'free' where business_id = $1`, [BIZ]);
      await app.goto(`${U}/cobros/plan`); await app.getByText('Tu plan: Gratis. Aquí ves lo que incluye.').first().waitFor(); ok(true, 'app en Free: el texto neutro y lo que incluye'); await app.screenshot({ path: `${CAP}ppr-app-free-m.png`, fullPage: true });
      const VENDE = /\b(?:con|ver|volver a|empieza|prueba) pro\b|\bes(?: parte)? de pro\b|\bsolo pro\b|\$14\.99|\$149\.90|días de pro/i, malas = [], hrefs = new Set(['', '/pedidos', '/mensajes', '/pagina', '/vendes', '/mas', '/cobros', '/cobros/plan', '/resenas', '/eventos', '/reservas', '/cupones', '/novedades', '/equipo', '/compa', '/jobs']);
      let vistas = 0;
      for (const h of hrefs) { const r = await app.goto(U + h); await app.waitForLoadState('networkidle').catch(() => undefined); if (!r || r.status() !== 200) continue; vistas++;
        for (const a of await app.locator(`a[href^="/panel/${BIZ}/"]`).evaluateAll((L) => L.map((x) => x.getAttribute('href')))) if (hrefs.size < 40) hrefs.add(a.replace(`/panel/${BIZ}`, '').split('?')[0]);
        const l = (await texto(app)).split('\n').filter((z) => VENDE.test(z)); if (l.length) malas.push([h, l.slice(0, 3)]); }
      ok(vistas >= 8 && !malas.length, `app en Free: ninguna de las ${vistas} secciones ofrece Pro`, malas);
      await web.goto(`${U}/cobros/plan`); ok(await web.getByRole('button', { name: /Pro · \$14\.99/ }).first().waitFor().then(() => true, () => false), 'web en Free: se puede volver a Pro');
      await app.goto(`${B}/publica`); await app.waitForLoadState('networkidle').catch(() => undefined); t = await texto(app); await web.goto(`${B}/publica`); await web.waitForLoadState('networkidle').catch(() => undefined);
      ok(!/\bPro\b/.test(t), 'el alta en la app no ofrece Pro', t.split('\n').filter((z) => /\bPro\b/.test(z)));
    } finally {
      await db.query(`delete from subscriptions where business_id = $1`, [BIZ]);
      if (antes) await db.query(`insert into subscriptions select * from jsonb_populate_record(null::subscriptions, $1::jsonb)`, [antes.s]);
      await db.query(`update business_stats_cache set plan = $2 where business_id = $1`, [BIZ, plan0]);
      await db.query(`update payment_methods set status = 'removed' where stripe_pm_id = $1`, [pmP]).catch(() => undefined);
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update subscription_charges set status = 'failed', last_error = 'prueba' where business_id like $1 and status = 'pending'`, [MIOS + '%']).catch(() => undefined); await db.query(`update subscriptions set status = 'ended', ended_at = now() where business_id like $1`, [MIOS + '%']).catch(() => undefined); await br?.close(); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} pro-precio: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
