// 23 dic (fallos de Hogar y Auto, D-1 y R16) · «Lo final» se guarda todo o nada, con la acción real del panel (acciones-estimado › finalAjustar) y los avisos reales, sin servidor:
//   1. Tres líneas con la segunda mala (pasa lo aprobado, no aprobada, de otra cita, monto que no es número): no se guarda ninguna, sin evento, sin auditoría y sin aviso.
//   2. La misma línea repetida, dicho que no.   3. Bien: guarda todas, un evento, una auditoría y un aviso con el total de antes y el de ahora, ES e inglés.
//   4. Guardar lo mismo no avisa; bajar y volver a subir (hasta lo aprobado) sí, con su propio aviso.   5. Dos ajustes a la vez quedan los dos y cada aviso dice su total.   6. Sin permiso o con la cita cerrada, no.
const { panelAcciones } = require('../lib/panel-acciones.cjs');
let checks = 0, fallas = 0;
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? m : `${m} → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`);
(async () => {
  const P = panelAcciones(), { db, q1 } = P, E = P.accion('app/panel/acciones-estimado'), citas = [], negocios = [];
  const negocio = async (cat) => { const u = await P.persona('Dueña'), n = await P.negocio(cat, u, 'Taller EB'); negocios.push(n.id); return { ...n, u }; };
  // Una cita trabajándose con su estimado contestado: visita de $89 que se descuenta y tres líneas aprobadas de $100, $60 y $40 (sin impuesto), y una que no se aprobó.
  async function cita(n, cli, rubro, o = {}) {
    const x = await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, 'confirmed', $4, now() - interval '1 hour', 60, $5::jsonb, 8900, 8900, 0, 'local', now(), now(), gen_random_uuid(), true) returning id::text, number as num`,
      [n.id, cli, n.miembro, o.paso ?? 'work', JSON.stringify({ rubro, k: rubro === 'auto' ? 'diag' : 'visita', svc: { es: 'Servicio EB', en: 'Service EB' } })]);
    const e = (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, 'hzl', 1, 'answered', 9000, 0, 0, 8900, 8900, now()) returning id::text`, [x.id])).id;
    const L = [];
    for (const [i, cents] of [10000, 6000, 4000, 7000].entries())
      L.push((await q1(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts_cents, labor_hours, decision, decided_at) values ($1::bigint, $2::bigint, $3, 'soon', '{"es":"Línea EB","en":"Line EB"}', '{"es":"Lo pide la revisión","en":"Found in the check"}', $4, 0, $5, now()) returning id::text`, [e, x.id, i, cents, i < 3 ? 'ok' : 'no'])).id);
    citas.push(x.id); return { ...x, L };
  }
  const finales = async (x) => (await db.query(`select final_cents as f from estimate_lines where operation_id = $1::bigint order by sort`, [x.id])).rows.map((r) => r.f);
  const eventos = async (x) => (await db.query(`select note->>'es' as t from operation_events where operation_id = $1::bigint and kind = 'final_adjusted' order by id`, [x.id])).rows.map((r) => r.t);
  const auditadas = async (n, x) => Number((await q1(`select count(*)::int as n from audit_entries where action = 'cita.lo_final' and target_id = $1 and after->>'cita' = $2`, [n.id, x.num])).n);
  const avisos = async (x, tpl = 'est_baja') => (await db.query(`select title, body, href from notifications where tpl = $2 and ref_id = $1 order by id`, [x.num, tpl])).rows;
  const nada = async (n, x, m) => igual([await finales(x), await eventos(x), await auditadas(n, x), (await avisos(x)).length], [[null, null, null, null], [], 0, 0], m);
  const dice = (r, re, m) => ok(r?.ok === false && re.test(r.mensaje?.es ?? '') && !!r.mensaje?.en, `${m} («${r?.mensaje?.es}»)`);
  try {
    const cli = await P.persona('Ana'), eng = await P.persona('Beth'); await db.query(`update users set lang = 'en' where id = $1`, [eng]);
    for (const [cat, rubro] of [['NEG-HOGAR', 'hogar'], ['NEG-AUTO', 'auto']]) {
      console.log(`${rubro} · 1 y 2 · Todo o nada`);
      const n = await negocio(cat), x = await cita(n, cli, rubro), otra = await cita(n, cli, rubro), [a, b, c, noAp] = x.L;
      const guardar = (cual, F) => E.finalAjustar(n.id, cual.num, F);
      await P.sesion(n.u);
      dice(await guardar(x, { [a]: 5000, [b]: 6001, [c]: 1000 }), /no puede pasar lo aprobado \(\$60\)/, 'la segunda pasa lo aprobado');
      dice(await guardar(x, { [a]: 5000, [noAp]: 100, [c]: 1000 }), /no está aprobada/, 'una que el cliente no aprobó');
      dice(await guardar(x, { [a]: 5000, [otra.L[0]]: 100 }), /no está aprobada/, 'una línea de otra cita');
      for (const [v, q] of [[null, 'vacío'], ['50', 'texto'], [-1, 'negativo'], [true, 'sí']]) dice(await guardar(x, { [a]: 5000, [b]: v }), /Revisa los montos/, `un monto ${q}`);
      dice(await guardar(x, { [a]: 5000, ['0' + a]: 9000 }), /Revisa los montos/, 'la misma línea repetida');
      dice(await guardar(x, { [a]: 5000, x1: 100 }), /Revisa los montos/, 'una línea que no es una línea');
      dice(await guardar(x, []), /no existe/, 'una lista vacía');
      await nada(n, x, 'no quedó nada: ni una línea, ni evento, ni auditoría, ni aviso');

      console.log(`${rubro} · 3 y 4 · Bien, una vez`);
      ok((await guardar(x, { [a]: 5000, [b]: 6000, [c]: 1000 })).ok, 'las tres bien: se guardan');
      igual(await finales(x), [5000, null, 1000, null], 'la que quedó como lo aprobado no guarda monto propio');
      igual([await eventos(x), await auditadas(n, x)], [['Lo final bajó $80'], 1], 'un evento y una auditoría');
      const av = await avisos(x);
      igual([av.length, av[0]?.title, av[0]?.body, av[0]?.href], [1, 'Bajó tu precio final', 'Taller EB bajó el total de tu cita de $200 a $120. No tienes que hacer nada.', `/cita/${x.num}`], 'un aviso con el total de antes y el de ahora');
      ok((await guardar(x, { [a]: 5000, [b]: 6000, [c]: 1000 })).ok && (await avisos(x)).length === 1, 'guardar lo mismo otra vez no avisa');
      ok((await guardar(x, { [a]: 10000, [b]: 6000, [c]: 4000 })).ok && (await avisos(x)).length === 1, 'volver a lo aprobado no dice que bajó');
      const su = await avisos(x, 'est_sube');
      igual([su.length, su[0]?.title, su[0]?.body, su[0]?.href], [1, 'Subió tu precio final', 'Taller EB lo había bajado y ahora tu total pasa de $120 a $200. Sigue sin pasar de lo que aprobaste.', `/cita/${x.num}`], 'dice que subió, con los dos totales');
      ok((await guardar(x, { [a]: 10000, [b]: 6000, [c]: 4000 })).ok && (await avisos(x, 'est_sube')).length === 1, 'guardar lo mismo no lo repite');
      igual((await eventos(x)).at(-1), 'Lo final quedó como lo aprobado', 'y el evento lo dice');
      ok((await guardar(x, { [a]: 5000 })).ok && (await avisos(x)).length === 2, 'otra rebaja de verdad: otro aviso');

      console.log(`${rubro} · 5 · Dos a la vez`);
      const r = await Promise.all([guardar(otra, { [otra.L[0]]: 9000 }), guardar(otra, { [otra.L[1]]: 5000 })]);
      igual([r.map((z) => z.ok), await finales(otra)], [[true, true], [9000, 5000, null, null]], 'los dos ajustes quedan');
      igual((await avisos(otra)).map((z) => /de (\$\d+) a (\$\d+)/.exec(z.body)?.slice(1).join('>')).sort(), ['$190>$180', '$200>$190'], 'cada aviso dice su cambio, sin pisarse');

      console.log(`${rubro} · 6 · Quién y cuándo`);
      const en = await cita(n, eng, rubro); await guardar(en, { [en.L[0]]: 5000 });
      igual((await avisos(en))[0]?.body, 'Taller EB lowered your booking total from $200 to $150. There is nothing you need to do.', 'en inglés para quien usa inglés');
      await guardar(en, { [en.L[0]]: 7000 });
      igual((await avisos(en, 'est_sube'))[0]?.body, 'Taller EB had lowered it and now your total goes from $150 to $170. It is still no more than what you approved.', 'y si sube una parte, también');
      const cerrada = await cita(n, cli, rubro); await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = $1::bigint`, [cerrada.id]);
      dice(await guardar(cerrada, { [cerrada.L[0]]: 5000 }), /ya cambió/, 'con la cita cerrada');
      const nueva = await cita(n, cli, rubro), ajena = await negocio(cat);
      await P.sesion(ajena.u);
      ok((await guardar(nueva, { [nueva.L[0]]: 5000 })).ok === false && (await E.finalAjustar(ajena.id, nueva.num, { [nueva.L[0]]: 5000 })).ok === false, 'otro negocio no puede, ni con su propio panel');
      await nada(n, nueva, 'y no quedó nada');
    }
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e}`); }
  finally {
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = any($1::bigint[]) and status = 'confirmed'`, [citas]);
    await db.query(`update businesses set status = 'closed' where id = any($1::text[])`, [negocios]); await P.cerrarSesiones();
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
