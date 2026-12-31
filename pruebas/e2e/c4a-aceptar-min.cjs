// 31 dic (Panel nuevo) · «¿En cuánto está listo?» al aceptar (15, 25 o 40), por la acción real del panel y con el rol real de la app. Las reglas y su número: docs/diseno/plan/panel-minutos-al-aceptar.md.
// Cada comprobación la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('AceptarMin').then((T) => T.correr(async () => {
  const { P, PED, ok, q, q1, op, avisos } = T, DU = await T.persona('Duena'), U = await T.persona('Clienta'), F = await T.negocio('NEG-FOOD', DU), K = T.L('pedido-tarde-comun'), PM = T.L('pedido-minutos'), C = T.L('pedido-minutos-comun');
  const acepta = (x, min, pet = false) => PED.pedidoPaso(F, x.num, 'aceptar', pet, null, undefined, min), min = (a, b) => (+a - +b) / 60000, nuevo = (o = {}) => T.pedido(F, U, { st: 'pending', hace: 0, listo: 25, ...o });
  const falta = async (id) => (await q1(`select extract(epoch from ready_at - now())::float / 60 as m from operations where id = $1::bigint`, [id])).m;
  await P.sesion(DU);
  console.log('La hora');
  for (const [m, extra, antes] of [[15, 0, 10], [25, 0, 0], [40, 15, 0]]) {
    const x = await nuevo(), a = await op(x.id), r = await acepta(x, m), b = await op(x.id), h = await falta(x.id), d = min(b.listo, a.listo);
    ok(r.ok && b.status === 'confirmed' && h > m - 0.2 && h <= m + 1, `${m} minutos: aceptado y listo en ${m} (hasta uno más, nunca menos)`, [r, h]);
    ok(Number.isInteger(d) && Math.abs(b.extra - extra) <= 1 && b.extra === Math.max(0, d) && Math.abs((b.details.listo_antes ?? 0) - antes) <= 1 && +b.prom === +a.prom, `${m}: la diferencia es entera, la de más cuenta como minutos de más y la primera promesa no cambia`, [d, b.extra, b.details]);
    const hora = (await q1(`select to_char(ready_at at time zone 'America/New_York', 'FMHH12:MI AM') as h from operations where id = $1::bigint`, [x.id])).h, A = await avisos(x.num, 'ord_ok'), v = await PM.masMinDe(F, x.id);
    ok(A.length === 1 && A[0].body.includes(hora) && !(await avisos(x.num, 'ord_mas_min')).length, `${m}: un solo aviso, con la hora escogida (${hora})`, A);
    ok(v?.hora === hora && v.extra === Math.max(0, d), `${m}: «Más minutos» dice esa misma hora`, v);
    const r2 = await PED.pedidoMinutos(F, x.num, 5), c = await op(x.id); ok(r2.ok && min(c.listo, b.listo) === 5 && r2.hora === (await q1(`select to_char(ready_at at time zone 'America/New_York', 'FMHH12:MI AM') as h from operations where id = $1::bigint`, [x.id])).h, `${m}: y al pedir 5 más, la hora nueva sale de la escogida`, r2);
  }
  { const x = await nuevo(), a = await op(x.id), r = await acepta(x, undefined), b = await op(x.id); ok(r.ok && b.status === 'confirmed' && +b.listo === +a.listo && b.extra === 0 && JSON.stringify(b.details) === JSON.stringify(a.details), 'sin escoger (Inicio y el panel de hoy): la hora de siempre, sin tocar nada más', b); }
  { const x = await nuevo(); await acepta(x, 25); const n = await q1(`select after->>'listo_en' as m from audit_entries where target_id = $1 and action = 'pedido.aceptar' and after->>'pedido' = $2`, [F, `#${x.num}`]); ok(n?.m === '25', 'queda en la auditoría', n); }
  console.log('Entrega');
  { const x = await nuevo({ envio: true, eta: { d1: 5, d2: 15 } }), r = await acepta(x, 15), b = await op(x.id), d = b.details.listo_antes; ok(r.ok && d > 0 && b.details.eta.d1 === (5 - d + 1440) % 1440 && b.details.eta.d2 === (15 - d + 1440) % 1440, 'pasada la medianoche: la llegada se adelanta lo mismo, sin horas negativas', b.details); }
  { const x = await nuevo({ envio: true, eta: { d1: 600, d2: 610 } }), r = await acepta(x, 40), b = await op(x.id); ok(r.ok && b.extra > 0 && b.details.eta.d1 === 600 + b.extra && b.details.eta.d2 === 610 + b.extra, 'más tiempo: la llegada se corre lo mismo', b.details);
    // La hora que se le pide a DoorDash (drive-despacho › RECOGER, que cuida el guardián driveProgramadoASuHora; que llega como pickup_time lo prueba dlv9dd10).
    const RECOGER = require('fs').readFileSync(require('path').join(__dirname, '../../apps/web/lib/drive-despacho.ts'), 'utf8').match(/const RECOGER = `([^`]+)`/)[1], h = (await q1(`select extract(epoch from ${RECOGER} - now())::float / 60 as m from operations o where o.id = $1::bigint`, [x.id])).m; ok(h > 39 && h <= 41, 'DoorDash recoge a la hora escogida', h); }
  console.log('Lo que no vale');
  { const x = await nuevo(), a = await op(x.id), M = []; for (const m of [0, -5, 20, 1000, 15.5, NaN, '25', '25; drop', [25], { m: 25 }]) M.push((await acepta(x, m)).ok); const b = await op(x.id); ok(M.every((v) => v === false) && b.status === 'pending' && +b.listo === +a.listo && !(await avisos(x.num, 'ord_ok')).length, 'un tiempo inventado: no se acepta y no cambia nada', M); }
  { const x = await T.pedido(F, U), a = await op(x.id); ok(!(await PED.pedidoPaso(F, x.num, 'listo', false, null, undefined, 15)).ok && (await op(x.id)).stage === a.stage, 'con otro paso, no'); }
  const no = async (que, x) => { const a = await op(x.id), v = await PM.enCuantoDe(F, x.id), r = await acepta(x, 25), b = await op(x.id); ok(v === null && !r.ok && r.mensaje?.en && b.status === 'pending' && +b.listo === +a.listo, `${que}: ni se enseña ni se acepta con minutos`, [v, r]); return x; };
  { const x = await no('con su hora pedida', await nuevo({ prog: 90, listo: 70 })); ok((await acepta(x, undefined)).ok, 'y sin minutos se acepta como siempre'); }
  { const x = await nuevo(); await q(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) values ($1::bigint, $2, 'hzl', current_date + 5, now() + interval '4 days', now() + interval '3 days', 'pickup')`, [x.id, F]); await no('un encargo', x); }
  { const x = await nuevo(); await T.L('acceso-db').txAcceso({ usuario: U }, (c) => c.query(`insert into operation_allergies (operation_id, city_id, user_id, alergenos) values ($1::bigint, 'hzl', $2::uuid, '{mani}')`, [x.id, U])); await no('con una petición de alergia', x); ok(!(await acepta(x, 25, true)).ok && (await op(x.id)).status === 'pending', 'ni desde la petición'); }
  { const x = await nuevo(), r = await T.L('pedidos').cambiarPaso(F, x.num, 'aceptar', U, undefined, { cliente: true, min: 15 }); ok(!r.ok && (await op(x.id)).status === 'pending', 'el camino del cliente no escoge minutos', r); }
  console.log('El tope');
  { const x = await nuevo({ listo: 90 }), v = await PM.enCuantoDe(F, x.id), r = await acepta(x, 15), b = await op(x.id); ok(v?.falta === 90 && C.marcadoDe(v) === 0 && r.ok && b.extra === 0 && b.details.listo_antes >= 74, 'con 90 calculados: sale marcada su hora de siempre, y 15 se puede escoger', [v, r, b.details]); }
  { const x = await nuevo({ listo: 5 }), v = await PM.enCuantoDe(F, x.id); ok(v && v.min.join() === '15,25,40' && C.marcadoDe(v) === 15, 'faltan 5: caben los tres y sale marcado 15', v); }
  { const y = await nuevo({ listo: -30 }), v = await PM.enCuantoDe(F, y.id), r = await acepta(y, 40); ok(v && !v.min.includes(40) && v.min.includes(25) && !r.ok && (await op(y.id)).status === 'pending' && (await acepta(y, 25)).ok, 'lo que pasa del tope ni se ofrece ni se acepta', [v, r]); }
  console.log('Lo que se cuenta desde la promesa');
  { const x = await nuevo(), z = await nuevo(); await acepta(x, 15); await acepta(z, undefined); const h = (id) => q1(`select extract(epoch from ${K.PROMETIDA_SQL})::float as p, extract(epoch from ${K.VIGENTE_SQL})::float as v, extract(epoch from ${K.EFECTIVA_SQL})::float as e from operations o where o.id = $1::bigint`, [id]), a = await h(x.id), b = await h(z.id);
    ok(['p', 'v', 'e'].every((k) => a[k] >= b[k] - 60), 'haber prometido menos no adelanta ni la tardanza ni la cancelación sola', [a, b]); }
  console.log('A la vez');
  for (let i = 0; i < 4; i++) { const x = await nuevo(), a = await op(x.id), R = await Promise.all([acepta(x, 15), acepta(x, 40), acepta(x, 25)]), b = await op(x.id), g = R.findIndex((r) => r.ok), m = [15, 40, 25][g], h = await falta(x.id);
    ok(R.filter((r) => r.ok).length === 1 && h > m - 0.3 && h <= m + 1 && +b.prom === +a.prom && (await avisos(x.num, 'ord_ok')).length === 1, `tres a la vez: vale solo el primero (${m}), con un aviso`, [R, h]); }
  { const x = await nuevo(); await P.sesion(U); ok(!(await acepta(x, 25)).ok, 'la clienta, no'); const MENU = await T.persona('Menu'); await P.equipoCon(F, MENU, ['cat']); await P.sesion(MENU); ok(!(await acepta(x, 25)).ok && (await op(x.id)).status === 'pending', 'quien solo lleva el menú, no'); }
}));
