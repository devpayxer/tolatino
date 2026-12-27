// 23 dic (Doctores · DO-2, docs/diseno/plan/doctores-do2.md) · El catálogo, los seguros por estado y las palabras según el tipo de negocio, con el servidor real:
//   1. El catálogo está cargado: las 10 familias, y ninguna pregunta de un sugerido pide un dato de salud.  2. Un servicio que nace de su plantilla se encuentra por lo que
//   la persona necesita («examen para el trabajo», «limpieza dental», «vacuna de la rabia»).  3. «Gratis con tu seguro» sale solo con el seguro que marcó el consultorio.
//   4. Veterinario: ni seguro, ni «para quién», ni motivo, ni 911; la cita entra aunque no atienda sin seguro y no guarda nada de eso, lo mande quien lo mande.
//   5. Farmacia: se le dice farmacia y no pregunta el motivo; si la pantalla lo manda, no se guarda.  6. Una aseguradora de otro estado no la acepta un consultorio de este.
//   7. Un servicio para mayores de 18 no se pide para un hijo ni sin confirmar la edad.  8. La farmacia, el laboratorio y la agencia tienen su licencia de negocio.  Capturas (teléfono y computadora, español e inglés) en CAP_DIR.
// Usa un consultorio de la semilla y lo devuelve como estaba. Guardián: saludCatalogo.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), { randomUUID } = require('crypto'), { execSync } = require('child_process');
const { telLibre, medios } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, S = 'centro-medico-quisqueya', OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node, e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo)); if (!e) throw new Error('acción sin id: ' + nombre); return e[0]; };
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => (await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) })).text(), [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x)); try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');

(async () => {
  const antes = JSON.parse(sql(`select json_build_object('subs', (select subcategory_ids from businesses where id = '${S}'), 'h', (select row_to_json(h) from health_settings h where business_id = '${S}'))`));
  const lista = (a) => `'{${(a ?? []).join(',')}}'`, subs = (...n) => sql(`update businesses set subcategory_ids = ${lista(n.map((x) => 'NEG-SALUD-' + x))} where id = '${S}'`), pon = (o) => sql(`update health_settings set ${o} where business_id = '${S}'`);
  const metidos = []; let CLI = null, NJ = false, ENC = null; const br = await chromium.launch(), err = [];
  try {
    console.log('1 · El catálogo');
    ok(sql(`select count(*) from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id = 'NEG-SALUD'`) === '57', '57 de las 60 subcategorías tienen su perfil');
    ok(sql(`select string_agg(subcategory_id, ',' order by subcategory_id) from subcategory_controls where control = 'abogado' and subcategory_id = any(array['NEG-SALUD-38','NEG-SALUD-40','NEG-SALUD-57'])`) === 'NEG-SALUD-38,NEG-SALUD-40,NEG-SALUD-57', 'las otras tres (psiquiatría, adicciones y telemedicina) esperan a un abogado y no salen');
    const activos = Number(sql(`select count(*) from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = 'NEG-SALUD' and t.status = 'on'`)); ok(activos > 200, `${activos} sugeridos cargados y encendidos`);
    ok(sql(`select count(*) from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = 'NEG-SALUD' and t.questions::text ~* '(compensaci[oó]n del trabajo|silla de ruedas|en ayunas|embarazad|diab[eé]t|qu[eé] medicin|s[ií]ntoma)'`) === '0', 'ninguna pregunta pide un dato de salud');

    console.log('2 · Buscar por lo que necesitas');
    const meter = (sub, key, cents) => { const id = sql(`insert into items (business_id, module, name, descr, price_cents, svc_kind, duration_min, sell, status, subcategory_id, template_id) select '${S}', 'svc', t.name, t.descr, ${cents}, coalesce(t.svc_kind, 'proc'), 30, true, 'live', t.subcategory_id, t.id from service_templates t where t.subcategory_id = 'NEG-SALUD-${sub}' and t.key = '${key}' returning id`).split('\n')[0]; if (!/^\d+$/.test(id)) throw new Error(`sin plantilla ${sub}/${key}`); metidos.push(id); return id; };
    const TRAB = meter('01', 'examen_fisico_para_el_trabajo', 9000), LIMP = meter('10', 'limpieza_dental', 12000), RAB = meter('60', 'vacuna_de_la_rabia', 3500);
    const cc = await br.newContext(TEL); await medios(cc); const c = await cc.newPage(); c.on('pageerror', (e) => err.push(e.message));
    const tel = telLibre(); await entrar(c, tel); CLI = sql(`select id from users where phone = '+1${tel}'`) || sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`update users set first_name = coalesce(nullif(first_name, ''), 'Ana'), last_name = coalesce(nullif(last_name, ''), 'Prueba'), home_city_id = 'hzl' where id = '${CLI}'`);
    // «profilaxis» es un sinónimo del catálogo: no está en el nombre del servicio. «cambio de aceite» es el control: no lo trae.
    const buscar = async (q) => { await c.goto(`${B}/buscar?q=${encodeURIComponent(q)}`); await c.waitForLoadState('networkidle').catch(() => {}); };
    await buscar('cambio de aceite'); ok(!/Médico Familiar Quisqueya/i.test(await texto(c)), '«cambio de aceite» no trae al consultorio');
    ENC = sql(`select catalog_on from categories where id = 'NEG-SALUD'`); sql(`update categories set catalog_on = true where id = 'NEG-SALUD'`); // los sinónimos solo cuentan con el catálogo de la categoría encendido
    for (const q of ['examen para el trabajo', 'limpieza dental', 'profilaxis', 'vacuna de la rabia']) { await buscar(q); ok(/Médico Familiar Quisqueya/i.test(await texto(c)), `«${q}» encuentra al consultorio que lo hace`); }

    sql(`update categories set catalog_on = ${ENC === 't'} where id = 'NEG-SALUD'`); ENC = null;

    console.log('3 · Gratis con tu seguro, solo con el que marcó');
    const seg = (kind, ins, last, pri) => sql(`insert into user_insurances (user_id, kind, insurer, member_last4, for_whom, is_default, state) values ('${CLI}', '${kind}', '${ins}', '${last}', 'yo', ${pri}, 'PA') returning id`).split('\n')[0];
    const MED = seg('medicaid', 'medicaid', '1111', true), HIG = seg('priv', 'highmark', '2222', false);
    pon(`insurers = '{medicaid,highmark}', uninsured = true, new_patients = true`);
    sql(`update items set svc_kind = 'free', svc_attrs = coalesce(svc_attrs, '{}') || '{"seg":["medicaid"]}' where id = ${TRAB}`);
    const hoja = async (n, nombre = 'Examen físico para el trabajo') => { await c.goto(`${B}/n/${S}?tab=svc`); const f = c.getByText(nombre).first(); await f.waitFor({ timeout: 20000 }); await f.click(); const D = c.getByRole('dialog', { name: nombre }).first(); await D.waitFor({ timeout: 20000 }); if (n) { await c.waitForTimeout(500); await c.screenshot({ path: OUT + n }); } return (await D.innerText()).replace(/\s+/g, ' '); };
    let t = await hoja('do2-gratis-con-tu-seguro-m.png'); ok(/no cuesta con: [^.]*Medicaid/.test(t) && /Sin costo/.test(t) && /Aceptan tu Medicaid/.test(t) && !/pregunta tu copago/i.test(t), 'con Medicaid: sin costo, dice con cuáles y no manda a preguntar un copago');
    sql(`update user_insurances set is_default = (id = '${HIG}') where user_id = '${CLI}'`);
    t = await hoja(); ok(/Pregunta tu copago/.test(t) && !/normalmente no tiene costo/.test(t), 'con Highmark, que no marcó: «Pregunta tu copago»');

    pon(`insurers = '{highmark}'`); t = await hoja(); ok(!/no cuesta con/.test(t) && !/GRATIS CON ALGUNOS/.test(await texto(c)), 'si el consultorio deja de aceptar el seguro que marcó, no queda una frase a medias');
    pon(`insurers = '{medicaid,highmark}'`); sql(`update items set svc_kind = 'pack', price_cents = 28000, svc_attrs = '{"ses":6}' where id = ${LIMP}`);
    t = await hoja(null, 'Limpieza dental'); ok(/SIN SEGURO \$280 · 6 SESIONES/.test(t) && /Apartas la primera sesión/.test(t), 'un paquete con seguro sigue diciendo que es un paquete, no el precio de una visita');

    console.log('4 · Veterinario');
    subs('60'); pon(`uninsured = false`);
    await c.goto(`${B}/n/${S}`); await c.getByText('Cómo funciona').first().waitFor({ timeout: 20000 }); t = await texto(c);
    ok(!/TU SEGURO|SEGUROS|SIN SEGURO|911|El médico/.test(t) && /la veterinaria la confirma/i.test(t), 'su ficha no habla de seguros, de médicos ni del 911'); await c.screenshot({ path: OUT + 'do2-vet-ficha-m.png', fullPage: true });
    t = await hoja(null, 'Vacuna de la rabia'); ok(!/solo atienden con un seguro|TU SEGURO/.test(t) && /\$35/.test(t), 'ni la hoja del servicio, aunque la persona tenga un seguro guardado');
    await c.goto(`${B}/n/${S}/consulta?s=${RAB}`); await c.getByText('NOTA PARA LA VETERINARIA').first().waitFor({ timeout: 20000 }); t = await texto(c);
    ok(!/TU SEGURO|PARA QUIÉN ES|PARA QUÉ ES/.test(t), 'la reserva no pide seguro, para quién ni motivo'); await c.screenshot({ path: OUT + 'do2-vet-reserva-m.png', fullPage: true });
    const PEDIR = idDe('pedirConsulta', 'consulta/acciones'), HORAS = idDe('horasDeConsulta', 'consulta/acciones');
    let dia = 1;
    const pedir = async (svc, x) => { for (; dia < 14; dia++) { const H = await accion(c, HORAS, [S, svc, 'any', dia]), h = H?.sl?.find((z) => z.free); if (h) return accion(c, PEDIR, [S, { svc, con: 'any', i: dia, m: h.m, why: null, nota: '', clave: randomUUID(), ...x }]); } throw new Error('sin horas libres'); };
    const cita = (n) => JSON.parse(sql(`select json_build_object('d', o.details, 't', o.total_cents, 'why', p.reason) from operations o join op_private p on p.operation_id = o.id where o.number = '${n}'`)), limpiar = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CLI}' and status in ('pending', 'confirmed')`);
    let r = await pedir(RAB, { seg: MED, para: 'hijo', why: 'chequeo' }); ok(r?.ok === true, 'la cita entra aunque no atienda sin seguro' + (r?.ok ? '' : ' · ' + JSON.stringify(r)));
    let x = cita(r.numero); ok(x.d.para === 'mascota' && x.d.seguro.kind === 'none' && x.why === null && x.t === 3500 && !/SEGURO/i.test(x.d.precio.es), 'no guarda el seguro, para quién ni el motivo que mandó la pantalla, y el precio es el suyo');
    await c.goto(`${B}/cita/${r.numero}`); await c.getByText('Tu mascota').first().waitFor({ timeout: 20000 }); t = await texto(c); ok(!/SEGURO|identificación/.test(t), '«Tu cita» tampoco habla de seguro'); await c.screenshot({ path: OUT + 'do2-vet-cita-m.png', fullPage: true }); limpiar();

    console.log('5 · Farmacia');
    subs('48'); pon(`uninsured = true`);
    await c.goto(`${B}/n/${S}/consulta?s=${RAB}`); await c.getByText('NOTA PARA LA FARMACIA').first().waitFor({ timeout: 20000 }); t = await texto(c);
    ok(/TU SEGURO/.test(t) && /PARA QUIÉN ES/.test(t) && !/PARA QUÉ ES|consultorio/i.test(t), 'pide el seguro y para quién; ni el motivo ni la palabra «consultorio»'); await c.screenshot({ path: OUT + 'do2-farmacia-reserva-m.png', fullPage: true });
    r = await pedir(RAB, { seg: 'none', para: 'yo', why: 'chequeo' }); ok(r?.ok === true && cita(r.numero).why === null, 'un motivo que mande la pantalla no se guarda'); limpiar();
    r = await pedir(RAB, { seg: 'none', para: 'mascota' }); ok(r?.ok === false, 'y «para mi mascota» no vale fuera del veterinario');
    const ce = await br.newContext({ ...PC, storageState: await cc.storageState() }); await medios(ce); const d = await ce.newPage(); sql(`update users set lang = 'en' where id = '${CLI}'`); await ce.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await d.goto(`${B}/n/${S}/consulta?s=${RAB}`); await d.waitForLoadState('networkidle').catch(() => {}); await d.screenshot({ path: OUT + 'do2-farmacia-reserva-en-d.png', fullPage: true });
    subs('60'); await d.goto(`${B}/n/${S}`); await d.waitForLoadState('networkidle').catch(() => {}); await d.screenshot({ path: OUT + 'do2-vet-ficha-en-d.png', fullPage: true });
    sql(`update businesses set subcategory_ids = ${lista(antes.subs)} where id = '${S}'`); sql(`update users set lang = 'es' where id = '${CLI}'`);

    console.log('6 · Seguros por estado');
    if (sql(`select count(*) from insurers where state = 'NJ'`) === '0') { NJ = true; sql(`insert into insurers (state, key, kind, name, sort) values ('NJ', 'medicaid', 'pub', '{"es":"Medicaid (NJ FamilyCare)","en":"Medicaid (NJ FamilyCare)"}', 1)`); }
    const NJM = sql(`insert into user_insurances (user_id, kind, insurer, member_last4, for_whom, is_default, state) values ('${CLI}', 'medicaid', 'medicaid', '3333', 'yo', false, 'NJ') returning id`).split('\n')[0];
    pon(`uninsured = false`); await c.goto(`${B}/n/${S}/consulta?s=${LIMP}`); await c.getByText('TU SEGURO', { exact: true }).first().waitFor({ timeout: 20000 });
    r = await pedir(LIMP, { seg: NJM, para: 'yo' }); ok(r?.ok === false && r.seguro === true, 'el Medicaid de New Jersey no lo acepta un consultorio de Pennsylvania');
    r = await pedir(LIMP, { seg: MED, para: 'yo' }); ok(r?.ok === true, 'el de Pennsylvania, sí' + (r?.ok ? '' : ' · ' + JSON.stringify(r))); limpiar();

    console.log('7 · Edad mínima');
    const BOT = meter('43', 'toxina_botulinica', 30000), prendida = sql(`select catalog_on from categories where id = 'NEG-SALUD'`);
    ok(sql(`select t.age_min from service_templates t join items i on i.template_id = t.id where i.id = ${BOT}`) === '18', 'un servicio de medicina estética es para mayores de 18');
    sql(`update categories set catalog_on = true where id = 'NEG-SALUD'`); ENC = prendida;
    pon(`uninsured = true`);
    r = await pedir(BOT, { seg: 'none', para: 'hijo', mayor: true }); ok(r?.ok === false && /mayores de 18/.test(r.msg.es), 'no se pide para un hijo, aunque la pantalla diga que sí tiene la edad');
    r = await pedir(BOT, { seg: 'none', para: 'yo' }); ok(r?.ok === false && /18 años o más/.test(r.msg.es), 'sin confirmar la edad no entra');
    r = await pedir(BOT, { seg: 'none', para: 'yo', mayor: true }); ok(r?.ok === true && !/mayor/.test(JSON.stringify(cita(r.numero).d)), 'confirmada, entra; la edad no se guarda'); limpiar();
    await c.goto(`${B}/n/${S}/consulta?s=${BOT}`); await c.getByText('Para mí', { exact: true }).first().click(); await c.getByRole('checkbox', { name: /Tengo 18 años o más/ }).waitFor({ timeout: 20000 }); ok(await c.getByRole('button', { name: 'Continuar', exact: true }).first().isDisabled(), 'sin confirmar la edad no deja continuar'); await c.screenshot({ path: OUT + 'do2-edad-m.png', fullPage: true });
    await c.getByText('Para mi hijo o hija', { exact: true }).first().click(); ok(/solo para mayores de 18/.test(await texto(c)), 'la pantalla lo dice antes de enviar');
    sql(`update categories set catalog_on = ${prendida === 't'} where id = 'NEG-SALUD'`); ENC = null;

    console.log('8 · Licencias de negocio');
    ok(Number(sql(`select count(*) from license_kinds where category_id = 'NEG-SALUD' and holder in ('negocio', 'ambos')`)) >= 3, 'farmacia, laboratorio y agencia tienen dónde subir la suya');
    ok(!err.length, `sin errores en el navegador${err.length ? ': ' + err[0] : ''}`);
  } finally {
    if (CLI) { sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CLI}' and status in ('pending', 'confirmed')`); sql(`update user_insurances set removed_at = now() where user_id = '${CLI}'`); }
    if (metidos.length) sql(`update items set removed_at = now() where id in (${metidos.join(',')})`);
    if (ENC !== null) sql(`update categories set catalog_on = ${ENC === 't'} where id = 'NEG-SALUD'`);
    if (NJ) sql(`delete from user_insurances where user_id = '${CLI}' and state = 'NJ'; delete from insurers where state = 'NJ'`); // las puso esta prueba
    const h = antes.h; pon(`insurers = ${lista(h.insurers)}, uninsured = ${h.uninsured}, cash_cents = ${h.cash_cents ?? 'null'}, new_patients = ${h.new_patients}`); sql(`update businesses set subcategory_ids = ${lista(antes.subs)} where id = '${S}'`);
    await br.close();
  }
  console.log('OK doc-catalogo');
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
