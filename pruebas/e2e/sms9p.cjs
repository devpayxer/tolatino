// 10 dic · SMS de promoción con interruptor (decisión del fundador: en la apertura no sale ningún SMS de promoción; 0320, lib/sms/index.ts, guardián
// smsPromoConInterruptor). Teléfono 390 y escritorio 1360. Teléfonos de prueba solo 570-555-xxxx.
// 1 · De fábrica APAGADO (Configuración › Avisos y canales › «SMS de promoción» = 0):
//     - una campaña de Crecimiento por SMS: llega a la campana de quien encendió Novedades, pero ningún SMS (ni en sms_outbox ni enviado) y el aviso
//       dice «sin_promo»; a quien no encendió Novedades, nada;
//     - la misma promoción por push sí sale (push_outbox) y queda en la campana;
//     - «¿Cómo estuvo tu pedido?» (resena_pedir) a una cuenta y «recomendaron tu negocio» (rec_negocio) a un número sin cuenta: sin SMS («sin_promo»);
//     - lo que la persona necesita sí sale por SMS: el aviso de su pedido (ord_tarde) y el código para entrar;
//     - un SMS de promoción que ya estaba en la cola no sale (el barrido lo cierra sin gastar un intento) y su aviso queda «sin_promo»;
//     - Mi cuenta › Avisos: «Novedades de To'Latino» dice «SIN SMS»; Crecimiento › Campañas avisa al elegir SMS.
// 2 · El Super Admin lo enciende en Sistema › Configuración (con motivo: queda en la auditoría antes → después) y entonces la campaña por SMS sí sale
//     a quien encendió Novedades y no a quien no; Mi cuenta › Avisos ya no dice «SIN SMS». Se vuelve a apagar (auditado).
// Precondiciones propias: la base dice «pruebas», cuentas nuevas con teléfonos 555 libres en Reading, el equipo de prueba (570-555-0199). Lo que la prueba
// cambia vuelve a como estaba (el huso de Reading y Hazleton, y el interruptor); las campañas quedan enviadas (is_test).
const ENT = require('../lib/entorno.cjs');
const { configLista } = require('../lib/config-lista.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -qAt -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const uno = (q) => sql(q).split('\n').find((x) => x.trim() !== '' && !/^(SET|INSERT|UPDATE)\b/.test(x)) ?? '';
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); sql(`delete from otp_codes where phone = '+1${tel}'`); };
const barrer = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString();
const interno = (body) => fetch(B + '/api/interno/avisos', { method: 'POST', headers: { 'content-type': 'application/json', 'x-barrido-token': ENT.TOK }, body: JSON.stringify(body) }).then((r) => r.json());
const ctxTel = (b) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const ctxDesk = (b) => b.newContext({ viewport: { width: 1360, height: 900 } });
const shot = (p, nom) => p.screenshot({ path: OUT + `s9p-${nom}.png`, fullPage: true });
const RUN = Date.now().toString(36), TAG = `s9p${RUN}`, ADM = '5705550199', CIU = 'rdg';
// Un huso donde AHORA es de día (9–18 h): la campaña no sale de noche en su ciudad (como cre9h).
const HUSOS = ['Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Halifax',
  'America/Sao_Paulo', 'Atlantic/South_Georgia', 'Atlantic/Azores', 'Europe/London', 'Europe/Madrid', 'Europe/Athens', 'Europe/Moscow', 'Asia/Dubai',
  'Asia/Karachi', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Brisbane', 'Pacific/Noumea', 'Pacific/Fiji', 'Pacific/Tongatapu'].map((z) => `('${z}')`).join(', ');
const deDia = () => sql(`select tz from (values ${HUSOS}) v(tz) where extract(hour from now() at time zone tz) between 9 and 18 order by tz limit 1`);
// Una cuenta en Reading, sin horas de silencio, con Novedades encendido o no.
const persona = (nombre, mkt) => {
  const t = telLibre();
  sql(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test, phone_verified_at, notif_prefs) values ('+1${t}', '${nombre}', 'S9p', '${CIU}', 'es', true, now(), '{"quiet": false, "mkt": ${mkt}, "mkt_push": ${mkt}}')`);
  return { t, id: sql(`select id from users where phone = '+1${t}'`) };
};
const campana = (canal, tpl, adm) => uno(`insert into campaigns (name, city_id, kind, channel, template_key, title, body, scheduled_at, status, audience_n, created_by, is_test)
  values ('${canal} ${TAG}', '${CIU}', 'aviso', '${canal}', '${tpl}', '{"es":"Novedad ${TAG}","en":"News ${TAG}"}', '{"es":"Hay algo nuevo en Reading ${TAG}.","en":"Something new in Reading ${TAG}."}', now(), 'programada', 3, '${adm}', true) returning id`);
const avisoCamp = (u, k) => sql(`select coalesce((select sms_status || '|' || push_status from notifications where user_id = '${u.id}' and ref_kind = 'campaign' and ref_id = '${k}' order by id desc limit 1), 'nada')`);
// El teléfono va cifrado y su huella es un HMAC con la llave del entorno: se cuenta por los últimos 4 (la prueba corre sola en su carril).
const smsDe = (u, desde) => Number(sql(`select count(*) from sms_outbox where to_last4 = '${u.t.slice(-4)}' and created_at >= '${desde}'::timestamptz`));
const PROMO = "('mkt_campana_sms', 'rec_negocio', 'reclamar_invita', 'resena_pedir', 'pro_d20', 'pro_d25', 'pro_ultimo')";

(async () => {
  // ── Precondiciones propias ──
  sql(`insert into platform_config (key, value, note, updated_by) values ('entorno', '"pruebas"'::jsonb, 'Sandbox (sms9p)', 'semilla') on conflict (key) do update set value = excluded.value`);
  const INT0 = sql(`select coalesce((select value::text from platform_config where key = 'sms_promociones'), '-')`);
  const TZ0 = sql(`select timezone from cities where id = '${CIU}'`);
  // op «probar» (avisarTelefono a un número sin cuenta) va con la ciudad de Hazleton: también de día, para que la noche no tape el corte.
  const TZH = sql(`select timezone from cities where id = 'hzl'`);
  const AU = sql(`select id from users where phone = '+1${ADM}'`);
  ok(AU !== '', 'el equipo de prueba (570-555-0199) existe');
  // El interruptor de fábrica (sin fila: el def del catálogo, 0) y Reading de día.
  sql(`delete from platform_config where key = 'sms_promociones'`);
  sql(`update cities set timezone = '${deDia()}' where id in ('${CIU}', 'hzl')`);
  await configLista({ que: 'sms_promociones de fábrica y el huso de Reading' });
  const b = await chromium.launch();
  try {
    ok(sql(`select def || '|' || min || '|' || max || '|' || section || '|' || editable from config_keys where key = 'sms_promociones'`) === '0|0|1|avisos|true', 'Configuración › Avisos y canales › «SMS de promoción»: 0 o 1, APAGADO de fábrica');
    ok(sql(`select cfg_int('sms_promociones')`) === '0', 'sin fila en platform_config vale 0 (apagado)');
    const A = persona('Ana', true), BB = persona('Beto', true), C = persona('Ciro', false);
    // Ana tiene un teléfono con avisos (el simulador de push del sandbox); Beto no.
    sql(`insert into push_tokens (user_id, app, platform, provider, token_enc, token_hash) values ('${A.id}', 'cliente', 'ios', 'sim', decode(repeat('00', 40), 'hex'), md5('${RUN}a') || md5('${RUN}ax'))`);
    const t0 = sql(`select now()`);

    // ── 1 · Apagado ──
    console.log('1 · Apagado (de fábrica): ningún SMS de promoción; lo que la persona necesita sí sale');
    const K1 = campana('sms', 'mkt_campana_sms', AU);
    barrer();
    ok(await espera(() => sql(`select status from campaigns where id = ${K1}`) === 'enviada'), 'la campaña por SMS de Reading sale (de día)');
    ok(await espera(() => avisoCamp(A, K1).startsWith('sin_promo') && avisoCamp(BB, K1).startsWith('sin_promo')), `Ana y Beto (Novedades encendido) la tienen en la campana con su SMS «sin_promo» (${avisoCamp(A, K1)} · ${avisoCamp(BB, K1)})`);
    ok(avisoCamp(C, K1) === 'nada' && sql(`select count(*) from campaign_sends where campaign_id = ${K1} and user_id = '${C.id}'`) === '0', 'Ciro (Novedades apagado) no la recibe');
    ok(Number(sql(`select count(*) from sms_outbox where tpl in ${PROMO} and created_at >= '${t0}'::timestamptz`)) === 0 && smsDe(A, t0) === 0 && smsDe(BB, t0) === 0,
      'ningún SMS de la campaña: ni en la cola (sms_outbox) ni enviado');
    ok(sql(`select count(*) from notifications where ref_kind = 'campaign' and ref_id = '${K1}' and sms_id is not null`) === '0', 'el aviso no apunta a ningún SMS');
    // La misma promoción por push sí sale (push y campana no cambian).
    const K2 = campana('push', 'mkt_campana_push', AU);
    barrer();
    ok(await espera(() => sql(`select status from campaigns where id = ${K2}`) === 'enviada'), 'la campaña por push sale');
    ok(await espera(() => /^no\|(pendiente|pruebas|enviado)$/.test(avisoCamp(A, K2))), `Ana la tiene en la campana y por push (${avisoCamp(A, K2)})`);
    ok(await espera(() => sql(`select count(*) from push_outbox o join notifications n on n.id = o.notification_id where n.user_id = '${A.id}' and n.ref_kind = 'campaign' and n.ref_id = '${K2}'`) === '1'), 'el push de Ana está en su cola (push_outbox)');
    ok(avisoCamp(BB, K2).startsWith('no|') && avisoCamp(C, K2) === 'nada', 'Beto la tiene en la campana (sin teléfono con avisos); Ciro, nada');
    ok(smsDe(A, t0) === 0 && smsDe(BB, t0) === 0, 'y sigue sin salir un solo SMS a Ana ni a Beto');
    // Pedir reseña (a una cuenta) y «recomendaron tu negocio» (a un número sin cuenta): promoción, sin SMS.
    ok((await interno({ op: 'probar', tpl: 'resena_pedir', tel: `+1${BB.t}`, vars: { negocio: 'Sabor Dominicano', num: '1042' } })).ok, 'resena_pedir → Beto');
    ok(await espera(() => sql(`select coalesce((select sms_status || '|' || coalesce(sms_id::text, '-') from notifications where user_id = '${BB.id}' and tpl = 'resena_pedir' order by id desc limit 1), 'nada')`) === 'sin_promo|-'),
      '«¿Cómo estuvo tu pedido?» queda en la campana de Beto, sin SMS («sin_promo»)');
    const SC = telLibre(), tR = sql(`select now()`);
    ok((await interno({ op: 'probar', tpl: 'rec_negocio', tel: `+1${SC}`, vars: { quien: 'Marisol', negocio: 'Sabor Dominicano', enlace: 'https://pruebas.tolatino.com/publica' } })).ok, 'rec_negocio → un número sin cuenta');
    ok(await espera(() => sql(`select coalesce((select sms_status || '|' || coalesce(sms_id::text, '-') from phone_messages where tpl = 'rec_negocio' and created_at >= '${tR}'::timestamptz order by id desc limit 1), 'nada')`) === 'sin_promo|-'),
      '«recomendaron tu negocio» a un número sin cuenta: no sale («sin_promo», sin SMS)');
    ok(Number(sql(`select count(*) from sms_outbox where tpl in ${PROMO} and created_at >= '${t0}'::timestamptz`)) === 0 && smsDe({ t: SC }, tR) === 0 && smsDe(BB, t0) === 0, 'ninguno de los dos dejó fila en sms_outbox');
    // Lo que la persona necesita: el aviso de su pedido y el código para entrar.
    ok((await interno({ op: 'probar', tpl: 'ord_tarde', tel: `+1${BB.t}`, vars: { negocio: 'Sabor Dominicano', num: '1042', hora: '7:30 PM' } })).ok, 'ord_tarde → Beto');
    ok(await espera(() => sql(`select coalesce((select s.status || '|' || s.provider from notifications n join sms_outbox s on s.id = n.sms_id where n.user_id = '${BB.id}' and n.tpl = 'ord_tarde' order by n.id desc limit 1), 'nada')`) === 'entregado|sim'),
      '«Tu pedido va tarde» sí sale por SMS (el simulador lo entrega)');
    const dk = await ctxDesk(b), pd = await dk.newPage();
    const NUEVO = telLibre();
    await pd.goto(B + '/entrar');
    const cod = await api(pd, '/api/cuenta/codigo', { telefono: NUEVO });
    ok(!!cod.codigoPrueba, 'pedir el código para entrar');
    ok(await espera(() => sql(`select count(*) from sms_outbox where origin_kind = 'codigo' and tpl = 'cuenta_codigo' and to_last4 = '${NUEVO.slice(-4)}' and status = 'entregado' and created_at >= '${t0}'::timestamptz`) === '1'),
      'el código para entrar sí sale por SMS');
    sql(`delete from otp_codes where phone = '+1${NUEVO}'`);
    // Un SMS de promoción que ya estaba en la cola (reintento, su hora ya llegó) no sale: el barrido lo cierra sin gastar un intento.
    const SQ = uno(`set session_replication_role = replica; insert into sms_outbox (to_hash, to_last4, tpl, origin_kind, chars, provider, status, attempts, max_attempts, next_at, is_test, city_id)
      values (md5('${RUN}q') || md5('${RUN}qx'), '${BB.t.slice(-4)}', 'mkt_campana_sms', 'aviso', 20, 'sim', 'reintento', 1, 3, now() - interval '1 second', true, '${CIU}') returning id`);
    const NQ = uno(`set session_replication_role = replica; insert into notifications (user_id, city_id, tpl, title, body, sms_status, sms_to, push_status, sms_id)
      values ('${BB.id}', '${CIU}', 'mkt_campana_sms', 'En cola ${TAG}', 'Una promoción que ya estaba en la cola.', 'enviado', '+1${BB.t}', 'no', ${SQ}) returning id`);
    ok(/^\d+$/.test(SQ) && /^\d+$/.test(NQ), `un SMS de promoción en la cola (${SQ}) con su aviso (${NQ})`);
    barrer();
    ok(await espera(() => sql(`select status || '|' || error_code || '|' || attempts from sms_outbox where id = ${SQ}`) === 'fallo|promo_apagado|1'), 'el barrido lo cierra «fallo · promo_apagado» sin otro intento');
    ok(sql(`select count(*) from sms_attempts where sms_id = ${SQ}`) === '0', 'no se habló con el proveedor (ningún intento anotado)');
    ok(sql(`select sms_status from notifications where id = ${NQ}`) === 'sin_promo', 'su aviso dice «sin_promo»');
    // Si la base no contesta (la función falta, la clave falta): se corta SOLO lo que se sabe promoción; el código para entrar y el aviso de pedido salen.
    const sinClave = uno(`begin; delete from platform_config where key = 'sms_promociones'; delete from config_keys where key = 'sms_promociones';
      select sms_promo_cortado('cuenta_codigo') || '|' || sms_promo_cortado('ord_tarde') || '|' || sms_promo_cortado('mkt_campana_sms') || '|' || sms_promo_cortado('resena_pedir') || '|' || sms_promo_cortado('mkt_otra'); rollback;`);
    ok(sinClave === 'false|false|true|true|true', `sin la clave, sms_promo_cortado no lanza ni devuelve null: corta solo la promoción (${sinClave})`);
    ok(sql(`select count(*) from config_keys where key = 'sms_promociones'`) === '1', 'y la clave sigue ahí (la transacción de prueba se deshizo)');
    sql(`alter function sms_promo_cortado(text) rename to sms_promo_cortado_s9p`);
    try {
      const t2 = sql(`select now()`), NUEVO2 = telLibre();
      await pd.goto(B + '/entrar');
      const cod2 = await api(pd, '/api/cuenta/codigo', { telefono: NUEVO2 });
      ok(!!cod2.codigoPrueba && await espera(() => sql(`select count(*) from sms_outbox where tpl = 'cuenta_codigo' and to_last4 = '${NUEVO2.slice(-4)}' and status = 'entregado' and created_at >= '${t2}'::timestamptz`) === '1'),
        'sin la función en la base: el código para entrar sale igual');
      sql(`delete from otp_codes where phone = '+1${NUEVO2}'`);
      await interno({ op: 'probar', tpl: 'ord_tarde', tel: `+1${BB.t}`, vars: { negocio: 'Sabor Dominicano', num: '1043', hora: '7:45 PM' } });
      ok(await espera(() => sql(`select coalesce((select s.status from notifications n join sms_outbox s on s.id = n.sms_id where n.user_id = '${BB.id}' and n.tpl = 'ord_tarde' and n.created_at >= '${t2}'::timestamptz order by n.id desc limit 1), 'nada')`) === 'entregado'),
        'y el aviso de su pedido también');
      const SC3 = telLibre();
      await interno({ op: 'probar', tpl: 'rec_negocio', tel: `+1${SC3}`, vars: { quien: 'Marisol', negocio: 'Sabor Dominicano', enlace: 'https://pruebas.tolatino.com/publica' } });
      ok(await espera(() => sql(`select coalesce((select sms_status from phone_messages where tpl = 'rec_negocio' and created_at >= '${t2}'::timestamptz order by id desc limit 1), 'nada')`) === 'sin_promo') && smsDe({ t: SC3 }, t2) === 0,
        'la promoción de la lista fija sigue cortada (sin_promo, sin SMS)');
    } finally { sql(`alter function sms_promo_cortado_s9p(text) rename to sms_promo_cortado`); }
    ok(sql(`select sms_promo_cortado('mkt_campana_sms')::text`) === 'true', 'la función vuelve a su nombre');
    // Las pantallas dicen la verdad.
    const tl = await ctxTel(b), pt = await tl.newPage();
    await entrar(pt, A.t); await pt.goto(B + '/cuenta/avisos');
    ok(await espera(async () => (await texto(pt)).includes('APAGADO DE FÁBRICA · SIN SMS')), 'Mi cuenta › Avisos (390): «Novedades de To\'Latino» dice SIN SMS');
    await shot(pt, 'avisos-apagado-390');
    await entrar(pd, A.t); await pd.goto(B + '/cuenta/avisos');
    ok(await espera(async () => (await texto(pd)).includes('APAGADO DE FÁBRICA · SIN SMS')), 'y en escritorio (1360)');
    await shot(pd, 'avisos-apagado-1360');
    const ak = await ctxDesk(b), pa = await ak.newPage();
    await entrar(pa, ADM);
    await pa.goto(B + `/admin/crecimiento?t=camp&c=${CIU}`);
    await clic(pa.getByText('SMS', { exact: true }));
    ok(await espera(async () => (await texto(pa)).includes('Los SMS de promoción están apagados en Sistema › Configuración › Avisos y canales')), 'Crecimiento › Campañas: al elegir SMS, avisa que no sale por SMS');
    await shot(pa, 'crecimiento-sms-1360');

    // ── 2 · El Super Admin lo enciende (con motivo y auditoría) ──
    console.log('2 · Encendido desde Sistema › Configuración: la promoción sale a quien encendió Novedades y no a quien no');
    const cambiar = async (v, plantilla) => {
      await pa.goto(B + '/admin/sistema/configuracion'); await clic(pa.getByText('SMS de promoción', { exact: true }));
      const f = await vis(pa.locator('input[aria-label^="VALOR NUEVO"]')); await f.fill(String(v));
      await clic(pa.getByText(plantilla, { exact: true })); await clic(pa.getByRole('button', { name: 'Guardar', exact: true }).last());
    };
    const a0 = Number(sql(`select count(*) from audit_entries where action = 'config.cambiar' and target_id = 'sms_promociones'`));
    await pa.goto(B + '/admin/sistema/configuracion');
    ok(await espera(async () => (await texto(pa)).includes('SMS de promoción')), 'Sistema › Configuración muestra «SMS de promoción»');
    await shot(pa, 'config-1360');
    await cambiar(1, 'Lo pidió el fundador');
    ok(await espera(() => sql(`select value::text from platform_config where key = 'sms_promociones'`) === '1'), 'sms_promociones = 1 guardado');
    ok(await espera(() => Number(sql(`select count(*) from audit_entries where action = 'config.cambiar' and target_id = 'sms_promociones'`)) === a0 + 1)
      && /Lo pidió el fundador/.test(sql(`select reason from audit_entries where action = 'config.cambiar' and target_id = 'sms_promociones' order by id desc limit 1`)), 'queda en la auditoría con su motivo');
    await configLista({ que: 'sms_promociones = 1' });
    // Ana y Beto ya llevan 2 campañas esta semana (campana_por_semana): la tercera les queda «tope». Dani y Eli son nuevos.
    const D = persona('Dani', true), E = persona('Eli', false);
    const t1 = sql(`select now()`);
    const K3 = campana('sms', 'mkt_campana_sms', AU);
    barrer();
    ok(await espera(() => sql(`select status from campaigns where id = ${K3}`) === 'enviada'), 'otra campaña por SMS sale');
    ok(await espera(() => sql(`select count(*) from notifications n join sms_outbox s on s.id = n.sms_id where n.ref_kind = 'campaign' and n.ref_id = '${K3}' and n.user_id = '${D.id}' and s.status = 'entregado' and s.tpl = 'mkt_campana_sms'`) === '1'),
      'encendido: Dani (Novedades encendido) recibe el SMS (el simulador lo entrega)');
    ok(avisoCamp(E, K3) === 'nada' && smsDe(E, t1) === 0 && avisoCamp(C, K3) === 'nada' && smsDe(C, t1) === 0, 'Eli y Ciro (Novedades apagado) no reciben nada');
    ok(sql(`select string_agg(result, ',' order by result) from campaign_sends where campaign_id = ${K3} and user_id in ('${A.id}', '${BB.id}')`) === 'tope,tope' && smsDe(A, t1) === 0 && smsDe(BB, t1) === 0,
      'Ana y Beto ya llegaron al tope de la semana: tampoco les sale (el tope sigue mandando)');
    await pt.goto(B + '/cuenta/avisos');
    ok(await espera(async () => { const x = await texto(pt); return x.includes('Novedades de To\'Latino') && !x.includes('SIN SMS'); }), 'Mi cuenta › Avisos ya no dice SIN SMS');
    await shot(pt, 'avisos-encendido-390');
    await cambiar(0, 'Volver al de fábrica');
    ok(await espera(() => sql(`select value::text from platform_config where key = 'sms_promociones'`) === '0'), 'vuelve a 0 (auditado)');
    await configLista({ que: 'sms_promociones = 0' });
    const SC2 = telLibre(), tR2 = sql(`select now()`);
    await interno({ op: 'probar', tpl: 'rec_negocio', tel: `+1${SC2}`, vars: { quien: 'Marisol', negocio: 'Sabor Dominicano', enlace: 'https://pruebas.tolatino.com/publica' } });
    ok(await espera(() => sql(`select coalesce((select sms_status from phone_messages where tpl = 'rec_negocio' and created_at >= '${tR2}'::timestamptz order by id desc limit 1), 'nada')`) === 'sin_promo') && smsDe({ t: SC2 }, tR2) === 0, 'apagado otra vez: la promoción ya no sale');
    console.log(`\nsms9p ✓ ${n}`);
  } finally {
    await b.close().catch(() => {});
    try { if (INT0 === '-') sql(`delete from platform_config where key = 'sms_promociones'`); else sql(`update platform_config set value = '${INT0}'::jsonb where key = 'sms_promociones'`); } catch { /* */ }
    try { sql(`update cities set timezone = '${TZ0}' where id = '${CIU}'`); } catch { /* */ }
    try { sql(`update cities set timezone = '${TZH}' where id = 'hzl'`); } catch { /* */ }
    try { if (sql(`select count(*) from pg_proc where proname = 'sms_promo_cortado_s9p'`) !== '0') sql(`alter function sms_promo_cortado_s9p(text) rename to sms_promo_cortado`); } catch { /* */ }
  }
})().catch((e) => { console.error(e); process.exit(1); });
