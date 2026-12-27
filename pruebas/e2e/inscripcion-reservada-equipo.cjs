// 25 dic · Seguridad · S-99 · Inscripciones en la vista del equipo. Lee lo que devuelven las funciones reales contra la base de pruebas.
// Uso: node pruebas/e2e/inscripcion-reservada-equipo.cjs (la base arriba; sin servidor). Sus negocios, su persona y sus inscripciones son propios: corre dos veces seguidas.
const X = require('../lib/citas-negocio-base.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
const { sql, primero } = X;
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (!x) fallas++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
let equipo = false;
const app = (rel) => cargarApp(rel, { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => equipo } }), I = app('apps/web/lib/inscripciones.ts'), CN = app('apps/web/lib/citas-negocio.ts'), ED = app('apps/web/lib/edu.ts'), CB = app('apps/web/lib/cobros.ts'), AC = app('apps/web/lib/panel-actividad.ts'), PA = app('apps/web/lib/panel.ts');
const T = 'Zq' + Date.now().toString(36), J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`, IMPORTE = /(?<!\d)(63\.?29|41\.?57|13\.?19)(?!\d)/;
const gente = (nom) => ({ id: primero(sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telLibre()}', now(), '${nom}', 'Prueba', 'hzl', true) returning id`)) });
const con = async (on, f) => { equipo = on; try { return await f(); } finally { equipo = false; } };
const nums = [];

(async () => {
  try {
    const dueno = gente('Dora'), cli = gente('Ana');
    for (const [cat, rubro] of [['NEG-NINOS', 'ninos'], ['NEG-EDU', 'edu'], ['NEG-DEPORTE', 'dep']]) {
      const N = X.negocio(cat, `insr${rubro}`, dueno).id;
      sql(`update businesses set subcategory_ids = array[(select s.id from subcategories s where s.category_id = '${cat}' and not subcategoria_delicada(s.id) order by s.id limit 1)] where id = '${N}'`);
      ok(sql(`select negocio_delicado('${N}')`) === 'f', `${cat}: el negocio no es reservado`);
      const item = primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, status, sell) values ('${N}', 'svc', ${J({ es: `Servicio ${T}`, en: `Service ${T}` })}, 6329, 'clase', '{}'::jsonb, 'live', true) returning id`));
      const ini = sql(`select hoy_en_ciudad('hzl') + 9`), g = primero(sql(`insert into class_groups (business_id, city_id, item_id, label, starts_on, seats_total) values ('${N}', 'hzl', ${item}, ${J({ es: `Grupo ${T}`, en: `Group ${T}` })}, '${ini}', 20) returning id`));
      const insc = (marca, st = 'confirmed') => {
        const num = 'I-' + sql(`select nextval('insc_seq')`); nums.push(num);
        const d = { rubro, k: 'clase', item_id: item, group_id: g, svc: { es: `Servicio ${T}`, en: `Service ${T}` }, group: { es: `Grupo ${T}`, en: `Group ${T}` }, starts_on: ini, for: 'otro', level: 'algo', team_name: `Equipo ${T}`, price_cents: 6329, cert: { es: `Certificado ${T}`, en: T }, motivoNeg: `Motivo ${T}`, ...marca };
        sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, customer_note, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, respond_by, is_test)
          values ('${num}', 'enrollment', 'hzl', '${N}', '${cli.id}', '${st}', ${J(d)}, null, 6329, 6329, 4157, 'app', gen_random_uuid(), ${st === 'pending' ? `now() + interval '1 day'` : 'null'}, true);
          insert into operation_events (operation_id, kind, actor, note) select id, k, 'member', ${J({ es: `Historial ${T}`, en: T })} from operations, unnest(array['insc_sent', 'insc_ok', 'insc_g1', 'payment_captured', 'refunded', 'insc_cert']) k where number = '${num}'`);
        return num;
      };
      sql(`insert into waitlist_entries (business_id, city_id, item_id, group_id, user_id) values ('${N}', 'hzl', ${item}, ${g}, '${cli.id}')`);
      const grupos = (on) => con(on, async () => { const p = await I.inscPanel(N); return [p.gruposTapados, p.grupos.length]; });
      ok((await con(true, async () => (await ED.herramientaEdu(N)).cursos.flatMap((x) => x.grupos)[0]))?.total === 20, `${cat} · sin nada reservado, Lo que vendes sale al equipo como siempre`);
      ok(String(await grupos(true)) === 'false,1', `${cat} · sin nada reservado, el equipo ve los grupos`);
      for (const st of ['confirmed', 'pending']) {
        const R = insc({ neutro: true }, st), V = insc({}, st);
        const lee = (num, on) => con(on, async () => { const p = await I.inscPanel(N); return { fila: [...p.esperan, ...p.bajas, ...p.activas].find((z) => z.numero === num), det: await I.inscDetalle(N, num, dueno.id) }; });
        const num0 = R; const eq = await lee(R, true), neg = await lee(R, false), otra = await lee(V, true);
        for (const [k, que] of [['fila', 'la lista'], ['det', 'el detalle']]) {
          const x = eq[k], t = JSON.stringify(x ?? null).replaceAll(num0, ''), sobra = !x ? 'no sale' : t.toLowerCase().includes(T.toLowerCase()) ? 'dice ' + t.slice(Math.max(0, t.indexOf(T) - 60), t.indexOf(T) + 20) : IMPORTE.test(t) ? 'dice el importe' : /reservada/.test(t) ? 'lleva la marca' : '';
          ok(!sobra && x.tapada === true && x.svc.es === 'Inscripción' && x.grupo === null && x.nivel === null && x.equipo === null, `${cat} ${st} · el equipo, ${que}: solo «Inscripción»${sobra ? ' · ' + sobra : ''}`);
          ok(x?.cliente === 'Ana' && x.inicio === null && !t.includes(ini) && x.estado === st, `${cat} ${st} · ${que}: quién y en qué va, sí; la fecha, no`);
          ok(neg[k]?.inicio === ini && otra[k]?.inicio === ini, `${cat} ${st} · ${que}: el negocio, y una normal, con su fecha`);
          ok(neg[k]?.svc.es === `Servicio ${T}` && neg[k].tapada === false && neg[k].mat === 4157, `${cat} ${st} · ${que}: el negocio la ve entera`);
          ok(otra[k]?.svc.es === `Servicio ${T}` && otra[k].tapada === false && otra[k].mat === 4157, `${cat} ${st} · ${que}: una que no es reservada le sale al equipo como siempre`);
        }
        ok(String(await grupos(true)) === 'true,0' && String(await grupos(false)) === 'false,1' && eq.det.pasos.length === 0, `${cat} ${st} · con algo reservado, los grupos no salen (el negocio sí los ve)`);
        ok(eq.det.historial.length === 2 && eq.det.historial.every((e) => e.note === null && ['insc_sent', 'insc_ok'].includes(e.kind)) && neg.det.historial.length === 6, `${cat} ${st} · su línea de tiempo: solo «Pidió» y «Confirmaste»`);
      }
      // El cobro de una y otra; y después, canceladas: los grupos siguen tapados.
      const [R, V] = [insc({ neutro: true }), insc({})], hoyV = (on) => con(on, () => CB.vendidoHoy(N)), sem = (on) => con(on, async () => (await CB.cobrosPanel(N, dueno.id)).semana);
      // Una sin rubro (como un pedido) no es reservada: sale entera, y con ella sola la semana y lo vendido salen como siempre.
      const L = insc({ rubro: undefined });
      const paga = (c) => sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_ir_' || id, 4157, 4157, 0, 'captured', 'visa', '4242', now(), now(), true from operations where number = '${c}'`);
      for (const c of [V, L]) paga(c);
      sql(`update operations set status = 'done', done_at = now() where number = '${V}'`);
      ok((await sem(true))?.cobrado === 8314 && (await hoyV(true)).cents > 0 && (await hoyV(true)).cents === (await hoyV(false)).cents, `${cat} · sin nada reservado, la semana y lo vendido le salen al equipo como siempre`);
      paga(R);
      const s1 = await sem(true), s2 = await sem(false); ok(s1 === null && s2?.cobrado === 12471 && s2.n === 3, `${cat} · la semana, con un cobro reservado: el equipo sin ninguna cifra; el negocio, enteras (${JSON.stringify(s1)})`);
      const cob = (on) => con(on, async () => (await CB.cobrosPanel(N, dueno.id)).cobros), c1 = await cob(true), c2 = await cob(false), tap = c1.filter((x) => x.tapada);
      ok(c1.length === 3 && c1[2].tapada && /^\d{4}-\d\d-\d\d$/.test(tap[0].at) && c1.find((x) => x.num === L)?.monto === 4157 && tap.length === 1 && !JSON.stringify(tap).includes(R) && !/Ana|4157|4242|enrollment/.test(JSON.stringify(tap)) && tap[0].estado === 'captured' && c1.find((x) => x.num === V)?.monto === 4157, `${cat} · Cobros, para el equipo: el reservado, sin de quién ni cuánto; el otro, como siempre (${JSON.stringify(tap).slice(0, 200)})`);
      ok(c2.length === 3 && c2.every((x) => !x.tapada && x.monto === 4157 && /^Ana/.test(x.quien)), `${cat} · Cobros, para el negocio: los dos enteros`);
      const vende = (on) => con(on, async () => (await ED.herramientaEdu(N)).cursos.flatMap((x) => x.grupos)[0]);
      sql(`update class_groups set seats_booked = 4 where id = ${g}`);
      const oculto = async (cuando) => { const a = await vende(true), b = await vende(false), p = await con(true, () => I.inscPanel(N)), d = await con(true, () => I.inscDetalle(N, R, dueno.id));
        ok(a?.tapado === true && a.ocupados === 0 && a.total === 0 && a.fuera === 0 && a.libres === 16 && b.ocupados === 4 && b.total === 20 && !b.tapado, `${cat} · ${cuando} · Lo que vendes: el equipo no ve cuántos hay; el negocio, sí`);
        ok(p.grupos.length === 0 && p.gruposTapados && d.cliente === 'Ana' && !JSON.stringify(d).includes(ini) && !JSON.stringify(d).includes(T), `${cat} · ${cuando} · ni los grupos ni la fecha, en la lista y el detalle`); };
      await oculto('viva');
      sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = '${N}' and details->>'neutro' = 'true' and status in ('pending', 'confirmed')`);
      await oculto('cancelada');
      // Cerrada hoy: lo vendido de hoy.
      sql(`update operations set status = 'done', done_at = now(), cancelled_at = null, cancelled_by = null where number = '${R}'`);
      const h1 = await hoyV(true), h2 = await hoyV(false); ok(h1.cents === null && h2.cents > 0, `${cat} · vendido hoy, con una reservada: el equipo sin cifra; el negocio, sí (${JSON.stringify([h1, h2])})`);
      await oculto('terminada');
      const esp = (on) => con(on, async () => (await I.inscPanel(N)).espera[0]);
      ok((await esp(true))?.svc.es === `Servicio ${T}`, `${cat} · la lista de espera de un lugar que no es reservado, como siempre`);
      if (rubro === 'ninos') {
        sql(`insert into insc_settings (business_id, city_id, rubro, kind_override) values ('${N}', 'hzl', 'ninos', 'terapia') on conflict (business_id) do update set kind_override = 'terapia'`);
        const e = await esp(true); ok(e?.cliente === 'Ana' && e.svc.es === 'Lista de espera' && e.grupo === null && e.libres === null && e.tapada === true && !JSON.stringify(e).includes(T), `${cat} · la de uno reservado: quién espera, no qué`);
        ok((await esp(false))?.svc.es === `Servicio ${T}`, `${cat} · el negocio la ve entera`);
      }
    }
    console.log('  · Las cuentas de citas');
    const NA = X.negocio('NEG-AUTO', 'rsvcta', dueno), mec = X.miembro(NA.id, 'Mateo Sol'), sa = X.servicio(NA.id, null, 3000);
    sql(`update businesses set subcategory_ids = array[(select s.id from subcategories s where s.category_id = 'NEG-AUTO' and not subcategoria_delicada(s.id) order by s.id limit 1)] where id = '${NA.id}'; update business_members set leaving = '{}'::jsonb where id = '${mec}'`);
    const acc = (solo) => ({ yo: { id: dueno.id, sus: [] }, negocio: { id: NA.id, name: 'x', city_id: 'hzl', category_id: 'NEG-AUTO', status: 'active' }, kind: 'owner', partes: ['all'], ...(solo ? { soloVer: true } : {}) });
    const cuentas = (on) => con(on, async () => { const a = await AC.actividadPanel(acc(on)), d = await PA.datosPanel(acc(on), 'es'), m = d.equipo.find((x) => x.id === String(mec)); return JSON.stringify([a.filas.map((x) => x.citas), m?.sale, !!m?.saleTapada, a.sinCitas]); });
    X.cita(NA.id, gente('Eva'), 'auto', { d: 2, h: 9 }, { svc: sa, con: mec });
    ok((await cuentas(true)) === '[[1],1,false,false]' && (await cuentas(false)) === '[[1],1,false,false]', `sin ninguna reservada, el equipo ve las cuentas como siempre (${await cuentas(true)})`);
    X.cita(NA.id, gente('Ana'), 'auto', { d: 3, h: 9 }, { svc: sa, con: mec, det: { neutro: true } });
    ok((await cuentas(true)) === '[[],0,true,true]' && (await cuentas(false)) === '[[2],2,false,false]', `con una reservada: el equipo, sin cuentas por servicio ni por persona; el negocio, sí (${await cuentas(true)} ${await cuentas(false)})`);
    console.log('  · El aviso de otra hora');
    // Quien la tenía ya no hace ese servicio: la propone con otra, Zulma.
    const NB = X.negocio('NEG-BELL', 'rsvprop', dueno), zul = X.miembro(NB.id, 'Zulma Rey'), sv = X.servicio(NB.id, null, 3000); X.hace(sv, zul);
    for (const [marca, dice] of [[{ neutro: true }, false], [{}, true]]) {
      const c = X.cita(NB.id, gente('Eva'), '', { d: 2, h: marca.neutro ? 9 : 15 }, { svc: sv, det: marca });
      const r = await CN.proponerHora(NB.id, c, { i: 3, m: 720 }, dueno.id), t = sql(`select string_agg(title || ' ' || body, ' | ') from notifications where ref_id = '${c}'`);
      ok(r.ok && t.length > 5 && /Zulma/.test(t) === dice, `${dice ? 'una normal dice con quién' : 'una reservada no dice con quién'} («${r.ok ? t.slice(0, 160) : JSON.stringify(r)}»)`);
      sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = '${NB.id}' and status in ('confirmed', 'change_proposed', 'pending')`);
      sql(`update change_proposals set status = 'expired', answered_at = now() where status = 'open' and operation_id in (select id from operations where business_id = '${NB.id}')`);
    }
  } catch (e) { fallas++; console.log('  ✗ ' + (e?.stack ?? e)); }
  finally { equipo = false; try { if (nums.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${nums.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'confirmed')`); X.limpiar(); } catch (e) { fallas++; console.log('  ✗ limpieza: ' + e.message); } }
  console.log(`${n} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
