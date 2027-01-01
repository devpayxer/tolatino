// C-4b (docs/diseno/plan/comida-parte-4.md, T1 y T2; 1506) · El tope por franja de 15 minutos. Archivos REALES contra la base, sin servidor. Uso: node pruebas/e2e/c4b-franja-base.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('c4bfr', 'Cocina con tope', ['comida.tope_franja']), { B, q, q1, persona, flag, pide } = K, F = K.L('tope-franja'), DBL = K.L('db');
  const pon = (pedidos, platos) => DBL.tx((c) => F.guardarTope(c, B, { pedidos, platos })), lo = (numero) => q1(`select o.id::text, f.franja, f.platos, extract(epoch from o.ready_at)::bigint as listo, extract(epoch from f.franja)::bigint as fr from operations o left join operation_franjas f on f.operation_id = o.id where o.number = $1`, [numero]);
  // Pide y, si la cocina está llena y se corre, acepta la hora nueva: como la pantalla.
  const pideYAcepta = async (lin, o = {}) => { const u = await persona('Come'), r = await pide(u, lin, o); return r.ok || r.listo == null ? { ...r, corrio: false } : { ...(await pide(u, lin, { ...o, listo: r.listo })), corrio: r.listo, dijo: r.mensaje }; };
  try {
    const P = await K.plato('Taco', 'Taco', 500), L = (n) => [{ item: P, ch: {}, q: n }];
    ok(K.antes.length === 1 && !K.antes[0].enabled, 'el interruptor nace apagado');
    let r = await pon(1, null); ok(!r.ok && /todavía no está/.test(r.msg.es), 'apagado: no se pone', r);
    r = await pideYAcepta(L(1)); ok(r.ok && !(await lo(r.numero)).franja, 'sin tope, un pedido no apunta franja', r);
    await flag('comida.tope_franja', ['hzl']);
    for (const [a, b] of [[0, null], [201, null], [1.5, null], [null, 1001], ['2', null]]) { r = await pon(a, b); ok(!r.ok && !!r.msg.en, `no vale ${JSON.stringify([a, b])}`, r); }
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]); r = await pon(1, null); ok(!r.ok && /plan/.test(r.msg.es), 'es de Pro', r); r = await pon(null, null); ok(r.ok, 'quitarlo se puede sin Pro', r); await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [B]);

    console.log('Por pedidos');
    r = await pon(1, null); ok(r.ok && r.v.pedidos === 1, 'uno cada 15 minutos', r);
    const a = await pideYAcepta(L(1)); ok(a.ok && a.corrio === false, 'el primero entra a su hora', a); const fa = await lo(a.numero); ok(+fa.fr % 900 === 0 && fa.platos === 1 && +fa.listo >= +fa.fr && +fa.listo < +fa.fr + 900, 'queda apuntado en su cuarto de hora', fa);
    const antes = (await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.business_id = $1`, [B])).n;
    const u2 = await persona('Dos'); r = await pide(u2, L(1)); ok(!r.ok && r.listo > 0 && /La cocina está llena: estaría listo a las/.test(r.mensaje?.es ?? r.msg?.es ?? JSON.stringify(r)), 'el segundo se entera de la hora nueva antes de pagar', r);
    ok((await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.business_id = $1`, [B])).n === antes, 'y no se retuvo nada');
    const b = await pide(u2, L(1), { listo: r.listo }); const fb = await lo(b.numero); ok(b.ok && +fb.fr > +fa.fr && +fb.listo >= +fb.fr, 'al aceptarla, entra en la siguiente con sitio', fb);
    const m = await K.PEDIR.menuPublico(B, 'es', null); ok(m.estado.demora > 0, 'el menú ya dice la demora', m.estado.demora);
    await q(`update operations set status = 'cancelled' where id = $1::bigint`, [fa.id]).catch(async () => K.mueve(fa.id, `update operations set status = 'cancelled' where id = $1::bigint`));
    const c = await pideYAcepta(L(1)); ok(c.ok && +(await lo(c.numero)).fr < +fb.fr + 900 && +(await lo(c.numero)).fr !== +fb.fr, 'lo cancelado deja su sitio', c);

    console.log('Dos a la vez');
    const par = await Promise.all([1, 2, 3, 4].map(() => pideYAcepta(L(1)))); const buenos = par.filter((x) => x.ok);
    const masDeUno = await q(`select f.franja, count(*)::int as n from operation_franjas f join operations o on o.id = f.operation_id where f.business_id = $1 and o.status not in ('cancelled', 'declined', 'expired') group by 1 having count(*) > 1`, [B]);
    ok(buenos.length >= 1 && masDeUno.length === 0, `cuatro personas a la vez (${buenos.length} entraron): ninguna franja con dos`, masDeUno);

    console.log('Por platos');
    await q(`update operation_franjas set platos = platos where false`); r = await pon(null, 5); ok(r.ok && r.antes.pedidos === 1, 'cambiar el tope no toca lo pedido', r); ok((await lo(b.numero)).fr === fb.fr, 'su franja sigue igual');
    const g = await pideYAcepta(L(9)); ok(g.ok && (await lo(g.numero)).platos === 9, 'un pedido más grande que el tope entra solo, en una franja vacía', g);
    const h = await pideYAcepta(L(1)); ok(h.ok && (await lo(h.numero)).fr !== (await lo(g.numero)).fr, 'y nadie más en esa', h);

    console.log('La base');
    const mal = async (s, v) => { try { await q(s, v); return null; } catch (e) { return e.hint ?? e.constraint; } };
    ok((await mal(`update operation_franjas set franja = franja + interval '15 minutes' where operation_id = $1::bigint`, [fb.id])) === 'franja_fija', 'una franja apuntada no se mueve');
    const suelto = (await q1(`select o.id::text from operations o left join operation_franjas f on f.operation_id = o.id where o.business_id = $1 and f.operation_id is null limit 1`, [B])).id, llena = await lo(g.numero);
    ok((await mal(`insert into operation_franjas (operation_id, business_id, franja, platos) values ($1::bigint, $2, to_timestamp($3::bigint), 1)`, [suelto, B, llena.fr])) === 'franja_llena', 'en una llena no cabe otro aunque la app se equivoque');
    ok((await mal(`insert into operation_franjas (operation_id, business_id, franja, platos) values ($1::bigint, $2, to_timestamp($3::bigint + 60), 1)`, [suelto, B, llena.fr])) === 'operation_franjas_cuarto', 'solo cuartos de hora');
    await flag('comida.tope_franja', []); r = await pideYAcepta(L(1)); ok(r.ok && r.corrio === false && !(await lo(r.numero)).franja, 'al apagarlo, todo como siempre', r);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c4b-franja-base: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
