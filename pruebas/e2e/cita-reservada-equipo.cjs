// 25 dic · Seguridad · S-99 · Citas en la vista del equipo. Lee lo que devuelven las funciones reales contra la base de pruebas.
// Uso: node pruebas/e2e/cita-reservada-equipo.cjs (la base arriba; sin servidor). Sus negocios, su persona y sus citas son propios: corre dos veces seguidas.
const X = require('../lib/citas-negocio-base.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
const { sql, deOp } = X;
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (!x) fallas++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
let equipo = false;
const P = cargarApp('apps/web/lib/citas-panel.ts', { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => equipo } }), AY = cargarApp('apps/web/lib/ayuda-cita.ts', { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => equipo } });
const T = 'Zq' + Date.now().toString(36), J = (o) => JSON.stringify(o).replace(/'/g, "''");
const IMPORTE = /(?<!\d)(63\.?29|41\.?57|13\.?19)(?!\d)/, ROTULO = JSON.stringify({ es: 'Cita', en: 'Visit' });
const gente = (nom) => { const tel = telLibre(); return { id: sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${nom}', 'Prueba', 'hzl', true) returning id`).split('\n')[0], tel }; };
/* Todo lo que una cita puede decir de lo que se pidió, cada cosa con la marca T. */
const DET = { svc: { es: `Servicio ${T}`, en: `Service ${T}` }, opts: [{ g: { es: `Grupo ${T}`, en: T }, o: { es: `Opcion ${T}`, en: T }, p: 100 }], adds: [{ name: { es: `Extra ${T}`, en: T }, cents: 200 }], area: `Area ${T}`, nombre: `Nombre ${T}`, preFotos: [`/foto/${T}.jpg`], plan: `Plan ${T}`, pre: { num: `P-${T}`, lo: 1, hi: 2 } };
const RUBROS = { hogar: ['NEG-HOGAR', { rubro: 'hogar', casa: { dir: `Casa ${T}`, tenure: 'inq' } }], auto: ['NEG-AUTO', { rubro: 'auto', veh: { t: `Carro ${T}`, mi: 90000 } }], '': ['NEG-BELL', { dom: true }],
  pro: ['NEG-PRO', { rubro: 'pro', modo: 'oficina', precio: { es: `Precio ${T}`, en: T }, hrs: `Horas ${T}` }] };

(async () => {
  try {
    const dueno = gente('Dora'), cli = gente('Ana');
    for (const [rub, [cat, de]] of Object.entries(RUBROS)) {
      const N = X.negocio(cat, `rsv${rub || 'bell'}`, dueno).id;
      // El negocio en sí no es reservado: Profesionales sin ninguna subcategoría sí lo es, así que lleva una que no lo es.
      if (sql(`select negocio_delicado('${N}')`) === 't') sql(`update businesses set subcategory_ids = array[(select s.id from subcategories s where s.category_id = '${cat}' and not subcategoria_delicada(s.id) order by s.id limit 1)] where id = '${N}'`);
      ok(sql(`select negocio_delicado('${N}')`) === 'f', `${cat}: el negocio no es reservado`);
      const cita = (marca, paso = null) => {
        const c = 'C-' + sql(`select nextval('operations_appt_seq')`);
        sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, customer_note, customer_answers, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, client_key, is_test)
          select '${c}', 'appointment', 'hzl', '${N}', '${cli.id}', (select id from business_members where business_id = '${N}' limit 1), 'confirmed', ${paso ? `'${paso}'` : 'null'}, now() + interval '2 days', 60, 0, '${J({ ...DET, ...de, ...marca })}'::jsonb, 'Nota ${T}',
            '${J([{ q: { es: `Pregunta ${T}`, en: T }, a: `Respuesta ${T}` }])}'::jsonb, 6329, 6329, 4157, 'app', now(), gen_random_uuid(), true;
          insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, refunded_cents, card_brand, card_last4, held_at, captured_at, simulated)
            select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_rsv_' || id, 4157, 4157, 0, 'partially_refunded', 1319, 'visa', '4242', now(), now(), true from operations where number = '${c}';
          insert into operation_events (operation_id, kind, actor) select id, k, 'member' from operations, unnest(array['on_the_way', 'received', 'started', 'ready', 'price_fixed', 'payment_captured', 'refunded', 'estimate_sent', 'extra_asked', 'consulted', 'total_sent', 'local_paid', 'case_done', 'eta_set']) k where number = '${c}';
          insert into operation_events (operation_id, kind, actor, note) select id, 'accepted', 'member', '{"es":"Historial ${T}","en":"${T}"}'::jsonb from operations where number = '${c}';
          insert into media (owner_kind, owner_id, url, status) select 'appointment', id::text, '/foto/cita-${T}.jpg', 'visible' from operations where number = '${c}'`);
        return c;
      };
      const R = cita({ neutro: true }), V = cita({});
      const lee = async (c, on) => { equipo = on; try { return { hoy: (await P.citasVivas(N, dueno.id)).find((z) => z.numero === c), lista: (await P.citasLista(N, 'all', c, null, dueno.id)).filas[0], det: await P.citaPanel(N, c, dueno.id) }; } finally { equipo = false; } };
      const eq = await lee(R, true), neg = await lee(R, false), otra = await lee(V, true);
      const F1 = cita({ neutro: true }), F2 = cita({}); sql(`update operations set status = 'done', status_detail = 'noshow', done_at = now() where number in ('${F1}', '${F2}')`);
      const donde = async (c, on) => { equipo = on; try { const s = []; for (const f of ['no', 'done']) if ((await P.citasLista(N, f, c, null, dueno.id)).filas.length) s.push(f); return s.join(); } finally { equipo = false; } };
      const D = [await donde(F1, true), await donde(F1, false), await donde(F2, true)]; ok(D.join(' ') === 'done no no', `${cat} · una reservada cerrada sale para el equipo en «Terminadas»; al negocio, y una que no lo es, como siempre (${D.join(' ')})`);
      for (const [k, que] of [['hoy', 'Hoy'], ['lista', 'la lista'], ['det', 'el detalle']]) {
        const x = eq[k], t = JSON.stringify(x ?? null);
        const sobra = !x ? 'no sale la cita' : t.toLowerCase().includes(T.toLowerCase()) ? 'dice ' + t.slice(Math.max(0, t.indexOf(T) - 60), t.indexOf(T) + 20) : IMPORTE.test(t) ? 'dice el importe' : /reservada|neutro/.test(t) ? 'lleva la marca' : '';
        ok(!sobra && JSON.stringify(x.svc) === ROTULO && x.rubro === null && x.dom === false && x.falta === false, `${cat} · el equipo, ${que}: «Cita», sin nada de lo que pidió${sobra ? ' · ' + sobra : ''}`);
        ok(x?.who === 'Ana P.' && x.m === neg[k].m && x.ymd === neg[k].ymd && x.st === 'ok', `${cat} · ${que}: quién y cuándo sí`);
        ok(neg[k]?.svc.es === DET.svc.es && neg[k].tapada === false && !/"reservada":true/.test(JSON.stringify(neg[k])), `${cat} · ${que}: el negocio la ve entera`);
        ok(x?.dep === 0 && x.silla === null && neg[k].dep === 4157, `${cat} · ${que}: el depósito, solo el negocio`);
        ok(otra[k]?.svc.es === DET.svc.es && otra[k].dep === 4157 && otra[k].tapada === false, `${cat} · ${que}: una que no es reservada le sale al equipo como siempre`);
      }
      const d = eq.det;
      ok(d.tapada && !d.salud && d.pago === null && d.devuelto === 0 && d.eta === null && d.tl.length === 1 && d.tl[0].t.es === 'Confirmada' && neg.det.tl.length === 15, `${cat} · el historial del equipo: solo «Confirmada», sin los pasos del trabajo ni el dinero (${d.tl.map((e) => e.t.es).join(', ')})`);
      if (rub === 'auto' || rub === 'hogar') for (const p of ['road', 'work', 'est', 'xtra', 'ready']) { const c = cita({ neutro: true }, p), e = await lee(c, true), q = p === 'road' ? 'ok' : 'in'; ok(e.hoy.st === q && e.lista.st === q && e.det.st === q && (await lee(c, false)).det.st === p, `${cat} · en el paso «${p}», el equipo no lee cuál`); }
      ok(d.total === 0 && d.nota === null && d.fotos.length === 0 && d.prof === null && d.est === null && d.cuenta === null && d.enPersona === null && d.casaDom === null && d.of === null && d.pre === null && d.plan === null && d.tel === null, `${cat} · el detalle del equipo: sin total, nota, fotos, ficha, estimado, cuenta ni lugar`);
      ok(neg.det.nota === `Nota ${T}` && neg.det.total === 6329, `${cat} · el negocio conserva la nota y el total`);
      // Su Ayuda: el equipo la atiende en su caso; en el panel no se abre, y Hoy no dice el motivo.
      for (const c of [R, V]) sql(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status) select 'AY-' || '${T}' || id, id, user_id, business_id, city_id, 'noseg', 'avisar', 'Relato ${T}', 'open' from operations where number = '${c}'`);
      const ay = async (c, on) => { equipo = on; try { return { det: await AY.ayudaCitaPanel(N, c), hoy: (await AY.ayudasCitasNegocio(N)).find((z) => z.num === c) }; } finally { equipo = false; } };
      const a1 = await ay(R, true), a2 = await ay(R, false), a3 = await ay(V, true);
      ok(a1.det === null && a1.hoy?.reason === 'otro' && !('reservada' in a1.hoy), `${cat} · su Ayuda, para el equipo: no se abre y Hoy no dice el motivo`);
      ok(a2.det?.body === `Relato ${T}` && a2.hoy?.reason === 'noseg', `${cat} · su Ayuda, para el negocio: entera`); ok(a3.det?.reason === 'noseg' && a3.hoy?.reason === 'noseg', `${cat} · la de una cita que no es reservada, como siempre`);
    }
    // Y si el que es reservado es el negocio, su cita también, aunque ella no lo diga.
    const N2 = X.negocio('NEG-PRO', 'rsvneg', dueno).id; ok(sql(`select negocio_delicado('${N2}')`) === 't', 'un negocio reservado');
    const c2 = 'C-' + sql(`select nextval('operations_appt_seq')`);
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, client_key, is_test) values ('${c2}', 'appointment', 'hzl', '${N2}', '${cli.id}', 'confirmed', now() + interval '2 days', 60, 0, '${J({ ...DET, ...RUBROS.pro[1] })}'::jsonb, 6329, 6329, 0, 'local', now(), gen_random_uuid(), true)`);
    equipo = true; const z = JSON.stringify([await P.citasVivas(N2, null), await P.citaPanel(N2, c2, dueno.id)]); equipo = false;
    ok(z.includes(c2) && !z.includes(T) && !IMPORTE.test(z), 'la cita de un negocio reservado sale igual de tapada');
  } catch (e) { fallas++; console.log('  ✗ ' + (e?.stack ?? e)); }
  finally { equipo = false; try { X.limpiar(); } catch (e) { fallas++; console.log('  ✗ limpieza: ' + e.message); } }
  console.log(`${n} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
