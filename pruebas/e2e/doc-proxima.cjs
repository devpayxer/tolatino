// DO-4 · La tarjeta de un consultorio dice la próxima hora de su agenda (lib/proxima-hora.ts), nunca un texto escrito a mano ni una espera que nadie mide.
//   A · la hora sale de la agenda: es la primera libre que da el motor al pedir la cita.   B · sin pacientes nuevos o cerrado, no promete hora; lo que puso el consultorio no se toca.
//   C · la semilla no trae horas, días ni esperas.
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require('../../apps/web/node_modules/pg');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs'), path = require('path');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url()); };
const eta = () => { const t = sql(`select category_attrs->'tarjeta'->'eta' from businesses where id = '${S}'`); return t ? JSON.parse(t) : null; };
const barrer = async () => { const r = await (await fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } })).json(), f = (r.fallas ?? []).filter((x) => x.tarea === 'proximaHora'); if (f.length) throw new Error('el barrido falló: ' + JSON.stringify(f)); };
// Se le quita lo calculado y el barrido la vuelve a mirar entera.
const mirar = async () => {
  sql(`update businesses set category_attrs = (category_attrs || jsonb_build_object('tarjeta', coalesce(category_attrs->'tarjeta', '{}'::jsonb) - 'eta')) - 'prox' where id = '${S}'`);
  for (let i = 0; i < 40; i++) { await barrer(); if (sql(`select category_attrs ? 'prox' from businesses where id = '${S}'`) === 't') return eta(); await new Promise((r) => setTimeout(r, 500)); }
  throw new Error('el barrido no la calculó');
};
const FORMA = /^(Consulta|Cita) (hoy|mañana|lunes|martes|miércoles|jueves|viernes|sábado|domingo|[a-zé]{3} \d{1,2} [a-z]{3}) · \d{1,2}(:\d{2})? (AM|PM)$/;

(async () => {
  const F0 = sql(`select filter_values from businesses where id = '${S}'`), A0 = sql(`select category_attrs from businesses where id = '${S}'`), H0 = sql(`select new_patients from health_settings where business_id = '${S}'`), T0 = sql(`select coalesce(temp_closed_until::text, '') from businesses where id = '${S}'`);
  const b = await chromium.launch(), C = new Client({ connectionString: ENT.DBURL }), err = []; await C.connect();
  try {
    sql(`update health_settings set new_patients = true where business_id = '${S}'; update businesses set temp_closed_until = null where id = '${S}'`);
    console.log('A · De la agenda'); const e = await mirar(); ok(e && FORMA.test(e.es) && !/hoy|mañana|Cita/.test(e.en), `la tarjeta dice «${e?.es}» / «${e?.en}»`);
    const q = (t, p) => C.query(t, p), DB = { db: () => ({ query: q }), tx: (f) => f(C) }, ADB = { qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C), ponerAcceso: async () => {} };
    const HS = cargarApp('apps/web/lib/citas-salud.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ADB });
    const svc = sql(`select id from items where business_id = '${S}' and module = 'svc' and coalesce(svc_kind, 'cons') = 'cons' and removed_at is null and sell and status = 'live' and not is_extra order by sort, id limit 1`);
    const h = await HS.horasSalud(S, svc, 'any', 0), g = h.sl.find((z) => z.free), pr = g ? { i: 0, m: g.m } : h.sig, H = Math.floor(pr.m / 60), M = pr.m % 60;
    const dicha = `${H % 12 || 12}${M ? ':' + String(M).padStart(2, '0') : ''} ${H < 12 ? 'AM' : 'PM'}`;
    ok(e.es.endsWith(` · ${dicha}`) && (pr.i === 0) === / hoy /.test(e.es) && (pr.i === 1) === / mañana /.test(e.es), `es la primera hora libre al pedir la cita (${dicha})`);
    const filtro = () => sql(`select 'hoy' = any(filter_values) from businesses where id = '${S}'`) === 't'; ok(filtro() === (pr.i === 0), 'el filtro «Cita hoy» dice lo mismo que la tarjeta');
    const m = await (await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })).newPage(); m.on('pageerror', (x) => err.push(x.message));
    await m.goto(B + '/buscar?q=Centro%20M%C3%A9dico%20Familiar%20Quisqueya'); await visE(m.getByText(e.es, { exact: false })); await m.screenshot({ path: OUT + 'docpx-tarjeta-m.png' }); ok(true, 'y se ve en la tarjeta');
    const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await d.goto(B + '/buscar?q=Centro%20M%C3%A9dico%20Familiar%20Quisqueya'); await visE(d.getByText(e.en, { exact: false })); await d.screenshot({ path: OUT + 'docpx-tarjeta-d.png' }); ok(true, 'en inglés y en computadora');

    console.log('B · Cuando no puede cumplirla'); sql(`update health_settings set new_patients = false where business_id = '${S}'`); ok(!(await mirar()), 'sin pacientes nuevos, no promete una hora');
    sql(`update health_settings set new_patients = true where business_id = '${S}'; update businesses set temp_closed_until = now() + interval '40 days' where id = '${S}'`); ok(!(await mirar()) && !filtro(), 'cerrado un mes, tampoco (ni en el filtro «Cita hoy»)');
    sql(`update businesses set temp_closed_until = null where id = '${S}'`); ok(FORMA.test((await mirar())?.es ?? ''), 'abierto otra vez, vuelve');
    // «Cerrar por hoy» y un cambio de sus herramientas: el barrido siguiente lo ve, sin esperar la hora.
    // La marca es de ahora: un minuto atrás contaba lo que la prueba anterior acababa de mover en esta clínica (25 dic, tras doc-catalogo).
    const calc = () => sql(`select category_attrs->'prox'->>'calc' from businesses where id = '${S}'`), vuelve = async (q) => { sql(`select set_config('tolatino.solo_doc', 'on', false); update businesses set updated_at = now() - interval '1 hour', category_attrs = jsonb_set(category_attrs, '{prox,calc}', to_jsonb(now())) where id = '${S}'`); const a = calc(); sql(q); for (let i = 0; i < 20 && calc() === a; i++) { await barrer(); await new Promise((r) => setTimeout(r, 300)); } return calc() !== a; };
    // La etiqueta vence una hora antes de su hora y en ese minuto el barrido la mira en cada vuelta, con razón («hoy · 1 PM», de 12:00 a 12:01): se espera a que tenga por delante lo que dura la prueba.
    for (let i = 0; i < 40 && sql(`select coalesce((category_attrs->'prox'->>'at')::timestamptz < now() + interval '2 minutes', false) from businesses where id = '${S}'`) === 't'; i++) { await new Promise((r) => setTimeout(r, 5000)); await mirar(); } // ESPERA-FIJA: es el reloj de verdad, hasta que pase ese minuto
    // Dos miradas: el barrido del servidor, que pasa cada minuto, pudo leerla justo antes de la marca. Si se llamara a sí mismo, cambiaría las dos.
    ok(!(await vuelve('select 1')) || !(await vuelve('select 1')), 'sin ningún cambio, el barrido no la vuelve a mirar (no se llama a sí mismo)');
    ok(await vuelve(`update businesses set closed_on = (now() at time zone 'America/New_York')::date, updated_at = now() where id = '${S}'`) && !filtro() && !/ hoy /.test(eta()?.es ?? ''), '«Cerrar por hoy» quita la hora de hoy en el barrido siguiente');
    ok(await vuelve(`update businesses set closed_on = null, updated_at = now() where id = '${S}'`) && await vuelve(`update health_settings set new_patients = false, updated_at = now() where business_id = '${S}'`) && !eta(), '«no tomo pacientes nuevos», también'); sql(`update health_settings set new_patients = true, updated_at = now() where business_id = '${S}'`); await mirar();
    sql(`update businesses set category_attrs = (category_attrs || '{"tarjeta":{"eta":{"es":"Sin cita","en":"Walk-in"}}}') - 'prox' where id = '${S}'`); await barrer(); ok(eta()?.es === 'Sin cita', 'lo que puso el consultorio no se toca');

    console.log('C · La semilla'); const L = fs.readFileSync(path.join(ENT.RAIZ, 'infra/pruebas/semilla/0001_negocios.sql'), 'utf8').split('\n').filter((l) => l.startsWith('values (') && l.includes("'NEG-SALUD'"));
    ok(L.length > 20 && !L.some((l) => /"eta":\{"es":"[^"]*(\d (AM|PM)|hoy|mañana|Próxima|espera ~)/i.test(l) || /'hoy'/.test(l)), 'ningún consultorio trae una hora, un día ni una espera escritos a mano');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally {
    sql(`update businesses set category_attrs = $j$${A0}$j$::jsonb, filter_values = '${F0}', closed_on = null, temp_closed_until = nullif('${T0}', '')::timestamptz where id = '${S}'${H0 ? `; update health_settings set new_patients = ${H0 === 't'} where business_id = '${S}'` : ''}`);
    await C.end(); await b.close();
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
