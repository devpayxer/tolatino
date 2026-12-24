// 24 dic (zona) · Un negocio que va a domicilio y todavía no puso su punto en el mapa. Por el servidor de verdad y hasta la base.
//   A · Auto: no se ofrece ni se reserva a domicilio, y se dice la verdad (falta el punto del negocio, no que la casa quede fuera). Al ponerlo, vuelve solo.
//   B · «Lo que sigue» pide el punto a quien tiene un servicio a domicilio, de cualquier especialidad; a quien no, no.
//   C · Hogar: también se le pide el punto.
// Precondiciones: la base sembrada y DATABASE_URL; no necesita la app servida. Uso: node pruebas/e2e/domicilio-sin-punto.cjs
const citas = require('../lib/citas-de-verdad.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 420)}`); } };
const parte = (t) => console.log(`\n${t}`);
(async () => {
  const T = await citas({ prefijo: 'sinp' });
  try {
    const VI = T.L('visitas'), OP = T.L('oficios-publico'), LU = T.L('lugar-auto'), AA = T.L('onb/alta-auto'), AC = T.L('onb/alta-catalogo');
    const taller = await T.negocio('NEG-AUTO', { auto: true, dep: 0 }, 2), hogar = await T.negocio('NEG-HOGAR', { auto: true, dep: 0 }, 2), veh = await T.vehiculo(T.ana);
    await T.casa(T.ana); const dir = await T.v1(`select id::text, street, zip from user_addresses where user_id = $1`, [T.ana]);
    const dom = await T.servicio(taller, 'Batería a domicilio', 9000, { dur: 60, a: { w: 'dom' } }), local = await T.servicio(taller, 'Frenos en el taller', 20000, { dur: 60, a: { w: 'espera' } });
    const punto = (b, si) => T.q(`update businesses set geo = case when $2 then st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography end where id = $1`, [b, si]);
    let k = 0; const turno = () => { k++; return { i: 1 + Math.floor(k / 5), m: 480 + 120 * (k % 5) }; };
    const filtros = async (b) => { const c = await T.DB.db().connect(); try { await T.L('oficios').recalcularFiltros(c, b); } finally { c.release(); } return (await T.v1(`select 'domicilio' = any (filter_values) as d from businesses where id = $1`, [b])).d; };
    const pedir = (svc, cents, w, lugar) => VI.enviarVisita(T.ana, taller, { svc, opts: {}, adds: [], z: null, w, ...turno(), clave: T.uuid(), sms: false, veh, lugar, visto: { total: cents, dep: 0 } }, 'pruebas').catch((e) => ({ ok: false, msg: { es: `tiró: ${e.message}`, en: '' } }));
    const zona = () => LU.zonaLugar(T.DB.db(), T.ana, { dir: dir.id }, taller), sigue = (b, f) => f(b).then((L) => L.find((s) => s.k === 'punto') ?? null);

    parte('A · Auto, sin punto');
    await punto(taller, false);
    const op = await OP.oficiosPublico(taller, T.ana); ok(op?.sinPunto === true, 'la ficha sabe que le falta el punto', op?.sinPunto);
    const z = await zona(); ok(!z.ok && z.fuera === false && /todavía no puede atender a domicilio/.test(z.msg.es) && !/fuera de la zona/i.test(z.msg.es) && !!z.msg.en && !/outside/i.test(z.msg.en), 'al elegir la dirección no dice que queda fuera: dice que el negocio todavía no atiende a domicilio', z);
    const r = await pedir(dom, 9000, 'dom', { dir: dir.id }); ok(!r.ok && /todavía no puede atender a domicilio/.test(r.msg.es), 'y por el servidor no se reserva a domicilio', r);
    ok((await T.v1(`select count(*)::int as n from operations where business_id = $1`, [taller])).n === 0, 'no quedó ninguna cita');
    const r2 = await pedir(local, 20000, 'espera'); ok(r2.ok, 'lo que se hace en el taller sigue igual', r2);
    ok(!(await filtros(taller)), 'no sale con la etiqueta «A domicilio»');
    await punto(taller, true); ok((await OP.oficiosPublico(taller, T.ana))?.sinPunto === false && (await zona()).ok, 'pone el punto: vuelve solo');
    const r3 = await pedir(dom, 9000, 'dom', { dir: dir.id }); ok(r3.ok && await filtros(taller), 'se reserva a domicilio y vuelve su etiqueta', r3);
    await T.q(`update businesses set geo = st_setsrid(st_makepoint(-80.0, 40.44), 4326)::geography where id = $1`, [taller]); const z2 = await zona(); ok(!z2.ok && z2.fuera === true && /fuera de la zona/.test(z2.msg.es), 'con punto y lejos, la regla de la zona es la de siempre', z2);

    // Los que tenían la etiqueta de antes (0794), y ninguno a la vista sin su punto.
    const demos = (await T.q(`select id from businesses where is_demo and category_id = 'NEG-AUTO' and status = 'active' and geo is null and 'domicilio' = any (filter_values)`)).rows; ok(!demos.length, 'ningún taller de ejemplo sin punto sale como «A domicilio»', demos);
    await punto(taller, false); await T.q(`update businesses set filter_values = array_append(array_remove(filter_values, 'domicilio'), 'domicilio') where id = $1`, [taller]);
    await T.q(require('fs').readFileSync(require('path').join(require('../lib/entorno.cjs').RAIZ, 'packages/db/migrations/0794_domicilio_con_punto.sql'), 'utf8'));
    const colados = (await T.q(`select id from businesses where category_id = 'NEG-AUTO' and status = 'active' and geo is null and 'domicilio' = any (filter_values)`)).rows; ok(!colados.length, 'los talleres de antes sin punto tampoco quedan en el filtro «A domicilio»', colados);

    parte('B · «Lo que sigue» en Auto');
    await punto(taller, false); await T.q(`update businesses set subcategory_ids = '{NEG-AUTO-06}' where id = $1`, [taller]);
    const s1 = await sigue(taller, AA.loQueSigue); ok(s1?.ok === false && s1.href === `/panel/${taller}/pagina/dir`, 'va a domicilio (no es de urgencias) y no tiene punto: se le pide, con el enlace a su mapa', s1);
    await T.q(`update businesses set subcategory_ids = '{}' where id = $1`, [taller]); const s2 = await sigue(taller, AA.loQueSigue); ok(s2?.ok === false, 'también sin especialidad puesta', s2);
    await punto(taller, true); const s3 = await sigue(taller, AA.loQueSigue); ok(s3?.ok === true, 'con el punto, queda hecho', s3);
    await punto(taller, false); await T.q(`update items set removed_at = now() where id = $1::bigint`, [dom]); ok((await sigue(taller, AA.loQueSigue)) === null, 'a quien no va a domicilio no se le pide');

    parte('C · Hogar');
    await T.servicio(hogar, 'Arreglar fuga', 15000, { dur: 60 }); await punto(hogar, false);
    const h1 = await sigue(hogar, AC.sigueCatalogo); ok(h1?.ok === false && h1.href === `/panel/${hogar}/pagina/dir`, 'sin punto se le pide', h1);
    await punto(hogar, true); ok((await sigue(hogar, AC.sigueCatalogo))?.ok === true, 'con punto, hecho');
    const salon = await T.negocio('NEG-BELL', { auto: true, dep: 0 }); await T.servicio(salon, 'Corte', 3000); await punto(salon, false); ok((await sigue(salon, AC.sigueCatalogo)) === null, 'a un salón no se le pide');
  } catch (e) { fallas++; console.log('  ✗ la prueba tiró:', e.stack); } finally { await T.cerrar(); }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
