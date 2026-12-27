// 23 dic (1235; docs/diseno/plan/carril-confianza.md §6) · La fecha de la licencia es obligatoria: una comprobación por regla de su tabla y de sus ajustes, con las acciones y lecturas REALES del
// servidor (cargarApp) y el rol de la app en la base. Sin navegador ni servidor.
//   1. Verificar pide fecha: en la base, en la cola y en la ficha 360.        2. El plazo de las de antes: 30 días en su ciudad, una vez, solo a quien toca, con su caso.
//   3. Lo que escribe el negocio no cuenta; cambiar el número lo borra todo.  4. «No vence»: ningún tipo se marca (1236); quitarlo da el plazo una sola vez.
//   5. Los avisos, uno por umbral y dueña.   6. Transporte: lo nuevo no se abre sin fecha; lo que salía sigue.   7. Carreras.   8. La semilla trae fechas.
// Uso: node pruebas/e2e/licencia-con-fecha.cjs. Guardián: licenciaConFecha.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const { execFileSync } = require('child_process');
const RUN = require('crypto').randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
const dueno = (s) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: s }).toString().trim();
let bien = 0, mal = 0; const ok = (c, m, d) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ' → ' + JSON.stringify(d)}`); };
process.on('beforeExit', () => { console.error('✗ licencia-con-fecha no terminó'); process.exit(1); });
const falla = async (f, re) => { try { await f(); return false; } catch (e) { return re.test(String(e.message)); } };
const avisos = [], aud = [], P = { equipo: null, yo: null, neg: null, enc: true };
const s0 = () => ({ id: P.equipo, role: 'admin', roleName: 'Admin', nick: 'equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['lic'], puede: (_m, a) => a !== 'encender' || P.enc });
const auditar = async (_c, a) => { aud.push(a); };
const ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'apps/web/lib/avisos.ts': { avisar: async (u, tpl, v, o) => { const k = `${o.unaVez}:${u}`; const n = await q(`insert into notif_once (key) values ($1) on conflict do nothing`, [k]); if (n.rowCount) avisos.push({ u, tpl, v, o }); return true; }, avisarNegocio: async (b, tpl, v) => { avisos.push({ b, tpl, v }); return true; }, avisarTelefono: async () => true },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, usuarioActual: async () => null, yo: async () => ({ id: P.yo }) } };
const ADM = { ...ST, 'apps/web/lib/admin.ts': { staff: async () => s0(), auditar, requerir: async () => s0(), enCiudad: () => true, telefonoBonito: (t) => t } };
const PAN = { ...ST, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: P.neg, city_id: 'hzl', category_id: 'NEG-PRO' }, yo: { id: P.yo }, partes: ['all'], kind: 'owner' }) } };

(async () => {
  const T = telefonosLibres('570555', 2);
  const persona = async (n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Fecha', $2, 'hzl', 'es', true) returning id::text`, [`+1${T[n]}`, `${RUN}${n}`])).id;
  P.yo = await persona(0); const otra = await persona(1);
  P.equipo = (await q1(`select user_id::text u from staff_members where status = 'active' and role = 'admin' and cardinality(cities) = 0 order by user_id limit 1`)).u;
  const negocio = async (n, cat, st = 'active') => { const id = `licf-${RUN}-${n}`;
    await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin) select $1, 'hzl', $3, $2, address, geo, 'active', origin from businesses where city_id = 'hzl' and status = 'active' and address is not null limit 1`, [id, `Licf ${n} ${RUN}`, cat]);
    if (st !== 'active') dueno(`update businesses set status = '${st}' where id = '${id}'`);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do nothing`, [id]); return id; };
  const HOY = (await q1(`select fecha_en_ciudad('hzl', now())::text d`)).d, dia = (n) => new Date(Date.parse(`${HOY}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10), us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8)}/${iso.slice(0, 4)}`;
  const lic = async (biz, kind, st = 'review', num = 'X-1') => (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number) values ($1, 'hzl', $2, '{"es":"L","en":"L"}', $3, 'panel', $4) returning id::text`, [biz, kind, st, num])).id;
  // Una verificada de antes: sin fecha. Con `plazo` = días que le quedan; sin él, como estaba antes de la migración.
  const vieja = (biz, kind, plazo = null, miembro = null, st = 'valid') => dueno(`insert into licenses (business_id, city_id, kind, title, status, source, number, checked_at, verified_at, member_id, sin_fecha_hasta) values ('${biz}', 'hzl', '${kind}', '{"es":"L","en":"L"}', '${st}', 'panel', 'V-1', now() - interval '1 day', now() - interval '1 day', ${miembro ? `'${miembro}'` : 'null'}, ${plazo === null ? 'null' : `fecha_en_ciudad('hzl', now()) + (${plazo})`}) returning id`);
  const L = async (id) => q1(`select status, expires_on::text vence, sin_fecha_hasta::text plazo, fecha_dicha::text dicha, number, licencia_vale(id) vale, licencia_con_fecha(id) con from licenses where id = $1::bigint`, [id]);
  const casos = async (id) => Number((await q1(`select count(*)::int n from queue_items where queue = 'lic' and subject_id = $1 and status = 'open'`, [id])).n);
  const COMUN = cargarApp('apps/web/lib/licencias-comun.ts', {}), visto = async (id) => (await q1(`select ${COMUN.VISTO_LIC_SQL('l')} v from licenses l where l.id = $1::bigint`, [id])).v;
  const AC = cargarApp('apps/web/app/admin/acciones-colas.ts', ADM), AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', ADM), AD = cargarApp('apps/web/app/admin/acciones-permisos.ts', ADM), AP = cargarApp('apps/web/app/panel/acciones.ts', PAN), LI = cargarApp('apps/web/lib/licencias.ts', ST);
  const abre = async (id) => { await q(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'license', id::text, business_id, city_id from licenses where id = $1::bigint on conflict do nothing`, [id]); return (await q1(`update queue_items set assigned_to = $2 where queue = 'lic' and subject_id = $1 and status = 'open' returning id::text`, [id, P.equipo])).id; };

  console.log('1 · Verificar pide hasta cuándo vale');
  ok((await q1(`select current_user u`)).u === 'tolatino_app', 'la prueba entra a la base con el rol de la app');
  const A = P.neg = await negocio('a', 'NEG-PRO'), a = await lic(A, 'cpa');
  await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Uno'), ($1, $3, 'owner', 'active', 'Dos')`, [A, P.yo, otra]);
  ok(await falla(() => q(`update licenses set status = 'valid', checked_at = now() where id = $1::bigint`, [a]), /hasta cuándo vale/), 'un update de la app sin fecha: la base lo rechaza');
  ok(await falla(() => lic(A, 'ata', 'valid'), /hasta cuándo vale/), 'y un insert ya verificada, también');
  let c = await abre(a), r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a) });
  ok(!r.ok && /hasta cuándo vale/.test(r.mensaje) && (await L(a)).status === 'review', 'en la cola, sin fecha: no, y dice qué hacer', r);
  r = await AN.licencia(A, a, 'valid', 'Coincide', await visto(a)); ok(!r.ok && /hasta cuándo vale/.test(r.mensaje) && (await L(a)).status === 'review', 'en la ficha 360, tampoco', r);
  for (const [f, que] of [['02/30/2027', 'un día que no existe'], [us(dia(-1)), 'una que ya pasó'], [us(dia(5000)), 'una demasiado lejos']]) { r = await AN.licencia(A, a, 'valid', 'Coincide', await visto(a), f); ok(!r.ok && (await L(a)).status === 'review', `ficha 360: ${que}, no (${r.mensaje})`); }
  r = await AN.licencia(A, a, 'valid', 'Coincide', await visto(a), us(dia(90))); let x = await L(a);
  ok(r.ok && x.status === 'valid' && x.vence === dia(90) && x.vale && x.con && aud.at(-1).after.vence === dia(90), 'con su fecha, sí, y queda en la auditoría', [r, x]);
  c = await abre(a); r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(a) }); ok(r.ok && (await L(a)).vence === dia(90), 'volver a revisar una que ya la tiene conserva su fecha', r);

  console.log('2 · Las de antes: 30 días en su ciudad');
  const B = await negocio('b', 'NEG-PRO'), Z = await negocio('z', 'NEG-PRO', 'closed'), F = await negocio('f', 'NEG-FOOD');
  const m = (await q1(`insert into business_members (business_id, kind, status, display_name) values ($1, 'staff', 'active', 'Ana') returning id::text`, [B])).id, ido = (await q1(`insert into business_members (business_id, kind, status, display_name) values ($1, 'staff', 'removed', 'Ido') returning id::text`, [B])).id;
  const v = vieja(B, 'cpa'), vm = vieja(B, 'notario', null, m), vi = vieja(B, 'ata', null, ido), vz = vieja(Z, 'cpa'), rv = vieja(B, 'ptin', null, null, 'review'), rt = vieja(B, 'caa', null, null, 'withdrawn'), al = vieja(F, 'pa_plcb_food');
  ok(!(await L(v)).vale, 'sin fecha y sin plazo no vale');
  dueno('select licencias_dar_plazo()'); x = await L(v);
  ok(x.plazo === dia(30) && x.vale && !x.con && await casos(v) === 1, 'la del negocio: plazo de 30 días, vale, y su caso abierto', x);
  const en = async (d, h = 17) => (await q1(`select licencia_vale($1::bigint, $2::timestamptz) v`, [v, `${dia(d)}T${h}:00:00Z`])).v;
  ok(await en(30) && !await en(31) && await en(31, '03') && !await en(31, '06'), 'vale el día 30 entero, para una cita de ese día, y al 31 no; el día cambia en su ciudad');
  ok((await L(vm)).plazo === dia(30) && (await L(al)).plazo === dia(30) && await casos(al) === 1, 'también la de una persona del equipo y la de licor sin ficha');
  ok((await Promise.all([vi, vz, rv, rt].map(L))).every((y) => y.plazo === null), 'no entran: quien salió del equipo, un negocio cerrado, en revisión ni retirada');
  dueno(`update licenses set sin_fecha_hasta = fecha_en_ciudad('hzl', now()) - 1 where id = ${v}`); dueno('select licencias_dar_plazo()');
  ok((await L(v)).plazo === dia(-1) && !(await L(v)).vale && await casos(v) === 1, 'repetirla no reinicia el plazo ni abre otro caso');
  for (const [s, que] of [[`sin_fecha_hasta = current_date + 60`, 'alargarlo'], [`sin_fecha_hasta = null`, 'borrarlo'], [`checked_at = now()`, 'volver a comprobarla sin fecha'], [`verified_at = now()`, 'marcarla verificada otra vez']]) ok(await falla(() => q(`update licenses set ${s} where id = $1::bigint`, [v]), /la base|hasta cuándo/), `la app no puede ${que}`);
  const sp = vieja(await negocio('sp', 'NEG-PRO'), 'cpa'); ok(await falla(() => q('select licencias_dar_plazo()'), /lo pone solo la base/) && (await L(sp)).plazo === null, 'ni dar plazos por su cuenta');
  dueno(`update licenses set sin_fecha_hasta = fecha_en_ciudad('hzl', now()) where id = ${sp}`);
  await q(`update businesses set status = 'active' where id = $1`, [Z]); await q(`update business_members set status = 'active' where id::text = $1`, [ido]);
  ok((await L(vz)).plazo === dia(30) && (await L(vz)).vale && await casos(vz) === 1 && (await L(vi)).plazo === dia(30), 'el negocio que reabre y la persona que vuelve al equipo empiezan ahí su plazo, con su caso');
  await q(`update businesses set status = 'closed' where id = $1`, [Z]); await q(`update business_members set status = 'removed' where id::text = $1`, [ido]);
  ok((await LI.licenciasPanel(B)).find((l) => l.id === v).status === 'sin_fecha' && (await LI.licenciasTodas(B)).find((l) => l.id === v).plazo === dia(-1), 'pasado el plazo, el panel y la ficha 360 dicen «Falta la fecha»');
  const pub = (await LI.licenciasDe(B)).find((l) => l.id === v); ok(pub.status === 'review' && !('dicha' in pub) && !('plazo' in pub), 'la página pública no dice «verificada» ni enseña el plazo', pub);

  console.log('3 · Lo que escribe el negocio');
  P.neg = B; r = await AP.licenciaFecha(B, v, us(dia(200))); x = await L(v);
  ok(r.ok && x.dicha === dia(200) && x.vence === null && !x.vale && x.status === 'valid', 'escribe su fecha: queda como dicha y sigue sin contar', [r, x]);
  ok(!(await AP.licenciaFecha(B, v, us(dia(-3)))).ok && !(await AP.licenciaFecha(B, v, '13/45/2027')).ok && !(await AP.licenciaFecha(B, a, us(dia(9)))).ok, 'ni una pasada, ni un día que no existe, ni en la licencia de otro negocio');
  const antes = await visto(v); await AP.licenciaFecha(B, v, us(dia(210))); c = await abre(v);
  r = await AC.decidirLicencia(c, 'valid', '', { visto: antes, vence: us(dia(200)) }); ok(!r.ok && /cambió/.test(r.mensaje), 'si el negocio cambia su fecha mientras se mira, no se decide', r);
  const CQ = cargarApp('apps/web/lib/admin-colas.ts', { ...ST }), kc = (await CQ.caso(s0(), c)).licencia;
  ok(kc.dicha === dia(210) && kc.plazo === dia(-1) && kc.status === 'sin_fecha' && kc.pideFecha, 'el equipo la ve en el caso, con el plazo y sin «Verificada» a secas', kc);
  const nA = avisos.length; r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(v), vence: us(dia(200)) }); x = await L(v);
  ok(r.ok && x.vale && x.con && x.vence === dia(200) && x.dicha === null && aud.at(-1).after.fecha_que_dijo_el_negocio === dia(210) && avisos.length === nA + 1 && avisos.at(-1).tpl === 'biz_licencia_ok', 'el equipo pone la que comprobó: vale, y el negocio lo sabe', [r, x]);
  ok((await AP.licenciaFecha(B, vm, us(dia(50)))).ok && (await L(vm)).dicha === dia(50), 'la de una persona del equipo se escribe igual');
  ok((await AP.licenciaNumero(B, vm, 'V-2')).ok, 'cambiar el número…'); x = await L(vm); ok(x.status === 'review' && !x.vence && !x.dicha && !x.plazo && !x.vale, '…la manda a revisión y borra la fecha, la dicha y el plazo', x);
  const q2 = vieja(B, 'abogado', -2); r = await AP.licenciaRenovada(B, q2); ok(r.ok && (await L(q2)).status === 'review' && await casos(q2) === 1, '«Ya la renové» con el plazo pasado: vuelve a revisión', r);

  console.log('4 · «No vence»');
  const K = 'agente', E = await negocio('e', 'NEG-PRO'), n1 = await lic(E, K), n2 = vieja(await negocio('e2', 'NEG-PRO'), K, -5);
  dueno(`update license_kinds set no_vence = false where key = '${K}'`);
  P.enc = false; ok(!(await AD.tipoNoVence(K, true, 'Prueba')).ok, 'sin cat:encender, no'); P.enc = true;
  ok(!(await AD.tipoNoVence(K, true, '  ')).ok && !(await AD.tipoNoVence('pa_plcb', true, 'x')).ok && !(await AD.tipoNoVence('comida_preparada', true, 'x')).ok, 'ni sin motivo, ni una de licor, ni la de una autoridad local');
  r = await AD.tipoNoVence(K, true, 'Norma de prueba'); ok(!r.ok && /12 meses/.test(r.mensaje), 'con motivo tampoco: ningún tipo queda sin fecha, y dice qué hacer', r);
  ok(await falla(() => q(`update license_kinds set no_vence = true where key = $1`, [K]), /ningún tipo queda sin fecha/) && (await q1(`select count(*)::int n from license_kinds where no_vence`)).n === 0, 'la base se lo impide a la app, y no hay ninguno marcado');
  // Si alguno lo estuviera (solo a mano, como el dueño de la base), quitarlo sigue haciendo lo suyo.
  dueno(`update license_kinds set no_vence = true where key = '${K}'`);
  c = await abre(n1); r = await AC.decidirLicencia(c, 'valid', '', { visto: await visto(n1) }); x = await L(n1); ok(r.ok && x.vale && x.con && x.vence === null, 'se verifica sin fecha y vale', [r, x]);
  const marca = async (b) => (await q1(`select lic_valid v from business_stats_cache where business_id = $1`, [b])).v.includes(K);
  ok((await L(n2)).vale && await marca(`licf-${RUN}-e2`), 'la que no contaba por su fecha vuelve a contar, también en la tarjeta');
  r = await AD.tipoNoVence(K, false, 'Sí vence'); x = await L(n1); ok(r.ok && aud.at(-1).action === 'catalogo.licencia.vence' && aud.at(-1).reason === 'Sí vence' && x.plazo === dia(30) && x.vale && !x.con && await casos(n1) === 1, 'quitarlo le da 30 días y abre su caso', [r, x]);
  ok((await L(n2)).plazo === dia(-5) && !(await L(n2)).vale && !await marca(`licf-${RUN}-e2`), 'a la que ya gastó su plazo, no');
  dueno(`update licenses set sin_fecha_hasta = sin_fecha_hasta - 3 where id = ${n1}`); dueno(`update license_kinds set no_vence = true where key = '${K}'`); await AD.tipoNoVence(K, false, 'x'); ok((await L(n1)).plazo === dia(27), 'encender y apagar otra vez no lo reinicia');

  console.log('5 · Los avisos');
  const s1 = vieja(A, 'ptin', 30), DE = async () => { const n = avisos.length; await LI.barrerLicenciasFecha(); return avisos.slice(n).filter((y) => y.o?.ref?.[1] === s1); };
  for (const [d, tpl] of [[30, 'biz_licencia_fecha'], [15, null], [7, 'biz_licencia_fecha_7'], [2, null], [-1, 'biz_licencia_fecha_paso'], [-20, null]]) {
    // Que pase el tiempo: el plazo es el mismo; lo que cambia es el día. Se mueve el plazo y se copian con él las marcas ya entregadas.
    const de = (await L(s1)).plazo; dueno(`update licenses set sin_fecha_hasta = '${dia(d)}' where id = ${s1}; insert into notif_once (key) select replace(key, ':${de}:', ':${dia(d)}:') from notif_once where key like 'lic_fecha:${s1}:${de}:%' on conflict do nothing`);
    const y = await DE(), z = await DE(); ok(z.length === 0 && (tpl ? y.length === 2 && y.every((w) => w.tpl === tpl) && new Set(y.map((w) => w.u)).size === 2 : y.length === 0), `a ${d} días: ${tpl ? `${tpl}, una vez a cada dueña` : 'nada nuevo'}`, y.map((w) => w.tpl));
  }
  ok(Number(dueno(`select count(*) from notif_templates where key like 'biz_licencia_fecha%' and body->>'es' like '%{donde}%' and body->>'en' like '%{donde}%' and title->>'en' <> ''`)) === 3, 'los tres textos, en español y en inglés');

  console.log('6 · Transporte');
  const TR = cargarApp('apps/web/lib/transporte.ts', ST), V = await negocio('van', 'NEG-TRANS');
  await q(`insert into trans_settings (business_id, kind_override) values ($1, 'van')`, [V]);
  const ruta = async (n, sal) => (await q1(`insert into items (business_id, module, name, price_cents, sell, status, svc_kind, svc_attrs) values ($1, 'svc', $2, 5000, true, 'live', 'asiento', $3) returning id::text`, [V, JSON.stringify({ es: n, en: n }), JSON.stringify({ sal, pax: 10, st: 'PA' })])).id;
  const salen = async (d) => (await TR.salidasDe(V, dia(d))).map((y) => `${y.item}:${y.m / 60}`).sort(), vt = vieja(V, 'pa_puc', 20), r1 = await ruta('Vieja', [8]);
  ok(!(await salen(1)).length && (await TR.herramientaTrans(V)).esperan === 1, 'con la licencia en su plazo, una ruta nueva no se abre; el panel dice que espera');
  dueno(`insert into trip_runs (business_id, city_id, item_id, run_at, seats_total) values ('${V}', 'hzl', ${r1}, ('${dia(-10)}'::date + interval '8 hours') at time zone 'America/New_York', 10)`);
  ok((await salen(1)).join() === `${r1}:8`, 'la que ya salía sigue');
  await q(`update items set svc_attrs = svc_attrs || '{"sal":[8,15]}' where id = $1::bigint`, [r1]); ok((await salen(2)).join() === `${r1}:8` && (await TR.herramientaTrans(V)).esperan === 1, 'una hora nueva de esa ruta, no');
  await q(`update licenses set expires_on = $2::date, checked_at = now() where id = $1::bigint`, [vt, dia(4)]);
  ok((await salen(2)).length === 2 && (await TR.herramientaTrans(V)).esperan === 0, 'con su fecha, se abre');
  const r3 = await ruta('Lejos', [9]); ok(!(await salen(6)).some((y) => y.startsWith(`${r3}:`)) && (await salen(3)).some((y) => y.startsWith(`${r3}:`)), 'y solo para los días en que la licencia vale');

  console.log('7 · Carreras');
  const cr = vieja(B, 'nmls', 5), w0 = await visto(cr), cc = await abre(cr);
  const [f1, f2] = await Promise.all([AC.decidirLicencia(cc, 'valid', '', { visto: w0, vence: us(dia(100)) }), AP.licenciaNumero(B, cr, 'NUEVO-9')]); x = await L(cr);
  ok(f2.ok && x.number === 'NUEVO-9' && x.status === 'review' && !x.vence && !x.vale, 'decidir y cambiar el número a la vez: nunca queda verificado el número que nadie miró', [f1, x]);
  const [g1, g2] = await Promise.all([1, 2].map(() => AP.licenciaFecha(B, cr, us(dia(70))))); ok(g1.ok && g2.ok && await casos(cr) === 1, 'dos veces la misma fecha: un solo caso');

  console.log('8 · La semilla');
  ok((await q1(`select count(*)::int n from licenses l where l.source = 'semilla' and l.status = 'valid' and l.expires_on is null and not exists (select 1 from alcohol_licenses al where al.license_id = l.id)`)).n === 0, 'toda licencia de ejemplo verificada trae su fecha');

  dueno(`update license_kinds set no_vence = false where key = '${K}'; update queue_items set status = 'decided', decision = 'withdrawn', decided_at = now() where queue = 'lic' and status = 'open' and business_id like 'licf-${RUN}-%'; update licenses set status = 'withdrawn' where business_id like 'licf-${RUN}-%'; select licencias_refrescar(id) from businesses where id like 'licf-${RUN}-%'; update businesses set status = 'closed' where id like 'licf-${RUN}-%'`);
  await db.end(); console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.stack); process.exit(1); });
