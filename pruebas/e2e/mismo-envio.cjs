// 24 dic (S-119) · El mismo envío dos veces a la vez (doble toque, la red que repite) es una sola cosa: las dos respuestas dicen el mismo número, hay una operación
// y su depósito sigue retenido. Con el servidor real y dos peticiones de verdad. Guardián: mismoEnvio.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs'), { tarjeta } = require('../lib/negocio-nuevo.cjs'), { randomUUID } = require('crypto');
const { sql, idDe, accion, B } = X;
let bien = 0, mal = 0; const ok = (c, m, x) => { c ? bien++ : mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || x === undefined ? '' : ` → ${JSON.stringify(x).slice(0, 700)}`}`); };
const VUELTAS = 4;
(async () => {
  const br = await chromium.launch();
  try {
    const Dora = await X.persona(br, 'Dora');
    const dia = (n) => sql(`select ((now() at time zone '${X.TZ}')::date + ${n})::text`);
    const equipo = (n, it, d) => { const o = X.miembro(n, 'Otro CN'), p = X.miembro(n, 'Tercero CN'); X.hace(it, d, o, p); };
    const dep = (n) => sql(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ('${n}', 2000, false) on conflict (business_id) do update set deposit_cents = 2000, auto_approve = false`);
    const M = [];
    { const n = X.negocio('NEG-BELL', 'mebell', Dora), it = X.servicio(n.id, null, 6000); equipo(n.id, it, n.dueno); dep(n.id); const A = idDe('pedirCita', 'acciones-cita');
      M.push(['una cita', n.id, (p, pm, clave, v) => accion(p, A, [n.id, { svc: String(it), opts: {}, adds: [], con: 'any', i: 3 + v, m: 600, para: 'me', pm, clave, visto: { total: 6000, dep: 2000 } }])]); }
    { const n = X.negocio('NEG-AUTO', 'meauto', Dora), it = X.servicio(n.id, 'diag', 6000); equipo(n.id, it, n.dueno); dep(n.id); const A = idDe('pedirVisita', 'visita/acciones');
      const auto = (u) => sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) select '${u}', 2019, 'toyota', 'Corolla', 's', true where not exists (select 1 from user_vehicles where user_id = '${u}') returning id`).split('\n')[0];
      M.push(['una visita', n.id, (p, pm, clave, v) => accion(p, A, [n.id, { svc: String(it), opts: {}, adds: [], z: null, w: null, n: 1, i: 3 + v, m: 600, pm, clave }]), null, auto]); }
    { const n = X.negocio('NEG-EDU', 'meedu', Dora), it = X.servicio(n.id, 'curso', 20000); sql(`insert into business_stats_cache (business_id, plan) values ('${n.id}', 'pro') on conflict (business_id) do update set plan = 'pro'`); sql(`update items set deposit_cents = 5500, svc_attrs = '{"dep":5500}' where id = ${it}`);
      const g = X.primero(sql(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, dows, start_min, dur_min, seats_total) values ('${n.id}', 'hzl', ${it}, '{"es":"Sáb 9 AM","en":"Sat 9 AM"}', current_date + 20, current_date + 80, '{6}', 540, 120, 12) returning id`));
      const A = idDe('inscribirmeAccion', 'inscribirme/acciones');
      M.push(['una inscripción', n.id, (p, pm, clave) => accion(p, A, [n.id, { svc: String(it), visto: { total: 20000, deposito: 5500 }, grupo: g, para: 'yo', pm, clave }]), () => Number(sql(`select seats_booked from class_groups where id = ${g}`))]); }
    for (const [m, n, pide, cupo, antes] of M) for (let v = 0; v < VUELTAS; v++) {
      const Ana = await X.persona(br, 'Ana'); await Ana.p.goto(B + '/'); const pm = tarjeta(Ana.tel), clave = randomUUID(), c0 = cupo?.(); antes?.(Ana.id);
      const R = await Promise.all([pide(Ana.p, pm, clave, v), pide(Ana.p, pm, clave, v)]);
      const hay = sql(`select count(*) || '|' || coalesce(string_agg(o.number, ','), '') from operations o where o.user_id = '${Ana.id}'`);
      const pagos = sql(`select coalesce(string_agg(p.status || ':' || s.status, ','), 'ninguno') from payments p left join sim_intents s on s.id = p.stripe_payment_intent where p.user_id = '${Ana.id}'`);
      ok(R.every((r) => r?.ok === true) && R[0].numero === R[1].numero, `${m} (${v + 1}): las dos respuestas dicen el mismo número`, R);
      ok(/^1\|/.test(hay), `${m} (${v + 1}): hay una sola`, hay);
      ok(pagos === 'held:requires_capture', `${m} (${v + 1}): su depósito sigue retenido`, pagos);
      if (cupo) ok(cupo() - c0 === 1, `${m} (${v + 1}): toma un solo cupo`, [c0, cupo()]);
    }
  } finally { X.limpiar(); await br.close(); }
  console.log(`\n${mal ? '✗' : '✓'} mismo-envio: ${bien}/${bien + mal}`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
