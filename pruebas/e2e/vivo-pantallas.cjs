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
  // La cabecera del 360 cambia de alto mientras termina de cargar y puede tapar el botón: se vuelve a buscar su sitio, y al final tiene que haberse tocado.
  const tocar = async (p, q) => { if (!(await espera(() => p.evaluate(() => window.scrollTo(0, 0)).then(() => boton(p, q).first().click({ timeout: 3000 })).then(() => true, () => false), 30000))) throw new Error(`no se pudo tocar «${q}»`); };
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
    const pideSusp = async (v) => { const a = await abrir(Adela, v, `/admin/negocios/${N.id}`); await tocar(a.p, 'Suspender'); return a; };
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
      await dice(a.p, 'Pausa del equipo', 'y se ve'); ok(await espera(async () => { const x = await texto(a.p); return x.includes('No tiene cuenta de cobro') && !x.includes('El dueño lo ve en Cobros'); }), 'sin cuenta no dice que el dueño lo ve en Cobros'); await a.fin(); }
    { const a = await din(VISTAS[0]); await boton(a.p, 'Pausar pagos').click(); await dice(a.p, 'al dueño no le llega otro aviso', 'ya en pausa por la suspensión: no promete un aviso que no sale'); await a.fin(); }
    { // Los números cambian con la hoja abierta: se enseñan y se confirma otra vez. Si no se pueden calcular, suspender no espera.
      const a = await abrir(Adela, VISTAS[1], `/admin/negocios/${sin.id}`); await tocar(a.p, 'Suspender'); ok(/Nada: no hay nada sin aceptar/.test(await previo(a.p)), 'sin nada vivo lo dice');
      cita(sin.id, Dora, '', { d: 8, h: 10 }, { status: 'pending' }); sql(`update operations set confirmed_at = null, answered_at = null, respond_by = now() + interval '1 day' where business_id = '${sin.id}' and status = 'pending'`);
      await confirmar(a.p, 'Fraude en revisión', 'Confirmar'); await dice(a.p, /1 cosa sin aceptar.*Los números cambiaron mientras tanto/, 'los números cambiaron: los enseña y pide confirmar otra vez'); await foto(a.p, 'suspender-cambio-escritorio');
      ok(sql(`select status from businesses where id = '${sin.id}'`) === 'active', 'y todavía no se suspendió'); await a.fin();
      const b = await abrir(Adela, VISTAS[0], `/admin/negocios/${sin.id}`); await b.p.route('**/admin/negocios/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
      await tocar(b.p, 'Suspender'); await dice(b.p, 'No pudimos calcular qué va a pasar. Puedes confirmar igual.', 'si no se puede calcular, lo dice'); await foto(b.p, 'suspender-sin-numeros-telefono'); await b.p.unroute('**/admin/negocios/**');
      await confirmar(b.p, 'Fraude en revisión', 'Confirmar'); ok(await espera(() => sql(`select status from businesses where id = '${sin.id}'`) === 'suspended'), 'y suspender no espera'); await b.fin(); }

    console.log('3 · Aplicar un borrado de cuenta');
    const N2 = X.negocio('NEG-BELL', 'otro', Dora), q1 = cita(N2.id, Luis, '', { d: 4, h: 12 }, { status: 'pending', dep: 2500, pago: 'held' }), q2 = cita(N2.id, Luis, '', { d: 5, h: 12 }, { dep: 1500 });
    sql(`update operations set confirmed_at = null, answered_at = null, respond_by = now() + interval '1 day' where number = '${q1}'`);
    // Un Mandao programado con su viaje retenido (leg_charges) se cancela y se suelta; una renta apartada y sin recoger de quien se borra sigue apartada.
    const mdo = X.primero(sql(`set session_replication_role = replica; insert into operations (number, kind, city_id, user_id, status, total_cents, pay_mode, confirmed_at, client_key, is_test) values ('9${String(Date.now()).slice(-11)}', 'mandao', 'hzl', '${Luis.id}', 'confirmed', 1200, 'app', now(), gen_random_uuid(), true) returning id`).split('\n').filter((x) => /^\d+$/.test(x)).join('\n'));
    sql(`set session_replication_role = replica; insert into shipments (operation_id, city_id, service, requested_by, type, what, category, size, when_mode, window_start, window_end, payer, address_by, prohibited_list_id, prohibited_accepted_at) values (${mdo}, 'hzl', 'mandao', '${Luis.id}', 'fetch', 'Unas llaves', 'llaves', 'bag', 'later', now() + interval '2 days', now() + interval '2 days 1 hour', 'requester', 'requester', 1, now());
      insert into delivery_legs (operation_id, seq, city_id, pickup_kind, pickup_party_id, dropoff_kind, dropoff_party_id, status) values (${mdo}, 1, 'hzl', 'party', 1, 'party', 2, 'scheduled');
      insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('pi_sim_vpm_${mdo}', 1200, '', 'requires_capture', 0, 'pm_sim_visa_4242');
      insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key, simulated, status, held_at, pi)
        select id, 'leg', 'hzl', ${mdo}, '${Luis.id}', 1, 1200, 900, 300, 'leg-' || id, 'vp-' || id, true, 'held', now(), 'pi_sim_vpm_${mdo}' from delivery_legs where operation_id = ${mdo}`);
    const rta = X.primero(sql(`insert into operations (number, kind, city_id, business_id, user_id, status, total_cents, pay_mode, confirmed_at, client_key, is_test) values ('R-${970000000 + Math.floor(Math.random() * 9999999)}', 'rental', 'hzl', '${N2.id}', '${Luis.id}', 'confirmed', 3000, 'app', now(), gen_random_uuid(), true) returning id`));
    sql(`set session_replication_role = replica; insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method) values (${rta}, '${N2.id}', '${Luis.id}', 'hzl', 1, '{"es":"Taladro","en":"Drill"}', 3000, 0, 1, 3000, current_date + 1, current_date + 2, now() + interval '2 days', 'pm_sim_visa_4242')`);
    const cs = X.primero(sql(`insert into sensitive_changes (type, target_kind, target_id, city_id, reason, requested_by) values ('deleteUser', 'user', '${Luis.id}', 'hzl', 'Lo pidió por correo', '${Elena.id}') returning id`));
    const caso = X.primero(sql(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('cambio', 'sensitive_change', '${cs}', 'hzl') returning id`));
    { // Quién puede ver esos números: quien lo puede aplicar. Las mismas funciones del servidor, con cada persona del equipo.
      const como = (s, extra = {}) => cargarApp('apps/web/app/admin/acciones-previo.ts', { 'apps/web/lib/db.ts': { db: () => pool, tx: async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } } },
        'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => ({ id: s.id, role: 'admin', cities: [], colas: ['cambio'], puede: () => true, ...extra }) } }).previoBorrado(caso);
      const no = (r) => r.ok === false && /Tu rol no puede hacer esto aquí/.test(r.mensaje);
      ok((await como(Adela)).ok === true, 'quien lo puede aplicar ve los números'); ok(no(await como(Adela, { colas: ['ticket'] })), 'un rol sin la cola: no puedes'); ok(no(await como(Rita, { cities: ['rdg'] })), 'otra ciudad: no puedes');
      ok(no(await como(Elena)), 'quien lo pidió: no puedes'); ok(no(await como(Luis)), 'la propia persona: no puedes');
      sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${sin.id}', '${Rita.id}', 'staff', 'Rita', array['svc'], 'active')`); ok(no(await como(Rita)), 'alguien de ese negocio: no puedes'); }
    { const a = await abrir(Adela, VISTAS[1], `/admin/colas?caso=${caso}`); await a.p.route('**/admin/colas**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue())); await boton(a.p, 'Aplicar cambio').first().click();
      await dice(a.p, 'No pudimos calcular qué va a pasar. Vuelve atrás y ábrelo otra vez.', 'borrar sin los números: lo dice'); await a.p.locator('textarea:visible').last().fill('Confirmado con la persona'); ok(await boton(a.p, 'Aplicar').last().evaluate((e) => e.disabled || e.getAttribute('aria-disabled') === 'true'), 'y no se puede confirmar'); await a.fin(); }
    for (const v of VISTAS) {
      const a = await abrir(Adela, v, `/admin/colas?caso=${caso}`); await boton(a.p, 'Aplicar cambio').first().click(); const t = await previo(a.p);
      ok(/2 cosas sin aceptar o sin empezar: se sueltan \$37 retenidos\./.test(t) && /2 cosas ya aceptadas se terminan o se cancelan como siempre \(\$15 cobrados\)/.test(t) && /EN DISPUTA Ninguna/.test(t) && /SU NEGOCIO 1 se queda sin dueño/.test(t), `${v.k}: los números del borrado, con el Mandao programado y la renta apartada`, t);
      await foto(a.p, `borrado-${v.k}`);
      if (v.k === 'escritorio') { await confirmar(a.p, 'Confirmado con la persona', 'Aplicar'); ok(await espera(() => X.op(q1, 'status') === 'cancelled' && X.pago(q1) === 'released|0'), 'se aplica: lo no aceptado se canceló y se soltó'); ok(X.op(q2, 'status') === 'confirmed' && sql(`select status from rentals where operation_id = ${rta}`) === 'held', 'lo aceptado y la renta apartada siguen');
        ok(await espera(() => sql(`select o.status || '|' || k.status from operations o join leg_charges k on k.operation_id = o.id where o.id = ${mdo}`) === 'cancelled|released'), 'el Mandao se canceló y soltó lo retenido', sql(`select o.status || '|' || k.status from operations o join leg_charges k on k.operation_id = o.id where o.id = ${mdo}`)); }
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
    const V2 = [['cita', `/cita/${cita(N.id, Ana, 'hogar', { d: 9, h: 9 }, { dep: 5000 })}`], ['viaje', `/viaje/${nueva('trip', 'V', '9 hours', { k: 'asiento', adults: 1, cobroMitad: 0 }, { pago: 'full' }).num}`],
      ['noche', `/noche/${nueva('night', 'N', '3 hours', { k: 'mesa', arrive: 600, cut: -2000, item: '0' }, { noche: `(now() at time zone '${X.TZ}')::date` }).num}`]];
    sql(`update operations set scheduled_at = now() + interval '45 minutes' where number = '${V2[0][1].split('/').pop()}'`);
    const mes = nueva('enrollment', 'I', '-1 days', { k: 'mes', rubro: 'edu', for: 'yo', starts_on: dia(-1), price_cents: 5000, mat_cents: 5000 }).num;
    const hoja = async (p, b) => { await boton(p, b).first().click(); const d = p.locator('[role=dialog]:visible').last(); await d.waitFor(); return (await d.innerText()).replace(/\s+/g, ' '); };
    for (const [k, url, b] of C) { const a = await abrir(Ana, VISTAS[0], url), t = await hoja(a.p, b); ok(/Faltan menos de|Ya pasaron las|Ya empezó/.test(t) && !/no te cuesta nada/.test(t), `${k}: con el negocio activo, la política de siempre`, t); await a.fin(); }
    estado(N.id, 'suspended');
    for (const v of VISTAS) for (const [k, url, b] of C) {
      const a = await abrir(Ana, v, url), f = (await a.p.locator('[data-negocio-se-fue="franja"]:visible').innerText()).replace(/\s+/g, ' ');
      ok(f.includes('Este negocio no está disponible ahora') && !f.includes('ya no está en To') && f.includes(`Pagaste $50 con tu tarjeta.`) && f.includes(nom) && !DELATA.test(f), `${v.k} ${k}: la franja y su dinero, sin el porqué`, f); await foto(a.p, `franja-${k}-${v.k}`);
      const t = await hoja(a.p, b); ok(/Este negocio ya no da servicio: cancelar no te cuesta nada\. Pedimos la devolución de \$50 /.test(t) && !/Faltan|se queda con|no se devuelve|se cobra la mitad/.test(t), `${v.k} ${k}: la hoja dice que todo vuelve`, t); await foto(a.p, `cancelar-${k}-${v.k}`);
      if (v.k === 'escritorio') { await boton(a.p, /^Sí, cancelar/).last().click(); const num = url.split('/').pop(); ok(await espera(() => X.op(num, 'status') === 'cancelled' && sql(`select coalesce(sum(refunded_cents), 0) from payments where operation_id = ${X.deOp(num)}`) === '5000'), `${k}: y vuelve entero, como decía`, sql(`select status, refunded_cents from payments where operation_id = ${X.deOp(num)}`)); }
      await a.fin();
    }
    { const a = await abrir(Ana, VISTAS[0], `/insc/${mes}`), f = (await a.p.locator('[data-negocio-se-fue="franja"]:visible').innerText()).replace(/\s+/g, ' '); ok(f.includes('Pagaste $50 con tu tarjeta.') && !f.includes('antes de confirmar'), 'membresía: la franja no promete lo que su baja no dice', f); await foto(a.p, 'franja-membresia-telefono'); await a.fin(); }
    estado(N.id, 'closed'); { const a = await abrir(Ana, VISTAS[0], `/cita/${enDisputa}`); ok((await a.p.locator('[data-negocio-se-fue="franja"]:visible').innerText()).includes("Este negocio ya no está en To'Latino"), 'cerrado: ya no está'); await foto(a.p, 'franja-cerrado-telefono'); await a.fin(); } estado(N.id, 'suspended');
    // El negocio vuelve con la hoja abierta: no se cancela nada, la hoja enseña lo que cuesta ahora y el segundo toque sí.
    for (const [k, url] of V2) {
      const a = await abrir(Ana, VISTAS[0], url), num = url.split('/').pop(), b = C.find((x) => x[0] === k)[2]; ok(/no te cuesta nada/.test(await hoja(a.p, b)), `${k}: la hoja dice que no cuesta`); estado(N.id, 'active');
      await boton(a.p, /^Sí, cancelar/).last().click(); await a.p.locator('[data-volvio]:visible').waitFor(); ok(X.op(num, 'status') === 'confirmed' && sql(`select refunded_cents from payments where operation_id = ${X.deOp(num)}`) === '0', `${k}: el negocio volvió: no se canceló nada`);
      const d = a.p.locator('[role=dialog]:visible').last(); ok(await espera(async () => { const x = (await d.innerText()).replace(/\s+/g, ' '); return /Faltan menos de|Ya pasaron las/.test(x) && !/no te cuesta nada/.test(x) && /El negocio volvió a dar servicio/.test(x); }), `${k}: y enseña lo que cuesta ahora`, await d.innerText()); await foto(a.p, `volvio-${k}-telefono`);
      await boton(a.p, /^Sí, cancelar/).last().click(); ok(await espera(() => X.op(num, "status || '|' || cancel_reason") === 'cancelled|tarde'), `${k}: el segundo toque cancela con la política normal`, X.op(num, "status || '|' || cancel_reason")); await a.fin(); estado(N.id, 'suspended');
    }
    { const a = await abrir(Ana, VISTAS[0], `/cita/${enDisputa}`, 'en'), t = (await a.p.locator('[data-negocio-se-fue="franja"]:visible').innerText()).replace(/\s+/g, ' '); ok(t.includes('This business is not available right now') && t.includes('You paid $40 with your card.'), 'la franja en inglés', t); await foto(a.p, 'franja-cita-telefono-en'); await a.fin(); }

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
