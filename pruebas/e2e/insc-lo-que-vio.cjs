// 23 dic · Seguridad · S-48 y S-62 · Inscripciones: se cobra y se cancela lo que la persona vio al tocar. Si el precio, la matrícula o lo que cuesta cancelar cambió mientras
// miraba, el servidor no hace nada, dice cómo queda ahora y vuelve a preguntar. Primero el motor (dos veces cada caso) y después, en el navegador, la hoja de cancelar y la pantalla de inscribirse.
// Precondiciones propias (su escuela, su curso y sus personas): corre dos veces seguidas. Uso: node pruebas/e2e/insc-lo-que-vio.cjs (la app y la base arriba). Escribe «✓ …» o «✗ …».
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ENT = require('../lib/entorno.cjs');
const { arnes } = require('../lib/sq2-comun.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const CAP = path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });

(async () => {
  const H = arnes(), { P, q1, db, ok, igual } = H, I = cargarApp('apps/web/lib/inscripciones.ts'); let b = null;
  try {
    const dueno = await H.persona('Duena'), E = (await H.negocio('NEG-EDU', dueno, null, 'pro')).id;
    const dia = async (n) => (await q1(`select ((now() at time zone 'America/New_York')::date + $1::int)::text as d`, [n])).d;
    const item = async (k) => (await q1(`insert into items (business_id, module, name, price_cents, deposit_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Lo que vio","en":"What they saw"}'::jsonb, 24000, 0, $2, '{"plan_n":3}'::jsonb, true, 'live') returning id::text`, [E, k])).id;
    const grupo = async (it, ini) => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, purpose) values ($1, 'hzl', $2::bigint, '{"es":"Grupo","en":"Group"}'::jsonb, $3::date, $3::date + 60, 9, 'insc') returning id::text`, [E, it, ini])).id;
    const curso = await item('curso'), g = await grupo(curso, await dia(10));
    const pide = async (visto, x = {}) => { const u = await H.persona('Alumna'); return { u, r: await I.inscribirme(u, E, { svc: curso, grupo: g, para: 'yo', clave: crypto.randomUUID(), visto, ...x }, 'pruebas', null) }; };
    const cuantas = async (u) => H.n1(`select count(*)::int as n from operations where user_id = $1`, [u]);
    const cupo = async () => (await q1(`select seats_booked as n from class_groups where id = $1::bigint`, [g])).n;

    console.log('1 · Al inscribirse');
    const antes = await cupo();
    for (const [que, visto, x] of [['subió el precio', { total: 20000, deposito: 0 }], ['la pantalla no mandó lo que enseñó', undefined], ['subió cada pago del plan', { total: 24000, deposito: 0, cuota: 7000 }, { plan: true }]]) {
      const { u, r } = await pide(visto, x);
      ok(r.ok === false && r.precio === true && /\$240\.00/.test(r.msg.es) && /\$240\.00/.test(r.msg.en) && await cuantas(u) === 0 && await cupo() === antes, `${que}: no se guarda nada, no toma cupo y dice el precio de ahora (${r.msg?.es})`);
    }
    const igualP = await pide({ total: 24000, deposito: 0, cuota: 8000 }, { plan: true }); ok(igualP.r.ok && !igualP.r.bajo, 'con lo mismo que vio, entra');
    const bajo = await pide({ total: 30000, deposito: 0 }); ok(bajo.r.ok && bajo.r.bajo === true && (await q1(`select total_cents as t from operations where number = $1`, [bajo.r.numero])).t === 24000, 'si bajó, entra con el menor y se dice');
    const clave = crypto.randomUUID(), d1 = await I.inscribirme(igualP.u, E, { svc: curso, grupo: g, para: 'otro', clave, visto: { total: 24000, deposito: 0 } }, 'pruebas', null);
    const d2 = await I.inscribirme(igualP.u, E, { svc: curso, grupo: g, para: 'otro', clave, visto: { total: 1, deposito: 0 } }, 'pruebas', null);
    ok(d1.ok && d2.ok && d1.numero === d2.numero, 'el mismo toque dos veces contesta la misma inscripción');

    // La tarjeta pide verificar con el banco (3-D Secure) y, antes de volver, la escuela sube la matrícula: lo que queda retenido es lo de ahora, no lo que el banco verificó antes.
    {
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, true) on conflict do nothing`, [E, `acct_sim_${E}`]);
      const cm = await item('curso'), gm = await grupo(cm, await dia(12)), u = await H.persona('Banco'), clv = crypto.randomUUID();
      const sube = (c) => db.query(`update items set deposit_cents = $2 where id = $1::bigint`, [cm, c]); await sube(5000);
      const toca = (m) => I.inscribirme(u, E, { svc: cm, grupo: gm, para: 'yo', clave: clv, pm: 'pm_sim_visa_3184', visto: { total: 24000, deposito: m } }, 'pruebas', null);
      const r1 = await toca(5000); ok(r1.ok === false && !!r1.verificar, `la tarjeta pide verificar $50 (${r1.msg?.es})`);
      await db.query(`update sim_intents set status = 'requires_capture' where id = $1`, [r1.verificar.pi]); await sube(9000);
      const r2 = await toca(5000); ok(r2.ok === false && r2.precio === true && /\$90\.00/.test(r2.msg.es), 'al volver, la matrícula subió: se dice y no se inscribe');
      const r3 = await toca(9000); ok(r3.ok === false && r3.verificar?.pi !== r1.verificar.pi && r3.verificar?.monto === 9000, 'confirma lo nuevo: el banco verifica los $90, no se reusa la de $50');
      if (r3.verificar) await db.query(`update sim_intents set status = 'requires_capture' where id = $1`, [r3.verificar.pi]);
      const r4 = r3.verificar ? await toca(9000) : r3;
      const p = r4.ok ? await q1(`select p.amount_cents as a, s.amount_cents as real from payments p join operations o on o.id = p.operation_id join sim_intents s on s.id = p.stripe_payment_intent where o.number = $1`, [r4.numero]) : null;
      igual([r4.ok, p?.a, p?.real], [true, 9000, 9000], 'lo anotado es lo que de verdad quedó retenido');
      ok((await q1(`select status as s from sim_intents where id = $1`, [r1.verificar.pi])).s === 'canceled' || (await q1(`select status as s from payment_actions where pi = $1`, [r1.verificar.pi])).s === 'soltada', 'y la retención de $50 se soltó');
      // Y si ahora no se cobra matrícula, la que el banco verificó tampoco se queda en la tarjeta.
      const u2 = await H.persona('Banco2'), c2 = crypto.randomUUID(), t2 = (m, pm) => I.inscribirme(u2, E, { svc: cm, grupo: gm, para: 'yo', clave: c2, pm, visto: { total: 24000, deposito: m } }, 'pruebas', null);
      const b1 = await t2(9000, 'pm_sim_visa_3184'); await db.query(`update sim_intents set status = 'requires_capture' where id = $1`, [b1.verificar.pi]); await sube(0);
      const b2 = await t2(0, null); ok(b2.ok && (await q1(`select status as s from payment_actions where pi = $1`, [b1.verificar.pi])).s === 'soltada', 'la matrícula se quitó: se inscribe y la retención verificada se suelta');
    }

    console.log('2 · Al cancelar');
    const op = async (u, k, st, ini, { pago = null, extra = {} } = {}) => {
      const num = `I-9${String(Date.now()).slice(-6)}${crypto.randomInt(10, 99)}`;
      const id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, party_size, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, is_test, confirmed_at, respond_by)
        values ($1, 'enrollment', 'hzl', $2, $3, $4::text, $5::jsonb, 1, 24000, 24000, 5000, 'app', $6::text, $7, true, case when $4::text = 'confirmed' then now() end, case when $4::text = 'pending' then now() + interval '1 day' end) returning id::text`,
        [num, E, u, st, JSON.stringify({ rubro: 'edu', k, for: 'yo', item_id: curso, group_id: null, starts_on: ini, svc: { es: 'Curso', en: 'Course' }, price_cents: 24000, mat_cents: 5000, mat_app: 5000, ...extra }), pago, crypto.randomUUID()])).id;
      if (pago) await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, simulated, held_at, captured_at) values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', $4, 5000, 5000, 0, $5::text, true, now(), case when $5::text = 'captured' then now() end)`, [id, u, E, `pi_sim_s62_${id}`, pago]);
      return { num, id };
    };
    const est = async (o) => { const r = await q1(`select status as s, status_detail as d, details->>'perdio' as p from operations where id = $1::bigint`, [o.id]); return [r.s, r.p, r.d]; };
    const confirma = async (o) => { await db.query(`update operations set status = 'confirmed', pay_status = 'captured', confirmed_at = now(), respond_by = null where id = $1::bigint`, [o.id]); await db.query(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [o.id]); };
    for (const vez of [1, 2]) {
      const u = await H.persona('Cancela'), o = await op(u, 'curso', 'pending', await dia(0), { pago: 'held' });
      await confirma(o); // la escuela confirma con la hoja abierta
      const r = await I.inscCliente(u, o.num, 'cancelar', { cents: 0, baja: false });
      ok(r.ok === false && r.cambio === true && /\$50/.test(r.msg.es) && /\$50/.test(r.msg.en), `vio «gratis» y ya cuesta $50: no se cancela y se dice (vez ${vez})`);
      igual((await est(o)).slice(0, 2), ['confirmed', null], 'la inscripción sigue igual');
      const r2 = await I.inscCliente(u, o.num, 'cancelar', { cents: 5000, baja: false });
      ok(r2.ok && r2.quedo === true, 'con los $50 a la vista, sí cancela'); igual((await est(o)).slice(0, 2), ['cancelled', 'true'], 'y la escuela se queda la matrícula, como decía');
    }
    { const u = await H.persona('Mensual'), o = await op(u, 'mes', 'confirmed', await dia(0));
      const r = await I.inscCliente(u, o.num, 'cancelar', { cents: 0, baja: false }); ok(r.ok === false && r.cambio === true && /pide la baja/.test(r.msg.es), 'una mensual que confirmaron mientras tanto: no se pide la baja sin decirlo'); igual((await est(o)).slice(0, 2), ['confirmed', null], 'y sigue igual');
      const r2 = await I.inscCliente(u, o.num, 'cancelar', { cents: 0, baja: true }); ok(r2.ok && r2.baja === true && (await est(o))[2] === 'cancel_req', 'con «pedir la baja» a la vista, se pide'); }
    { const u = await H.persona('Vieja'), o = await op(u, 'curso', 'confirmed', await dia(0), { pago: 'captured' });
      const r = await I.inscCliente(u, o.num, 'cancelar'); ok(r.ok === false && r.cambio === true && (await est(o))[0] === 'confirmed', 'una pantalla que no dice lo que enseñó no pierde la matrícula en silencio');
      const o2 = await op(u, 'curso', 'pending', await dia(5)); const g0 = await I.inscCliente(u, o2.num, 'cancelar'); ok(!g0.ok && g0.cambio === true && /gratis/.test(g0.msg.es) && (await I.inscCliente(u, o2.num, 'cancelar', { cents: 5000, baja: false })).ok, 'gratis: se dice y se vuelve a preguntar; y si vio $50 y ahora es gratis, se cancela gratis'); }

    console.log('3 · La hoja, en el teléfono y en la computadora');
    b = await chromium.launch();
    for (const [lang, w, que] of [['es', 390, 'm'], ['en', 1280, 'd-en']]) {
      const u = await H.persona('Hoja'), o = await op(u, 'curso', 'pending', await dia(0), { pago: 'held' });
      const c = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 } }), es = lang === 'es';
      await c.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]);
      const p = await c.newPage(); p.setDefaultTimeout(12000);
      await p.goto(`${ENT.B}/insc/${o.num}`, { waitUntil: 'networkidle' });
      await p.getByRole('button', { name: es ? 'Cancelar la inscripción' : 'Cancel the enrollment' }).filter({ visible: true }).first().click();
      const hoja = p.getByRole('dialog'), si = hoja.getByRole('button', { name: es ? 'Sí, cancelar' : 'Yes, cancel' });
      ok(/es gratis|it is free/.test(await hoja.innerText()), `${que}: la hoja dice que es gratis`);
      await confirma(o); await si.click();
      await hoja.getByText(es ? /Ya empezó: la matrícula de \$50/ : /It already started: the \$50/).waitFor();
      ok(/Cancelar ahora cuesta \$50|Canceling now costs \$50/.test(await hoja.getByRole('alert').innerText()) && (await est(o))[0] === 'confirmed', `${que}: no canceló; la hoja sigue abierta con el costo nuevo`);
      await p.screenshot({ path: path.join(CAP, `s62-${que}.png`) });
      await si.click(); await p.getByText(es ? /se quedó con/ : /kept the \$50/).filter({ visible: true }).first().waitFor();
      igual((await est(o)).slice(0, 2), ['cancelled', 'true'], `${que}: al confirmar otra vez, se cancela con ese costo`);
      await c.close();
    }

    console.log('4 · La pantalla de inscribirse, con una tarjeta que el banco pide confirmar');
    for (const [lang, w, que] of [['es', 390, 'teléfono'], ['en', 1280, 'computadora']]) {
      const es = lang === 'es', T = (a, z) => (es ? a : z), u = await H.persona('Pantalla'), it = await item('curso'), gr = await grupo(it, await dia(14));
      const sube = (n) => db.query(`update items set deposit_cents = $2 where id = $1::bigint`, [it, n]); await sube(5000);
      await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '3184', '12/30', true, true)`, [u, `pm_sim_visa_3184_${crypto.randomBytes(4).toString('hex')}`]);
      const c = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 } });
      await c.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]);
      const p = await c.newPage(); p.setDefaultTimeout(15000);
      await p.goto(`${ENT.B}/n/${E}/inscribirme?svc=${it}&grupo=${gr}`, { waitUntil: 'networkidle' });
      const barra = p.locator('[data-screen-label="Inscripción · barra"]');
      if (w < 600) for (let k = 0; k < 2; k++) { await barra.getByRole('button', { name: 'Continuar' }).click(); await p.waitForTimeout(300); }
      const envia = w < 600 ? barra.getByRole('button') : p.getByRole('button', { name: 'Send request' }).filter({ visible: true }).first();
      const banco = p.getByRole('dialog').getByRole('button', { name: T('Confirmar con mi banco', 'Confirm with my bank') });
      const suyas = async () => (await db.query(`select a.base_idem as base, a.status as st, s.status as sim, s.amount_cents as c from payment_actions a join sim_intents s on s.id = a.pi where a.user_id = $1 order by s.amount_cents`, [u])).rows;
      await envia.click(); await banco.waitFor(); await sube(9000); // la escuela sube la matrícula con la hoja del banco abierta
      await banco.click(); await p.getByText(/\$90\.00/).filter({ visible: true }).first().waitFor();
      ok(!/\/insc\//.test(p.url()) && !(await q1(`select 1 as x from operations where user_id = $1`, [u])), `${que}: el banco confirmó $50, la matrícula subió: se dice y no se inscribe`);
      await p.waitForTimeout(1200); await envia.click(); await banco.waitFor(); await banco.click(); await p.waitForURL(/\/insc\//);
      const v = await suyas(), vivas = v.filter((x) => x.sim === 'requires_capture');
      igual([v.length, new Set(v.map((x) => x.base.replace(/\d+$/, ''))).size, vivas.length, vivas[0]?.c], [2, 1, 1, 9000], `${que}: la pantalla no cambió la clave y queda UNA retención, la de $90 (${JSON.stringify(v)})`);
      await c.close();
    }
  } catch (x) { H.cae(x); }
  if (b) await b.close();
  await H.fin();
})();
