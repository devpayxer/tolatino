// Seguridad · S-48 (23 dic) · Patrocinios: se cobra lo que la persona vio y aceptó. Un negocio y un evento:
//   1. con «Revisar y pagar» abierto el precio sube: no se cobra nada, lo dice, enseña el nuevo y al volver a tocar se cobra ese. Si baja, se cobra el menor y se dice.
//   2. la renovación sola con el precio subido: un solo aviso antes de terminar (por precio), el panel lo enseña con «Aceptar», y solo a quien lo paga.
//   3. sin su OK termina en su fecha, sin cobro y con su aviso; con su OK se renueva a ese precio; si volvió a subir después del OK, no se cobra; si bajó, se cobra el menor.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/patrocinio-precio-visto.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { configLista } = require('../lib/config-lista.cjs');
const { entrarComo, lejosDeMedianoche, medios, negocioSinDueno, sql, tarjeta, telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, CAT = 'NEG-FE';
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = async () => { for (let i = 0; i < 20; i++) { const r = JSON.parse(execSync(`curl -s -m 300 -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString()); if (r.corrio) return r; await new Promise((x) => setTimeout(x, 1500)); } throw new Error('el barrido no corrió'); };
const CFG = ['patrocinio_semana_cents', 'patrocinio_evt_semana_cents'];
const antes = Object.fromEntries(CFG.map((k) => [k, sql(`select value::text from platform_config where key = '${k}'`)]));
const poner = async (k, v) => { sql(`insert into platform_config (key, value, note) values ('${k}', to_jsonb(${v}), 'S-48') on conflict (key) do update set value = excluded.value, note = excluded.note, updated_at = now()`); await configLista(); };
const limpiar = () => { sql(`update sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'vencio', ended_at = now(), auto_renew = false where city_id = 'hzl' and category_id = '${CAT}' and status in ('activo', 'reservado')`);
  sql(`update event_sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'vencio', ended_at = now(), auto_renew = false where city_id = 'hzl' and status in ('activo', 'reservado')`); };

(async () => {
  await lejosDeMedianoche(); limpiar();
  const br = await chromium.launch(), err = [];
  const nueva = async (tel, ancho = 1280) => { const c = await br.newContext(ancho < 600 ? { viewport: { width: ancho, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: ancho, height: 900 } }); await medios(c);
    const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message)); await entrarComo(p, tel, { nombre: 'Paga', apellido: 'Visto' }); return p; };
  try {
    const TEL = telLibre(), p = await nueva(TEL), U = sql(`select id from users where phone = '+1${TEL}'`), PM = tarjeta(TEL);
    const TEL2 = telLibre(), otro = await nueva(TEL2, 390), U2 = sql(`select id from users where phone = '+1${TEL2}'`);
    const negocio = (nom) => { const id = negocioSinDueno('parroquia-santa-maria', nom).id;
      sql(`update businesses set owner_user_id = '${U}', modules_on = array(select distinct x from unnest(modules_on || array['eventos']) x), modules_off = modules_off - 'eventos' where id = '${id}'`);
      sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access) values ('${id}', '${U}', 'owner', 'Paga', '{all}'), ('${id}', '${U2}', 'staff', 'Otra persona', '{all}')`);
      sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`); return id; };
    const evento = (biz, tit) => { const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, kind, span_days)
        values ('', 'hzl', '${biz}', 'noche', '{"es":"${tit}","en":"${tit}"}', (now() at time zone 'America/New_York')::date + 40, 1200, 1380, 'rsvp', 'live', now(), now(), '${U}', 0, '${U}', 0, 'single', 1) returning id`).split('\n')[0];
      sql(`select evt_sincronizar_fechas(${id})`); return id; };

    const TIPOS = [
      { nom: 'negocio', cfg: CFG[0], tabla: 'sponsorships', kind: 'negocio', sub: 'biz_patrocinio_subio', no: 'biz_patrocinio_no_renovo', pf: 'pat',
        crea: () => { const b = negocio('Precio Visto'); return { b, ruta: `/panel/${b}/cobros/patrocinio` }; }, cols: 'category_id', vals: () => `'${CAT}'` },
      { nom: 'evento', cfg: CFG[1], tabla: 'event_sponsorships', kind: 'evento', sub: 'biz_patevt_subio', no: 'biz_patevt_no_renovo', pf: 'pev',
        crea: () => { const b = negocio('Precio Visto Evento'), e = evento(b, 'Precio visto'); return { b, e, ruta: `/panel/${b}/eventos?det=evt:pat:${e}` }; }, cols: 'event_id', vals: (x) => x.e },
    ];
    for (const T of TIPOS) {
      const libro = (b) => sql(`select count(*) || '|' || coalesce(sum(amount_cents), 0) from sponsorship_payments where kind = '${T.kind}' and business_id = '${b}'`);
      const avisos = (b, tpl, u = U) => Number(sql(`select count(*) from notifications where user_id = '${u}' and tpl = '${tpl}' and body::text like '%' || (select name from businesses where id = '${b}') || '%' or user_id = '${u}' and tpl = '${tpl}' and href like '/panel/${b}/%'`));

      console.log(`${T.nom} · 1 · El precio cambia con «Revisar y pagar» abierto`);
      await poner(T.cfg, 1500);
      const X = T.crea(), pagar = (d) => p.getByRole('button', { name: `Pagar $${d}`, exact: true });
      const revisar = async (d) => { await p.goto(B + X.ruta); await p.getByText('1 semana', { exact: true }).first().click(); await p.getByRole('button', { name: /^Continuar · / }).click(); await pagar(d).waitFor(); ok(await espera(() => pagar(d).isEnabled()), `la pantalla enseña «Pagar $${d}»`); };
      await revisar('15'); await poner(T.cfg, 2000); await pagar('15').click();
      ok(await espera(async () => /El precio cambió: ahora el total es \$20/.test(await texto(p))), 'subió a $20: lo dice y pide confirmar otra vez');
      ok(libro(X.b) === '0|0' && sql(`select count(*) from ${T.tabla} where business_id = '${X.b}'`) === '0', 'no se cobró ni se guardó nada');
      ok(await espera(() => pagar('20').isEnabled()), 'el botón ya dice «Pagar $20»');
      await pagar('20').click(); ok(await espera(() => libro(X.b) === '1|2000'), 'al volver a tocar se cobra $20, una vez');
      // Hasta que la persona lo ve: si se va antes de la respuesta (el iPad, 25 dic), el siguiente toque dice que ya se pagó y no cobra otra vez, a propósito (lib/llave-pantalla.ts).
      ok(await espera(async () => /Listo\. /.test(await texto(p))), 'y lo dice al terminar');
      limpiar(); await revisar('20'); await poner(T.cfg, 1800); await pagar('20').click();
      ok(await espera(() => libro(X.b) === '2|3800'), 'bajó a $18: se cobra $18'); ok(await espera(async () => (await texto(p)).includes('El precio bajó: pagaste $18.')), 'y lo dice');

      console.log(`${T.nom} · 2 · La renovación sola con el precio subido`);
      // El fin de lo pagado no se cambia (lo cuida la base): se pone al nacer, y para «llega la fecha» se mueve sin sus disparadores, como si pasara el tiempo.
      const nace = (x, cents) => sql(`with x as (insert into ${T.tabla} (business_id, ${T.cols}, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
        values ('${x.b}', ${T.vals(x)}, 'hzl', now() - interval '4 days', now() + interval '3 days', 'week', 'activo', ${cents}, '${U}', '${PM}', true) returning id) select id from x`);
      const llega = (id) => sql(`begin; set local session_replication_role = replica; update ${T.tabla} set starts_at = starts_at - interval '4 days', ends_at = now() - interval '1 minute' where id = ${id}; commit;`);
      const est = (id) => sql(`select status from ${T.tabla} where id = ${id}`).trim(), hija = (id) => sql(`select coalesce((select status || '|' || price_cents from ${T.tabla} where renewed_from = ${id}), '')`);
      const hasta = async (f) => { for (let i = 0; i < 4; i++) { await barrer(); if (f()) return true; } return false; };
      limpiar(); await poner(T.cfg, 2000); const R = T.crea(), r1 = nace(R, 1500);
      ok(await hasta(() => avisos(R.b, T.sub) === 1), 'faltan 3 días y subió de $15 a $20: le llega el aviso'); await barrer();
      const cu = sql(`select body::text from notifications where user_id = '${U}' and tpl = '${T.sub}' order by id desc limit 1`);
      ok(avisos(R.b, T.sub) === 1 && cu.includes('$15') && cu.includes('$20') && /no se cobra nada/.test(cu), 'uno solo, con los dos precios y lo que pasa sin su OK');
      await otro.goto(B + R.ruta); ok(await espera(async () => /Lo tiene que aceptar quien pagó el patrocinio/.test(await texto(otro))) && await otro.getByRole('button', { name: /^Aceptar \$/ }).count() === 0, 'otra persona del panel lo ve, sin botón');
      await p.goto(B + R.ruta); const ac = (d) => p.getByRole('button', { name: `Aceptar $${d}`, exact: true }); await ac('20').waitFor();
      ok(/El precio subió de \$15 a \$20/.test(await texto(p)), 'quien lo paga ve los dos precios y «Aceptar $20»'); await p.screenshot({ path: OUT + `s48-${T.nom}-subio.png` });
      await poner(T.cfg, 2500); await ac('20').click();
      ok(await espera(async () => /El precio cambió: ahora el total es \$25/.test(await texto(p))) && sql(`select coalesce(renew_ok_cents::text, 'no') from ${T.tabla} where id = ${r1}`) === 'no', 'volvió a subir antes de tocar: no queda aceptado y enseña $25');
      await ac('25').click(); ok(await espera(() => sql(`select coalesce(renew_ok_cents, 0) from ${T.tabla} where id = ${r1}`) === '2500'), 'acepta $25'); ok(await espera(async () => await p.getByRole('button', { name: /^Aceptar \$/ }).count() === 0), 'el aviso se quita de la pantalla');
      ok(sql(`select count(*) from audit_entries where action = '${T.kind === 'evento' ? 'patrocinio_evento' : 'patrocinio'}.precio_aceptado' and after::text like '%"${r1}"%'`) === '1' && libro(R.b) === '0|0', 'queda en la auditoría y no se cobró nada ahora');
      llega(r1); ok(await hasta(() => hija(r1) === 'activo|2500') && libro(R.b) === '1|2500', 'llega la fecha: se renueva por los $25 que aceptó');

      console.log(`${T.nom} · 3 · Sin su OK, no se cobra`);
      limpiar(); const S = T.crea(), r2 = nace(S, 1500); llega(r2);
      ok(await hasta(() => est(r2) === 'terminado') && hija(r2) === '' && libro(S.b) === '0|0', 'subió y no lo aceptó: termina en su fecha, sin renovación y sin cobro');
      ok(avisos(S.b, T.no) === 1 && /no lo aceptaste y no se cobró nada/.test(sql(`select body::text from notifications where user_id = '${U}' and tpl = '${T.no}' order by id desc limit 1`)), 'le llega «no se renovó» con el motivo');
      limpiar(); const V = T.crea(), r3 = nace(V, 1500); sql(`update ${T.tabla} set renew_ok_cents = 2000 where id = ${r3}`); llega(r3);
      ok(await hasta(() => est(r3) === 'terminado') && hija(r3) === '' && libro(V.b) === '0|0', 'aceptó $20 y después subió a $25: tampoco se cobra');
      limpiar(); await poner(T.cfg, 1200); const W = T.crea(), r4 = nace(W, 1500); llega(r4);
      ok(await hasta(() => hija(r4) === 'activo|1200') && libro(W.b) === '1|1200' && avisos(W.b, T.sub) === 0, 'bajó a $12: se renueva por $12, sin preguntar');
      limpiar();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally {
    limpiar(); for (const k of CFG) { if (antes[k]) sql(`update platform_config set value = '${antes[k]}'::jsonb, updated_at = now() where key = '${k}'`); else sql(`delete from platform_config where key = '${k}'`); }
    await br.close();
  }
  console.log(`\n${n} comprobaciones: patrocinios, el precio que se vio`);
})().catch((e) => { console.error(e); process.exit(1); });
