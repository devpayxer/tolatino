// 24 dic · Lo común de las pruebas de urgencias que se caen (urgencia-otra, urgencia-carreras): una persona nueva con casa y carro, alguien del equipo en dos negocios de cada rubro, y cómo
// pedir, tomar, cancelar y mirar lo servido por la misma acción del servidor que llama la página. Deja la base como la encontró: lo suyo se corre dos días atrás y se cierra.
const ENT = require('./entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const { telefonoLibre } = require('./telefono-libre.cjs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const idDe = (archivo, nombre) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!v.filename || v.filename.endsWith(archivo))); if (!e) throw new Error(`no encontré la acción ${nombre} (${archivo})`); return e[0]; };
const respuesta = (t) => { for (const l of t.split('\n').reverse()) { const m = /^[0-9a-f]+:(\{.*\})$/.exec(l); if (m) { try { const o = JSON.parse(m[1]); if ('ok' in o) return o; } catch {} } } return { ok: null, raw: t.slice(0, 300) }; };
const llamar = async (p, ruta, archivo, nombre, args) => respuesta(await p.evaluate(async ([r, id, a]) => (await fetch(r, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(a) })).text(), [ruta, idDe(archivo, nombre), args]));
const uuid = () => require('crypto').randomUUID();
const TXT = (r) => JSON.stringify(r);

const RUBROS = {
  hogar: { ek: 'e:fuga', a: 'plomeria-rodriguez', b: 'santana-calentadores', calle: '112 W Oak St', secreto: 'Llave con la vecina del 114' },
  auto: { ek: 'u:grua', a: 'gruas-el-primo', b: 'demo-auto', calle: '200 N Wyoming St', secreto: 'Frente a la farmacia azul', dest: 'Taller Hermanos Peña en la calle 9' },
};
async function montar() {
  const CT = telefonoLibre('5705551'), ST = telefonoLibre('5705552');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CT}', now(), 'Lucía', 'Urgente', 'hzl', 'es', true), ('+1${ST}', now(), 'Beto', 'Equipo', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  const uid = (t) => sql(`select id from users where phone = '+1${t}'`), CL = uid(CT), EQ = uid(ST), NEGS = Object.values(RUBROS).flatMap((r) => [r.a, r.b]);
  const dir = (label, calle, lng, lat) => sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', '${label}', '${calle}', '18201', st_setsrid(st_point(${lng}, ${lat}), 4326)::geography, 'numero', 'hzl', false) returning id`);
  const casa = dir('casa', RUBROS.hogar.calle, -75.9775, 40.9584), carro = dir('otra', RUBROS.auto.calle, -75.97987, 40.95613), otra = dir('otra', '900 Peace St', -75.9601, 40.9702);
  sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${CL}', '${casa}', 'casa', 'dueno', true);`);
  // El equipo entra a los cuatro negocios de la prueba con todos los permisos (también Cobros), de dueño en el que no tenga (los avisos van al dueño); se retira al final.
  for (const b of NEGS) sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access, sort) values ('${b}', '${EQ}', 'staff', 'Beto Equipo', 'active', '{all}', 9);`);
  const SIN = NEGS.filter((b) => sql(`select count(*) from business_members where business_id = '${b}' and kind = 'owner' and status = 'active'`) === '0');
  for (const b of SIN) sql(`update business_members set kind = 'owner' where business_id = '${b}' and user_id = '${EQ}' and status = 'active';`);
  const br = await chromium.launch();
  const nueva = async (tel) => { const c = await br.newContext({ viewport: { width: 1360, height: 900 }, locale: 'es-US' }), p = await c.newPage(); await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`);
    const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); return p; };
  const cl = await nueva(CT), eq = await nueva(ST);
  // Solo los dos de la prueba pueden ir: otro Pro con 24/7 en la ciudad (AUT-75 marcó sus servicios de grúa) la recibiría también, y «nadie más puede ir» no se podría probar. Vuelven en fin().
  const OTROS = sql(`select t.business_id from trade_settings t join businesses b on b.id = t.business_id join business_stats_cache c on c.business_id = b.id where t.h24 and c.plan = 'pro' and b.city_id = 'hzl' and b.id not in ('${NEGS.join("','")}')`).split('\n').filter(Boolean);
  const otros = (si) => { if (OTROS.length) sql(`update trade_settings set h24 = ${si} where business_id in ('${OTROS.join("','")}')`); };
  const X = {
    CL, EQ, casa, carro, otra, cl, eq, br, nueva,
    // Pide una con foto, nota y (Auto) destino. Devuelve su E-…
    async pedir(rubro, mas = {}) { const r = RUBROS[rubro], a = await llamar(cl, '/emergencia', 'emergencia/acciones.ts', 'pedirEmergencia', [{ ek: r.ek, clave: uuid(), cuando: 'now', nota: 'Es en la parte de atrás.', ...(rubro === 'hogar' ? { acceso: r.secreto } : { lugar: { dir: carro, ref: r.secreto }, dest: r.dest }), ...mas }]);
      if (!a.ok) throw new Error('no se pudo pedir: ' + TXT(a)); return a.numero; },
    tomar: (b, e) => llamar(eq, `/panel/${b}/hoy`, 'panel/acciones-solicitudes.ts', 'emergenciaAceptar', [b, e]),
    async tomada(b, e) { const r = await X.tomar(b, e); if (!r.ok) throw new Error(`${b} no la pudo tomar: ` + TXT(r)); return r.cita; },
    suelta: (b, c) => llamar(eq, `/panel/${b}/hoy`, 'panel/acciones-citas.ts', 'citaCancelar', [b, c, 'Se dañó el camión']),
    paso: (b, c, p) => llamar(eq, `/panel/${b}/hoy`, 'panel/acciones-citas.ts', 'citaResponder', [b, c, p]),
    cita: (c, que, extra) => llamar(cl, `/cita/${c}`, 'cita/[num]/acciones.ts', 'citaAccion', [c, que, ...(extra == null ? [] : [extra])]),
    soli: (e, que) => llamar(cl, `/pre/${e}`, 'pre/[num]/acciones.ts', 'solicitudAccion', [e, que]),
    ver: (p, u) => p.evaluate(async (x) => (await fetch(x)).text(), u),
    st: (e) => sql(`select status from service_requests where number = '${e}'`),
    viva: (e) => sql(`select coalesce(string_agg(t.business_id, ',' order by t.business_id), '') from request_targets t join service_requests r on r.id = t.request_id where r.number = '${e}' and t.status = 'sent'`).split(',').filter(Boolean),
    citasDe: (e) => +sql(`select count(*) from operations where details#>>'{emer,num}' = '${e}' and status = 'confirmed'`),
    avisos: (tpl, ref) => +sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${ref}'`),
    avisosMios: (tpl, ref) => +sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${ref}' and user_id = '${CL}'`),
    prometida: (c, min) => sql(`update operations set arrive_by = now() - interval '${min} minutes' where number = '${c}'`),
    barrido: () => fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } }).then((r) => r.json()),
    // Lo de esta persona queda atrás: ni gasta el tope del día, ni cuenta como urgencia que un negocio dejó, ni queda abierto.
    limpiar: () => sql(`update service_requests set status = 'cancelled' where user_id = '${CL}' and status in ('sent', 'taken', 'nobody');
        update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${CL}' and status = 'confirmed';
        update service_requests set created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days', form = form - 're' where user_id = '${CL}';`)
      + (sql(`select count(*) from information_schema.columns where column_name = 'fell_at'`) === '1' ? sql(`update request_targets t set fell_at = fell_at - interval '2 days' from service_requests r where r.id = t.request_id and r.user_id = '${CL}' and fell_at is not null;`) : ''),
    async fin() { try { X.limpiar(); otros(true); sql(`update business_members set status = 'removed', removed_reason = 'left', removed_at = now() where user_id = '${EQ}' and status = 'active'; update user_homes set removed_at = now() where user_id = '${CL}' and removed_at is null;
        update user_addresses set removed_at = now() where user_id = '${CL}' and removed_at is null; update sessions set signed_out_at = now() where user_id in ('${CL}', '${EQ}') and signed_out_at is null;`); } finally { await br.close(); } },
  };
  otros(false);
  await cl.goto(B + '/emergencia'); await eq.goto(B + `/panel/${RUBROS.auto.a}/hoy`);
  return X;
}
module.exports = { ENT, B, sql, ok, llamar, uuid, TXT, RUBROS, montar, cuantas: () => n };
