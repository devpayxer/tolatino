// 24 dic · Seguridad · S-118 · Quien solo va a domicilio no tiene calle: ni escrita a mano en la base, ni desde el panel (la acción real). Quien tiene local, como siempre. Sin servidor.
const { panelAcciones } = require('../lib/panel-acciones.cjs');
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
(async () => {
  const P = panelAcciones(), { db, q1 } = P, hechos = [];
  const ve = (id) => q1(`select address as dir, address_ref as ref, works_from_home as casa, st_y(geo::geometry) as lat, st_y(geo_publico::geometry) as pub from businesses where id = $1`, [id]);
  const GEO = `st_setsrid(st_point(-75.97461, 40.95873), 4326)::geography`, red = (x) => Math.abs(x / 0.005 - Math.round(x / 0.005)) < 1e-6;
  try {
    const u = await P.persona('Dueña'); await P.sesion(u);
    for (const cat of ['NEG-BELL', 'NEG-AUTO', 'NEG-HOGAR', 'NEG-SALUD', 'NEG-FIESTA', 'NEG-FOOD']) {
      const b = (await P.negocio(cat, u, 'Domicilio SC')).id; hechos.push(b);
      await db.query(`update businesses set address = '10 W Broad St, 18201', address_ref = 'Puerta azul', geo = ${GEO} where id = $1`, [b]); let x = await ve(b);
      ok(x.dir === '10 W Broad St, 18201' && Math.abs(x.pub - 40.95873) < 1e-6, `${cat}: con local, su calle y su punto como siempre`);
      await db.query(`update businesses set operation = 'casa' where id = $1`, [b]); x = await ve(b); ok(x.dir === null && x.ref === null && red(x.pub) && x.casa === (cat !== 'NEG-FOOD'), `${cat}: pasa a «solo a domicilio»: sin calle y con el punto redondeado`);
      await db.query(`update businesses set address = '10 W Broad St, 18201', works_from_home = false, geo = ${GEO} where id = $1`, [b]); x = await ve(b); ok(x.dir === null && red(x.pub), `${cat}: escribirla a mano no la guarda ni saca el punto exacto`);
      const r = await P.accion('app/panel/acciones-direccion').direccionGuardar(b, { calle: '10 W Broad St', zip: '18201', pin: [40.95873, -75.97461] }); x = await ve(b); ok(r.ok && x.dir === null && red(x.pub), `${cat}: desde el panel, tampoco (${r.ok ? 'guardó el punto' : r.mensaje.es})`);
    }
    const c = (await P.negocio('NEG-BELL', u, 'Las dos cosas SC')).id; hechos.push(c); await db.query(`update businesses set operation = 'ambos', address = '10 W Broad St, 18201', geo = ${GEO} where id = $1`, [c]); ok((await ve(c)).dir !== null, 'local y también a domicilio: su local sigue a la vista');
    ok(await q1(`select 1 from pg_trigger a, pg_trigger b where a.tgname = 'businesses_a_domicilio_sin_calle' and b.tgname = 'businesses_geo_publico' and a.tgenabled = 'O' and a.tgname < b.tgname`), 'el disparador está encendido y va antes');
  } catch (e) { mal++; console.log('  ✗ error:', e.message); }
  for (const b of hechos) await db.query(`update businesses set status = 'closed' where id = $1`, [b]).catch(() => undefined);
  await P.cerrarSesiones(); console.log(mal ? `✗ a-domicilio-sin-calle: ${mal} de ${n}` : `✓ a-domicilio-sin-calle: ${n}/${n}`); process.exit(mal ? 1 : 0);
})();
