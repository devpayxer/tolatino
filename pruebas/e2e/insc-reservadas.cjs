// 23 dic · Seguridad · S-36 · Inscripciones de Niños, Iglesias, Cursos y Deporte, con el servidor real cargado aparte (pruebas/lib/ts-servidor.cjs) y la base local:
//   1. Niños: guardería solo con la licencia vigente; niñera, nunca. Lo mira el servidor al inscribir, en la lista de espera y al ofrecer un cupo; la ficha dice por qué; lo inscrito sigue;
//   2. Iglesias: toda solicitud lleva la nota cifrada, y sus avisos (a la persona y al negocio) no dicen el lugar, el servicio ni quién;  3. «Para otra persona» en Cursos: nota cifrada;
//   4. lo que se guardó antes se cifra solo, y repetirlo no cambia nada;  5. el borrado cuenta desde el final, y nadie que pueda seguir inscrito pierde sus datos;
//   6. el tutor: versión y fecha, sin dirección de internet;  7. el Super Admin y los archivos exportados no dicen qué se pidió cuando es delicado.
// Con INSC_REF=<commit> corre el código de ese commit (para ver el antes).
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
const REF = process.env.INSC_REF, O = REF ? { ref: REF } : {}, { randomUUID } = require('crypto');
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };
const uno = (q) => sql(q).split('\n')[0], SELLO = Date.now().toString(36).slice(-6), J = (o) => `'${JSON.stringify(o)}'::jsonb`;
let equipoMira = false;
const VISTA = { soloLectura: () => equipoMira, marcarSoloLectura: () => {} }, app = (rel) => cargarApp(rel, { './vista-equipo': VISTA, 'apps/web/lib/vista-equipo.ts': VISTA }, O);
const persona = (n) => uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telLibre()}', now(), '${n}', 'Prueba', 'hzl', true) returning id`);
const U = persona('Zoraida'), D = persona('Dueña'), hechos = [];
/* Un negocio propio de esta prueba, copia de uno de la semilla (con su dueña), para no tocar los de otras pruebas. */
function copia(base) {
  const id = `zzres-${SELLO}-${hechos.length}`; hechos.push(id);
  sql(`insert into businesses select (jsonb_populate_record(b, jsonb_build_object('id', '${id}', 'name', 'Lugar ${SELLO}'))).* from businesses b where b.id = '${base}'`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${id}', '${D}', 'owner', 'Dueña', 'active')`);
  return id;
}
const hoy = (n) => uno(`select hoy_en_ciudad('hzl') + ${n}`);
function servicio(biz, nombre, k, attrs = {}) {
  return uno(`insert into items (business_id, module, name, price_cents, is_free, svc_kind, svc_attrs, status, sell) values ('${biz}', 'svc', ${J({ es: nombre, en: nombre })}, 0, true, '${k}', ${J(attrs)}, 'live', true) returning id`);
}
const grupo = (biz, item, ini, fin = null) => uno(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total) values ('${biz}', 'hzl', ${item}, ${J({ es: 'Grupo zzsecreto', en: 'Group zzsecreto' })}, '${ini}', ${fin ? `'${fin}'` : 'null'}, 40) returning id`);
const NINO = { nombre: 'Mateo', edad: 4, nota: 'zznota del niño' };
const pide = (I, biz, svc, x = {}, quien = U) => I.inscribirme(quien, biz, { svc, para: 'yo', clave: randomUUID(), vistoGratis: true, visto: { total: 0, deposito: 0 }, ...x }, 'pruebas', '203.0.113.9');
const op = (num) => JSON.parse(uno(`select to_jsonb(o) from operations o where number = '${num}'`)), idDe = (num) => op(num).id;
const priv = (num) => uno(`select p.reason || '|' || (p.note_enc is not null)::text from op_private p join operations o on o.id = p.operation_id where o.number = '${num}'`);
const ultimo = (num) => JSON.parse(uno(`select coalesce((select jsonb_build_object('tpl', tpl, 't', title || ' ' || body) from notifications where ref_id = '${num}' order by id desc limit 1), '{}'::jsonb)`));
const barrer = async () => { await app('apps/web/lib/ninos-privado.ts').purgarNinos(); };

(async () => {
  const I = app('apps/web/lib/inscripciones.ts'), N = app('apps/web/lib/ninos.ts'), P = app('apps/web/lib/inscripciones-publico.ts');
  console.log('1 · Quién recibe solicitudes de Niños');
  const G = copia('guarderia-mis-angelitos'), g1 = servicio(G, 'Tiempo completo', 'semana');
  const banda = uno(`insert into care_openings (business_id, city_id, band_min, band_max, label, openings, sort) values ('${G}', 'hzl', 4, 5, ${J({ es: '4 y 5 años', en: 'Ages 4 and 5' })}, 9, 0) returning id`);
  const hijo = { para: 'hijo', tutor: true, nino: NINO, banda };
  sql(`insert into licenses (business_id, kind, title, status, expires_on, checked_at, city_id) values ('${G}', 'pa_dhs_childcare', '{}'::jsonb, 'valid', '${hoy(0)}', now(), 'hzl')`);
  const a = await pide(I, G, g1, hijo); ok(a.ok, `con la licencia vigente (vence hoy) recibe (${a.ok ? a.numero : a.msg.es})`);
  await I.anotarmeEspera(U, G, g1, null, banda);
  sql(`update licenses set next_review = null, expires_on = null, sin_fecha_hasta = '${hoy(0)}' where business_id = '${G}'`); ok((await P.inscPublica(G)).booking === true, 'verificada y sin ninguna fecha: recibe hasta su plazo');
  const casos = [["sin_fecha_hasta = '" + hoy(-1) + "'", 'sin ninguna fecha y pasado su plazo'], ["sin_fecha_hasta = '" + hoy(10) + "', next_review = '" + hoy(-1) + "'", 'sin vencimiento escrito y la fecha de revisión ya pasó'], ["expires_on = '" + hoy(-1) + "', checked_at = now()", 'la fecha ya pasó'], ["expires_on = null, next_review = '" + hoy(90) + "', status = 'expired'", 'vencida'], ["status = 'review'", 'en trámite'], ["status = 'withdrawn'", 'sin licencia']];
  for (const [set, que] of casos) {
    sql(`update licenses set ${set} where business_id = '${G}'`);
    const r = await pide(I, G, g1, hijo, D), e = await I.anotarmeEspera(D, G, g1, null, banda), f = await P.inscPublica(G), h = await N.herramientaNinos(G);
    ok(!r.ok && /licencia/.test(r.msg.es), `${que}: no se inscribe y dice por qué`); ok(!e.ok && /licencia/.test(e.msg.es), `${que}: tampoco en la lista de espera`);
    ok(f.booking === false && !!f.porque && h.recibe === false, `${que}: la ficha no ofrece el botón y trae el porqué`);
  }
  const w = uno(`select id from waitlist_entries where business_id = '${G}' and status = 'waiting' limit 1`), of = w ? await I.ofrecerCupo(G, w, D) : { ok: true };
  ok(!of.ok && /licencia/.test(of.msg.es), 'sin licencia no se ofrece un cupo de la lista');
  ok(a.ok && op(a.numero).status === 'pending' && priv(a.numero) === 'nino|true', 'lo que ya estaba pedido sigue');
  if (a.ok) {
    const nr = (r) => !r.ok && /licencia/.test(r.msg.es), licencia = (st) => sql(`update licenses set status = '${st}', expires_on = ${st === 'valid' ? `'${hoy(30)}'` : 'null'}, checked_at = now() where business_id = '${G}'`);
    licencia('expired');
    ok(nr(await I.responderInsc(G, a.numero, 'confirmar', D)) && op(a.numero).status === 'pending', 'pendiente y la licencia venció: confirmar no pasa, con el porqué, y sigue pendiente');
    sql(`update operations set status = 'change_proposed', respond_by = now() + interval '1 day' where number = '${a.numero}'`);
    sql(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values (${idDe(a.numero)}, 'date', ${J({ group_id: null, label: { es: 'Otro', en: 'Other' }, starts_on: hoy(9), start_min: 480, dows: [] })}, '${D}', 'business', now() + interval '1 day')`);
    ok(nr(await I.inscCliente(U, a.numero, 'aceptar')) && op(a.numero).status === 'change_proposed', 'aceptar lo propuesto tampoco pasa');
    licencia('valid'); ok((await I.inscCliente(U, a.numero, 'aceptar')).ok && op(a.numero).status === 'confirmed', 'con la licencia renovada, sí');
    licencia('expired'); await I.vencerInsc({ negocio: G, numero: a.numero }); ok(op(a.numero).status === 'confirmed' && (await I.inscDetalle(G, a.numero, D)).ninoPanel, 'la confirmada sigue igual aunque la licencia venza');
    licencia('valid'); const s2 = await pide(I, G, g1, { ...hijo, nino: { ...NINO, nombre: 'Lía' } }); licencia('expired');
    ok(s2.ok && (await I.responderInsc(G, s2.numero, 'nohay', D)).ok, '«No hay cupo» se puede siempre');
  }
  const NA = copia('ninera-lucia'), n1 = servicio(NA, 'Por mes', 'mes'), rn = await pide(I, NA, n1, { ...hijo, banda: null });
  ok(!rn.ok && /niñera/.test(rn.msg.es), 'niñera: nunca'); ok((await P.inscPublica(NA)).booking === false, 'niñera: la ficha no ofrece el botón');

  console.log('2 · Iglesias');
  const F = copia('parroquia-santa-maria'), b1 = servicio(F, 'Bautizo zzsecreto', 'clase', { fe: 'don' }), c1 = servicio(F, 'Catecismo zzsecreto', 'curso', { fe: 'don' }), m1 = servicio(F, 'Misa del domingo', 'clase');
  const cg = grupo(F, c1, hoy(20), hoy(90)), limpio = (z) => z.tpl && !new RegExp(`zzsecreto|Lugar ${SELLO}|Zoraida|zzmotivo`).test(z.t);
  ok(!(await pide(I, F, m1, { fecha: hoy(10), franja: 'manana' })).ok, 'la misa sigue sin pedirse en la app');
  const bk = await I.bookingInsc(F, b1, U), fr = 'manana';
  const FR = app('apps/web/lib/visitas-inm-comun.ts').FRANJAS.map((z) => z[0]), fj = FR.includes(fr) ? fr : FR[0];
  const b = await pide(I, F, b1, { fecha: bk.fechas[5], franja: fj, nota: 'zznota privada' });
  ok(b.ok, `pide fecha (${b.ok ? b.numero : b.msg.es})`);
  if (b.ok) {
    ok(op(b.numero).customer_note === null && op(b.numero).details.neutro === true && priv(b.numero) === 'fe|true', 'la nota va cifrada y la solicitud es reservada');
    const dt = await I.inscDetalle(F, b.numero, D); ok(dt.nota === 'zznota privada' && dt.notaPrivada, 'la oficina la lee en el detalle');
    await I.avisarInscNueva(b.numero); let z = ultimo(b.numero); ok(limpio(z) && z.t.includes(b.numero), `aviso al negocio neutro (${z.tpl}: ${z.t})`);
    await I.responderInsc(F, b.numero, 'confirmar', D); z = ultimo(b.numero); ok(limpio(z) && z.tpl === 'insc_fen_ok', `confirmada, neutro (${z.tpl})`);
    await I.cancelarInscNegocio(F, b.numero, 'zzmotivo largo', D); z = ultimo(b.numero); ok(limpio(z), `cancelada por el lugar, neutro (${z.tpl}: ${z.t})`);
  }
  const c = await pide(I, F, c1, { grupo: cg, para: 'hijo', tutor: true, nino: NINO }), cg2 = grupo(F, c1, hoy(25), hoy(95));
  ok(c.ok, 'catecismo para su hijo');
  if (c.ok) {
    await I.avisarInscNueva(c.numero); let z = ultimo(c.numero); ok(limpio(z), `catecismo: aviso al negocio neutro (${z.tpl}: ${z.t})`);
    await I.responderInsc(F, c.numero, 'otro', D, cg2); z = ultimo(c.numero); ok(limpio(z), `otro grupo, sin su nombre (${z.tpl}: ${z.t})`);
    await I.inscCliente(U, c.numero, 'aceptar'); z = ultimo(c.numero); ok(limpio(z), `aceptado (${z.tpl}: ${z.t})`);
    await I.inscCliente(U, c.numero, 'cancelar', { cents: 0, baja: false }); ok(sql(`select count(*) from notifications where ref_id = '${c.numero}' and (title || body) ~ 'zzsecreto|Lugar ${SELLO}|Zoraida'`) === '0', 'y al cancelar: ninguno dice de más');
  }
  await I.anotarmeEspera(U, F, c1, cg, null);
  const wf = uno(`select id from waitlist_entries where business_id = '${F}' limit 1`); if (wf) await I.ofrecerCupo(F, wf, D);
  const zo = wf ? ultimo(wf) : {}; ok(limpio(zo), `cupo ofrecido, neutro (${zo.tpl})`);
  ok(sql(`select count(*) from notif_templates where starts_with(key, 'insc_fe_') and (title::text || body::text) ~ '\\{(negocio|motivo|servicio)\\}'`) === '0', 'los insc_fe_* que queden por salir ya no dicen el lugar ni el motivo');

  console.log('3 · «Para otra persona» en Cursos');
  const E = copia('academia-negocios-latina'), e1 = servicio(E, 'Curso', 'mes'), eg = grupo(E, e1, hoy(9));
  const o = await pide(I, E, e1, { grupo: eg, para: 'otro', nota: 'zznota de otro' }), y = await pide(I, E, e1, { grupo: eg, nota: 'nota mía' });
  ok(o.ok && op(o.numero).customer_note === null && priv(o.numero) === 'otro|true', `la nota va cifrada (${o.ok ? priv(o.numero) : o.msg.es})`);
  ok(y.ok && op(y.numero).customer_note === 'nota mía', 'la de una inscripción propia, como siempre');
  if (o.ok) { const dt = await I.inscDetalle(E, o.numero, D); ok(dt.nota === 'zznota de otro' && dt.notaPrivada && uno(`select count(*) from audit_entries where target_id = '${o.numero}' and action = 'insc.ver_nota'`) === '1', 'el lugar la lee en el detalle y queda registrado'); }

  if (o.ok && y.ok) {
    const lee = async (n) => (await I.inscDetalle(E, n, D)).nota; ok(await lee(y.numero) === 'nota mía', 'el lugar lee la nota de quien se inscribió');
    equipoMira = true; const v = [await lee(y.numero), await lee(o.numero)]; equipoMira = false; ok(v.every((n) => n === null), 'en la vista del equipo no se abre ninguna nota');
  }
  console.log('4 · Lo que se guardó antes');
  const vieja = (biz, det, st = 'confirmed', dias = 0) => uno(`insert into operations (number, kind, city_id, business_id, user_id, status, customer_note, details, pay_mode, client_key, is_test, updated_at, cancelled_at)
    values ('I-' || nextval('insc_seq'), 'enrollment', 'hzl', '${biz}', '${U}', '${st}', 'zzvieja', ${J({ k: 'mes', svc: { es: 'zzsvc', en: 'zzsvc' }, group: { es: 'zzgrupo', en: 'zzgrupo' }, ...det })}, 'none', gen_random_uuid(), true, now() - interval '${dias} days', ${st === 'cancelled' ? `now() - interval '${dias} days'` : 'null'}) returning number`);
  const v1 = vieja(F, { rubro: 'fe', for: 'yo', neutro: false }), v2 = vieja(E, { rubro: 'edu', for: 'otro' }), v3 = vieja(F, { rubro: 'fe', for: 'yo' }, 'cancelled', 60), v4 = vieja(E, { rubro: 'edu', for: 'yo' });
  const upd = op(v1).updated_at; await barrer();
  ok(op(v1).customer_note === null && op(v1).details.neutro === true && priv(v1) === 'fe|true' && op(v1).updated_at === upd, 'Iglesias: cifrada, reservada y con su fecha de siempre');
  ok(op(v2).customer_note === null && priv(v2) === 'otro|true', 'otra persona: cifrada'); ok(op(v3).customer_note === null && !priv(v3), 'la que ya cumplió su plazo se vacía sin copiarla'); ok(op(v4).customer_note === 'zzvieja', 'la propia, igual');
  if (priv(v1)) ok((await I.inscDetalle(F, v1, D)).nota === 'zzvieja', 'y se sigue leyendo');
  const foto = () => sql(`select p.operation_id, p.xmin, o.xmin from op_private p join operations o on o.id = p.operation_id where o.number in ('${v1}', '${v2}') order by 1`), x0 = foto(); await barrer(); ok(foto() === x0, 'dos veces: nada cambia');

  console.log('5 · El borrado');
  const gx = grupo(E, e1, hoy(-90), hoy(-60)), gc = grupo(E, e1, hoy(-90)); sql(`update class_groups set status = 'cancelled', updated_at = now() - interval '40 days' where id = ${gc}`); sql(`update class_groups set status = 'finished', updated_at = now() - interval '50 days' where id = ${gx}`);
  const X = copia('academia-negocios-latina'), X2 = copia('academia-negocios-latina'), X3 = copia('academia-negocios-latina'); sql(`update businesses set status = 'suspended', status_at = now() - interval '90 days' where id = '${X3}'`); sql(`update businesses set status = 'closed', status_at = now() - interval '40 days' where id = '${X}'`); sql(`update businesses set status = 'closed', status_at = now() - interval '5 days' where id = '${X2}'`);
  const nin = (biz, det, st = 'confirmed', dias = 400) => { const num = vieja(biz, { rubro: 'edu', for: 'hijo', ...det }, st, dias); sql(`update operations set customer_note = null, sent_at = now() - interval '400 days' where number = '${num}'`); sql(`insert into op_private (operation_id, reason, note_enc) values (${idDe(num)}, 'nino', gen_random_bytes(40))`); return num; };
  const fuera = { 'mensualidad cancelada hace 31 días': nin(E, {}, 'cancelled', 31), 'su grupo se canceló hace 40 días': nin(E, { group_id: gc }), 'su negocio cerró hace 40 días': nin(X, {}) };
  const queda = { 'mensualidad cancelada hace 29 días': nin(E, {}, 'cancelled', 29), 'pasó la fecha de su grupo': nin(E, { group_id: gx, ends_on: hoy(-60) }), 'semana sin fecha ni movimiento': nin(E, { k: 'semana' }), 'su negocio cerró hace 5 días': nin(X2, {}), 'su negocio está suspendido hace 90 días': nin(X3, {}) };
  const igl = (det, dia, conf, motivo) => { const n = nin(F, { rubro: 'fe', for: 'yo', neutro: true, ...det }); sql(`update operations set scheduled_at = ${dia === null ? 'null' : `now() - interval '${dia} days'`}, confirmed_at = now() - interval '${conf} days' where number = '${n}'`); sql(`update op_private set reason = '${motivo}' where operation_id = ${idDe(n)}`); return n; };
  Object.assign(fuera, { 'Iglesias, la fecha fue hace 31 días': igl({ k: 'clase', fecha: true }, 31, 60, 'fe'), 'Iglesias, el niño de una fecha de hace 31 días': igl({ k: 'clase', fecha: true, for: 'hijo' }, 31, 60, 'nino'), 'Iglesias, nota por mes confirmada hace 31 días': igl({ k: 'mes' }, null, 31, 'fe') });
  Object.assign(queda, { 'Iglesias, la fecha fue hace 29 días': igl({ k: 'clase', fecha: true }, 29, 60, 'fe'), 'Iglesias, la fecha todavía no llega': igl({ k: 'clase', fecha: true }, -5, 60, 'fe'), 'Iglesias, nota por mes confirmada hace 29 días': igl({ k: 'mes' }, null, 29, 'fe'),
    'Iglesias, el niño que va cada mes': igl({ k: 'mes', for: 'hijo' }, 300, 300, 'nino'), 'Iglesias, un curso que sigue': igl({ k: 'curso' }, 100, 100, 'nino') });
  // Si cifrar lo de antes falla, se borra igual y el fallo sale.
  const AC = app('apps/web/lib/acceso-db.ts'), ROTO = { ...AC, txAcceso: async () => { throw new Error('zz no cifra'); } }, NR = cargarApp('apps/web/lib/ninos-privado.ts', { './vista-equipo': VISTA, './acceso-db': ROTO }, O);
  const dijo = await NR.purgarNinos().then(() => '', (e) => e.message); ok(dijo === 'zz no cifra' && Object.values(fuera).every((n) => priv(n).endsWith('|false')), 'si cifrar lo de antes falla, lo cumplido se borra igual y el fallo sale');
  await barrer();
  for (const [k, n] of Object.entries(fuera)) ok(priv(n).endsWith('|false'), `${k}: se borra`);
  for (const [k, n] of Object.entries(queda)) ok(priv(n).endsWith('|true'), `${k}: se queda`);

  console.log('6 · El tutor');
  const H = copia('karate-kids-hzl'), h1 = servicio(H, 'Karate', 'mes'), hg = grupo(H, h1, hoy(9)), t = await pide(I, H, h1, { grupo: hg, para: 'hijo', tutor: true, tutorV: '1', nino: NINO });
  const dt = t.ok ? op(t.numero).details : {}; ok(dt.guardian_ok === true && dt.guardian_v === '1' && Math.abs(Date.now() - Date.parse(dt.guardian_at)) < 60_000, `queda la versión y la fecha (${t.ok ? `${dt.guardian_v} · ${dt.guardian_at}` : t.msg.es})`);
  ok(t.ok && !JSON.stringify(op(t.numero)).includes('203.0.113.9'), 'sin dirección de internet');
  ok(!(await pide(I, H, h1, { grupo: hg, para: 'hijo', tutor: true, tutorV: '0', nino: { ...NINO, nombre: 'Lía' } })).ok, 'con otra versión del texto, no pasa');

  console.log('7 · El Super Admin y los archivos');
  const S = copia('centro-legal-comunitario'), A = app('apps/web/lib/admin-tx.ts'), Y = app('apps/web/lib/datos/exportar.ts'), DB = app('apps/web/lib/db.ts');
  const cita = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, customer_note, details, pay_mode, client_key, is_test) values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${S}', '${U}', 'done', 'zznota del caso', ${J({ rubro: 'pro', svc: { es: 'zzsvc', en: 'zzsvc' } })}, 'none', gen_random_uuid(), true) returning number`);
  const FX = (q) => ({ tab: 'all', st: [], q, pag: 1, sub: null }), eq = { id: D, cities: [], colas: [], puede: () => true };
  for (const [num, que, del] of [[v1, 'Iglesias', true], [cita, 'Profesionales', true], [v4, 'un curso', false]]) {
    const f = (await A.listaTx(eq, FX(num))).filas[0], hay = /zzsvc|zzgrupo/.test(JSON.stringify(f)), csv = JSON.stringify(await A.filasExportTx(eq, FX(num)));
    ok(hay === !del && csv.includes(num) === !del && !/zz(svc|grupo|nota|vieja)/.test(csv), `Transacciones, ${que}: ${del ? 'no dice' : 'dice'} qué pidió; el CSV, nunca`);
  }
  const lee = async (Q) => { const cx = await DB.db().connect(); try { return JSON.stringify(await Y.vistaPrevia(Q.filter((q) => /^operaciones$|^pedidos_citas/.test(q.nombre)), cx, 500)); } finally { cx.release(); } };
  const nS = await lee(Y.datosDeNegocio(S)), nE = await lee(Y.datosDeNegocio(E)); ok(nS.includes(cita) && !nS.includes('zznota del caso'), 'archivo de un negocio delicado: sin la nota'); ok(nE.includes('zzvieja') && !nE.includes('zznota de otro'), 'el de un curso: con la nota de quien se inscribió, sin la de otra persona');
  const mio = await lee(await Y.datosDeCuenta(U)), suyo = await lee(Y.paraElEquipo(await Y.datosDeCuenta(U))); ok(mio.includes('zznota del caso') && mio.includes('zzsvc'), 'el archivo que pide la persona lo trae todo: es suyo');
  // Lo que habló con un negocio delicado, los hechos de su reseña y su seguro: en el del equipo, vacíos; en el suyo, enteros. Lo de una tienda sale en los dos.
  const TI = uno(`select id from businesses where category_id = 'NEG-TIENDA' and status = 'active' order by id limit 1`) || uno(`select id from businesses where category_id = 'NEG-REST' and status = 'active' order by id limit 1`);
  for (const [n, m] of [[S, 'zzhablo del caso'], [TI, 'zzhablo de zapatos']]) sql(`with h as (insert into chat_threads (kind, user_id, business_id, city_id, last_text) values ('user_business', '${U}', '${n}', 'hzl', '${m}') returning id) insert into chat_messages (thread_id, sender, sender_user_id, body) select id, 'user', '${U}', '${m}' from h`);
  sql(`insert into user_insurances (user_id, kind, insurer, plan) values ('${U}', 'priv', (select key from insurers order by key limit 1), 'zzplan')`);
  const leeT = async (Q) => { const cx = await DB.db().connect(); try { return JSON.stringify(await Y.vistaPrevia(Q.filter((q) => ['chat_threads', 'chat_messages', 'reviews', 'user_insurances'].includes(q.tabla)), cx, 500)); } finally { cx.release(); } };
  const mT = await leeT(await Y.datosDeCuenta(U)), eT = await leeT(Y.paraElEquipo(await Y.datosDeCuenta(U)));
  ok(['zzhablo del caso', 'zzhablo de zapatos', 'zzplan'].every((x) => mT.includes(x)), 'el suyo: sus mensajes y su seguro, enteros');
  ok(eT.includes('zzhablo de zapatos') && !/zzhablo del caso|zzplan/.test(eT), 'el del equipo: sin lo que habló con el centro legal ni su seguro; lo de la tienda, sí');
  ok(suyo.includes(cita) && !suyo.includes('zznota del caso') && suyo.includes('zzvieja'), 'el que arma el equipo no dice qué pidió en lo delicado');
})().catch((e) => { malos++; console.error('  ✗ se cayó:', e); }).finally(() => {
  if (hechos.length) sql(`update businesses set status = 'closed', filter_values = array_remove(filter_values, 'lic') where id like 'zzres-${SELLO}-%'`);
  console.log(malos ? `insc-reservadas: ${malos} mal` : 'insc-reservadas: todo bien'); process.exit(malos ? 1 : 0);
});
