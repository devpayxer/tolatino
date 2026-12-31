// 31 dic (docs/diseno/plan/nadie-llego.md) · «No ha llegado nadie» tras «Llegué», en Hogar y Auto a domicilio, con el servidor real (las acciones de la persona, del panel y de Colas, y el barrido)
// sobre negocios que esta prueba publica por /publica. Cada bloque es una regla del plan; «a la vez» son dos pasos que salen juntos.
//   1. Cuándo se ofrece y a quién.   2. Aceptar o callar cancela y devuelve todo, una vez.   3. Con el reclamo abierto no se mueve nada; «Sí estuve» libera, pero no «No había nadie».   4. A la vez.
//   5. Revisión: en «Llegó» frena, avanzada no; el equipo cancela con y sin dinero.   6. Otra Ayuda que ya había.   7. «Ya llegaron».   8. El banco.   9. No se abre dos veces en el equipo.   10. El panel y Colas lo dicen (teléfono y computadora, ES y EN).
// La visita de un plan (se repone una vez y su mes cuenta bien): pruebas/e2e/plan-visita-repuesta.cjs (18).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const { telLibre, medios, sql, tarjeta } = require('../lib/negocio-nuevo.cjs');
const { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/';
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, CAP = process.env.PRUEBAS_CAPTURAS || path.join(process.env.PRUEBAS_SALIDA || '/tmp', 'cap-nadie'); fs.mkdirSync(CAP, { recursive: true });
const negocios = [], citas = [], uuid = () => require('crypto').randomUUID();
async function publicar(br, cat, sub, nombre) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, cat, [sub], `${nombre} ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  await direccionE1(p);
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  const [id, uid] = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|');
  ok(!!id, `${cat}: publicado por la pantalla (${id})`); negocios.push(id);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${id}', 'acct_sim_${id}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`);
  return { id, uid, p, ctx, tel };
}
const servicio = (n, k, cents) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Visita ${k} NL","en":"Visit ${k} NL"}', ${cents}, '${k}', 60, true, '{}'::jsonb) returning id`).split('\n')[0];
let CLI;
const op = (num, que) => sql(`select ${que} from operations where number = '${num}'`), deOp = (num) => `(select id from operations where number = '${num}')`;
// Una visita confirmada que empezó hace `hace` minutos, con «Llegué» marcado hace `llego` (null: no lo ha marcado).
const cita = (n, rubro, svc, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), nom = { es: 'Visita NL', en: 'NL visit' }, dep = o.dep ?? 3000, llego = o.llego === undefined ? 15 : o.llego;
  const det = { rubro, svcId: String(svc), k: 'visita', svc: nom, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja', ...(o.taller ? {} : { dom: true, dir: '112 W Oak St, 18201' }) } : { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 }), ...(o.det ?? {}) };
  const id = sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), 'confirmed', ${llego === null ? 'null' : "'in'"}, now() - interval '${o.hace ?? 30} minutes', 60, '${JSON.stringify(det)}'::jsonb, 8900, 8900, ${dep}, '${dep ? 'app' : 'local'}', now(), now(), gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`).split('\n')[0];
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${id}, ${svc}, '${JSON.stringify(nom)}'::jsonb, 1, 8900, 8900, 0, '[]'::jsonb)`);
  if (llego !== null) sql(`insert into operation_events (operation_id, kind, actor, at) values (${id}, 'arrived', 'member', now() - interval '${llego} minutes')`);
  if (dep) {
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('pi_sim_nl_${id}', ${dep}, 0, 'acct_sim_${n}', 'succeeded', ${dep}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_nl_' || id, ${dep}, ${dep}, 0, 'captured', 'visa', '4242', now(), now(), true from operations where id = ${id}`);
    sql(`update operations set pay_status = 'captured' where id = ${id}`);
  }
  citas.push(num); return num;
};
const L = (o = {}) => ({ urg: 'soon', t: 'Trabajo NL', why: 'Lo pide la revisión.', piezas: [{ n: 'Válvula', cents: 10000 }], horas: 1, foto: null, ...o });
const salio = (num) => sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from sim_refunds r where r.payment_intent in (select stripe_payment_intent from payments where operation_id = ${deOp(num)})`);
const ay = (num, que) => sql(`select ${que} from help_requests where operation_id = ${deOp(num)}`);
const estado = (n) => op(n, `status || '|' || coalesce(status_detail, '-') || '|' || coalesce(cancel_reason, '-')`), CX = 'cancelled|in|nadie_vino';
const vence = (n) => sql(`update help_requests set created_at = now() - interval '80 hours', respond_by = now() - interval '1 minute' where operation_id = ${deOp(n)}`);
const avisos = (n, tpl) => sql(`select count(*) from notifications where tpl = '${tpl}' and href like '%${n}%'`);
const barrer = () => fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } }).then((r) => r.json());
const barrido = async (...tareas) => { let r; for (let i = 0; i < 40; i++) { r = await barrer(); if (r.corrio) break; await new Promise((s) => setTimeout(s, 500)); } const F = (r.fallas ?? []).filter((x) => tareas.includes(x.tarea)); ok(r.corrio && !F.length, `el barrido corre y no falla en ${tareas.join(' ni en ')}${F.map((x) => ' · ' + x.tarea + ': ' + x.error).join('')}`); };

(async () => {
  const br = await chromium.launch(); let tope = null, minutos = null;
  try {
    const guarda = (k, v) => { const a = sql(`select coalesce((select value::text from platform_config where key = '${k}'), '')`); sql(`insert into platform_config (key, value, note) values ('${k}', to_jsonb(${v}), 'prueba nadie-llego') on conflict (key) do update set value = excluded.value`); return () => sql(a ? `update platform_config set value = '${a}'::jsonb where key = '${k}'` : `delete from platform_config where key = '${k}'`); };
    tope = guarda('ayuda_tope_dia', 50); minutos = guarda('nadie_llego_min', 10);
    const persona = async (nombre) => { const x = await br.newContext(TEL); await medios(x); const p = await x.newPage(), tel = telLibre(); await entrar(p, tel); let id = sql(`select id from users where phone = '+1${tel}'`);
      if (!id) id = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${nombre}', 'Prueba', 'hzl', true) returning id`).split('\n')[0]; sql(`update users set first_name = '${nombre}' where id = '${id}'`); return { p, tel, id }; };
    const Ana = await persona('Ana'), Eva = await persona('Eva'), Sol = await persona('Sol'), c = Ana.p; CLI = Ana.id; void tarjeta;
    const PASO = idDe('citaResponder', 'acciones-citas'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), CXN = idDe('citaCancelar', 'acciones-citas');
    const PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), RESPONDE = idDe('ayudaCitaResponder', 'ayuda/acciones'), NEG = idDe('citaAyudaResponder', 'acciones-citas'), SOP = idDe('decidirSop', 'acciones-colas');
    const H = await publicar(br, 'Hogar', 'Plomería', 'Plomeria NL'), A = await publicar(br, 'Auto', 'Mecánico general', 'Taller NL');
    for (const n of [H, A]) await n.p.goto(B + `/panel/${n.id}/hoy`);
    const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); return r; }, malo = (r, re, m) => ok(r?.ok === false && re.test((r.msg ?? r.mensaje)?.es ?? r.mensaje ?? ''), `${m} («${(r?.msg ?? r?.mensaje)?.es ?? r?.mensaje ?? JSON.stringify(r)}»)`);
    const paso = (n, num, p) => accion(n.p, PASO, [n.id, num, p, null, null]);
    const pide = (num, o = {}, p = c) => accion(p, PEDIR, [num, { reason: 'noatendio', wants: 'rev', body: '', amount: null, fotos: [], ...o }]);
    const version = (num) => ay(num, 'extract(epoch from updated_at)::text'), contesta = (n, num, dec, p = n.p, visto = version(num)) => accion(p, NEG, [n.id, num, dec, dec === 'ok' ? 'Tienes razón, disculpa.' : 'Estoy en la puerta de atrás.', null, uuid(), visto]);
    const dice = (num, que, p = c) => accion(p, RESPONDE, [num, que, uuid()]);
    const lib = (f) => cargarApp(`apps/web/lib/${f}.ts`), llegaron = (num, uid = CLI) => lib('ayuda-cita').citaAyudaCliente(uid, num, 'llegaron', uuid());
    const ve = async (num, uid = CLI) => (await lib('citas').citaVista(uid, num))?.pedirAyuda?.nadie ?? null;
    const vh = servicio(H.id, 'visita', 8900), va = servicio(A.id, 'visita', 8900), hog = (o) => cita(H.id, 'hogar', vh, o), aut = (o) => cita(A.id, 'auto', va, o);
    let dos;

    console.log('1 · Cuándo se ofrece y a quién');
    { const n = hog(), d = aut(); for (const x of [n, d]) ok((await ve(x))?.ya === true, `con «Llegué» hace 15 minutos, se puede decir (${op(x, `details->>'rubro'`)})`);
      const pronto = hog({ llego: 5 }), v = await ve(pronto); ok(v?.ya === false && /^\d{1,2}:\d\d [AP]M$/.test(v.desde), `a los 5 minutos, desde qué hora (${v?.desde})`); malo(await pide(pronto), /10 minutos después/, 'y el servidor no lo acepta antes');
      const antes = hog({ hace: -30, llego: 25 }); ok((await ve(antes))?.ya === false, 'llegó antes de la hora: la espera cuenta desde la hora de la visita'); malo(await pide(antes), /10 minutos después/, 'tampoco se acepta');
      const sin = { 'en el taller': aut({ taller: true }), 'sin marcar «Llegué»': hog({ llego: null }), 'en una urgencia': hog({ det: { emer: true } }), 'a los 8 días': hog({ hace: 8 * 1440 + 60, llego: 8 * 1440 + 30 }), 'si ya dijo que sí se hizo': hog({ det: { sm: { si: '2026-01-01' } } }), 'si el negocio dijo que no se hizo': hog({ det: { sm: { no: '2026-01-01' } } }), 'si ya la revisa el equipo': hog({ det: { sm: { eq: '2026-01-01', ep: 'in' } } }) };
      for (const [k, x] of Object.entries(sin)) { ok((await ve(x)) === null, `${k}, no se ofrece`); const r = await pide(x, { body: 'Llevo dos horas esperando aquí.' }); ok(r?.ok === false && !ay(x, 'id'), `${k}, no se acepta («${r?.msg?.es}»)`); }
      const est = hog(); bien(await accion(H.p, MANDAR, [H.id, est, [L()]]), 'mandar estimado'); ok((await ve(est)) === null, 'con un estimado mandado, no se ofrece'); ok((await pide(est))?.ok === false && !ay(est, 'id'), 'ni se acepta');
      malo(await pide(n, {}, Eva.p), /no existe/, 'otra persona no lo dice'); }

    console.log('2 · Aceptar o callar');
    { const n = hog(); bien(await pide(n), 'decirlo sin escribir nada'); ok(estado(n) === 'confirmed|in|-' && salio(n) === '0|0' && Number(avisos(n, 'biz_help_nadie')) >= 1 && ay(n, 'body') === 'No ha llegado nadie.', 'no se cancela solo; el negocio recibe su aviso');
      ok((await ve(n)) === null, 'dicho una vez, ya no se ofrece'); ok((await pide(n))?.ok === false && sql(`select count(*) from help_requests where operation_id = ${deOp(n)}`) === '1', 'ni se repite');
      sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${H.id}', '${Sol.id}', 'staff', 'Equipo Prueba', array['ord'], 'active')`); await Sol.p.goto(B + '/');
      malo(await contesta(H, n, 'ok', Sol.p), /Solo el dueño/, 'sin permiso de Cobros no acepta'); ok((await contesta(A, n, 'ok'))?.ok === false && estado(n) === 'confirmed|in|-', 'otro negocio tampoco');
      dos = await Promise.all([contesta(H, n, 'ok'), contesta(H, n, 'ok')]); ok(dos.filter((y) => y?.ok).length === 1 && estado(n) === CX && op(n, 'cancelled_by') === 'business' && salio(n) === '1|3000', `el negocio acepta (dos toques): cancelada y vuelven los $30, una vez (${estado(n)} · ${salio(n)})`);
      ok(sql(`select string_agg(distinct idem_key, ',') from refund_dues where operation_id = ${deOp(n)}`) === `cx-${n}`, 'con la llave de la cita'); ok(avisos(n, 'cita_nadie_vino') === '1' && Number(avisos(n, 'biz_cita_nadie_vino')) >= 1, 'los dos reciben su aviso, una vez');
      const t = sql(`select body from notifications where tpl = 'cita_nadie_vino' and href like '%${n}%'`); ok(/\$30/.test(t) && !/[{}]/.test(t), `el aviso dice cuánto vuelve (${t})`);
      const h2 = hog(), a2 = aut(), s2 = hog({ dep: 0 }); for (const x of [h2, a2, s2]) { bien(await pide(x), 'decirlo'); vence(x); }
      await Promise.all([barrer(), barrer()]); await barrido('ayudas', 'citasNoAtendidas'); await barrido('citasNoAtendidas', 'deudas');
      ok([h2, a2, s2].every((x) => estado(x) === CX && ay(x, `status || '|' || closed_by`) === 'resolved|system') && salio(h2) === '1|3000' && salio(a2) === '1|3000' && salio(s2) === '0|0', 'callar todo su plazo: canceladas y devuelto lo pagado, una vez');
      ok(sql(`select count(*) from queue_items where subject_kind = 'help_request' and subject_id in (select id::text from help_requests where operation_id in (${[h2, a2, s2].map(deOp)}))`) === '0', 'y no pasan a la cola del equipo'); }

    console.log('3 · Con el reclamo abierto, y después de «Sí estuve»');
    { const n = hog(); bien(await pide(n), 'decirlo'); for (const p of ['empezar', 'nadie', 'listo']) malo(await paso(H, n, p), /no ha llegado nadie.*Contéstale/, `«${p}» no entra`);
      malo(await accion(H.p, MANDAR, [H.id, n, [L()]]), /no ha llegado nadie/, 'ni manda un estimado');
      malo(await lib('citas-negocio').proponerHora(H.id, n, { i: 3, m: 660 }, H.uid), /./, 'ni propone otra hora'); ok(estado(n) === 'confirmed|in|-', 'la visita sigue igual');
      bien(await contesta(H, n, 'no'), 'sí estuve'); ok(avisos(n, 'cita_nadie_si') === '1' && avisos(n, 'help_reply') === '0', 'a la persona le llega con su plazo');
      malo(await paso(H, n, 'nadie'), /Ayuda sin resolver/, 'contestado, «No había nadie» no entra: no se queda el depósito'); bien(await accion(H.p, MANDAR, [H.id, n, [L()]]), 'contestado, sigue con el estimado');
      bien(await dice(n, 'revisar'), 'pedir revisión con la visita avanzada'); bien(await paso(H, n, 'llegue').then((r) => (r?.ok === false && !/revisando/.test(r.msg?.es ?? '') ? { ok: true } : r)), 'la revisión tardía no la frena');
      const v = (await lib('ayuda-cita').ayudaDeCita(CLI, n)); ok(v?.momento === 'media', `y se ve por la rebaja (${v?.momento})`); }

    console.log('4 · A la vez');
    { const n = hog(), [x, y] = await Promise.all([pide(n), accion(H.p, MANDAR, [H.id, n, [L()]])]); const e = op(n, `status_detail`), h = ay(n, 'status');
      ok((x?.ok === true) !== (y?.ok === true) && (x?.ok ? e === 'in' && h === 'open' && sql(`select count(*) from estimates where operation_id = ${deOp(n)}`) === '0' : e === 'est' && !h), `decirlo y mandar el estimado: gana uno y el otro no escribe nada (${x?.ok ? 'el reclamo' : 'el estimado'})`);
      const m = hog(); bien(await pide(m), 'decirlo'); vence(m); await Promise.all([contesta(H, m, 'ok'), barrer(), barrer()]); await barrido('ayudas', 'citasNoAtendidas'); await barrido('deudas');
      ok(estado(m) === CX && salio(m) === '1|3000' && avisos(m, 'cita_nadie_vino') === '1', `aceptar y vencer: una cancelación, una devolución, un aviso (${salio(m)})`);
      const w = hog(); bien(await pide(w), 'decirlo'); vence(w); const [no] = await Promise.all([contesta(H, w, 'no'), barrer()]); await barrido('ayudas', 'citasNoAtendidas'); await barrido('deudas');
      ok(no?.ok ? estado(w) === 'confirmed|in|-' && salio(w) === '0|0' && ay(w, 'status') === 'answered' : estado(w) === CX && salio(w) === '1|3000', `«Sí estuve» y vencer: gana uno (${no?.ok ? 'sigue' : 'cancelada'})`); }

    console.log('5 · Revisión del equipo');
    const S = await (await br.newContext(TEL)).newPage(); await entrar(S, '5705550199'); await S.goto(B + '/admin/colas');
    const cola = (num) => sql(`select id from queue_items where subject_kind = 'help_request' and status = 'open' and subject_id = (select id::text from help_requests where operation_id = ${deOp(num)}) order by id desc limit 1`);
    const vio = (q) => sql(`select extract(epoch from h.updated_at)::text from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = ${q}`);
    const decide = (q, monto, destino = null) => accion(S, SOP, [q, 'Tienes razón, disculpa.', monto, uuid(), null, destino, vio(q)]);
    { const n = hog(); bien(await pide(n), 'decirlo'); bien(await contesta(H, n, 'no'), 'no'); bien(await dice(n, 'revisar'), 'revisar'); malo(await paso(H, n, 'empezar'), /lo está revisando/, 'en «Llegó» y con el equipo, no se mueve'); const q = cola(n);
      malo(await decide(q, null, 'cancelar'), /dinero pagado/, 'con dinero pagado no se cancela sin devolver'); malo(await decide(q, '10'), /todo lo pagado/, 'ni se devuelve a medias'); bien(await decide(q, '30'), 'cancelar y devolver');
      ok(estado(n) === CX && salio(n) === '1|3000' && op(n, 'cancelled_by') === 'admin', 'el equipo le da la razón: cancelada y vuelve todo, una vez');
      const s = hog({ dep: 0 }); bien(await pide(s), 'decirlo'); bien(await contesta(H, s, 'no'), 'no'); bien(await dice(s, 'revisar'), 'revisar'); const qs = cola(s); dos = await Promise.all([decide(qs, null, 'cancelar'), decide(qs, null, 'cancelar')]);
      ok(dos.filter((y) => y?.ok).length === 1 && estado(s) === CX && salio(s) === '0|0' && ay(s, 'status') === 'resolved' && !cola(s), `sin nada pagado, también la cancela, una vez (${estado(s)})`);
      ok(sql(`select count(*) from audit_entries where action = 'soporte.cancelar_cita' and target_id = ${deOp(s)}::text`) === '1', 'y queda en la auditoría'); }

    console.log('6 · Otra Ayuda que ya había');
    { const n = hog({ llego: null }); sql(`update operations set status_detail = 'road' where number = '${n}'`); bien(await pide(n, { reason: 'win', body: 'Todavía no llegan y ya pasó la hora.', amount: '20' }), 'pedir en camino'); bien(await contesta(H, n, 'no'), 'contesta');
      sql(`update operations set status_detail = 'in' where number = '${n}'; insert into operation_events (operation_id, kind, actor, at) values (${deOp(n)}, 'arrived', 'member', now() - interval '15 minutes')`);
      ok((await ve(n))?.ya === true, 'con otra Ayuda en la misma visita, también se puede decir'); ok((await pide(n, {}, Eva.p))?.ok === false, 'otra persona no'); bien(await pide(n), 'decirlo');
      ok(ay(n, `reason || '|' || status || '|' || (first_version->>'reason') || '|' || (first_version->>'reply' is not null) || '|' || coalesce(decision, '-')`) === 'noatendio|open|win|true|-' && sql(`select count(*) from help_requests where operation_id = ${deOp(n)}`) === '1', 'pasa a ser este reclamo, con lo de antes guardado');
      bien(await contesta(H, n, 'ok'), 'acepta'); ok(estado(n) === CX && salio(n) === '1|3000', 'y al aceptar se cancela y vuelve todo'); }

    console.log('7 · «Ya llegaron»');
    { const n = hog(); bien(await pide(n), 'decirlo'); ok((await llegaron(n, Eva.id))?.ok === false && ay(n, 'status') === 'open', 'otra persona no lo retira'); bien(await llegaron(n), 'ya llegaron');
      ok(estado(n) === 'confirmed|in|-' && ay(n, `status || '|' || closed_by`) === 'resolved|user' && salio(n) === '0|0' && Number(avisos(n, 'biz_nadie_retira')) >= 1, 'la visita sigue y el negocio lo sabe'); ok((await llegaron(n))?.ok === false, 'dos veces no');
      malo(await paso(H, n, 'nadie'), /estaba esperando/, 'retirado, tampoco vale «No había nadie»'); vence(n); await barrido('citasNoAtendidas'); ok(estado(n) === 'confirmed|in|-', 'ni la cancela el barrido'); bien(await accion(H.p, MANDAR, [H.id, n, [L()]]), 'sigue con el estimado');
      // Si ya había otra Ayuda, vuelve como estaba: la del equipo, a su cola; la que esperaba al negocio, con su plazo entero.
      const otra = async (eq) => { const x = hog({ llego: null }); sql(`update operations set status_detail = 'road' where number = '${x}'`); bien(await pide(x, { reason: 'win', body: 'Todavía no llegan y ya pasó la hora.', amount: '20' }), 'pedir en camino');
        if (eq) { bien(await contesta(H, x, 'no'), 'contesta'); bien(await dice(x, 'revisar'), 'la revisa el equipo'); }
        sql(`update operations set status_detail = 'in' where number = '${x}'; insert into operation_events (operation_id, kind, actor, at) values (${deOp(x)}, 'arrived', 'member', now() - interval '15 minutes')`); return x; };
      const como = (x) => ay(x, `reason || '|' || status || '|' || coalesce(decision, '-') || '|' || coalesce(reply, '-') || '|' || coalesce(reply_by::text, '-') || '|' || coalesce(escalated_by, '-') || '|' || amount_cents || '|' || (widened_at is null) || '|' || (first_version is null)`);
      const enCola = (x) => sql(`select count(*) from queue_items where subject_kind = 'help_request' and status = 'open' and subject_id = (select id::text from help_requests where operation_id = ${deOp(x)})`);
      // El negocio contesta lo que estaba viendo: si la solicitud cambió con su pantalla abierta (pasó a ser esta, o dejó de serlo), no se escribe nada.
      { const x = await otra(false), v = version(x); bien(await pide(x), 'decirlo'); const nada = (m) => ok(estado(x) === 'confirmed|in|-' && salio(x) === '0|0' && ay(x, `reason || '|' || status || '|' || coalesce(decision, '-')`) === m, 'y no se escribe nada');
        for (const dec of ['ok', 'no']) malo(await contesta(H, x, dec, H.p, v), /cambió mientras la mirabas/, `con la pantalla de antes, «${dec}» no vale`); malo(await contesta(H, x, 'ok', H.p, null), /cambió mientras la mirabas/, 'sin decir qué veía, tampoco'); nada('noatendio|open|-');
        const w = version(x); bien(await llegaron(x), 'ya llegaron'); for (const dec of ['ok', 'no']) malo(await contesta(H, x, dec, H.p, w), /cambió mientras la mirabas/, `retirado, el «${dec}» que iba en camino no vale para la otra`); nada('win|open|-'); bien(await contesta(H, x, 'no'), 'con lo de ahora, sí'); }
      // El archivo «mis datos» de la persona trae lo de antes, sin quién contestó por el negocio: ni en lo guardado ni en lo que quedó más atrás.
      const archivo = async (x) => { const EX = lib('datos/exportar'), db = lib('db').db(), num = ay(x, 'number'); return (await EX.vistaPrevia((await EX.datosDeCuenta(CLI)).filter((z) => z.tabla === 'help_requests'), db, 5000)).flatMap((z) => z.filas).find((z) => z.number === num); };
      { const x = await otra(true); bien(await pide(x), 'decirlo'); const quien = ay(x, `first_version #>> '{por,reply}'`), a = await archivo(x), t = JSON.stringify(a ?? {});
        ok(/^[0-9a-f-]{36}$/.test(quien) && a?.first_version?.reason === 'win' && !!a.first_version.reply && !t.includes(quien) && !t.includes('"por"'), 'su archivo trae lo de antes, sin quién contestó');
        sql(`update help_requests set first_version = first_version - 'por' || jsonb_build_object('previa', first_version) where operation_id = ${deOp(x)}`); const b = await archivo(x), tb = JSON.stringify(b ?? {});
        ok(b?.first_version?.previa?.reason === 'win' && !tb.includes(quien) && !tb.includes('"por"'), 'tampoco en lo que quedó más atrás'); }
      { const x = await otra(true), a = como(x); ok((await ve(x))?.ya === true, 'con la otra en el equipo, también se puede decir'); bien(await pide(x), 'decirlo');
        ok(Number(avisos(x, 'biz_help_nadie_rev')) >= 1 && avisos(x, 'biz_help_nadie') === '0', 'el negocio lo sabe, sin prometerle un plazo'); malo(await paso(H, x, 'empezar'), /revisando/, 'frenada con el equipo');
        bien(await llegaron(x), 'ya llegaron'); ok(como(x) === a && enCola(x) === '1', 'la de antes sigue con el equipo, igual que estaba'); malo(await paso(H, x, 'nadie'), /estaba esperando|Ayuda sin resolver/, 'y «No había nadie» sigue sin valer'); ok((await ve(x)) === null && (await pide(x))?.ok === false, 'no se vuelve a decir'); }
      { const x = await otra(false); bien(await pide(x), 'decirlo'); bien(await contesta(H, x, 'no'), 'no'); bien(await dice(x, 'revisar'), 'revisar'); ok(enCola(x) === '1', 'está en la cola'); bien(await llegaron(x), 'ya llegaron');
        ok(/^win\|open\|-\|-\|-\|-\|2000\|true\|true$/.test(como(x)) && enCola(x) === '0' && ay(x, `respond_by > now() + interval '1 hour'`) === 't', 'la que esperaba al negocio vuelve con su plazo, y sale de la cola'); }
      // Contestada con «Sí estuve» y terminada: el cambio no gastó la Ayuda de después.
      { const x = await otra(false); bien(await pide(x), 'decirlo'); bien(await contesta(H, x, 'no'), 'no'); sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where number = '${x}'`);
        bien(await pide(x, { reason: 'otro', body: 'Quedó goteando la llave de la cocina.' }), 'pedir después'); ok(ay(x, `reason || '|' || (first_version->>'reason') || '|' || (first_version #>> '{previa,reason}') || '|' || (first_version::text like '%"por"%')`) === 'otro|noatendio|win|false', 'terminada, puede pedir otra Ayuda y lo de antes queda guardado'); }
      // Cerrada por el equipo con un mensaje: «No había nadie» sigue sin valer, y terminada puede pedir otra. Retirada con «Ya llegaron», desde la pantalla: también.
      const luego = async (x, m) => { malo(await paso(H, x, 'nadie'), /estaba esperando|Ayuda sin resolver/, `${m}: «No había nadie» no vale`); ok(estado(x) === 'confirmed|in|-' && salio(x) === '0|0', `${m}: la visita sigue`);
        sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where number = '${x}'`); bien(await pide(x, { reason: 'otro', body: 'Quedó goteando la llave de la cocina.' }), `${m}: pedir después`); ok(ay(x, `reason || '|' || status`) === 'otro|open', `${m}: terminada, puede pedir ayuda`); };
      { const x = await otra(true); bien(await pide(x), 'decirlo'); bien(await decide(cola(x), null), 'el equipo cierra con un mensaje'); ok(ay(x, `reason || '|' || status`) === 'noatendio|resolved' && estado(x) === 'confirmed|in|-', 'cerrada por el equipo, sin cancelar'); await luego(x, 'cerrada por el equipo'); }
      { const x = await otra(false); bien(await pide(x), 'decirlo'); bien(await contesta(H, x, 'no'), 'no'); await luego(x, 'contestada'); }
      { const x = await otra(false); bien(await pide(x), 'decirlo'); bien(await contesta(H, x, 'no'), 'no'); sql(`update operations set status = 'expired', status_detail = 'sinmarcar', updated_at = now() where number = '${x}'; insert into operation_events (operation_id, kind, actor) values (${deOp(x)}, 'expired', 'system')`);
        bien(await pide(x, { reason: 'otro', body: 'Nunca me hicieron el trabajo.' }), 'cerrada sin marcar: pedir después'); ok(ay(x, `reason || '|' || status`) === 'otro|open' && (await pide(x, { reason: 'otro', body: 'Otra vez, por si acaso.' }))?.ok === false, 'una sola vez'); }
      { const x = hog(); bien(await pide(x), 'decirlo'); bien(await dice(x, 'llegaron'), '«Ya llegaron» por la acción de su cita'); await luego(x, 'retirada'); }
      const m = hog(); bien(await pide(m), 'decirlo'); vence(m); const [r] = await Promise.all([llegaron(m), barrer()]); await barrido('citasNoAtendidas'); await barrido('deudas');
      ok(r?.ok ? estado(m) === 'confirmed|in|-' && salio(m) === '0|0' : estado(m) === CX && salio(m) === '1|3000', `retirarlo y vencer a la vez: gana uno (${r?.ok ? 'sigue' : 'cancelada'})`); }

    console.log('8 · El banco está decidiendo');
    { const n = hog(); sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, amount_cents, reason, status) select 'dp_nl_' || p.id, p.id, p.operation_id, p.business_id, 3000, 'product_not_received', 'needs_response' from payments p where p.operation_id = ${deOp(n)}`);
      bien(await pide(n), 'decirlo'); vence(n); await barrido('citasNoAtendidas'); ok(estado(n) === 'confirmed|in|-' && salio(n) === '0|0', 'callar no cancela: espera al banco');
      bien(await contesta(H, n, 'ok'), 'el negocio acepta'); await barrido('deudas'); ok(estado(n) === CX && salio(n) === '0|0', 'si acepta, se cancela y de aquí no sale dinero');
      const m = hog(); sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, amount_cents, reason, status) select 'dp_nl_' || p.id, p.id, p.operation_id, p.business_id, 3000, 'product_not_received', 'needs_response' from payments p where p.operation_id = ${deOp(m)}`);
      bien(await pide(m), 'decirlo'); bien(await contesta(H, m, 'no'), 'no'); bien(await dice(m, 'revisar'), 'revisar'); bien(await decide(cola(m), null, 'cancelar'), 'el equipo la cancela'); await barrido('deudas'); ok(estado(m) === CX && salio(m) === '0|0', 'el equipo también puede cancelarla, y el dinero lo decide el banco'); }

    console.log('9 · Un solo caso en el equipo');
    { const n = hog({ hace: 7200, llego: 7190 }), m = hog({ hace: 7200, llego: 7190 }); for (const x of [n, m]) bien(await pide(x), 'decirlo a los 5 días'); bien(await contesta(H, m, 'no'), 'sí estuve');
      sql(`update operations set updated_at = now() - interval '5 days' where number in ('${n}', '${m}')`); sql(`update help_requests set reply_at = now() - interval '5 days' where operation_id = ${deOp(m)}`);
      const SI = lib('cita-silencio'), av = { cliente: async () => undefined, negocio: async () => undefined }; for (const x of [n, m]) await SI.pasarAlEquipo(av, x);
      ok(!op(n, `coalesce(details #>> '{sm,eq}', '')`), 'sin contestar, no se abre otro caso'); ok(!!op(m, `coalesce(details #>> '{sm,eq}', '')`), 'contestada y sin moverse, pasa al equipo'); ok((await ve(m)) === null, 'y ahí ya no se ofrece'); }

    console.log('9b · «Entregado» después de «Sí estuve»');
    const CLI_ = idDe('citaAccion', 'cita/[num]/acciones'), frena = /no había llegado nadie/, vuelta = (x) => lib('citas-flujo').vencerCitas({ numero: x }); // el barrido hace esto para todas, una vez por hora
      const lista = async (n, x) => { bien(await pide(x), 'decirlo'); bien(await contesta(n, x, 'no'), 'sí estuve'); bien(await paso(n, x, 'listo'), 'listo'); return x; };
      // Lista hace 60 horas y contestada hace 62: solo falta el aviso.
      const vieja = async (n, x) => { bien(await pide(x), 'decirlo'); bien(await contesta(n, x, 'no'), 'sí estuve'); sql(`update help_requests set created_at = now() - interval '65 hours', reply_at = now() - interval '62 hours' where operation_id = ${deOp(x)}; update operations set status_detail = 'ready' where number = '${x}'; insert into operation_events (operation_id, kind, actor, at) values (${deOp(x)}, 'ready', 'member', now() - interval '60 hours')`); return x; };
      const V = { hace: 4000, llego: 3990 }, pasa = (x) => sql(`update help_requests set close_notice_at = close_notice_at - interval '49 hours' where operation_id = ${deOp(x)}`);
      for (const [n, f, m] of [[H, hog, 'Hogar'], [A, aut, 'Auto a domicilio']]) { const x = await vieja(n, f(V)); malo(await paso(n, x, 'entregado'), frena, `${m}: no cierra al momento`); ok(estado(x) === 'confirmed|ready|-' && avisos(x, 'cita_cierra_ayuda') === '1', `${m}: sale el aviso de cierre`);
        malo(await paso(n, x, 'entregado'), frena, `${m}: otra vez, tampoco`); await vuelta(x); ok(estado(x) === 'confirmed|ready|-' && avisos(x, 'cita_cierra_ayuda') === '1', `${m}: con el plazo corriendo ni se cierra ni se avisa dos veces`);
        pasa(x); await vuelta(x); ok(estado(x) === 'done|done|-' && salio(x) === '0|0', `${m}: sin contestar, se cierra sola`); }
      { const x = await vieja(H, hog(V)); malo(await paso(H, x, 'entregado'), frena, 'con aviso'); bien(await dice(x, 'revisar'), 'pide la revisión'); pasa(x); malo(await paso(H, x, 'entregado'), frena, 'en revisión tampoco, aunque pase el plazo'); await vuelta(x); ok(estado(x) === 'confirmed|ready|-', 'ni se cierra sola');
        bien(await decide(cola(x), null), 'el equipo la cierra'); await vuelta(x); ok(estado(x) === 'done|done|-', 'cerrado el caso, se cierra como cualquier visita que ya cumplió su plazo'); }
      { const x = await lista(H, hog()); bien(await dice(x, 'revisar'), 'recién lista, pide la revisión'); malo(await paso(H, x, 'entregado'), frena, 'en revisión no se entrega'); bien(await decide(cola(x), null), 'el equipo la cierra'); bien(await paso(H, x, 'entregado'), 'y entonces sí se entrega'); ok(estado(x) === 'done|done|-', 'queda hecha'); }
      { const x = await lista(H, hog()); malo(await paso(H, x, 'entregado'), frena, 'recién lista, tampoco'); bien(await accion(c, CLI_, [x, 'recibi']), '«Todo bien» de la persona la cierra'); ok(estado(x) === 'done|done|-', 'cerrada por ella'); }
      { const x = hog(); bien(await pide(x), 'decirlo'); bien(await contesta(H, x, 'no'), 'no'); bien(await dice(x, 'llegaron'), 'ya llegaron'); bien(await paso(H, x, 'listo'), 'listo'); bien(await paso(H, x, 'entregado'), 'retirado, cierra como cualquier visita'); ok(estado(x) === 'done|done|-' && avisos(x, 'cita_cierra_ayuda') === '0', 'sin aviso previo'); }

    console.log('10 · Las pantallas del negocio y del equipo');
    const foto = async (de, url, nombre, lang = 'es', prep = null) => {
      for (const [suf, V] of [['tel', TEL], ['pc', DESK]]) {
        const k = await br.newContext({ ...V, storageState: await de.context().storageState() }); await medios(k);
        await k.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await k.newPage();
        await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); await p.waitForTimeout(600);
        if (prep) { await prep(p); await p.waitForTimeout(400); }
        const ancho = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ancho > 1) throw new Error(`ASSERT ${nombre}-${suf}: se sale ${ancho}px del ancho`);
        const alto = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('*')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.clientWidth > 300).map((e) => e.scrollHeight + e.getBoundingClientRect().top)));
        await p.setViewportSize({ width: V.viewport.width, height: Math.min(4000, Math.max(V.viewport.height, Math.ceil(alto) + 20)) }); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(400);
        await p.screenshot({ path: path.join(CAP, `${nombre}-${lang}-${suf}.png`) }); await k.close();
      }
    };
    const ir = async (p, url) => { await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]); await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const boton = (p, name) => p.getByRole('button', { name }).locator('visible=true').first();
    const mira = async (p, t, m) => { await p.getByText(t).locator('visible=true').first().waitFor({ timeout: 20000 }).catch(async () => { await p.screenshot({ path: path.join(CAP, 'fallo.png'), fullPage: true }); throw new Error('ASSERT no se ve: ' + (m || t)); }); console.log('  ✓', m || String(t)); };
    const noMira = async (p, t, m) => ok((await p.getByText(t).locator('visible=true').count()) === 0, m), det = (n) => `/panel/${H.id}/hoy?det=cita:${n}`;
    const responde = async (p, chip, texto) => { await p.getByText(chip, { exact: true }).locator('visible=true').first().click(); await p.locator('textarea:visible').last().fill(texto); };
    { const x = await vieja(H, hog(V)); await ir(H.p, det(x)); await mira(H.p, /le avisamos antes de cerrar.*se cierra sola/, 'el panel dice cuándo se cierra'); await noMira(H.p, /Cerrar la visita/, 'sin el botón de cerrar'); for (const l of ['es', 'en']) await foto(H.p, det(x), 'p4-cierre', l); }
    { const x = hog({ llego: null }); sql(`update operations set status_detail = 'road' where number = '${x}'`); bien(await pide(x, { reason: 'win', body: 'Todavía no llegan y ya pasó la hora.' }), 'pedir en camino');
      sql(`update operations set status_detail = 'in' where number = '${x}'; insert into operation_events (operation_id, kind, actor, at) values (${deOp(x)}, 'arrived', 'member', now() - interval '15 minutes')`);
      await ir(H.p, det(x)); await responde(H.p, 'Tiene razón', 'Tienes razón, disculpa.'); bien(await pide(x), 'decirlo'); await boton(H.p, /^Enviar respuesta/).click(); await mira(H.p, /cambió mientras la mirabas/, 'con la pantalla abierta, el panel avisa que cambió');
      await mira(H.p, /Mientras no contestes, la visita no avanza/, 'enseña lo nuevo'); ok((await H.p.locator('textarea:visible').count()) === 0 && estado(x) === 'confirmed|in|-' && salio(x) === '0|0', 'y pide escoger otra vez, sin cancelar nada'); await foto(H.p, det(x), 'p5-cambio'); }
    { const n = hog(); bien(await pide(n), 'decirlo'); await ir(H.p, det(n)); await mira(H.p, 'No ha llegado nadie', 'el panel dice el motivo con las palabras de una visita'); await mira(H.p, /Mientras no contestes, la visita no avanza.*se devuelven \$30/, 'y qué pasa si acepta');
      await noMira(H.p, /No me atendieron/, 'no habla de un local'); await noMira(H.p, 'Proponer otra cosa', 'solo dos respuestas'); for (const t of ['Armar el precio completo', 'Terminé', /¿No hay nadie\?/]) await noMira(H.p, t, `sin los pasos que no entran (${t})`); await foto(H.p, det(n), 'p1-aviso'); await foto(H.p, det(n), 'p1-aviso', 'en');
      await foto(H.p, det(n), 'p2-estuve', 'es', (p) => responde(p, 'Sí estuve', 'Estoy en la puerta de atrás, junto al garaje. ¿Me abres?'));
      await responde(H.p, 'Tiene razón', 'Tienes razón, disculpa.'); await foto(H.p, det(n), 'p3-tienerazon', 'es', (p) => responde(p, 'Tiene razón', 'Tienes razón, disculpa.')); await boton(H.p, /^Cancelar la visita y devolver \$30/).click(); await mira(H.p, /visita quedó cancelada/i, 'al aceptar, la visita queda cancelada'); ok(estado(n) === CX && salio(n) === '1|3000', 'y vuelve todo');
      const e = hog(), s0 = hog({ dep: 0 }); for (const x of [e, s0]) { bien(await pide(x), 'decirlo'); bien(await contesta(H, x, 'no'), 'no'); if (x === e) { await ir(H.p, det(e)); await mira(H.p, 'Armar el precio completo', 'con «Sí estuve», vuelven los pasos'); } bien(await dice(x, 'revisar'), 'revisar'); } const caso = (x) => `/admin/colas?caso=${cola(x)}`;
      await ir(S, caso(e)); await mira(S, /la persona dice que no hay nadie/, 'Colas dice qué pasó'); await mira(S, /la visita se cancela y vuelve todo lo pagado \(\$30/, 'y qué pasa si le da la razón'); await foto(S, caso(e), 'a1-colas'); await foto(S, caso(e), 'a1-colas', 'en');
      await ir(S, caso(s0)); await mira(S, 'Cancelar la visita', 'sin nada pagado, el botón de cancelar'); await mira(S, 'Nada: no pagó en la app', 'y no habla de un local'); await foto(S, caso(s0), 'a2-sinpago'); }
  } finally {
    tope?.(); minutos?.();
    if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'confirmed')`);
    for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
    await br.close();
  }
  console.log('nadie-llego ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
