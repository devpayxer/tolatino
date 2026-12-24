// Decisión DE «lo vivo», subida 2, pantallas · Lo que se ve cuando un negocio se va o se pide borrar una cuenta, por las PANTALLAS reales (teléfono 393 y escritorio 1360):
//   1. Super Admin › suspender: antes de confirmar, los números de lo que va a pasar; después, la base hizo exactamente eso.
//   2. 360 › Dinero: todas las causas de la pausa; pausar con el negocio suspendido y sin cuenta de cobro; «Reanudar» quita solo la del equipo y dice que sigue en pausa.
//   3. Aplicar un borrado de cuenta: los números antes y lo que pasó después. Sin permiso, en otra ciudad o sobre lo suyo, no hay números.
//   4. El cliente: la franja con su dinero y la hoja de cancelar que dice que todo vuelve (fiesta, noche, inscripción, viaje, evento privado y cita); la cita se cancela y vuelve entera.
//   5. Con operaciones.partes_vivas encendido (y al final como estaba): el negocio que acepta y el equipo leen su texto; el negocio, sin el porqué.
// Crea sus negocios, personas y operaciones. Uso: node pruebas/e2e/vivo-pantallas.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const X = require('../lib/citas-negocio-base.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(X.ENT.RAIZ, 'apps/web/node_modules/pg'));
const { sql, cita, B } = X;
let n = 0; const ok = (c, m, d) => { if (!c) throw new Error('ASSERT ' + m + (d === undefined ? '' : ' → ' + String(d).slice(0, 900))); n++; console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1360, height: 900 } }];
const DELATA = /suspend|sancion|fraud|cerr[óo] su|borrando|deleted/i, FLAG = 'operaciones.partes_vivas';
const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [], pool = new Pool({ connectionString: X.ENT.DBURL, max: 2 }), flag = sql(`select enabled from feature_flags where key = '${FLAG}'`); let staff = [], sin = null;
  const abrir = async (quien, v, url, lang = 'es') => {
    const { k: _k, ...o } = v, ctx = await br.newContext({ ...o, storageState: await quien.p.context().storageState() });
    await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(`${url}: ${e.message}`));
    await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); return { p, fin: () => ctx.close() };
  };
  const foto = (p, x) => (FOTOS ? p.screenshot({ path: `${FOTOS}/${x}.png` }) : null);
  const boton = (p, t) => p.locator('button:visible, [role=button]:visible').filter({ hasText: t instanceof RegExp ? t : new RegExp(`^${t}$`) });
  const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
  const dice = async (p, t, m) => ok(await espera(async () => (t instanceof RegExp ? t.test(await texto(p)) : (await texto(p)).includes(t))), m, await texto(p));
  const previo = async (p) => { const l = p.locator('[data-previo]:visible'); await l.waitFor(); return (await l.innerText()).replace(/\s+/g, ' '); };
  const confirmar = async (p, motivo, cta) => { await p.locator('textarea:visible').last().fill(motivo); await boton(p, cta).last().click(); };
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Adela = await X.persona(br, 'Adela'), Elena = await X.persona(br, 'Elena'), Rita = await X.persona(br, 'Rita'), Luis = await X.persona(br, 'Luis');
    staff = [Adela, Elena, Rita];
    sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${Adela.id}', 'admin', '{}', 'active', '${Adela.id}'), ('${Elena.id}', 'admin', '{}', 'active', '${Adela.id}'), ('${Rita.id}', 'ciudad', '{rdg}', 'active', '${Adela.id}');
      insert into staff_mfa_pruebas (phone, note) select phone, 'vivo-pantallas' from users where id in ('${Adela.id}', '${Elena.id}', '${Rita.id}') on conflict do nothing`);
    for (const s of staff) await X.entrar(s.p, s.tel); // otra sesión, ya con el rol
    const estado = (b, st) => sql(`update businesses set status = '${st}', status_reason = ${st === 'active' ? 'null' : "'Fraude'"}, status_at = now() where id = '${b}'`);
    const flagA = (v) => sql(`update feature_flags set enabled = ${v} where key = '${FLAG}'`);

    console.log('1 · Suspender: los números antes, y lo que pasó después');
    const N = X.negocio('NEG-HOGAR', 'vivo', Dora), nom = sql(`select name from businesses where id = '${N.id}'`);
    const p1 = cita(N.id, Ana, 'hogar', { d: 4, h: 10 }, { status: 'pending', dep: 3000, pago: 'held' }), p2 = cita(N.id, Ana, 'hogar', { d: 5, h: 10 }, { status: 'pending', dep: 2000, pago: 'held' });
    sql(`update operations set confirmed_at = null, answered_at = null, respond_by = now() + interval '1 day' where number in ('${p1}', '${p2}')`);
    const viva = cita(N.id, Ana, 'hogar', { d: 0, h: 23 }, { dep: 5000 }), enDisputa = cita(N.id, Ana, 'hogar', { d: 6, h: 10 }, { dep: 4000 });
    sql(`update operations set scheduled_at = now() + interval '40 minutes' where number = '${viva}'`); // dentro del plazo: la política normal se la queda
    sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, simulated) select 'dp_sim_vp_' || p.id, p.id, p.operation_id, p.business_id, 'hzl', 4000, true from payments p where p.operation_id = ${X.deOp(enDisputa)}`);
    const pideSusp = async (v) => { const a = await abrir(Adela, v, `/admin/negocios/${N.id}`); await boton(a.p, 'Suspender').first().click(); return a; };
    for (const v of VISTAS) {
      const a = await pideSusp(v), t = await previo(a.p);
      ok(/2 cosas sin aceptar o sin empezar: se sueltan \$50 retenidos\./.test(t), `${v.k}: cuánto se cancela y cuánto vuelve`, t);
      ok(/2 cosas ya aceptadas se terminan o se cancelan como siempre \(\$90 cobrados\)/.test(t), `${v.k}: qué queda vivo`, t);
      ok(/EN DISPUTA 1 con el banco/.test(t) && /PAGOS AL BANCO Quedan en pausa/.test(t), `${v.k}: la disputa y la pausa de los pagos`, t);
      await foto(a.p, `suspender-${v.k}`);
      if (v.k === 'telefono') { await a.fin(); continue; }
      await confirmar(a.p, 'Fraude en revisión', 'Confirmar');
      ok(await espera(() => sql(`select status from businesses where id = '${N.id}'`) === 'suspended'), 'se suspende'); await a.fin();
    }
    ok(await espera(() => X.op(p1, 'status') === 'cancelled' && X.op(p2, 'status') === 'cancelled' && X.pago(p1) === 'released|0' && X.pago(p2) === 'released|0'), 'se cancelaron las dos y se soltaron los $50');
    ok(X.op(viva, 'status') === 'confirmed' && X.op(enDisputa, 'status') === 'confirmed' && X.pago(enDisputa) === 'captured|0', 'lo aceptado y lo que está en disputa siguen igual');
    { const e = await abrir(Rita, VISTAS[1], `/admin/negocios/${N.id}`); ok(!(await texto(e.p)).includes('QUÉ VA A PASAR') && (await boton(e.p, 'Suspender').count()) === 0, 'otra ciudad: nada'); await e.fin(); }

    console.log('2 · Las causas de la pausa');
    const din = (v, b = N.id, lang = 'es') => abrir(Adela, v, `/admin/negocios/${b}?tab=din`, lang);
    { const a = await din(VISTAS[0]); await dice(a.p, 'El negocio está suspendido', 'sale la causa de la suspensión'); await dice(a.p, 'Vuelven solos al restaurar el negocio.', 'y cómo se quita');
      ok((await boton(a.p, 'Reanudar pagos').count()) === 0, 'sin pausa del equipo no se ofrece reanudar'); await boton(a.p, 'Pausar pagos').click(); await confirmar(a.p, 'Disputa abierta con el banco', 'Pausar');
      ok(await espera(() => sql(`select count(*) from payout_holds where business_id = '${N.id}' and released_at is null`) === '2'), 'con el negocio suspendido también se pausa: dos causas'); await a.fin(); }
    for (const v of VISTAS) for (const lang of ['es', 'en']) { const a = await din(v, N.id, lang); await dice(a.p, lang === 'es' ? /Pausa del equipo.*Adela.*Disputa abierta con el banco.*Son dos causas/ : /Paused by the team.*Adela.*There are two causes/, `${v.k} ${lang}: las dos causas, con quién y por qué`);
      await a.p.getByText(lang === 'es' ? 'Pausa del equipo' : 'Paused by the team', { exact: true }).first().scrollIntoViewIfNeeded(); await foto(a.p, `dinero-dos-causas-${v.k}-${lang}`); await a.fin(); }
    { const a = await din(VISTAS[1]); await boton(a.p, 'Reanudar pagos').click(); await dice(a.p, 'Sigue en pausa porque el negocio está suspendido.', 'antes de reanudar dice que sigue en pausa'); await foto(a.p, 'dinero-reanudar-escritorio');
      await confirmar(a.p, 'Se resolvió la disputa.', 'Reanudar'); await dice(a.p, /Sigue en pausa porque el negocio está suspendido: los pagos vuelven al restaurarlo/, 'y lo repite al quitarla');
      ok(sql(`select string_agg(cause, ',') from payout_holds where business_id = '${N.id}' and released_at is null`) === 'suspension' && sql(`select payouts_paused from stripe_accounts where business_id = '${N.id}'`) === 't', 'solo se quitó la del equipo'); await a.fin(); }
    sin = X.negocio('NEG-HOGAR', 'sincuenta', Luis); sql(`delete from stripe_accounts where business_id = '${sin.id}'`);
    { const a = await din(VISTAS[0], sin.id); await boton(a.p, 'Pausar pagos').click(); await confirmar(a.p, 'Sospecha de fraude', 'Pausar'); ok(await espera(() => sql(`select count(*) from payout_holds where business_id = '${sin.id}' and released_at is null`) === '1'), 'sin cuenta de cobro también se pausa');
      await dice(a.p, 'Pausa del equipo', 'y se ve'); await a.fin(); }

    console.log('3 · Aplicar un borrado de cuenta');
    const N2 = X.negocio('NEG-BELL', 'otro', Dora), q1 = cita(N2.id, Luis, '', { d: 4, h: 12 }, { status: 'pending', dep: 2500, pago: 'held' }), q2 = cita(N2.id, Luis, '', { d: 5, h: 12 }, { dep: 1500 });
    sql(`update operations set confirmed_at = null, answered_at = null, respond_by = now() + interval '1 day' where number = '${q1}'`);
    const cs = X.primero(sql(`insert into sensitive_changes (type, target_kind, target_id, city_id, reason, requested_by) values ('deleteUser', 'user', '${Luis.id}', 'hzl', 'Lo pidió por correo', '${Elena.id}') returning id`));
    const caso = X.primero(sql(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('cambio', 'sensitive_change', '${cs}', 'hzl') returning id`));
    for (const v of VISTAS) {
      const a = await abrir(Adela, v, `/admin/colas?caso=${caso}`); await boton(a.p, 'Aplicar cambio').first().click(); const t = await previo(a.p);
      ok(/1 cosa sin aceptar o sin empezar: se sueltan \$25 retenidos\./.test(t) && /1 cosa ya aceptada se termina o se cancela como siempre \(\$15 cobrados\)/.test(t) && /EN DISPUTA Ninguna/.test(t) && /SU NEGOCIO 1 se queda sin dueño/.test(t), `${v.k}: los números del borrado`, t);
      await foto(a.p, `borrado-${v.k}`);
      if (v.k === 'escritorio') { await confirmar(a.p, 'Confirmado con la persona', 'Aplicar'); ok(await espera(() => X.op(q1, 'status') === 'cancelled' && X.pago(q1) === 'released|0'), 'se aplica: lo no aceptado se canceló y se soltó'); ok(X.op(q2, 'status') === 'confirmed', 'lo aceptado sigue'); }
      await a.fin();
    }

    console.log('4 · El cliente: la franja y la hoja de cancelar');
    const nueva = (kind, pre, cuando, det, o = {}) => {
      const num = `${pre}-${970000000 + Math.floor(Math.random() * 9999999)}`;
      const id = X.primero(sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, night_date, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, confirmed_at, answered_at, client_key, is_test)
        values ('${num}', '${kind}', 'hzl', '${N.id}', '${Ana.id}', 'confirmed', now() + interval '${cuando}', 120, 4, ${o.noche ?? 'null'}, '${JSON.stringify({ svc: { es: 'Servicio VP', en: 'Service VP' }, ...det })}'::jsonb, 20000, 20000, 5000, 'app', 'captured', now() - interval '1 day', now() - interval '1 day', gen_random_uuid(), true) returning id`));
      sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('pi_sim_vp_${id}', 5000, 'acct_sim_${N.id}', 'succeeded', 5000, 'pm_sim_visa_4242');
        insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        values (${id}, '${Ana.id}', '${N.id}', 'hzl', '${o.pago ?? 'deposit'}', 'card', 'pi_sim_vp_${id}', 5000, 5000, 0, 'captured', 'visa', '4242', now(), now(), true)`);
      return { num, id };
    };
    estado(N.id, 'active');
    const dia = (k) => sql(`select ((now() at time zone '${X.TZ}')::date + ${k})::text`);
    const evp = nueva('private_event', 'EP', '10 hours', { occ: 'familia', area: 'salon', horas: 2, bud: '30', menu: { k: 'buffet', es: 'Buffet', en: 'Buffet', cents: 2000 }, ext: [] });
    sql(`set session_replication_role = replica; insert into private_event_quotes (operation_id, business_id, city_id, version, kind, starts_at, duration_min, party_size, lines, subtotal_cents, tax_bp, tax_cents, total_cents, deposit_pct, deposit_cents, cancel_h, valid_until)
      select id, business_id, city_id, 1, 'quote', scheduled_at, 120, 4, '[{"es":"Buffet","en":"Buffet","cents":20000}]'::jsonb, 20000, 0, 0, 20000, 25, 5000, 72, now() + interval '1 day' from operations where id = ${evp.id};
      insert into private_event_acceptances (quote_id, operation_id, kind, user_id) select id, operation_id, kind, '${Ana.id}' from private_event_quotes where operation_id = ${evp.id}`);
    const C = [
      ['fiesta', `/fiesta/${nueva('party', 'F', '2 days', { k: 'fecha', terms: { cancel: 30 } }).num}`, /Cancelar la fecha/],
      ['noche', `/noche/${nueva('night', 'N', '3 hours', { k: 'mesa', arrive: 600, cut: -2000, item: '0' }, { noche: `(now() at time zone '${X.TZ}')::date` }).num}`, /Cancelar la reserva/],
      ['inscripcion', `/insc/${nueva('enrollment', 'I', '-1 days', { k: 'curso', rubro: 'edu', for: 'yo', starts_on: dia(-1), ends_on: dia(60), price_cents: 20000, mat_cents: 5000 }).num}`, /Cancelar la inscripción/],
      ['viaje', `/viaje/${nueva('trip', 'V', '10 hours', { k: 'asiento', adults: 1, cobroMitad: 0 }, { pago: 'full' }).num}`, /Cancelar el viaje/],
      ['privado', `/privado/${evp.num}`, /Cancelar el evento/], ['cita', `/cita/${viva}`, /^Cancelar cita$/]];
    const hoja = async (p, b) => { await boton(p, b).first().click(); const d = p.locator('[role=dialog]:visible').last(); await d.waitFor(); return (await d.innerText()).replace(/\s+/g, ' '); };
    for (const [k, url, b] of C) { const a = await abrir(Ana, VISTAS[0], url), t = await hoja(a.p, b); ok(/Faltan menos de|Ya pasaron las|Ya empezó/.test(t) && !/no te cuesta nada/.test(t), `${k}: con el negocio activo, la política de siempre`, t); await a.fin(); }
    estado(N.id, 'suspended');
    for (const v of VISTAS) for (const [k, url, b] of C) {
      const a = await abrir(Ana, v, url), f = (await a.p.locator('[data-negocio-se-fue="franja"]:visible').innerText()).replace(/\s+/g, ' ');
      ok(f.includes("Este negocio ya no está en To'Latino") && f.includes(`Pagaste $50 con tu tarjeta.`) && f.includes(nom) && !DELATA.test(f), `${v.k} ${k}: la franja y su dinero, sin el porqué`, f); await foto(a.p, `franja-${k}-${v.k}`);
      const t = await hoja(a.p, b); ok(/Este negocio ya no da servicio: cancelar no te cuesta nada\. Pedimos la devolución de \$50 /.test(t) && !/Faltan|se queda con|no se devuelve|se cobra la mitad/.test(t), `${v.k} ${k}: la hoja dice que todo vuelve`, t); await foto(a.p, `cancelar-${k}-${v.k}`);
      if (v.k === 'escritorio') { await boton(a.p, /^Sí, cancelar/).last().click(); const num = url.split('/').pop(); ok(await espera(() => X.op(num, 'status') === 'cancelled' && sql(`select coalesce(sum(refunded_cents), 0) from payments where operation_id = ${X.deOp(num)}`) === '5000'), `${k}: y vuelve entero, como decía`, sql(`select status, refunded_cents from payments where operation_id = ${X.deOp(num)}`)); }
      await a.fin();
    }
    { const a = await abrir(Ana, VISTAS[0], `/cita/${enDisputa}`, 'en'), t = (await a.p.locator('[data-negocio-se-fue="franja"]:visible').innerText()).replace(/\s+/g, ' '); ok(t.includes("This business is no longer on To'Latino") && t.includes('You paid $40 with your card.'), 'la franja en inglés', t); await foto(a.p, 'franja-cita-telefono-en'); await a.fin(); }

    console.log('5 · Con la regla de la base encendida: cada quien lee lo suyo');
    flagA(true);
    const r1 = cita(N2.id, Ana, '', { d: 7, h: 12 }, { status: 'pending' }); sql(`update operations set confirmed_at = null, answered_at = null, respond_by = now() + interval '1 day' where number = '${r1}'; update users set delete_at = now() + interval '30 days' where id = '${Ana.id}'`);
    const PV = cargarApp('apps/web/lib/partes-vivas.ts', { 'apps/web/lib/db.ts': { db: () => pool } });
    const noDe = async (q) => { try { await pool.query(q); return null; } catch (e) { return e; } };
    const eP = await noDe(`update operations set status = 'confirmed', confirmed_at = now() where number = '${r1}'`);
    ok(/ya no está; no se puede aceptar/.test(PV.textoParteFuera(eP, 'negocio').es) && !DELATA.test(PV.textoParteFuera(eP, 'negocio').es), 'el negocio: «Esta persona ya no está; no se puede aceptar», sin el porqué');
    { const a = await abrir(Dora, VISTAS[0], `/panel/${N2.id}/hoy?det=cita:${r1}`); await boton(a.p, /^(Confirmar|Aceptar)/).first().click(); await dice(a.p, 'Esta persona ya no está; no se puede aceptar.', 'y lo lee en su panel al aceptar'); ok(await espera(async () => { const b = await a.p.getByText('Esta persona ya no está; no se puede aceptar.').last().boundingBox().catch(() => null); return !!b && b.x >= 0 && b.x + b.width <= 393; }), 'el aviso entra entero en la pantalla'); await foto(a.p, 'panel-aceptar-telefono'); await a.fin(); }
    ok(X.op(r1, 'status') !== 'confirmed', 'no se aceptó');
    sql(`update users set delete_at = null where id = '${Ana.id}'`); estado(N2.id, 'suspended');
    const eN = await noDe(`insert into operations (number, kind, city_id, business_id, user_id, status, client_key, is_test) values ('C-${979000000 + Math.floor(Math.random() * 999999)}', 'appointment', 'hzl', '${N2.id}', '${Ana.id}', 'pending', gen_random_uuid(), true)`);
    ok(/no está recibiendo pedidos/.test(PV.textoParteFuera(eN, 'cliente').es) && !DELATA.test(PV.textoParteFuera(eN, 'cliente').es), 'el cliente: el negocio no está recibiendo pedidos');
    const eq = (p) => PV.textoParteEquipo(PV.textoParte(p, 'negocio'), { negocio: N2.id, persona: Ana.id });
    ok(/está suspendido/.test((await eq('negocio')).es) && /se está borrando/.test((await eq('persona')).es) && (await PV.textoParteEquipo({ es: 'Otra cosa', en: 'Other' }, { negocio: N2.id, persona: null })).es === 'Otra cosa', 'el equipo: el motivo de verdad; otro «no» se queda igual');
    ok(!errores.length, `sin errores de página ${errores.join(' | ').slice(0, 300)}`);
    console.log(`\n✓ vivo-pantallas: ${n}`);
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    sql(`update feature_flags set enabled = ${flag === 't'} where key = '${FLAG}'`);
    if (staff.length) sql(`update staff_members set status = 'removed' where user_id in (${staff.map((s) => `'${s.id}'`).join(',')}); update sessions set signed_out_at = now() where user_id in (${staff.map((s) => `'${s.id}'`).join(',')}) and signed_out_at is null`);
    X.limpiar(); await pool.end(); await br.close();
  }
})();
