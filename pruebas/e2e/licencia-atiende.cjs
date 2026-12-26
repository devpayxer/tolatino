// 24 dic (Seguridad · S-58) · En Doctores y Profesionales se atiende con la licencia al día EL DÍA de la cita. Con los archivos reales del servidor y el rol de la app en la base.
//   1. Doctores: horas hasta el día en que vence y ni una después, con su porqué; la petición hecha a mano se rechaza igual.
//   2. La única licencia vencida: cero horas y petición rechazada (no pasa a atender cualquiera). Sin ninguna verificada nunca: como hasta hoy.
//   3. Dos profesionales: después del vencimiento de una solo queda la otra.
//   4. Lo pedido antes: no se confirma si para ese día ya no vale, ni se mueve ni se pasa a quien no puede; lo ya confirmado sigue en pie.
//   5. Profesionales: lo mismo, y el servicio que pide un permiso solo lo da quien lo tiene.
//   6. La ficha y el filtro «el médico habla español» cuentan solo a quien le vale hoy.
// Uso: node pruebas/e2e/licencia-atiende.cjs. Al revés: alrevesLicenciaVale.
require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 400)}`}`); };
process.on('beforeExit', () => { console.error('✗ licencia-atiende no terminó'); process.exit(1); });
const nada = async () => undefined;
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/avisos.ts': new Proxy({}, { get: (_o, k) => (k === 'then' ? undefined : nada) }),
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };

(async () => {
  const T = telefonosLibres('570555', 2), U = [];
  for (const t of T) U.push((await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Ati', $2, 'hzl', 'es', true) returning id::text`, [`+1${t}`, RUN])).id);
  const [dueno, cliente] = U;
  const HOY = (await q1(`select fecha_en_ciudad('hzl', now())::text d`)).d, dia = (n) => new Date(Date.parse(`${HOY}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const negocio = async (n, cat, subs) => { const id = `ati-${RUN}-${n}`;
    await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, operation, address, geo, filter_values, modules_on, category_attrs, owner_user_id, svc_model)
      select $1, city_id, $2, $3::text[], $4, 'active', 'self', 'local', address, geo, '{}', array['svc','citas','staff'], '{}'::jsonb, $5::uuid, 'emp' from businesses where id = 'barberia-el-primo'`, [id, cat, subs, `Ati ${n} ${RUN}`, dueno]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
    await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["08:00","20:00"]]'::jsonb from generate_series(0, 6) d`, [id]); return id; };
  const persona = async (biz, n, kind, langs = ['es']) => (await q1(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, takes_bookings, sort, same_as_business_hours, languages)
      values ($1, $2, $3, $4, 'active', true, true, 0, true, $5::text[]) returning id::text`, [biz, kind === 'owner' ? dueno : null, kind, n, langs])).id;
  const lic = async (biz, kind, miembro, vence, st = 'valid') => (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number, member_id, expires_on, checked_at, verified_at)
      values ($1, 'hzl', $2, '{"es":"L","en":"L"}', $3, 'panel', 'X-1', $4::uuid, $5::date, case when $3 = 'valid' then now() end, case when $3 = 'valid' then now() end) returning id::text`, [biz, kind, st, miembro, vence])).id;
  const fecha = (id, d) => q(`update licenses set expires_on = $2::date, checked_at = clock_timestamp() where id = $1::bigint`, [id, d]);
  const servicio = async (biz, k, sub = null) => (await q1(`insert into items (business_id, module, name, price_cents, sell, status, svc_kind, duration_min, subcategory_id) select id, 'svc', '{"es":"Consulta","en":"Visit"}', 5000, true, 'live', $2, 30, $3 from businesses where id = $1 returning id::text`, [biz, k, sub])).id;
  const S = cargarApp('apps/web/lib/citas-salud.ts', STUBS), P = cargarApp('apps/web/lib/citas-pro.ts', STUBS), F = cargarApp('apps/web/lib/citas-flujo.ts', STUBS), N = cargarApp('apps/web/lib/citas-negocio.ts', STUBS);
  const pide = (biz, svc, i, m = 600, con = 'any') => S.enviarCitaSalud(cliente, biz, { svc, con, i, m, seg: 'none', para: 'yo', clave: crypto.randomUUID() }, 'local');
  const pideP = (biz, svc, i, m = 600, con = 'any') => P.enviarCitaPro(cliente, biz, { svc, con, i, m, modo: 'oficina', sit: 'primera', nota: '', clave: crypto.randomUUID() }, 'local');
  const quien = async (n) => q1(`select member_id::text as m, status as st from operations where number = $1`, [n]);
  const libres = (h) => (h?.sl ?? []).filter((x) => x.free).length;

  console.log('1 · Doctores: hasta el día en que vence');
  const A = await negocio('doc', 'NEG-SALUD', ['NEG-SALUD-01']);
  await q(`insert into health_settings (business_id, uninsured, new_patients) values ($1, true, true)`, [A]);
  const a1 = await persona(A, 'Dra. Uno', 'owner'), sA = await servicio(A, 'cons');
  let h = await S.horasSalud(A, sA, 'any', 2); ok(libres(h) > 0, 'sin licencia verificada nunca: se reserva como hasta hoy', h);
  const lr = await lic(A, 'md', a1, null, 'review'); h = await S.horasSalud(A, sA, 'any', 2); ok(libres(h) > 0, 'con una esperando su primera revisión: igual', h);
  for (const st of ['not_found', 'expired']) { await q(`update licenses set status = $2 where id = $1::bigint`, [lr, st]); h = await S.horasSalud(A, sA, 'any', 2); ok(libres(h) > 0, `«${st}» sin haberse verificado nunca: igual`, h); }
  await q(`update licenses set status = 'withdrawn' where id = $1::bigint`, [lr]);
  const l1 = await lic(A, 'md', a1, dia(4));
  h = await S.horasSalud(A, sA, 'any', 4); ok(libres(h) > 0 && !h.dias[4].off && h.dias[5].off && h.dias[13].off, 'el día que vence todavía hay horas; desde el siguiente, ninguna', h?.dias);
  ok(h.tope && h.tope.es.includes(`hasta el ${Number(dia(4).slice(8))} de `) && /expires/.test(h.tope.en), `y dice hasta cuándo y por qué («${h.tope?.es}»)`);
  h = await S.horasSalud(A, sA, 'any', 5); ok(!libres(h) && h.sl.length === 0 && h.nota?.es === S.SIN_LICENCIA.es && /license/.test(h.nota.en), 'y ese día dice por qué', h?.nota);
  let r = await pide(A, sA, 5); ok(!r.ok && r.msg.es === S.SIN_LICENCIA.es, 'pedida a mano para después: rechazada con el mismo porqué', r);
  const c1 = await pide(A, sA, 4), c2 = await pide(A, sA, 3, 660), c3 = await pide(A, sA, 3, 720); ok(c1.ok && c2.ok && c3.ok && c1.st === 'pend', 'para antes: entra', [c1, c2, c3]);

  console.log('2 · la única, vencida');
  await fecha(l1, dia(-1));
  h = await S.horasSalud(A, sA, 'any', 2); ok(h && !libres(h) && h.dias.every((d) => d.off) && h.sig === null && h.nota, 'cero horas en los 14 días, y lo dice', h?.nota);
  r = await pide(A, sA, 1); ok(!r.ok && /licencia/.test(r.msg.es), 'y la petición a mano se rechaza', r);
  for (const st of ['expired', 'revoked', 'not_found']) { await q(`update licenses set status = $2 where id = $1::bigint`, [l1, st]); r = await pide(A, sA, 1); ok(!r.ok && /licencia/.test(r.msg.es), `«${st}»: igual`, r); }
  await q(`update licenses set status = 'valid', expires_on = $2::date, checked_at = clock_timestamp(), verified_at = clock_timestamp() where id = $1::bigint`, [l1, dia(4)]);

  console.log('3 · dos profesionales');
  const a2 = await persona(A, 'Dr. Dos', 'staff', ['en']); r = await pide(A, sA, 8, 600, a2); ok(!r.ok, 'quien nunca tuvo licencia no atiende en un consultorio con licenciados', r);
  const l2 = await lic(A, 'md', a2, dia(40));
  r = await pide(A, sA, 8); ok(r.ok && (await quien(r.numero)).m === a2, 'después del vencimiento de una, la toma la otra', r);
  r = await pide(A, sA, 8, 660, a1); ok(!r.ok && r.msg.es === S.SIN_LICENCIA.es, 'pedida con la que vence: no', r);

  const s1 = await servicio(A, 'cons'); await q(`insert into staff_services (item_id, member_id) values ($1::bigint, $2::uuid)`, [s1, a1]);
  await fecha(l1, dia(-1)); r = await pide(A, s1, 1, 900); ok(!r.ok && /licencia/.test(r.msg.es), 'lo que solo hace ella, con la suya vencida, no lo toma quien no lo hace', r); await fecha(l1, dia(4));
  const cuenta = async (n) => Object.fromEntries((await q(`select member_id::text as m, dias from dias_que_atiende($1, $2::bigint, $3)`, [A, sA, n])).rows.map((y) => [y.m, y.dias]));
  for (const [d, esp] of [[-1, 0], [0, 1], [1, 2], [6, 7], [12, 13], [13, 14], [14, 15], [15, 15], [90, 15]]) { await fecha(l1, dia(d)); const n = (await cuenta(15))[a1]; if (n !== esp) ok(false, `vence en ${d} días: ${esp}`, n); }
  await fecha(l1, dia(4)); ok((await cuenta(15))[a1] === 5, 'los días se cuentan bien en los bordes (vencida, hoy, mañana, el último)');

  console.log('4 · lo pedido antes');
  // Quien la tiene, a mano: así cada caso empieza igual.
  await q(`update operations set member_id = $2::uuid where number = any($1::text[])`, [[c1.numero, c2.numero, c3.numero], a1]);
  r = await F.citaPaso(A, c2.numero, 'confirmar', dueno); ok(r.ok, 'con la licencia al día se confirma', r);
  await fecha(l1, dia(2));
  r = await F.citaPaso(A, c1.numero, 'confirmar', dueno); ok(!r.ok && /licencia al día/.test(r.msg.es) && (await quien(c1.numero)).st === 'pending', 'para un día en que ya no vale no se confirma, y sigue pendiente', r);
  r = await N.pasarCita(A, c2.numero, a2, dueno); ok(r.ok && (await quien(c2.numero)).m === a2, 'una confirmada se le pasa a quien sí puede ese día', r);
  r = await N.pasarCita(A, c2.numero, a1, dueno); ok(!r.ok && (await quien(c2.numero)).m === a2, 'y no a quien ese día ya no puede', r);
  await q(`update operations set member_id = $2::uuid where number = $1`, [c2.numero, a1]);
  let hn = await N.horasNegocio(A, c2.numero, 5); ok(hn && 'dias' in hn && hn.dias[3].off && !hn.dias[2].off, 'al proponer otra hora, solo días en que su licencia vale', hn);
  await fecha(l1, dia(-1));
  ok((await quien(c2.numero)).st === 'confirmed', 'la confirmada sigue confirmada aunque venza después');
  const op2 = await q1(`select id::text, business_id as biz, member_id::text as mid, duration_min as dur, buffer_min as buf, status, details as det from operations where number = $1`, [c2.numero]);
  const lib = await F.sigueLibre(db, op2, dia(6), 600); ok(lib && /licencia/.test(lib.es), 'ni el cliente puede aceptar una hora con quien ya no puede', lib);
  // Vencida la suya, la hora nueva es de quien sí puede (CIT-3); sin nadie más, se dice por qué.
  hn = await N.horasNegocio(A, c2.numero, 6); ok(hn && 'dias' in hn && hn.sl.some((z) => z.free && z.m === 600), 'vencida la suya: propone las horas de la otra persona que sí puede', hn);
  r = await N.proponerHora(A, c2.numero, { i: 6, m: 600 }, dueno); ok(r.ok && (await quien(c2.numero)).m === a1, 'la propone, y hasta que el cliente acepte la cita no cambia', r);
  r = await F.citaCliente(cliente, c2.numero, 'aceptar'); ok(r.ok && (await quien(c2.numero)).m === a2, 'el cliente acepta y la atiende quien sí puede ese día', r);
  await q(`update operations set member_id = $2::uuid where number = $1`, [c2.numero, a1]); await fecha(l2, dia(-1));
  hn = await N.horasNegocio(A, c2.numero, 2); ok(hn && 'no' in hn && /no tiene su licencia al día/.test(hn.no.es), 'sin nadie más con la suya al día: no propone horas y dice qué hacer', hn); await fecha(l2, dia(60));

  console.log('5 · Profesionales');
  const B = await negocio('pro', 'NEG-PRO', ['NEG-PRO-01']);
  const b1 = await persona(B, 'Lic. Uno', 'owner'), sB = await servicio(B, 'cons'), lb = await lic(B, 'cpa', b1, dia(4));
  r = await pideP(B, sB, 4); ok(r.ok, 'hasta el día que vence: entra', r);
  r = await pideP(B, sB, 5); ok(!r.ok && r.msg.es === S.SIN_LICENCIA.es, 'al siguiente: no, con su porqué', r);
  await fecha(lb, dia(-1)); r = await pideP(B, sB, 1); ok(!r.ok && /licencia/.test(r.msg.es), 'la única vencida: rechazada', r);
  h = await S.horasSalud(B, sB, 'any', 1, 'NEG-PRO'); ok(h && h.dias.every((d) => d.off) && h.nota, 'y cero horas', h?.nota);
  // Un trámite de abogado: lo publica la licencia de una persona del equipo, y solo ella lo atiende.
  const TA = await q1(`select id::text, subcategory_id as sub from service_templates where control = 'permiso' and license_need = 'abogado' and svc_kind = 'cons' and status = 'on' and subcategory_id = 'NEG-PRO-04' order by service_templates.id limit 1`);
  const E = await negocio('abo', 'NEG-PRO', ['NEG-PRO-04']), e1 = await persona(E, 'Abogada', 'owner'), e2 = await persona(E, 'Contador', 'staff'), le = await lic(E, 'abogado', e1, dia(3)); await lic(E, 'cpa', e2, dia(60));
  const sE = await servicio(E, 'cons', TA.sub); await q(`update items set template_id = $2::bigint where id = $1::bigint`, [sE, TA.id]);
  r = await pideP(E, sE, 2); ok(r.ok && (await quien(r.numero)).m === e1, 'el trámite de abogado lo toma la abogada, aunque el contador esté libre', r);
  r = await pideP(E, sE, 2, 720, e2); ok(!r.ok, 'pedido con el contador: no', r);
  r = await pideP(E, sE, 5); ok(!r.ok && r.msg.es === S.SIN_LICENCIA.es, 'después de que vence la de ella: nadie, aunque la del contador valga', r);
  await fecha(le, dia(-1)); r = await pideP(E, sE, 1); ok(!r.ok, 'vencida: el trámite no se reserva', r);

  console.log('6 · la ficha y el filtro');
  const SP = cargarApp('apps/web/lib/salud-publico.ts', STUBS), PR = cargarApp('apps/web/lib/salud-pro.ts', STUBS);
  await fecha(l1, dia(20)); let f = await SP.saludPublico(A, null); ok(f?.gente.length === 2, 'con las dos al día salen las dos', f?.gente);
  await fecha(l1, dia(-1)); f = await SP.saludPublico(A, null); ok(f?.gente.length === 1 && f.gente[0].id === a2, 'vencida la de una, solo la otra', f?.gente);
  const med = async () => { const c = await db.connect(); try { await PR.recalcularFiltrosSP(c, A); } finally { c.release(); } return (await q1(`select filter_values @> array['medesp'] as v from businesses where id = $1`, [A])).v; };
  ok(!await med(), 'y «el médico habla español» no cuenta a la vencida'); await fecha(l1, dia(20)); ok(await med(), 'renovada, sí');

  await q(`update businesses set status = 'closed' where id like $1`, [`ati-${RUN}-%`]).catch((e) => console.error('  · no se cerraron los de prueba:', e.message));
  await db.end(); console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message, String(e.stack).split('\n').slice(1, 5).join('\n')); process.exit(1); });
