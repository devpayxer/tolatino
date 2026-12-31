// 24 dic (HGR-4 y HGR-5) · La garantía del trabajo se reclama desde la app mientras viva (no solo 7 días), con el SERVIDOR real, en teléfono y computadora, ES y EN:
//   plazo por la zona de la ciudad (último día y el siguiente, 31 ene + 1 mes), solo «quedó mal» y sin pedir dinero pasados los 7 días, nadie reclama la de otro,
//   se reclama otra vez solo con la anterior cerrada (y nunca si una segunda vuelta movió dinero), Mi casa lleva al reclamo, el panel del negocio lo dice,
//   y al revisar el trabajo sale la garantía que guardó la cita (HGR-5).
// Uso: node pruebas/e2e/garantia-se-reclama.cjs (con el servidor de pruebas/servir/servir.sh). Capturas: $CAPTURAS (o <salida>/cap-garantia).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { cargar } = require('../lib/ts-servidor.cjs');
const B = ENT.B, CAP = process.env.CAPTURAS || path.join(process.env.PRUEBAS_SALIDA || '/tmp/tolatino-pruebas', 'cap-garantia'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const uno = (q) => sql(q).split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const ve = async (p, t, m) => ok(await espera(async () => { const x = await texto(p); return t instanceof RegExp ? t.test(x) : x.includes(t); }), m ?? `se lee «${t}»`);
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 };
const idAccion = (nombre) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node; const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes('ayuda')); if (!e) throw new Error('acción sin id: ' + nombre); return e[0]; };
const accion = async (p, args) => {
  const r = await p.evaluate(async ([id, args]) => (await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) })).text(), [idAccion('ayudaCitaPedir'), args]);
  const l = r.split('\n').find((x) => /^1:/.test(x)); return l ? JSON.parse(l.slice(2)) : null;
};
const HOG = 'plomeria-rodriguez', ops = [];
let CASA = null;
/* Una cita dada: el día en que se terminó (expresión SQL de fecha, hora de la ciudad) y los meses de garantía que guardó (0 = sin garantía). */
const cita = (U, dia, meses, o = {}) => {
  const num = 'C-' + uno(`select nextval('operations_appt_seq')`), biz = o.biz ?? HOG, rubro = o.rubro ?? 'hogar';
  const det = JSON.stringify({ rubro, svc: { es: 'Destape de drenaje', en: 'Drain cleaning' }, ...(CASA && !o.biz ? { casa: { id: CASA, dir: '12 W Broad St' } } : {}) });
  const id = uno(`insert into operations (number, client_key, is_test, duration_min, pay_mode, business_id, user_id, city_id, kind, status, status_detail, scheduled_at, done_at, details, total_cents)
    select '${num}', gen_random_uuid(), true, 60, 'local', b.id, '${U}', b.city_id, 'appointment', '${o.st ?? 'done'}', ${o.paso ? `'${o.paso}'` : 'null'}, x.t, ${o.st ? 'null' : 'x.t'}, '${det}'::jsonb, 18500
      from businesses b join cities ci on ci.id = b.city_id cross join lateral (select ((${dia}) + time '23:30') at time zone ci.timezone as t) x where b.id = '${biz}' returning id`);
  if (meses) sql(`insert into operation_warranties (operation_id, business_id, city_id, months, covers, excludes) select id, business_id, city_id, ${meses}, '{mano_obra}', '{mal_uso}' from operations where id = ${id} on conflict do nothing`);
  ops.push(id); return { num, id };
};
const ay = (c, que) => sql(`select ${que} from help_requests where operation_id = ${c.id}`);

(async () => {
  const br = await chromium.launch(); let taller = null, hogar = null;
  try {
    const persona = async (nombre, opciones = TEL) => {
      const ctx = await br.newContext({ ...opciones, locale: 'es-US' }), p = await ctx.newPage(), T = require('../lib/negocio-nuevo.cjs').telLibre();
      const U = uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), '${nombre}', 'Garantia', 'hzl', 'es', true) returning id`);
      await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: T }); await api(p, '/api/cuenta/verificar', { telefono: T, codigo: a.codigoPrueba ?? a.codigo });
      return { ctx, p, U };
    };
    const ana = await persona('Ana'), beto = await persona('Beto'), p = ana.p, U = ana.U;
    const A = uno(`insert into user_addresses (user_id, street, zip) values ('${U}', '12 W Broad St', '18201') returning id`);
    CASA = uno(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${U}', '${A}', 'casa', 'inq', true) returning id`);
    const HOY = `(now() at time zone (select timezone from cities where id = 'hzl'))::date`;
    /* El día de término y los meses de garantía que vencen exactamente hoy (o `atras` días antes): así «hoy» es el último día (o el siguiente). Con un mes solo no siempre hay: nada vence un 31 de diciembre
       (30 nov → 30 dic, 1 dic → 1 ene); con dos, sí (31 oct). */
    const venceEn = (atras) => { const x = uno(`select d::date || '|' || m from generate_series(1, 3) m, generate_series(${HOY} - 100, ${HOY} - 9, interval '1 day') d where (d::date + make_interval(months => m))::date = ${HOY} - ${atras} order by m, d desc limit 1`); if (!x) throw new Error('ninguna garantía vence ese día'); const [d, m] = x.split('|'); return [`date '${d}'`, Number(m)]; };
    const ocho = cita(U, `${HOY} - 8`, 6), sin = cita(U, `${HOY} - 8`, 0), ultimo = cita(U, ...venceEn(0)), pasada = cita(U, ...venceEn(1)), enero = cita(U, `date '2026-01-31'`, 1);
    const ayuda = (c) => `${B}/cita/${c.num}/ayuda?de=compa`;

    // 1 · Día 8 con garantía: la pantalla, y se manda desde ella.
    await p.goto(ayuda(ocho)); await ve(p, 'En garantía hasta el'); await ve(p, 'Cubre la mano de obra. No cubre mal uso', 'dice qué cubre y qué no');
    let t = await texto(p);
    ok(t.includes('Quedó mal o volvió a fallar') && !t.includes('Cobró más de lo aprobado') && !t.includes('Que me devuelvan') && !t.includes('Solo se devuelve') && t.includes('Pide que vuelvan sin cargo'), 'pasados los 7 días solo «quedó mal», sin pedir dinero');
    await p.screenshot({ path: `${CAP}/tel-es-reclamar.png`, fullPage: true });
    await p.locator('input[type=file]').first().setInputFiles(ENT.rec('fotos') + '/galeria.png');
    await p.locator('textarea').first().fill('El drenaje se volvió a tapar igual que antes.');
    const enviar = p.getByRole('button', { name: 'Enviar solicitud' }).last();
    ok(await espera(() => enviar.isEnabled()), 'con la foto y el texto se puede enviar'); await enviar.click();
    ok(await espera(() => ay(ocho, `reason || '|' || wants || '|' || status`) === 'bad|reponer|open'), 'queda como «quedó mal» y «que vuelvan», abierta');
    const foto = uno(`select id from media where owner_kind = 'help' and owner_id = '${ay(ocho, 'id')}'`);
    const otraFoto = () => uno(`insert into media select (jsonb_populate_record(m, jsonb_build_object('id', gen_random_uuid(), 'owner_kind', 'user', 'owner_id', '${U}'))).* from media m where m.id = '${foto}' returning id`);
    const pide = (c, x = {}, pag = p) => accion(pag, [c.num, { reason: 'bad', wants: 'corr', body: 'Volvió a fallar el trabajo que hicieron.', fotos: [otraFoto()], ...x }]);

    // 2 · Sin garantía, otra persona, dinero, último día y el siguiente, 31 de enero.
    let r = await pide(sin); ok(!r.ok && /hasta 7 días/.test(r.msg.es), 'día 8 sin garantía: no');
    await p.goto(ayuda(sin)); await ve(p, 'hasta 7 días después'); ok(!(await texto(p)).includes('GARANTÍA DEL TRABAJO'), 'sin garantía no se anuncia ninguna');
    await beto.p.goto(B + '/cuenta'); r = await pide(ultimo, {}, beto.p); ok(!r.ok && /no existe/.test(r.msg.es) && ay(ultimo, 'count(*)') === '0', 'otra persona no reclama la garantía de nadie');
    ok((await beto.p.goto(ayuda(ultimo))).status() === 404, 'ni ve su pantalla');
    await p.goto(ayuda(ultimo));
    r = await pide(ultimo, { wants: 'rev' }); ok(!r.ok && /no se pide dinero/.test(r.msg.es), 'pasados los 7 días no se pide dinero');
    r = await pide(ultimo, { amount: '20' }); ok(!r.ok, 'ni con un monto');
    r = await pide(ultimo, { reason: 'more' }); ok(!r.ok && /quedó mal/.test(r.msg.es), 'ni otro motivo');
    r = await pide(ultimo); ok(r.ok, 'el último día (hora de la ciudad) todavía se reclama');
    r = await pide(pasada); ok(!r.ok && /La garantía venció el/.test(r.msg.es) && ay(pasada, 'count(*)') === '0', 'al día siguiente ya no');
    await p.goto(ayuda(pasada)); await ve(p, 'La garantía venció el'); await p.screenshot({ path: `${CAP}/tel-es-vencida.png`, fullPage: true });
    await p.goto(ayuda(enero)); await ve(p, 'La garantía venció el 28 de febrero de 2026', '1 mes desde el 31 de enero vence el 28 de febrero');

    // 3 · Segunda vez: con una abierta no; cerrada sí, en la misma fila y sin perder lo de antes.
    r = await pide(ocho); ok(!r.ok && /Ya tienes una solicitud/.test(r.msg.es), 'con una abierta no hay segunda');
    const visita = cita(U, `${HOY} - 1`, 0);
    sql(`update operations set status = 'confirmed', done_at = null where id = ${visita.id}`);
    sql(`update help_requests set status = 'resolved', decision = 'ok', reply = 'Vamos el jueves.', reply_at = now(), resolved_at = now(), closed_by = 'user', warranty_op_id = ${visita.id} where operation_id = ${ocho.id}`);
    r = await pide(ocho); ok(!r.ok, 'con la visita sin cargo pendiente tampoco');
    sql(`update operations set status = 'done', done_at = now() where id = ${visita.id}`);
    await p.goto(ayuda(ocho)); await p.getByRole('button', { name: 'Reclamar la garantía' }).first().click(); await ve(p, 'En garantía hasta el'); await p.screenshot({ path: `${CAP}/tel-es-otra-vez.png`, fullPage: true });
    r = await pide(ocho);
    ok(r.ok && ay(ocho, `count(*) || '|' || max(status) || '|' || coalesce(max(warranty_op_id)::text, '-') || '|' || max(first_version->>'visita') || '|' || max(first_version->>'reply') || '|' || max(first_version->>'garantia')`) === `1|open|-|${visita.id}|Vamos el jueves.|true`, 'cerrada: se reclama otra vez y queda lo de antes');
    // Si la segunda vuelta movió dinero, no hay tercera (sus llaves no se repiten).
    sql(`update help_requests set status = 'resolved', resolved_at = now() where operation_id = ${ocho.id}`);
    const pay = uno(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, simulated) select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_gar_' || id, 500, 0, 'captured', true from operations where id = ${ocho.id} returning id`);
    sql(`insert into refunds (payment_id, amount_cents, idem_key, status, reason, initiated_by) values (${pay}, 100, 'ayb-v${ay(ocho, 'id')}-p${pay}', 'done', 'prueba', 'business')`);
    r = await pide(ocho); ok(!r.ok && /Ya tienes una solicitud/.test(r.msg.es), 'con dinero de la segunda vuelta no se reabre');

    // 4 · Mi casa lleva al reclamo; el panel dice que es por garantía; el Super Admin lee lo mismo.
    const nueva = cita(U, `${HOY} - 20`, 3);
    await p.goto(`${B}/cuenta/casas/${CASA}`); await ve(p, 'Garantías vigentes'); await p.screenshot({ path: `${CAP}/tel-es-mi-casa.png`, fullPage: true });
    await p.locator('text=Garantías vigentes').locator('xpath=following::*[contains(text(),"Destape de drenaje")][1]').click(); ok(await espera(() => /\/cita\/C-\d+\/ayuda/.test(p.url())), 'la garantía viva de Mi casa lleva a su reclamo');
    await p.goto(ayuda(nueva)); r = await pide(nueva); ok(r.ok, 'reclamo del día 20');
    const dueno = uno(`select u.phone from business_members m join users u on u.id = m.user_id where m.business_id = '${HOG}' and m.kind = 'owner'`).slice(2);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const x = await br.newContext(o), q = await x.newPage(); await q.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${dueno}'`);
      const a = await api(q, '/api/cuenta/codigo', { telefono: dueno }); await api(q, '/api/cuenta/verificar', { telefono: dueno, codigo: a.codigoPrueba ?? a.codigo });
      await q.goto(`${B}/panel/${HOG}/hoy?det=cita:${nueva.num}`); await ve(q, 'CASO POR GARANTÍA', `panel ${d}: el negocio ve que es por garantía`).catch(async (e) => { console.log('PANEL', q.url(), (await texto(q)).slice(0, 900)); await q.screenshot({ path: `${CAP}/fallo.png` }); throw e; }); await ve(q, 'Cubre la mano de obra'); await q.screenshot({ path: `${CAP}/${d}-es-panel.png`, fullPage: true }); await x.close();
    }
    const nota = cargar('apps/web/lib/garantia-reclamo.ts', { './db': { db: () => ({ query: async (s, v) => ({ rows: JSON.parse(sql(`prepare q as select coalesce(json_agg(x), '[]') from (${s}) x; execute q(${v.map((y) => y == null ? 'null' : `'${y}'`).join(',')});`).replace(/^PREPARE\n/, '')) }) }) }, './plazo-negocio': {} }).notaGarantia;
    const n = await nota(nueva.num, null); ok(n && n.meses === 3 && n.cubre.join() === 'mano_obra', 'el Super Admin recibe la misma nota (sin filtro de negocio)');
    ok((await nota(nueva.num, 'otro-negocio')) === null, 'y otro negocio no la lee');

    // 5 · La pantalla en computadora y en inglés.
    const libre = cita(U, `${HOY} - 9`, 12);
    for (const [d, o, lang, dice] of [['tel', TEL, 'en', 'Under warranty until'], ['esc', ESC, 'es', 'En garantía hasta el'], ['esc', ESC, 'en', 'Under warranty until']]) {
      await p.setViewportSize(o.viewport); await ana.ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); await p.goto(ayuda(libre)); await ve(p, dice, `${d} ${lang}: ${dice}`);
      if (lang === 'en') ok(!/Garantía|Quedó mal|Cubre/.test(await texto(p)), `${d}: en inglés, todo en inglés`);
      await p.screenshot({ path: `${CAP}/${d}-${lang}-reclamar.png`, fullPage: true });
    }
    await ana.ctx.addCookies([{ name: 'tl_lang', value: 'es', url: B }]); await p.setViewportSize(TEL.viewport);

    // 6 · Auto: la garantía del taller, motivo «Sigue el mismo problema».
    const auto = uno(`select id from businesses where category_id = 'NEG-AUTO' order by id limit 1`);
    const antes = uno(`select coalesce((select warranty_months::text from trade_settings where business_id = '${auto}'), 'sin')`);
    sql(`insert into trade_settings (business_id, warranty_months, warranty_miles) values ('${auto}', 3, 3000) on conflict (business_id) do update set warranty_months = 3, warranty_miles = 3000`);
    taller = () => sql(antes === 'sin' ? `delete from trade_settings where business_id = '${auto}'` : `update trade_settings set warranty_months = ${antes || 'null'} where business_id = '${auto}'`);
    const carro = cita(U, `${HOY} - 8`, 0, { biz: auto, rubro: 'auto' });
    await p.goto(ayuda(carro)); await ve(p, 'En garantía hasta el'); await ve(p, '3,000 millas');
    r = await accion(p, [carro.num, { reason: 'igual', wants: 'corr', body: 'Sigue el mismo ruido que antes.' }]); ok(r.ok, 'Auto: el día 8 se reclama por la garantía del taller');

    // 7 · HGR-5: al revisar el trabajo sale la garantía que guardó la cita.
    const lista = cita(U, `${HOY}`, 6, { st: 'confirmed', paso: 'ready' });
    sql(`with e as (insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents) values (${lista.id}, 'hzl', 1, 'answered', 9500, 600, 0, 0) returning id)
      insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, decision, decided_at) select e.id, ${lista.id}, 'now', '{"es":"Cambiar la trampa","en":"Replace the trap"}', '{"es":"Está rota","en":"It is broken"}', 2000, 1, 'ok', now() from e`);
    await p.goto(`${B}/cita/${lista.num}`); await ve(p, /GARANTÍA 6 meses/, 'al revisar el trabajo dice los 6 meses que guardó la cita');
    ok(!(await texto(p)).includes('Pregunta antes de pagar'), 'ya no manda a preguntar'); await p.screenshot({ path: `${CAP}/tel-es-hgr5.png`, fullPage: true });
    // La garantía que hoy ponga el negocio no cambia la que guardó la cita.
    const hoyDa = uno(`select coalesce(warranty_months::text, 'null') from trade_settings where business_id = '${HOG}'`); ok(!!hoyDa, 'el negocio tiene su ficha de herramienta');
    hogar = () => sql(`update trade_settings set warranty_months = ${hoyDa} where business_id = '${HOG}'`);
    sql(`update trade_settings set warranty_months = 24 where business_id = '${HOG}'`); await p.reload(); await ve(p, /GARANTÍA 6 meses/, 'si hoy da 24 meses, la cita sigue diciendo sus 6');
    console.log('GARANTIA-SE-RECLAMA: TODO VERDE');
  } finally {
    if (taller) taller();
    if (hogar) hogar();
    if (ops.length) sql(`update operations set status = 'cancelled' where id in (${ops.join(',')}) and status <> 'done'`);
    await br.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
