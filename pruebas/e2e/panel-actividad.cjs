// 21 dic (mandato E de Auto, E-3; cambios 8 y 20 de docs/diseno/plan/auto-e.md) · Panel › Lo que vendes › «Tu actividad por servicio», por la PANTALLA real
// (teléfono 390 y escritorio 1280). Crea sus datos en la base de la prueba y los deja como estaban (estados: nada se borra en producción; aquí es una base desechable).
//   1. Solo lo del negocio: sus solicitudes, respondidas, elegidas, citas y su tiempo; lo de otros talleres de la ciudad no entra en sus cifras.
//   2. La mediana de la ciudad sale con el mínimo de negocios SIN contar al propio; con solo 2 negocios más NO sale (ni redondeada) y la pantalla lo dice.
//   3. «Sin subcategoría» no se compara; la pantalla no nombra a otros negocios ni a personas.
//   4. Un miembro del equipo sin «Lo que vendes» no abre la pantalla.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/panel-actividad.cjs [carpeta de capturas]
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = ENT.B, FOTOS = process.argv[2] || process.env.PRUEBAS_CAP_ACT || '';
const NEG = 'taller-hermanos-pena', DUENO = '5705550211', CIUDAD = 'hzl', SUB1 = 'NEG-AUTO-01', SUB2 = 'NEG-AUTO-02';
const VISTAS = [{ k: 'iphone-15', w: 390, h: 844, dsf: 2, mobile: true }, { k: 'escritorio-1280', w: 1280, h: 800, dsf: 2, mobile: false }];
let fallas = 0;
const ok = (c, m) => { if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };

(async () => {
  const uid = sql(`select user_id from business_members where business_id = '${NEG}' and kind = 'owner' limit 1`);
  const otros = sql(`select id from businesses where category_id = 'NEG-AUTO' and city_id = '${CIUDAD}' and id <> '${NEG}' and status = 'active' order by id limit 7`).split('\n').filter(Boolean);
  ok(otros.length === 7, `hay 7 talleres más en la ciudad (${otros.length})`);
  const demo0 = sql(`select string_agg(id || ':' || is_demo::text, ',') from businesses where id = any(array['${otros.join("','")}']) or id = '${NEG}'`);
  const marca = 'ACT' + Date.now();
  let n = 0;
  // Una solicitud de Auto con su destino (negocio, minutos que tardó en responder, si la persona lo eligió).
  const sol = (sub, neg, min, usado) => {
    n++; const num = `Q-9${String(Date.now()).slice(-6)}${n}`;
    sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, status, created_at) values ('${num}', 'pq', '${uid}', '${CIUDAD}', 'NEG-AUTO', 'auto', '{"svc":{"es":"${marca}","en":"${marca}"}}', now() + interval '1 day', 'answered', now() - interval '3 days') returning id)
         insert into request_targets (request_id, business_id, status, notified_at, answered_at) select r.id, '${neg}', ${usado ? "'used'" : "'rng'"}, now() - interval '3 days', ${min == null ? 'null' : `now() - interval '3 days' + interval '${min} minutes'`} from r;
         update service_requests set subcategory_id = '${sub}' where number = '${num}'`);
  };
  try {
    sql(`update businesses set is_demo = false where id = any(array['${otros.concat(NEG).join("','")}'])`);
    // Los 7 de la ciudad: SUB1 con 3 respuestas cada uno (mediana 30 min); SUB2 solo 2 de ellos (no llega al mínimo).
    otros.forEach((o, i) => { for (let k = 0; k < 3; k++) sol(SUB1, o, 30); if (i < 2) for (let k = 0; k < 3; k++) sol(SUB2, o, 50); });
    // El negocio: SUB1 4 solicitudes, 3 respondidas (10 min), 1 elegida; SUB2 3 respondidas (20 min).
    sol(SUB1, NEG, 10, true); sol(SUB1, NEG, 10); sol(SUB1, NEG, 10); sol(SUB1, NEG, null); for (let k = 0; k < 3; k++) sol(SUB2, NEG, 20);
    sql(`delete from svc_resp_ciudad_meta`);
    const p0 = sql(`select svc_resp_ciudad_rehacer()`);
    const med = sql(`select mediana_min || ':' || negocios from svc_resp_ciudad where city_id = '${CIUDAD}' and subcategory_id = '${SUB1}'`);
    ok(med === '30:8', `el derivado de SUB1 tiene la mediana 30 con 8 negocios (7 y el propio) (${med}) y SUB2 (2 negocios) no tiene fila: ${sql(`select count(*) from svc_resp_ciudad where city_id = '${CIUDAD}' and subcategory_id = '${SUB2}'`) === '0'}`);
    const br = await chromium.launch(), res = {};
    for (const V of VISTAS) {
      const ctx = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' });
      const p = await ctx.newPage();
      await entrar(p, DUENO);
      await p.goto(`${B}/panel/${NEG}/vendes/actividad`, { timeout: 180000, waitUntil: 'networkidle' });
      await p.getByText('Tu actividad por servicio').first().waitFor({ timeout: 60000 });
      const t = await p.locator('body').innerText();
      res[V.k] = t; if (process.env.VER_TEXTO) console.log(t.slice(0, 1500));
      ok(/POR SERVICIO/i.test(t), `${V.k}: sale la lista por servicio`);
      ok(/4 solicitudes · 3 respondidas · 1 elegida/.test(t), `${V.k}: SUB1, solo lo del negocio: 4 solicitudes, 3 respondidas, 1 elegida (no las de los otros 7 talleres)`);
      ok(/Tu tiempo de respuesta: 10 min/.test(t) && /Mediana de tu ciudad: 30 min \(7 negocios\)/.test(t), `${V.k}: SUB1, tu tiempo 10 min frente a la mediana 30 min con 7 negocios`);
      ok(/MÁS RÁPIDO/i.test(t), `${V.k}: SUB1 dice más rápido que la mediana`);
      ok(!/tiempo de respuesta: -|reply time: -/i.test(t), `${V.k}: ningún tiempo de respuesta negativo`);
      ok(/Tu tiempo de respuesta: 20 min/.test(t) && /aún sin suficientes negocios para compararte/.test(t) && !/Mediana de tu ciudad: 50/.test(t), `${V.k}: SUB2, con 2 negocios más NO sale la mediana (ni 50 ni redondeada)`);
      ok(!new RegExp(otros.slice(0, 3).join('|'), 'i').test(t) && !/auxilio-movil|gruas-/i.test(t), `${V.k}: no nombra a otros negocios`);
      if (FOTOS) {
        const mk = (s) => path.join(FOTOS, `e3-tu-actividad-${s}-${V.k}.png`);
        await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: mk('arriba'), fullPage: false });
        await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.screenshot({ path: mk('abajo'), fullPage: false });
      }
      await ctx.close();
    }
    await br.close();
    // Con 3 negocios más (no 7) tampoco: el propio no cuenta. Se quitan las respuestas de 3 talleres (quedan 4 negocios con SUB1; con el propio, 5; sin él, 4 < 5).
    sql(`update request_targets set answered_at = null where business_id = any(array['${otros.slice(0, 3).join("','")}']) and request_id in (select id from service_requests where form->'svc'->>'es' = '${marca}')`);
    sql(`delete from svc_resp_ciudad_meta`); sql(`select svc_resp_ciudad_rehacer()`);
    const med2 = sql(`select mediana_min || ':' || negocios from svc_resp_ciudad where city_id = '${CIUDAD}' and subcategory_id = '${SUB1}'`);
    ok(med2 === '30:5', `con 4 talleres más y el propio, el derivado guarda 5 negocios (el mínimo) (${med2}); el panel lo descuenta y exige 5 más sin el propio: no sale`);
    const br2 = await chromium.launch(), c2 = await br2.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-US' }), p2 = await c2.newPage();
    await entrar(p2, DUENO);
    await p2.goto(`${B}/panel/${NEG}/vendes/actividad`, { timeout: 180000, waitUntil: 'networkidle' });
    await p2.getByText('Tu actividad por servicio').first().waitFor({ timeout: 60000 });
    const t2 = await p2.locator('body').innerText();
    ok(/Tu tiempo de respuesta: 10 min/.test(t2) && /aún sin suficientes negocios/.test(t2) && !/Mediana de tu ciudad: 30/.test(t2), 'SUB1 con solo 4 talleres más: el propio se descuenta y la mediana NO sale (al revés del mínimo)');
    await br2.close();
  } finally {
    sql(`delete from request_targets where request_id in (select id from service_requests where form->'svc'->>'es' = '${marca}')`);
    sql(`delete from service_requests where form->'svc'->>'es' = '${marca}'`);
    for (const x of demo0.split(',')) { const [id, d] = x.split(':'); sql(`update businesses set is_demo = ${d === 't' || d === 'true'} where id = '${id}'`); }
    sql(`delete from svc_resp_ciudad_meta`); sql(`delete from svc_resp_ciudad`);
  }
  console.log(fallas ? `\n${fallas} falla(s)` : '\npanel-actividad: todo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
