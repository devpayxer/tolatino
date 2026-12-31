// 22 dic (Citas · salidas, B-5a) · Las pantallas de la Ayuda a media cita y «No me atendieron» con navegador (teléfono y computadora, ES y EN): el cliente pide a media
// cita y lee antes de enviar que hoy no vuelve dinero, el negocio la acuerda en el panel, la cita se cierra y se ve la rebaja aplicada; se amplía; «No me atendieron»
// con «Tiene razón»; y lo que ve el equipo en Colas. El dinero se comprueba en ayuda-media-cita; aquí, que la pantalla diga lo que pasa.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { telLibre, medios, sql, tarjeta } = require('../lib/negocio-nuevo.cjs');
const { hastaD1 } = require('../lib/alta-hasta-d1.cjs');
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
const negocios = [], BAR = 'barberia-el-primo';

async function publicar(br, cat, sub, nombre) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, cat, [sub], `${nombre} ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St');
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  const [id, uid] = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|');
  ok(!!id, `${cat}: publicado por la pantalla (${id})`); negocios.push(id);
  return { id, uid, p, ctx, tel };
}
const servicio = (n, k, cents) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Servicio ${k} AM","en":"Service ${k} AM"}', ${cents}, '${k}', 60, true, '{}'::jsonb) returning id`).split('\n')[0];
let CLI; const citas = [];
const cita = (n, rubro, svc, sub, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), nom = { es: 'Servicio AM', en: 'Service AM' };
  const det = { ...(rubro ? { rubro } : {}), ...(svc ? { svcId: String(svc) } : {}), ...(o.k ? { k: o.k } : {}), svc: nom, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja', ...(o.dom ? { dom: true } : {}) } : rubro === 'hogar' ? { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 } : {}) };
  const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), 'confirmed', ${o.paso === null ? 'null' : `'${o.paso ?? 'in'}'`}, now() - interval '${o.hace ?? 60} minutes', 60, '${JSON.stringify(det)}'::jsonb, ${sub}, ${sub}, ${o.dep ?? 0}, '${o.dep ? 'app' : 'local'}', now(), now(), gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`).split('\n')[0];
  sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${op}, ${svc || 'null'}, '${JSON.stringify(nom)}'::jsonb, 1, ${sub}, ${sub}, 0, '[]'::jsonb)`);
  if (o.dep) {
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('pi_sim_am_${op}', ${o.dep}, 0, 'acct_sim_${n}', 'succeeded', ${o.dep}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_am_' || id, ${o.dep}, ${o.dep}, 0, 'captured', 'visa', '4242', now(), now(), true from operations where id = ${op}`);
    sql(`update operations set pay_status = 'captured' where id = ${op}`);
  }
  citas.push(num); return num;
};
const L = (o = {}) => ({ urg: 'soon', t: 'Trabajo AM', why: 'Lo pide la revisión.', piezas: [{ n: 'Válvula', cents: 10000 }], horas: 1, foto: null, ...o }); // $201 (impuesto $6)
const op = (num, que) => sql(`select ${que} from operations where number = '${num}'`), deOp = (num) => `(select id from operations where number = '${num}')`;
const plata = (num) => op(num, `total_cents || '|' || tax_cents`);
const linea = (num) => sql(`select l.id from estimate_lines l join estimates e on e.id = l.estimate_id where l.operation_id = ${deOp(num)} and not l.is_extra and e.status <> 'superseded' order by l.id desc limit 1`);
// Lo cobrado con tarjeta | lo devuelto, del libro; y lo que de verdad salió en la pasarela.
const libro = (num) => sql(`select coalesce(sum(amount_cents) filter (where status in ('captured', 'partially_refunded', 'refunded')), 0) || '|' || coalesce(sum(refunded_cents), 0) from payments where operation_id = ${deOp(num)}`);
const salio = (num) => sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from sim_refunds r where r.payment_intent in (select stripe_payment_intent from payments where operation_id = ${deOp(num)})`);
const eventos = (num, k) => sql(`select count(*) from operation_events where kind = '${k}' and operation_id = ${deOp(num)}`);
const ay = (num, que) => sql(`select ${que} from help_requests where operation_id = ${deOp(num)}`);
const acuerdo = (num) => ay(num, `coalesce(agreed_cents::text, '-') || '|' || coalesce(agreed_state, '-') || '|' || coalesce(agreed_due_cents::text, '-')`);
const barrer = () => fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } }).then((r) => r.json());
const barrido = async (...tareas) => { let r; for (let i = 0; i < 40; i++) { r = await barrer(); if (r.corrio) break; await new Promise((s) => setTimeout(s, 500)); } const F = (r.fallas ?? []).filter((x) => tareas.includes(x.tarea)); ok(r.corrio && !F.length, `el barrido corre y no falla en ${tareas.join(' ni en ')}${F.map((x) => ' · ' + x.tarea + ': ' + x.error).join('')}`); };
const CUENTO = 'Dejaron el carro abierto y se fueron, llevo dos horas aquí.', uuid = () => require('crypto').randomUUID();

const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const CAP = process.env.CAPTURAS || path.join(process.env.PRUEBAS_SALIDA || '/tmp', 'cap-ayuda'); fs.mkdirSync(CAP, { recursive: true });

(async () => {
  const br = await chromium.launch(); let restaurar = null;
  try {
    const x = await br.newContext(TEL); await medios(x); const c = await x.newPage(), tel = telLibre(); await entrar(c, tel);
    let id = sql(`select id from users where phone = '+1${tel}'`);
    if (!id) id = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = 'Ana' where id = '${id}'`); CLI = id; const pm = tarjeta(tel);
    const A = await publicar(br, 'Auto', 'Mecánico general', 'Taller AM'); await A.p.goto(B + `/panel/${A.id}/hoy`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${A.id}', 'acct_sim_${A.id}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`);
    sql(`insert into delivery_settings (business_id, pay_card) values ('${A.id}', true) on conflict (business_id) do update set pay_card = true`);
    const PASO = idDe('citaResponder', 'acciones-citas'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones');
    const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); return r; };
    const paso = (num, q) => accion(A.p, PASO, [A.id, num, q, null, null]);
    const modo = sql(`select coalesce(modules_on::text, '') from businesses where id = '${BAR}'`); if (!/citas/.test(modo)) { sql(`update businesses set modules_on = array_append(modules_on, 'citas') where id = '${BAR}'`); restaurar = () => sql(`update businesses set modules_on = array_remove(modules_on, 'citas') where id = '${BAR}'`); }
    const z = await br.newContext(TEL); const Z = await z.newPage(); await entrar(Z, '5705550166');
    const s = await br.newContext(TEL); const S = await s.newPage(); await entrar(S, '5705550199');

    // La misma pantalla en teléfono y computadora (con la sesión de quien la mira), en el idioma pedido; no se sale del ancho.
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
    const ir = async (p, url, lang = 'es') => { await p.context().addCookies([{ name: 'tl_lang', value: lang, url: B }]); await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const boton = (p, name) => p.getByRole('button', { name, exact: true }).locator('visible=true').first();
    const ve = async (p, t, m) => { await p.getByText(t).locator('visible=true').first().waitFor({ timeout: 20000 }).catch(async () => { await p.screenshot({ path: path.join(CAP, 'fallo.png'), fullPage: true }); throw new Error('ASSERT no se ve: ' + (m || t)); }); console.log('  ✓', m || String(t)); };
    const noVe = async (p, t, m) => ok((await p.getByText(t).locator('visible=true').count()) === 0, m);
    const CTA = 'Dejaron el carro abierto y se fueron, llevo dos horas aquí.';
    const ayuda = (n) => `/cita/${n}/ayuda?de=compa`, det = (b, n) => `/panel/${b}/hoy?det=cita:${n}`;
    const llena = async (p, motivo, cuanto, en) => {
      await boton(p, motivo).click(); await p.getByLabel(en ? 'What happened' : 'Qué pasó', { exact: true }).locator('visible=true').fill(CTA);
      if (cuanto) { await p.getByRole('radio', { name: en ? /Lower the price/ : /Que me rebajen/ }).click(); await p.getByLabel(en ? 'HOW MUCH OFF DO YOU ASK? · OPTIONAL' : '¿CUÁNTO PIDES DE REBAJA? · OPCIONAL', { exact: true }).fill(cuanto); }
    };
    const responde = async (p, chip, texto) => { await p.getByText(chip, { exact: true }).locator('visible=true').first().click(); await p.locator('textarea:visible').last().fill(texto); };

    console.log('1 · A media cita: se pide, se acuerda y se aplica al cerrar');
    const dia = servicio(A.id, 'diag', 8900), fijo = servicio(A.id, 'fijo', 10000);
    const n = cita(A.id, 'auto', dia, 8900, { k: 'diag', dep: 2000 }); bien(await accion(A.p, MANDAR, [A.id, n, [L()]]), 'mandar'); bien(await accion(c, DECIDIR, [n, [linea(n)], pm]), 'aprobar');
    // Por donde entra la persona: «Ayuda con la cita» abre El Compa, que ofrece la ayuda (23 dic: antes no salía a media cita).
    const porCompa = async (num, opcion) => { await ir(c, `/cita/${num}/ayuda`); await ve(c, opcion, `El Compa ofrece «${opcion}»`); ok((await c.locator('[data-razones]').getByText('Voy tarde').count()) === 0, 'y no «Voy tarde»'); await foto(c, `/cita/${num}/ayuda`, `c0-compa-${num}`); await c.getByText(opcion, { exact: true }).locator('visible=true').first().click(); await c.waitForURL(/ayuda\?de=compa/, { timeout: 20000 }); await ve(c, /Cuéntalo con calma/, 'y abre el formulario'); };
    await porCompa(n, 'Algo no salió bien');
    await ir(c, ayuda(n)); await ve(c, 'Dejaron el trabajo a medias'); await ve(c, /el dinero no vuelve ahora/, 'antes de enviar dice que hoy no vuelve dinero'); await noVe(c, 'No quedó como lo pedí', 'sin los motivos de una cita terminada');
    await llena(c, 'Dejaron el trabajo a medias', '40'); await ve(c, /Que me rebajen el precio/);
    await foto(c, ayuda(n), 'c1-pedir', 'es', (p) => llena(p, 'Dejaron el trabajo a medias', '40')); await foto(c, ayuda(n), 'c1-pedir', 'en', (p) => llena(p, 'They left the job half done', '40', true));
    await ir(c, ayuda(n)); await llena(c, 'Dejaron el trabajo a medias', '40'); await boton(c, 'Enviar solicitud').click();
    await ve(c, /Lo que acuerden se aplica al cerrar/, 'pendiente: lo dice'); await foto(c, ayuda(n), 'c2-pendiente');
    const abre = async (p) => { await responde(p, 'Tiene razón', 'Tienes razón, disculpa. Lo rebajamos.'); };
    await ir(A.p, det(A.id, n)); await ve(A.p, /hoy no se devuelve nada|hoy no vuelve dinero/i, 'panel: a media cita no se devuelve').catch(() => undefined);
    await abre(A.p); await ve(A.p, /hoy no se devuelve nada/); await foto(A.p, det(A.id, n), 'p1-media', 'es', abre); await foto(A.p, det(A.id, n), 'p1-media', 'en', (p) => responde(p, 'They are right', 'You are right, sorry. We take it off.'));
    await ir(A.p, det(A.id, n)); await abre(A.p); await boton(A.p, 'Rebajar al cerrar').click(); await ve(A.p, /Acordado: se rebajan \$40/);
    await ir(c, ayuda(n)); await ve(c, /Se rebajan \$40(\.00)? al cerrar/); await foto(c, ayuda(n), 'c3-acordada'); await foto(c, ayuda(n), 'c3-acordada', 'en'); await foto(A.p, det(A.id, n), 'p2-acordada');
    bien(await paso(n, 'listo'), 'listo'); bien(await paso(n, 'entregado'), 'entregado');
    await ir(c, ayuda(n)); await ve(c, /Se aplicó la rebaja de \$40/); await foto(c, ayuda(n), 'c4-aplicada');

    console.log('2 · Se amplía una vez');
    await boton(c, 'Ampliar mi solicitud').click(); await boton(c, 'Sigue el mismo problema').click(); await c.getByLabel('Qué pasó', { exact: true }).locator('visible=true').fill('Al llegar a casa el carro seguía haciendo el mismo ruido.');
    await c.screenshot({ path: path.join(CAP, 'c5-ampliar-es-tel.png') }); await boton(c, 'Enviar ampliación').click();
    await ve(c, /^AHORA · /, 'las dos versiones: la de ahora'); await ve(c, /^ANTES · /, 'y la de antes, con su fecha'); await ve(c, /Se aplicó la rebaja de \$40/, 'la rebaja sigue a la vista'); await noVe(c, 'Ampliar mi solicitud', 'no se amplía dos veces');
    await foto(c, ayuda(n), 'c6-ampliada'); await foto(c, ayuda(n), 'c6-ampliada', 'en');
    await ir(A.p, det(A.id, n)); await ve(A.p, /La amplió el /); await ve(A.p, /^ANTES · /); await foto(A.p, det(A.id, n), 'p3-ampliada');

    console.log('3 · «No me atendieron»');
    const temprano = cita(BAR, '', null, 4000, { dep: 1000, paso: null, hace: 5 }); await ir(c, ayuda(temprano)); await ve(c, /puedes decirlo desde las /, 'si todavía no toca, dice desde cuándo'); await foto(c, ayuda(temprano), 'c7-todavia');
    const b = cita(BAR, '', null, 4000, { dep: 1000, paso: null }); await porCompa(b, 'No me atendieron'); await ir(c, ayuda(b));
    await ve(c, /tiene \d+ h para contestar/, 'dice el plazo'); await ve(c, /se te devuelve lo que pagaste/, 'y qué pasa si no contesta');
    const escribe = async (p, en) => p.getByLabel(en ? 'What happened' : 'Qué pasó', { exact: true }).locator('visible=true').fill(en ? 'I have been waiting for an hour and nobody sees me.' : 'Llevo una hora esperando y nadie me atiende.');
    await foto(c, ayuda(b), 'c8-noatendio', 'es', (p) => escribe(p)); await foto(c, ayuda(b), 'c8-noatendio', 'en', (p) => escribe(p, true));
    await ir(c, ayuda(b)); await escribe(c); await boton(c, 'Enviar solicitud').click(); await ve(c, /la cita se cancela y se te devuelve/); await foto(c, ayuda(b), 'c9-esperando');
    const razon = (p) => responde(p, 'Tiene razón', 'Tienes razón, disculpa la espera.');
    await ir(Z, det(BAR, b)); await ve(Z, /Con «Tiene razón», la cita se cancela y se devuelven \$10/, 'antes de tocar dice que cancela y devuelve'); await noVe(Z, 'Proponer otra cosa', 'solo dos respuestas');
    await foto(Z, det(BAR, b), 'p4-noatendio'); await razon(Z); await foto(Z, det(BAR, b), 'p5-tienerazon', 'es', razon); await foto(Z, det(BAR, b), 'p5-tienerazon', 'en', (p) => responde(p, 'They are right', 'You are right, sorry for the wait.'));
    await ir(Z, det(BAR, b)); await razon(Z); await boton(Z, /^Cancelar la cita y devolver \$10/).click(); await ve(Z, /la cita quedó cancelada/i);
    ok(sql(`select status || '|' || cancel_reason from operations where number = '${b}'`) === 'cancelled|no_atendio', 'la cita quedó cancelada');
    await ir(c, ayuda(b)); await ve(c, 'La cita se canceló'); await foto(c, ayuda(b), 'c10-cancelada');

    console.log('4 · El equipo ve lo mismo');
    const m = cita(A.id, 'auto', fijo, 10000, { k: 'fijo', dep: 1000 }), m2 = cita(BAR, '', null, 4000, { dep: 1000, paso: null });
    const PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), NEG = idDe('citaAyudaResponder', 'acciones-citas'), RESPONDE = idDe('ayudaCitaResponder', 'ayuda/acciones'), uuid = () => require('crypto').randomUUID();
    for (const [num, neg, pg, reason] of [[m, A.id, A.p, 'medias'], [m2, BAR, Z, 'noatendio']]) {
      await ir(c, ayuda(num)); bien(await accion(c, PEDIR, [num, { reason, wants: 'rev', body: CTA, amount: reason === 'medias' ? '30' : null, fotos: [] }]), 'pedir');
      await ir(pg, det(neg, num)); bien(await accion(pg, NEG, [neg, num, 'no', 'No estamos de acuerdo.', null, uuid(), sql(`select extract(epoch from updated_at)::text from help_requests where operation_id = (select id from operations where number = '${num}')`)]), 'no'); await ir(c, ayuda(num)); bien(await accion(c, RESPONDE, [num, 'revisar', uuid()]), 'revisar');
    }
    const caso = (num) => `/admin/colas?caso=${sql(`select id from queue_items where subject_kind = 'help_request' and status = 'open' and subject_id = (select h.id::text from help_requests h join operations o on o.id = h.operation_id where o.number = '${num}') order by id desc limit 1`)}`;
    await ir(S, caso(m)); await ve(S, /hoy no se devuelve nada/, 'Colas: la misma regla en marcha'); await ve(S, 'Resolver y rebajar'); await noVe(S, 'Resolver y devolver', 'sin devolver a media cita'); await foto(S, caso(m), 'a1-media'); await foto(S, caso(m), 'a1-media', 'en');
    await ir(S, caso(m2)); await ve(S, /la cita se cancela y se devuelve todo lo pagado/, 'Colas: «No me atendieron»'); await ve(S, 'Cancelar la cita y devolver'); await foto(S, caso(m2), 'a2-noatendio');
  } finally {
    restaurar?.();
    if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'confirmed')`);
    for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
    await br.close();
  }
  console.log('ayuda-media-cita-ui ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
