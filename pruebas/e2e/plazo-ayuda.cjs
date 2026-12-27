// 23 dic (Hogar H-1b; regla 10 de docs/diseno/plan/plazo-del-negocio.md) · El plazo del negocio en la Ayuda y en «No me atendieron»: se guarda al pedirla, cuenta su horario y nadie lo aplaza después.
//   1. La cuenta: cerrado de sábado a martes, un mes de vacaciones (7 días y no más), sin horario (24 h de reloj) y abierto siempre.   2. Se fija al pedir: cambiar el horario luego no la alarga;
//   ampliar la calcula otra vez.   3. El barrido no pasa ni devuelve nada antes de tiempo aunque pasen las 24 horas, y sí cuando vence; con tres vueltas, una sola vez.
// Uso: node pruebas/e2e/plazo-ayuda.cjs (base y app arriba). Escribe un ✓ por comprobación. Los negocios y las personas son de esta prueba.
const { chromium } = require('playwright'); const { randomUUID } = require('crypto');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, accion, idDe, cita, op, est, salio, barrido, deOp, B, TZ } = X;
const abre = (n, dias, ...r) => sql(`begin; delete from business_hours where business_id = '${n.id}'; ${dias.length ? `insert into business_hours (business_id, module, weekday, open, ranges) values ${dias.map((d) => `('${n.id}', '', ${d}, true, '${JSON.stringify(r)}'::jsonb)`).join(', ')};` : ''} commit;`);
const SAB = `((date '2027-03-06' + time '13:00') at time zone '${TZ}')`; // un sábado a la 1 de la tarde
const cuenta = (n, desde = SAB) => sql(`select to_char(plazo_ayuda('${n.id}', ${desde}) at time zone '${TZ}', 'MM-DD HH24:MI')`);
const ay = (num, que) => sql(`select ${que} from help_requests where operation_id = ${deOp(num)}`);
const horas = (num) => Number(ay(num, `round(extract(epoch from respond_by - coalesce(widened_at, created_at)) / 3600)`));

(async () => {
  const br = await chromium.launch(), CUENTO = 'Llevo rato aquí y nadie me atiende, y el local está cerrado.'; let tope = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'); tope = X.configurar('ayuda_tope_dia', 50);
    const N = X.negocio('NEG-BELL', 'ayuda', Dora), Z = X.negocio('NEG-AUTO', 'ayudaz', Dora);
    const PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones');
    const pide = async (num, reason = 'noatendio', o = {}) => bien(await accion(Ana.p, PEDIR, [num, { reason, wants: 'rev', body: CUENTO, amount: null, fotos: [], ...o }]), `pedir ${reason}`);

    console.log('1 · La cuenta');
    abre(N, [2, 3, 4, 5], ['09:00', '18:00']);
    ok(cuenta(N) === '03-09 13:00', `pedida el sábado, abre el martes: vence el martes con cuatro horas de abierto (${cuenta(N)})`);
    abre(N, [6, 0, 1, 2], ['09:00', '18:00']); ok(cuenta(N) === '03-07 13:00', `abierto el fin de semana: 24 horas de reloj, como siempre (${cuenta(N)})`);
    abre(N, [], []); ok(cuenta(N) === '03-07 13:00', `sin horario puesto: 24 horas de reloj (${cuenta(N)})`);
    abre(N, [1, 2, 3, 4, 5], ['09:00', '18:00']); sql(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) values ('${N.id}', 'vacation', '2027-03-06', '2027-04-05', true, '[]'::jsonb)`);
    ok(cuenta(N) === '03-13 13:00', `un mes de vacaciones: a los siete días se resuelve (${cuenta(N)})`); sql(`delete from special_hours where business_id = '${N.id}'`);

    console.log('2 · Se fija al pedir');
    const dow = Number(sql(`select extract(dow from now() at time zone '${TZ}')`)), en = (...d) => d.map((x) => (dow + x) % 7);
    await Ana.p.goto(B + '/');
    abre(N, en(4), ['09:00', '18:00']); const a = cita(N.id, Ana, '', -60, { dep: 1000 }); await pide(a);
    ok(horas(a) > 72 && horas(a) <= 168, `abre dentro de cuatro días: el plazo llega hasta allí (${horas(a)} h)`);
    const antes = ay(a, 'respond_by'); abre(N, en(6), ['09:00', '18:00']); await barrido('ayudas', 'citasNoAtendidas');
    ok(ay(a, 'respond_by') === antes, 'el negocio cambia su horario después: el plazo no se mueve');
    abre(Z, en(0, 1, 2, 3, 4, 5, 6), ['00:00', '23:59']); const w = cita(Z.id, Ana, 'auto', -60, { total: 5000, dep: 1000, paso: 'work' }); await pide(w, 'medias', { amount: '5' });
    ok(horas(w) === 24, `con el local abierto: 24 horas (${horas(w)} h)`);
    abre(Z, en(3), ['09:00', '18:00']); sql(`update help_requests set widened_at = now() where operation_id = ${deOp(w)}`); ok(horas(w) > 48, `ampliada con el local cerrado: se calcula otra vez, desde ahora (${horas(w)} h)`);

    console.log('3 · El barrido');
    sql(`update help_requests set created_at = now() - interval '30 hours' where operation_id = ${deOp(a)}; update help_requests set created_at = now() - interval '30 hours', widened_at = null, respond_by = now() + interval '20 hours' where operation_id = ${deOp(w)}`);
    // Al quitar widened_at la base calcula de nuevo: se vuelve a poner el plazo que se quiere probar.
    sql(`update help_requests set respond_by = now() + interval '20 hours' where operation_id = ${deOp(w)}`);
    await barrido('ayudas', 'citasNoAtendidas');
    ok(ay(a, 'status') === 'open' && est(a) === 'confirmed||' && salio(a) === '0|0' && ay(w, 'status') === 'open', 'pasadas 24 horas de reloj y dentro de su plazo: ni se cancela, ni se devuelve, ni pasa al equipo');
    sql(`update help_requests set respond_by = now() - interval '1 minute' where operation_id in (${deOp(a)}, ${deOp(w)})`);
    for (let i = 0; i < 3; i++) await barrido('ayudas', 'citasNoAtendidas');
    ok(/^cancelled\|.*\|no_atendio$/.test(est(a)) && salio(a) === '1|1000' && ay(a, 'status') === 'resolved', `vencida: cancelada y vuelven los $10, una vez (${est(a)} · ${salio(a)})`);
    ok(ay(w, `status || '|' || escalated_by`) === 'escalated|system' && salio(w) === '0|0', 'la otra pasa a To\'Latino, sin devolver nada sola');
    // Una de la app anterior, sin plazo escrito: las 24 horas de antes.
    const v = cita(Z.id, Ana, 'auto', -60, { total: 5000, dep: 1000, paso: 'work' }); await pide(v, 'medias', { amount: '5' }); sql(`update help_requests set respond_by = null, created_at = now() - interval '23 hours' where operation_id = ${deOp(v)}`);
    await barrido('ayudas'); ok(ay(v, 'status') === 'open', 'sin plazo guardado: a las 23 horas sigue abierta'); sql(`update help_requests set created_at = now() - interval '25 hours' where operation_id = ${deOp(v)}`); await barrido('ayudas'); ok(ay(v, 'status') === 'escalated', 'y a las 25 pasa, como antes');
    console.log('OK');
  } finally { tope?.(); X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
