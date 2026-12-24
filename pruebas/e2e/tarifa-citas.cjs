// 22 dic (Citas · dinero, subida A: D1 y D2 de docs/diseno/plan/citas-dinero-salidas.md) · La tarifa por hora y el descuento del diagnóstico o la visita, con el
// servidor real (las acciones del panel y de «Tu cita») sobre negocios que esta prueba publica por /publica:
//   1. Hogar y Auto recién publicados tienen su tarifa de fábrica guardada; 1,5 h cobran la que enseña el panel, también después de cambiarla.
//   2. Sin fila en trade_settings (como los publicados antes): el estimado y «algo más» cobran la de fábrica y la dejan guardada; dos a la vez, una sola fila.
//   3. Un estimado viejo guardado con tarifa 0: «algo más» con horas se rechaza; con precio, sí.
//   4. Descuento: un servicio viejo sin «cred» se descuenta igual; los extras de la reserva, no; sin aprobar nada, no hay descuento; vale la forma de cobrar copiada al
//      reservar; un estimado ya creado conserva su descuento y su tarifa.
//   5. La migración 0579, dos veces: una fila por negocio de Auto u Hogar, sin tocar las que había; y cambiar de categoría deja la fila.
// Capturas (teléfono) en CAP_DIR: Tu herramienta, el estimado en el panel y el del cliente.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const { hastaD1 } = require('../lib/alta-hasta-d1.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
const B = ENT.B, FP = ENT.rec('fotos') + '/', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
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
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const negocios = [], FAB = 9500;

// Publica por la pantalla un negocio de la categoría (el alta real) y devuelve su id con la página de su dueño abierta.
async function publicar(br, cat, sub, nombre) {
  const ctx = await br.newContext(TEL); await medios(ctx); const p = await ctx.newPage(), tel = telLibre();
  await hastaD1(p, B, tel, cat, [sub], `${nombre} ${tel.slice(-4)}`);
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 });
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) { await dir.fill('412 N Wyoming St'); await p.getByPlaceholder('18201').first().fill('18201'); }
  await p.waitForTimeout(500); await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(1200);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor({ timeout: 25000 });
  const [id, uid] = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|');
  ok(!!id, `${cat}: publicado por la pantalla (${id})`); negocios.push(id);
  return { id, uid, p, ctx };
}
const tarifa = (n) => sql(`select coalesce((select labor_rate_cents::text from trade_settings where business_id = '${n}'), 'sin fila')`);
const sinFila = (n) => sql(`delete from trade_settings where business_id = '${n}'`);
const servicio = (n, k, cents, attrs = {}) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Servicio ${k} TC","en":"Service ${k} TC"}', ${cents}, '${k}', 60, true, '${JSON.stringify(attrs)}'::jsonb) returning id`).split('\n')[0];
let CLI;
const cita = (n, rubro, svc, k, sub, o = {}) => {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`);
  const det = { rubro, svcId: String(svc), k, svc: { es: `Servicio ${k} TC`, en: `Service ${k} TC` }, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, w: 'deja' } : { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, win: 0 }), ...(o.adds ? { adds: o.adds } : {}) };
  sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${CLI}', (select id from business_members where business_id = b.id and kind = 'owner' limit 1), 'confirmed', '${o.paso ?? 'in'}', date_trunc('hour', now()), 60, '${JSON.stringify(det)}'::jsonb, ${sub}, ${sub}, 0, 'local', now(), now(), gen_random_uuid(), true from businesses b where b.id = '${n}'`);
  return num;
};
const L = (horas, o = {}) => ({ urg: 'soon', t: 'Mano de obra TC', why: 'Lo pide la revisión.', piezas: [], horas, foto: null, ...o });
const est = (num, que) => sql(`select ${que} from estimates e join operations o on o.id = e.operation_id where o.number = '${num}' and e.status <> 'superseded' order by e.version desc limit 1`);
const lineas = (num, extra = false) => sql(`select string_agg(line_total_cents::text, ',' order by l.id) from estimate_lines l join operations o on o.id = l.operation_id join estimates e on e.id = l.estimate_id where o.number = '${num}' and l.is_extra = ${extra} and e.status <> 'superseded'`);
const fotoDe = (uid) => sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', '${uid}', '/medios/n/' || gen_random_uuid() || '.jpg', '${uid}', 'visible', true) returning id`).split('\n')[0];

(async () => {
  const br = await chromium.launch();
  try {
    // La clienta: una cuenta nueva de esta prueba.
    const cc = await br.newContext(TEL); const c = await cc.newPage(), telC = telLibre();
    await c.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${telC}'`);
    const a0 = await api(c, '/api/cuenta/codigo', { telefono: telC }); await api(c, '/api/cuenta/verificar', { telefono: telC, codigo: a0.codigoPrueba });
    CLI = sql(`select id from users where phone = '+1${telC}'`); if (!CLI) CLI = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telC}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = coalesce(nullif(first_name, ''), 'Ana'), last_name = coalesce(nullif(last_name, ''), 'Prueba') where id = '${CLI}'`);
    const MANDAR = idDe('estimadoMandar', 'acciones-estimado'), EXTRA = idDe('extraPedir', 'acciones-estimado'), HERR = idDe('herramientaGuardar', 'acciones-oficios'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones');

    console.log('1 · Recién publicados');
    const H = await publicar(br, 'Hogar', 'Plomería', 'Plomeria TC'), A = await publicar(br, 'Auto', 'Mecánico general', 'Taller TC');
    ok(tarifa(H.id) === String(FAB) && tarifa(A.id) === String(FAB), 'Hogar y Auto nacen con su tarifa guardada: $95, la de fábrica');
    const vis = servicio(H.id, 'visita', 8900), dia = servicio(A.id, 'diag', 8900); // sin «cred»: como un servicio viejo
    const h1 = cita(H.id, 'hogar', vis, 'visita', 8900), a1 = cita(A.id, 'auto', dia, 'diag', 8900);
    await H.p.goto(B + `/panel/${H.id}/vendes/herramienta`); await H.p.getByText(/\$95/).first().waitFor({ timeout: 20000 });
    ok(/\$95/.test(await texto(H.p)), 'el panel de Hogar enseña $95');
    await H.p.goto(B + `/panel/${H.id}/hoy?det=cita:${h1}`); await H.p.getByRole('button', { name: 'Armar el precio completo' }).filter({ visible: true }).first().click();
    await H.p.getByText(/\$95 la hora/).filter({ visible: true }).first().waitFor({ timeout: 10000 });
    await H.p.getByLabel('QUÉ ES', { exact: true }).filter({ visible: true }).first().fill('Cambiar la válvula de la ducha');
    for (let i = 0; i < 3; i++) await H.p.getByRole('button', { name: 'Mano de obra +' }).filter({ visible: true }).first().click();
    await H.p.getByText('MANO DE OBRA', { exact: true }).filter({ visible: true }).last().scrollIntoViewIfNeeded(); await H.p.waitForTimeout(400);
    ok(/MANO DE OBRA\s*\$142\.50/.test(await texto(H.p)), 'el panel, al armarlo: 1,5 h = $142.50');
    await H.p.screenshot({ path: OUT + 'tarifa-1-panel-armar.png' });
    let r = await accion(H.p, MANDAR, [H.id, h1, [L(1.5)]]);
    ok(r?.ok === true && lineas(h1) === '14250' && est(h1, 'e.labor_rate_cents') === '9500', 'Hogar: 1,5 h cobran $142.50, lo mismo que enseñó el panel');
    await A.p.goto(B + `/panel/${A.id}/hoy`); r = await accion(A.p, HERR, [A.id, { rate: 12000 }]);
    ok(r?.ok === true && tarifa(A.id) === '12000', 'el taller sube su tarifa a $120');
    r = await accion(A.p, MANDAR, [A.id, a1, [L(1.5)]]);
    ok(r?.ok === true && lineas(a1) === '18000', 'Auto: 1,5 h cobran $180, la tarifa del panel');

    console.log('2 · Sin fila');
    sinFila(H.id); const h2 = cita(H.id, 'hogar', vis, 'visita', 8900);
    r = await accion(H.p, MANDAR, [H.id, h2, [L(1.5)]]);
    ok(r?.ok === true && lineas(h2) === '14250' && tarifa(H.id) === String(FAB), 'sin fila: 1,5 h cobran $142.50 y la tarifa queda guardada');
    sinFila(H.id); await H.p.goto(B + `/panel/${H.id}/hoy?det=cita:${h2}`); await H.p.getByText('Mano de obra TC').first().waitFor({ timeout: 15000 });
    ok(tarifa(H.id) === String(FAB), 'sin fila: abrir la cita en el panel también la deja guardada');
    sinFila(H.id); const fijo = servicio(H.id, 'fijo', 10000), h3 = cita(H.id, 'hogar', fijo, 'fijo', 10000, { paso: 'work' });
    r = await accion(H.p, EXTRA, [H.id, h3, L(1.5, { foto: fotoDe(H.uid) })]);
    ok(r?.ok === true && lineas(h3, true) === '14250', '«algo más» sin fila: 1,5 h cobran $142.50');
    sinFila(H.id); const h4 = cita(H.id, 'hogar', vis, 'visita', 8900), h5 = cita(H.id, 'hogar', vis, 'visita', 8900);
    const dos = await Promise.all([accion(H.p, MANDAR, [H.id, h4, [L(1.5)]]), accion(H.p, MANDAR, [H.id, h5, [L(1.5)]])]);
    ok(dos.every((x) => x?.ok) && lineas(h4) === '14250' && lineas(h5) === '14250' && sql(`select count(*) from trade_settings where business_id = '${H.id}'`) === '1', 'dos estimados a la vez sin fila: los dos a $142.50 y una sola fila');
    const h6 = cita(H.id, 'hogar', vis, 'visita', 8900);
    await Promise.all([accion(H.p, MANDAR, [H.id, h6, [L(1.5)]]), accion(H.p, MANDAR, [H.id, h6, [L(1.5)]])]);
    ok(sql(`select count(*) filter (where e.status = 'sent') || '|' || bool_and(e.credit_cents = 8900 and e.labor_rate_cents = 9500) from estimates e join operations o on o.id = e.operation_id where o.number = '${h6}'`) === '1|true', 'el mismo estimado dos veces a la vez: uno vigente, con su tarifa y su descuento');

    console.log('3 · Un estimado viejo con tarifa 0');
    const h7 = cita(H.id, 'hogar', vis, 'visita', 8900, { paso: 'work' });
    sql(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) select id, city_id, 1, 'answered', 0, 600, 0, 8900, 0, now() from operations where number = '${h7}'`);
    r = await accion(H.p, EXTRA, [H.id, h7, L(1.5, { foto: fotoDe(H.uid) })]);
    ok(r?.ok === false && /no tiene tarifa por hora/.test(r.mensaje?.es) && sql(`select status_detail from operations where number = '${h7}'`) === 'work' && lineas(h7, true) === '', `horas a $0: rechazado (${r?.mensaje?.es})`);
    r = await accion(H.p, EXTRA, [H.id, h7, L(0, { piezas: [{ n: 'Válvula', cents: 5000 }], foto: fotoDe(H.uid) })]);
    ok(r?.ok === true && lineas(h7, true) === '5300', 'con precio y sin horas, sí ($50 + 6 %)');

    console.log('4 · El descuento');
    ok(est(h2, 'e.base_cents || \'|\' || e.credit_cents') === '8900|8900' && est(a1, 'e.base_cents || \'|\' || e.credit_cents') === '8900|8900', 'visita y diagnóstico viejos, sin «cred»: se descuentan completos');
    const h8 = cita(H.id, 'hogar', vis, 'visita', 11900, { adds: [{ name: { es: 'Extra', en: 'Extra' }, cents: 3000 }] });
    await accion(H.p, MANDAR, [H.id, h8, [L(1)]]);
    ok(est(h8, 'e.base_cents || \'|\' || e.credit_cents') === '11900|8900', 'un extra sumado al reservar ($30) no se descuenta; la visita ($89), sí');
    await c.goto(B + `/cita/${a1}`); await c.getByText('Mano de obra TC').first().waitFor({ timeout: 20000 });
    ok(!/Impuesto de PA/.test(await texto(c)), 'la clienta: ningún «Impuesto de PA»');
    await c.locator('[data-screen-label="Cita auto · estimado"]').evaluate((x) => x.scrollIntoView({ block: 'start' }));
    const marca = c.getByText('Mano de obra TC').first(); await marca.click().catch(() => {}); await c.waitForTimeout(400);
    await c.screenshot({ path: OUT + 'tarifa-2-cliente-estimado.png' });
    const idL = sql(`select l.id from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${a1}'`);
    r = await accion(c, DECIDIR, [a1, [idL], null]);
    ok(r?.ok === true, 'la clienta aprueba el trabajo');
    await c.goto(B + `/cita/${a1}`); await c.getByText(/Se descuenta el diagnóstico/).first().waitFor({ timeout: 20000 });
    ok(/Se descuenta el diagnóstico\s*−\$89/.test(await texto(c)), 'y ve «Se descuenta el diagnóstico −$89»');
    const a2 = cita(A.id, 'auto', dia, 'diag', 8900); await accion(A.p, MANDAR, [A.id, a2, [L(1.5)]]);
    r = await accion(c, DECIDIR, [a2, [], null]); await c.goto(B + `/cita/${a2}`); await c.getByText('Al recogerlo').first().waitFor({ timeout: 20000 });
    ok(r?.ok === true && !/Se descuenta el diagnóstico/.test(await texto(c)), 'sin aprobar nada no hay descuento: paga el diagnóstico');
    // La forma copiada al reservar manda: el negocio cambia el servicio a presupuesto después, y la visita reservada se descuenta igual.
    const h9 = cita(H.id, 'hogar', vis, 'visita', 8900); sql(`update items set svc_kind = 'pres' where id = ${vis}`);
    await accion(H.p, MANDAR, [H.id, h9, [L(1)]]); sql(`update items set svc_kind = 'visita' where id = ${vis}`);
    ok(est(h9, 'e.credit_cents') === '8900', 'la forma de cobrar que cuenta es la de la reserva');
    // Un estimado ya creado sin descuento y con otra tarifa no cambia, aunque el negocio cambie la suya.
    const h10 = cita(H.id, 'hogar', vis, 'visita', 8900); await accion(H.p, MANDAR, [H.id, h10, [L(1.5)]]);
    sql(`update estimates set credit_cents = 0 where operation_id = (select id from operations where number = '${h10}')`);
    await accion(H.p, HERR, [H.id, { rate: 15000 }]);
    const l10 = sql(`select l.id from estimate_lines l join operations o on o.id = l.operation_id where o.number = '${h10}'`);
    await c.goto(B + `/cita/${h10}`); r = await accion(c, DECIDIR, [h10, [l10], null]);
    ok(r?.ok === true && tarifa(H.id) === '15000' && est(h10, 'e.credit_cents || \'|\' || e.labor_rate_cents') === '0|9500' && lineas(h10) === '14250', 'un estimado ya creado conserva su descuento ($0) y su tarifa ($95)');
    await H.p.goto(B + `/panel/${H.id}/vendes/herramienta`); await H.p.getByText(/\$150/).first().waitFor({ timeout: 20000 });
    await H.p.getByText(/\$150/).first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await H.p.waitForTimeout(400); await H.p.screenshot({ path: OUT + 'tarifa-3-panel-herramienta.png' });
    ok(!/6 ?% de PA|Impuesto de PA/.test(await texto(H.p)), 'el panel no nombra un estado en el impuesto');

    console.log('5 · La migración y el cambio de categoría');
    const SQL = fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0579_tarifa_de_fabrica.sql'), 'utf8'), correr = () => execSync(`docker exec -i ${ENT.DB} psql -q -v ON_ERROR_STOP=1 -U tolatino -d tolatino`, { input: SQL, stdio: ['pipe', 'pipe', 'pipe'] });
    const FALTAN = `select count(*) from businesses b where b.category_id in ('NEG-AUTO', 'NEG-HOGAR') and not exists (select 1 from trade_settings t where t.business_id = b.id)`;
    sinFila(A.id); const antes = Number(sql(FALTAN)); correr(); const uno = sql(`select count(*) from trade_settings`); correr();
    ok(antes >= 1 && sql(FALTAN) === '0' && tarifa(A.id) === String(FAB) && tarifa(H.id) === '15000' && sql(`select count(*) from trade_settings`) === uno, `0579: pone la fila a los que no la tenían (${antes}), no toca la de $150 y repetirla no cambia nada`);
    const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
    try {
      await C.query('begin');
      const DB = { db: () => ({ query: (t, p) => C.query(t, p) }), tx: (f) => f(C) };
      const NC = cargarApp('apps/web/lib/negocio-cambios.ts', { 'apps/web/lib/db.ts': DB });
      const bz = (await C.query(`select b.id from businesses b where b.category_id = 'NEG-BELL' and b.status = 'active' and not exists (select 1 from trade_settings t where t.business_id = b.id) order by b.id limit 1`)).rows[0].id;
      const x = await NC.aplicarCategoria(C, { id: bz, a: 'NEG-HOGAR' });
      ok(x.ok && (await C.query(`select labor_rate_cents as r from trade_settings where business_id = $1`, [bz])).rows[0]?.r === FAB, 'un negocio de Belleza que pasa a Hogar queda con su tarifa');
    } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  } finally {
    for (const n of negocios) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = '${n}' and status in ('pending', 'confirmed')`);
    for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
    await br.close();
  }
  console.log('tarifa-citas ✓');
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
