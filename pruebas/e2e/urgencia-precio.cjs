// 24 dic · Urgencias (Hogar y Auto): el precio de salida que vio la persona es lo más que puede acabar pagando sin decir que sí otra vez (0770), por las funciones REALES del servidor
// (lib/solicitudes.ts y lib/urgencia-otra.ts). En los dos rubros: sube entre ver y pedir; sube entre pedir y aceptar; baja; una pantalla vieja sin `visto`; mandarla otra vez más cara; sale
// sola con uno más caro y otro no, y con solo más caros; el que la toma, con SU precio. Dos que aceptan a la vez de verdad: urgencia-precio-ui.cjs.
// Todo en UNA transacción que se deshace: no deja nada. Uso: node pruebas/e2e/urgencia-precio.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex');
// Un punto lejos de la semilla: aquí solo están los negocios de esta prueba. Una milla de latitud son ~0.01449 grados.
const LAT = 41.9, LNG = -76.9, MI = 0.01449;

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión, una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como vivo-motores).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = { __esModule: true, avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos });
  try {
    await C.query('begin');
    const S = L('solicitudes'), U = L('urgencia-otra'), tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const DU = await persona('Dora');
    await q(`insert into platform_config (key, value) values ('sol_em_dia', '10') on conflict (key) do update set value = excluded.value`);
    const MODO = { hogar: { cat: 'NEG-HOGAR', subs: ['NEG-HOGAR-03'], k: 'emer', ek: 'e:fuga' }, auto: { cat: 'NEG-AUTO', subs: ['NEG-AUTO-35'], k: 'grua', ek: 'u:ponch' } };
    for (const [rubro, R] of Object.entries(MODO)) {
      const yo = await persona('Clara'), DIR = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '77 Calle Secreta', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [yo, LNG, LAT])).id;
      await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, DIR]);
      const negocio = async (nom, cents, mi) => { const b = `upr-${RUN}-${++n}`;
        await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::text[], '+15705550999', 20, st_setsrid(st_point($5::float8, $6::float8), 4326)::geography)`, [b, R.cat, nom, R.subs, LNG, LAT + mi * MI]);
        await q(`insert into trade_settings (business_id, h24) values ($1, true) on conflict (business_id) do update set h24 = true`, [b]);
        await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
        await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dora', 'active', '{all}')`, [b, DU]);
        await q(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs) values ($1, 'svc', '{"es":"Urgencia","en":"Emergency"}', $2, $3, true, 'live', $4::jsonb)`, [b, cents, R.k, JSON.stringify({ sym: [R.ek], ...(rubro === 'hogar' ? { sur: 2000 } : {}) })]);
        return b; };
      const a = await negocio('Barato', 9000, 1), b = await negocio('Caro', 12050, 2);
      const precio = (id, c) => q(`update items set price_cents = $2 where business_id = $1`, [id, c]);
      const pide = (visto) => S.pedirEm(yo, { ek: R.ek, clave: randomUUID(), nota: '', ...(rubro === 'auto' ? { lugar: { dir: DIR, ref: '' } } : {}), ...(visto === undefined ? {} : { visto }) });
      const cuantas = async () => (await v1(`select count(*)::int as n from service_requests where user_id = $1`, [yo])).n;
      const T = async (e) => Object.fromEntries((await q(`select t.business_id as b, t.status as st, t.precio_visto_cents as p from request_targets t join service_requests r on r.id = t.request_id where r.number = $1`, [e])).rows.map((x) => [x.b, x]));
      const cita = async (c) => v1(`select id::text, subtotal_cents as sub, total_cents as tot, details#>>'{emer,salida}' as det from operations where number = $1`, [c]);
      const toma = async (neg, e) => { const r = await S.aceptarEm(neg, e, DU, 'pruebas'); if (!r.ok) throw new Error('no la tomó: ' + JSON.stringify(r)); return r.cita; };
      const cierra = async () => { await q(`update service_requests set created_at = created_at - interval '2 days', form = form - 're' where user_id = $1`, [yo]); await q(`update service_requests set status = 'cancelled' where user_id = $1 and status in ('sent', 'taken', 'nobody')`, [yo]); await q(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = $1 and status = 'confirmed'`, [yo]); await precio(a, 9000); await precio(b, 12050); avisados.length = 0; };
      const vence = async (e) => { await q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [e]); await S.vencerEmergencias({ userId: yo }); };
      const cae = async (c, neg) => { await q(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = $1`, [c]); const op = (await cita(c)).id; return tx((k) => U.cayoEm(k, op, 'cancelled')); };
      const VIO = { lo: 9000, hi: 12050 };

      console.log(`${rubro} · 1 · sube entre ver y pedir`);
      await precio(b, 15000); const s1 = await pide(VIO);
      ok(!s1.ok && JSON.stringify(s1.precio) === JSON.stringify({ n: 2, lo: 9000, hi: 15000, antes: 12050 }) && s1.msg.es !== s1.msg.en, 'no se manda: vuelve el rango de ahora y lo que había visto', s1);
      ok((await cuantas()) === 0 && avisados.length === 0, 'no se creó nada ni se avisó a nadie');
      ok(![a, b, 'Barato', 'Caro'].some((x) => JSON.stringify(s1).includes(x)), 'sin nombres ni ids de negocios', s1);
      const s2 = await pide({ lo: s1.precio.lo, hi: s1.precio.hi }), t2 = await T(s2.numero);
      ok(s2.ok && t2[a].p === 9000 && t2[b].p === 15000, 'con el sí nuevo, sale, y cada destino guarda el precio del servidor', { s2, t2 }); await cierra();
      const s3 = await pide({ lo: 9000, hi: 99999 }), t3 = await T(s3.numero); ok(s3.ok && t3[b].p === 12050, 'lo que manda la pantalla no es el precio de nada', t3); await cierra();
      await precio(b, 11000); const s4 = await pide(VIO); ok(s4.ok && (await T(s4.numero))[b].p === 11000, 'si bajó, sigue sin preguntar'); await cierra();

      console.log(`${rubro} · 2 · sube entre pedir y aceptar; baja; pantalla vieja`);
      const e1 = (await pide(VIO)).numero; await precio(b, 20000);
      const p1 = (await S.emergenciasPanel(b, e1))[0], v1a = (await S.solicitudVista(yo, e1)).destinos.find((x) => x.negocio.id === b);
      ok(p1.salida === 12050 && p1.vio === true && v1a.precio === 12050 && v1a.recargo === 0, 'antes de aceptar, el negocio y la persona ven el que se va a cobrar', { p1: p1.salida, v: v1a.precio });
      const c1 = await cita(await toma(b, e1)); ok(c1.sub === 12050 && c1.tot === 12050 && c1.det === '12050', 'la visita nace con el precio que vio', c1);
      ok(avisados.find((x) => x.tpl === 'em_ok')?.v.salida === '$120.50', 'y su aviso dice ese', avisados.find((x) => x.tpl === 'em_ok'));
      await precio(b, 5000); ok((await S.solicitudVista(yo, e1)).destinos.find((x) => x.negocio.id === b).precio === 12050 && (await S.emergenciasPanel(b, e1))[0].salida === 12050, 'ya tomada, cambiar el servicio no mueve lo que se enseña'); await cierra();
      const e2 = (await pide(VIO)).numero; await precio(a, 7000); ok((await S.solicitudVista(yo, e2)).destinos.find((x) => x.negocio.id === a).precio === 9000, 'mientras se busca, la persona ve el que vio al pedir'); ok((await S.emergenciasPanel(a, e2))[0].salida === 7000 && (await cita(await toma(a, e2))).sub === 7000, 'si el negocio lo bajó, vale el menor'); await cierra();
      await precio(b, 15000); const e3 = await pide(undefined), t4 = await T(e3.numero); ok(e3.ok && t4[b].p === 15000, 'una pantalla vieja sin lo que vio: se guarda el del momento y se manda', t4);
      await precio(b, 18000); ok((await cita(await toma(b, e3.numero))).sub === 15000, 'y ese es el máximo'); await cierra();
      const mal = await pide({ lo: '9000', hi: -1 }); ok(mal.ok, 'algo que no es un rango no rompe'); await cierra();
      const e4 = (await pide(VIO)).numero; let paso = false; try { await q(`update request_targets set precio_visto_cents = 99999 where business_id = $1 and request_id = (select id from service_requests where number = $2)`, [b, e4]); paso = true; } catch {} ok(!paso, 'la base no deja moverlo mientras está enviada'); await cierra();

      console.log(`${rubro} · 3 · mandarla otra vez más cara`);
      const e5 = (await pide(VIO)).numero; await vence(e5); await precio(b, 16000); avisados.length = 0;
      const r1 = await S.solicitudCliente(yo, e5, 'reenviar'), st1 = await v1(`select status as s, form->'re' as re from service_requests where number = $1`, [e5]);
      ok(!r1.ok && r1.precio?.hi === 16000 && r1.precio.antes === 12050 && st1.s === 'nobody' && !st1.re && avisados.length === 0, 'primero se le enseña: ni sale ni cuenta en el día', { r1, st1 });
      await precio(b, 17000); const r2 = await S.solicitudCliente(yo, e5, 'reenviar', { lo: 9000, hi: 16000 }); ok(!r2.ok && r2.precio?.hi === 17000, 'si vuelve a subir, se pregunta otra vez', r2);
      const r3 = await S.solicitudCliente(yo, e5, 'reenviar', { lo: 9000, hi: 17000 }), t5 = await T(e5); ok(r3.ok && t5[b].st === 'sent' && t5[b].p === 17000 && t5[a].p === 9000, 'con el sí, sale con el precio de ahora', { r3, t5 });
      await vence(e5); await precio(b, 16500); ok((await S.solicitudCliente(yo, e5, 'reenviar')).ok && (await T(e5))[b].p === 16500, 'sin subir de lo que vio, sale sin preguntar'); await cierra();

      console.log(`${rubro} · 4 · quien la tomó no fue: sale sola`);
      const c = await negocio('Tercero', 10000, 3), e6 = (await pide(VIO)).numero, k1 = await toma(a, e6); await precio(b, 12051);
      ok((await cae(k1)) === 'sent', 'sale sola'); const t6 = await T(e6); ok(t6[c].st === 'sent' && t6[b].st !== 'sent' && t6[a].st === 'closed', 'solo a quien hoy no pide más de lo que ya vio', t6);
      const k2 = await toma(c, e6); await precio(c, 10000);
      ok((await cae(k2)) === 'nobody', 'si solo quedan más caros, no sale sola'); const uv = await U.urgenciaVista(yo, e6); ok(uv.st === 'nobody' && uv.busco === false, 'y no se dice que nadie puede ir', uv);
      const r6 = await S.solicitudCliente(yo, e6, 'reenviar'); ok(!r6.ok && r6.precio?.n === 1 && r6.precio.hi === 12051, 'mandarla otra vez le enseña el precio nuevo', r6);
      ok((await S.solicitudCliente(yo, e6, 'reenviar', { lo: 12051, hi: 12051 })).ok && (await cita(await toma(b, e6))).sub === 12051, 'y con su sí, se manda y se crea con ese'); await q(`update businesses set status = 'hidden' where id = any($1::text[])`, [[a, b, c]]); await cierra();
    }
    console.log(`\nurgencia-precio: ${checks - fallas}/${checks}`);
  } catch (e) { fallas++; console.error('✗', e); }
  finally { await C.query('rollback').catch(() => undefined); await C.end(); }
  process.exit(fallas ? 1 : 0);
})();
