// 23 dic · Seguridad · S-36 · Lo privado de una cita de Doctores o Profesionales, con el servidor real cargado aparte (pruebas/lib/ts-servidor.cjs) y la base local:
//   1. a los días de Configuración de terminar salen juntos la nota, el motivo o la situación, el nombre del paciente y su edad, «para quién» y el seguro (queda solo si
//      lo aceptaron): con motivo, sin motivo, sin nota; la que no llega a cerrarse, desde su fecha; lo reciente, lo de los niños, la iglesia, la casa y un envío, igual;
//   2. el nombre del paciente se guarda cifrado y de su edad solo menor o adulto (lo exige la base), y la RLS de op_private también lo cubre;
//   3. el panel recibe el seguro, los 4 últimos y «para quién» solo con la cita viva, y nunca en la vista del equipo;
//   4. al borrar la cuenta sale todo eso y lo pendiente lo cuenta;   5. una reseña no lleva montos, seguro ni servicios; las cifras del negocio siguen.
// Con PRIVADO_REF=<commit> corre el código de ese commit (para ver el antes).
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
const O = process.env.PRIVADO_REF ? { ref: process.env.PRIVADO_REF } : {};
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };
const uno = (q) => sql(q).split('\n')[0], S = 'centro-medico-quisqueya', P = 'centro-legal-comunitario', J = (o) => `'${JSON.stringify(o)}'::jsonb`;
let equipo = false;
const VISTA = { soloLectura: () => equipo, marcarSoloLectura: () => { equipo = true; } };
const app = (rel) => cargarApp(rel, { './vista-equipo': VISTA, 'apps/web/lib/vista-equipo.ts': VISTA }, O);
const persona = (n) => uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telLibre()}', now(), '${n}', 'Prueba', 'hzl', true) returning id`), U = persona('Paz');
const SEG = { kind: 'medicaid', insurer: 'medicaid', plan: 'upmcfy', last4: '4471', acepta: true, nombre: { es: 'Medicaid · UPMC', en: 'Medicaid · UPMC' } };
/* Una operación con lo suyo. fin: días desde que terminó; cita: días desde su fecha. */
function op({ biz = S, kind = 'appointment', rubro = 'salud', status = 'done', paso = null, fin = null, cita = 40, reason = 'primera', nota = true, paciente = false, seg = SEG, para = 'hijo' }) {
  const det = { rubro, svc: { es: 'Consulta', en: 'Visit' }, precio: { es: 'Copago · SEGÚN TU PLAN', en: 'Copay · PER YOUR PLAN' }, ...(para ? { para } : {}), ...(seg ? { seguro: seg } : {}) };
  const id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, confirmed_at, done_at, updated_at)
    values ('C-' || nextval('operations_appt_seq'), '${kind}', 'hzl', '${biz}', '${U}', '${status}', ${paso ? `'${paso}'` : 'null'}, now() - interval '${cita} days', 30, ${J(det)}, 0, 0, 0, 'local', gen_random_uuid(), true, now() - interval '${cita + 2} days', now() - interval '${cita + 1} days', ${fin === null ? 'null' : `now() - interval '${fin} days'`}, now() - interval '${fin ?? 0} days') returning id`);
  sql(`insert into op_private (operation_id, reason, note_enc) values (${id}, ${reason ? `'${reason}'` : 'null'}, ${nota ? 'gen_random_bytes(40)' : 'null'})`);
  if (paciente) sql(`update op_private set patient_enc = gen_random_bytes(40), patient_age = 'menor' where operation_id = ${id}`);
  return id;
}
const CON = uno(`select count(*) from information_schema.columns where table_name = 'op_private' and column_name in ('patient_enc', 'patient_age')`) === '2';
const priv = (id) => uno(`select concat_ws('|', (note_enc is not null)::text, coalesce(reason, '-'), ${CON ? `(patient_enc is not null)::text, coalesce(patient_age, '-')` : `'false', '-'`}) from op_private where operation_id = ${id}`);
const det = (id) => JSON.parse(uno(`select details from operations where id = ${id}`)), num = (id) => uno(`select number from operations where id = ${id}`);
const LIMPIA = 'false|-|false|-';

(async () => {
  console.log('1 · A los días de Configuración');
  const F = app('apps/web/lib/citas-flujo.ts');
  const V = {
    'con motivo y nota': op({ fin: 31, paciente: true }), 'sin motivo, con nota': op({ fin: 31, reason: null }), 'con motivo y sin nota': op({ fin: 31, reason: 'chequeo', nota: false }),
    'solo «para quién» y el seguro': op({ fin: 31, reason: null, nota: false }), 'vieja (400 días)': op({ fin: 400, cita: 402, reason: null }),
    'Profesionales, consultada que no cerró (61 días)': op({ biz: P, rubro: 'pro', status: 'confirmed', paso: 'consulted', cita: 61, reason: 'carta', seg: null, para: null }),
    'Profesionales, contratada que no cerró, sin situación': op({ biz: P, rubro: 'pro', status: 'confirmed', paso: 'hired', cita: 90, reason: null, seg: null, para: null }),
  };
  const sinSeg = op({ fin: 31, seg: { kind: 'none', insurer: null, plan: null, last4: null, acepta: true, nombre: { es: 'Sin seguro', en: 'No insurance' } } });
  const Q = {
    'terminada hace 29 días': op({ fin: 29, paciente: true }), 'Profesionales, consultada hace 59 días': op({ biz: P, rubro: 'pro', status: 'confirmed', paso: 'consulted', cita: 59, reason: 'carta' }),
    'confirmada por venir': op({ status: 'confirmed', cita: -5 }), 'lo de un niño': op({ fin: 31, reason: 'nino' }), 'lo de la iglesia': op({ fin: 31, reason: 'fe' }), 'la casa': op({ fin: 31, reason: 'casa' }), ...(/'otro'/.test(uno(`select pg_get_constraintdef(oid) from pg_constraint where conname = 'op_private_reason_check'`)) ? { 'la nota para otra persona en una inscripción': op({ fin: 31, reason: 'otro' }) } : {}),
    'un envío sin entregar': op({ kind: 'trip', rubro: 'trans', status: 'confirmed', cita: 60, reason: 'destinatario', seg: null, para: null }),
  };
  sql(`update operations set details = details || '{"k":"caja"}' where id = ${Q['un envío sin entregar']}`); // S-38 · la caja en camino espera hasta vivo_tope_dias; cualquier otro viaje, desde su fecha
  const envio = op({ kind: 'trip', rubro: 'trans', fin: 31, reason: 'destinatario', seg: null, para: null });
  const antes = Object.fromEntries(Object.entries(Q).map(([k, id]) => [k, priv(id) + JSON.stringify(det(id))]));
  // Un negocio que no existe: corre solo lo general (el barrido de lo privado), sin tocar las citas de otras pruebas.
  await F.vencerCitas({ negocio: 'zz-no-existe' });
  for (const [k, id] of Object.entries(V)) {
    const d = det(id); ok(priv(id) === LIMPIA, `${k}: sale todo junto (${priv(id)})`);
    if (d.rubro === 'salud') ok(!('para' in d) && JSON.stringify(d.seguro) === '{"acepta":true}' && d.svc.es === 'Consulta', `${k}: de los detalles queda solo si lo aceptaron (${JSON.stringify(d.seguro)})`);
  }
  ok(!('seguro' in det(sinSeg)) && !('para' in det(sinSeg)), 'sin seguro: no queda nada del seguro');
  for (const [k, id] of Object.entries(Q)) ok(priv(id) + JSON.stringify(det(id)) === antes[k], `${k}: se queda como estaba`);
  ok(priv(envio) === 'false|destinatario|false|-', 'un envío entregado: el destinatario se borra a su plazo y la fila dice qué era');
  const x0 = uno(`select string_agg(xmin::text, ',' order by operation_id) from op_private where operation_id in (${Object.values(V).join(',')})`);
  await app('apps/web/lib/citas-flujo.ts').vencerCitas({ negocio: 'zz-no-existe' });
  ok(uno(`select string_agg(xmin::text, ',' order by operation_id) from op_private where operation_id in (${Object.values(V).join(',')})`) === x0, 'una segunda pasada no vuelve a tocarlas');

  console.log('2 · El nombre del paciente');
  const viva = op({ status: 'confirmed', cita: -5 });
  if (CON && !O.ref) {
    const A = app('apps/web/lib/acceso-db.ts'), PA = app('apps/web/lib/paciente-cita.ts'), C = app('apps/web/lib/cifrado.ts');
    const guardo = await A.txAcceso({ usuario: U }, (c) => PA.guardarPaciente(c, viva, { nombre: '  Valentina   Reyes ', menor: true }));
    const hex = uno(`select encode(patient_enc, 'hex') from op_private where operation_id = ${viva}`), b = Buffer.from(hex, 'hex');
    ok(guardo === true && !b.includes(Buffer.from('Valentina')) && C.descifrar(b) === 'Valentina Reyes' && uno(`select patient_age from op_private where operation_id = ${viva}`) === 'menor', 'va cifrado, se lee con la llave, y de la edad solo «menor»');
    const cae = (q) => { try { sql(`begin; ${q}; rollback;`); return false; } catch { return true; } };
    ok(cae(`update op_private set patient_age = '9' where operation_id = ${viva}`) && cae(`update op_private set patient_enc = 'Valentina'::bytea where operation_id = ${viva}`), 'la base no admite la edad ni un nombre sin cifrar');
    const rol = (q) => sql(`begin; set local role tolatino_app; ${q}; rollback;`).split('\n').filter((l) => /^\d+$/.test(l)).join();
    ok(uno(`select has_column_privilege('tolatino_app', 'op_private', 'patient_enc', 'select, update') and count(*) = 1 from op_private where operation_id = ${viva}`) === 't' && rol(`select count(*) from op_private where operation_id = ${viva}`) === '0'
      && rol(`with u as (update op_private set patient_age = 'adulto' where operation_id = ${viva} returning 1) select count(*) from u`) === '0', 'con el rol de la app y sin declarar quién pide, ni se lee ni se cambia (RLS)');
  } else ok(false, 'el código de ese commit no tiene dónde guardarlo');

  console.log('3 · El panel');
  const CP = app('apps/web/lib/citas-panel.ts'), ve = async (id) => (await CP.citaPanel(S, num(id)));
  const nada = (x) => !x.sal.last4 && !x.sal.seguro?.es && !x.sal.para && !x.sal.acepta && !x.sal.ninguno && x.para === 'me' && !/UPMC|4471|hijo|SEGÚN|PER YOUR/.test(JSON.stringify(x));
  let x = await ve(viva); ok(x.sal.last4 === '4471' && x.sal.seguro.es === 'Medicaid · UPMC' && x.sal.para === 'hijo' && x.sal.motivo === 'primera', 'viva: el consultorio ve el seguro, los 4 últimos, para quién y el motivo');
  for (const st of ['done', 'cancelled', 'declined', 'expired']) { x = await ve(op({ status: st, fin: 1, cita: 1 })); ok(nada(x), `${st}: ni el seguro ni «para quién»`); }
  ok(x.sal.motivo === 'primera', 'cerrada, el motivo sigue hasta su plazo');
  // S-121 · Dos citas pasadas iguales, una con seguro y otra sin él: el panel recibe exactamente lo mismo.
  const SINS = { kind: 'none', insurer: null, plan: null, last4: null, acepta: false, nombre: { es: 'Sin seguro', en: 'No insurance' } };
  for (const st of ['done', 'cancelled']) {
    const con = op({ status: st, fin: 1, cita: 1 }), sin = op({ status: st, fin: 1, cita: 1, seg: SINS }), sigue = op({ status: st, fin: 1, cita: 1, seg: { ...SEG, acepta: false } });
    sql(`update operations set details = details || '{"precio":{"es":"Sin costo · CON TU SEGURO","en":"No cost"}}' where id = ${con}`);
    sql(`update operations set total_cents = 8500, details = details || '{"precio":{"es":"$85 · SIN SEGURO","en":"$85 · UNINSURED"}}' where id in (${sin}, ${sigue})`);
    sql(`insert into operation_events (operation_id, kind, actor, note) values (${sigue}, 'declined', 'member', '{"es":"No aceptan su seguro: elige el paciente","en":"Insurance not accepted"}'), (${sigue}, 'accepted', 'user', '{"es":"Sigue con el precio sin seguro","en":"Continues uninsured"}'), (${con}, 'accepted', 'member', null), (${sin}, 'accepted', 'member', null)`);
    const lee = async (id) => { const { numero, dia, ymd, m, hace, falta, tl, ...z } = await ve(id); return JSON.stringify({ z, tl: tl.map((e) => e.t) }); }, [a, b, c] = [await lee(con), await lee(sin), await lee(sigue)];
    ok(a === b && b === c && !/seguro["\s:]*[A-Z¡]|costo|\$85|8500|UNINSURED/.test(a), `${st}: con seguro, sin seguro y la que siguió sin él se leen igual${a === b && b === c ? '' : ` → ${a}\n${b}\n${c}`}`);
  }
  equipo = true; x = await ve(viva); equipo = false; ok(x.sal === null && x.para === 'me' && !/UPMC|4471|hijo|SEGÚN|PER YOUR|primera/.test(JSON.stringify(x)), 'la vista del equipo no lo recibe nunca, tampoco con la cita viva');

  console.log('4 · Al borrar la cuenta');
  const cuenta = op({ status: 'cancelled', fin: 2, cita: 2, paciente: CON }), pend = () => sql(`select tabla || ':' || n from (select tabla, n from datos_purga_pendiente('${U}', null) union all select tabla, n from datos_purga_pendiente_hijas('${U}')) z where tabla in ('operations', 'op_private') order by 1`).split('\n').join(' ');
  const aplica = (t, donde) => { const s = uno(`select set_sql from data_map where tabla = '${t}' and columna = '${t === 'operations' ? 'user_id' : 'operation_id'}'`); sql(`update ${t} set ${s} where ${donde}`); };
  ok(/op_private:\d+/.test(pend()) && /operations:\d+/.test(pend()), `antes de la purga, pendiente (${pend()})`);
  aplica('op_private', `operation_id = ${cuenta}`); aplica('operations', `id = ${cuenta}`);
  ok(priv(cuenta) === LIMPIA && !('seguro' in det(cuenta)) && !('para' in det(cuenta)), 'nota, motivo, nombre, seguro entero y «para quién»: vacíos');
  const cuenta1 = (t, set) => { sql(`update ${t} set ${set}`); const r = pend(); return r; };
  aplica('op_private', `operation_id in (select id from operations where user_id = '${U}')`); aplica('operations', `user_id = '${U}'`);
  ok(pend() === '', 'con todo vacío no queda nada pendiente');
  ok(/op_private:1/.test(cuenta1('op_private', `reason = 'primera' where operation_id = ${cuenta}`)), 'un motivo solo cuenta como pendiente');
  sql(`update op_private set reason = null where operation_id = ${cuenta}`);
  ok(/operations:1/.test(cuenta1('operations', `details = details || '{"para": "hijo"}' where id = ${cuenta}`)), '«para quién» solo cuenta como pendiente');
  sql(`update operations set details = (details - 'para') || '{"seguro": {"acepta": true}}' where id = ${cuenta}`); ok(/operations:1/.test(pend()), 'cualquier resto del seguro cuenta como pendiente');
  sql(`update operations set details = details - 'seguro' where id = ${cuenta}`);

  console.log('5 · Las reseñas');
  const R = app('apps/web/lib/resenas.ts');
  const resena = (biz, facts, answers) => { const it = uno(`select id from items where business_id = '${biz}' and removed_at is null limit 1`), u = persona('Rita');
    return { u, it, id: uno(`insert into reviews (business_id, city_id, user_id, src, stars, body, answers, facts, rec, lang) select id, city_id, '${u}', 'cita', 5, 'Me atendieron muy bien y a la hora.', ${J(answers)}, ${J(facts)}, array['${it}'], 'es' from businesses where id = '${biz}' returning id`) }; };
  const rs = [[S, resena(S, { seg: true, segOk: true, pago: { es: '$85', en: '$85' } }, { trato: 1, seguro: 'si' })], [P, resena(P, { tot: 81500, hired: true }, { ley: 1 })]];
  for (const [biz, r] of rs) {
    const todo = [await R.resumenResenas(biz, null), await R.resumenResenas(biz, r.u), await R.listaResenas(biz, null, {}), await R.listaResenas(biz, r.u, {}), await R.miResena(biz, r.u)];
    const T = todo.flatMap((z) => [...(z.cards ?? []), ...(z.destacadas ?? []), z.mine, z.card].filter(Boolean)).filter((c) => c.id === r.id);
    ok(T.length >= 3 && T.every((c) => !['pago', 'tot', 'seg', 'segOk'].some((k) => k in c.facts) && !('seguro' in c.answers) && c.rec.length === 0), `${biz}: la guardada sale sin monto, seguro ni servicios (${T.length} tarjetas)`);
    ok(todo[0].top.some((t) => t.id === r.it && t.n >= 1) && todo[0].n >= 1 && (biz !== S || todo[0].aspSP.v.seg != null), `${biz}: las cifras del negocio siguen`);
    const w = await R.paraEscribir(biz, r.u, null); ok(w.mia.rec.length === 1 && (biz !== S || w.mia.answers.seguro === 'si'), `${biz}: quien la escribió la edita con lo suyo`);
  }
  const H = 'taller-hermanos-pena', rh = resena(H, { ok: 5000, cob: 5000 }, { trato: 1 }), lh = (await R.listaResenas(H, null, {})).cards.find((c) => c.id === rh.id);
  ok(lh.facts.cob === 5000 && lh.rec.length === 1, 'las demás categorías, igual');
  sql(`update reviews set status = 'removed', hidden_at = now(), hidden_reason = 'autor' where id in (${[...rs.map(([, r]) => r.id), rh.id].join(',')})`);
  for (const b of [S, P, H]) sql(`select reviews_stats('${b}')`);
  sql(`update operations set status = 'cancelled', cancelled_at = now() where user_id = '${U}' and status = 'confirmed'`);
  // S-121 · El archivo que baja el negocio: ningún importe de una cita de Doctores; lo demás, igual.
  const D = app('apps/web/lib/datos/exportar.ts'), { db } = require('../lib/alt-fin.cjs');
  const trae = async (b, n) => { const q = D.datosDeNegocio(b).find((z) => z.nombre === n); return (await db.query(q.sql, q.args)).rows; };
  const DIN = ['subtotal_cents', 'tax_cents', 'discount_cents', 'total_cents'], os = await trae(S, 'operaciones'), OT = uno(`select o.business_id from operations o join businesses b on b.id = o.business_id where o.total_cents > 0 and not o.mayoreo and b.category_id not in ('NEG-SALUD', 'NEG-BELL') order by o.id limit 1`), oh = await trae(OT, 'operaciones');
  ok(os.length > 1 && os.every((z) => DIN.every((k) => z[k] === null)) && (await trae(S, 'clientes')).every((z) => z.total_cents === null), `S-121 · el archivo del consultorio, sin importes por cita ni por paciente (${os.length})`);
  ok(oh.some((z) => z.total_cents > 0) && (await trae(OT, 'clientes')).some((z) => z.total_cents > 0), `y el de un negocio que no es de salud los trae (${OT})`);
  console.log(malos ? `✗ ${malos} comprobaciones mal` : 'OK privado-cita'); process.exit(malos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
