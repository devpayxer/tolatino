// C-4a (K1, regla 12) · Super Admin, «Sin contestar ahora»: los que esperan más de 3 minutos y aún no vencen, de las ciudades del rol, por páginas y sin nada del cliente.
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('Cola').then((T) => T.correr(async () => {
  const { ok, q1 } = T, DU = await T.persona('Duena'), F = await T.negocio('NEG-FOOD', DU), M = await T.negocio('NEG-MERC', DU), A = await T.negocio('NEG-FOOD', DU, { ciudad: 'alw' }).catch(() => null);
  const C = T.L('admin-pedidos-cierre'), S = (cities, v = true) => ({ cities, puede: (s, a) => v && s === 'tx' && a === 'ver' }), us = []; for (let i = 0; i < 4; i++) us.push(await T.persona('Clienta'));
  const p = (b, o = {}) => T.pedido(b, us[0], { st: 'pending', hace: 5, vence: 5, det: 'enviado', ...o });
  const si = await p(F), siM = await p(M, { merc: true, prog: 90, envio: true }), nuevo = await p(F, { hace: 1 }), vencido = await p(F, { vence: -1 }), acep = await p(F, { st: 'confirmed' }), otra = A ? await p(A) : null;
  const todas = async (s) => { const F = []; let k = null, r, n = 0; do { r = await C.sinContestar(s, k); F.push(...r.filas); k = r.mas; n++; } while (k && n < 40); return { F, total: r.total, ciudades: r.ciudades }; };
  let r = await todas(S(['hzl'])); const n = r.F.map((x) => x.num);
  ok(n.includes(si.num) && n.includes(siM.num), 'salen el de comida y el del mercado'); ok(![nuevo, vencido, acep].some((x) => n.includes(x.num)), 'ni el recién llegado, ni el vencido, ni el aceptado');
  const f = r.F.find((x) => x.num === siM.num); ok(f.biz === M && f.tel === '+15705550142' && f.telTxt === '(570) 555-0142' && f.espera === 5 && f.vence === 5 && f.merc, 'con el negocio, su teléfono, cuánto lleva y cuánto le falta', f);
  ok(!/Alter St|Clienta|C4a/.test(JSON.stringify(r.F.filter((x) => [F, M].includes(x.biz)))), 'nada del cliente ni su dirección');
  if (otra) { ok(!n.includes(otra.num) && (await todas(S(['alw']))).F.some((x) => x.num === otra.num), 'cada rol ve solo sus ciudades'); const T2 = await todas(S([])); ok([si, otra].every((x) => T2.F.some((y) => y.num === x.num)) && T2.ciudades.length >= 2, 'con todas las ciudades, por ciudad'); }
  ok((await C.sinContestar(S(['hzl'], false))).filas.length === 0, 'sin permiso de Transacciones, nada');
  { const cerr = await p(F, { hace: 200, vence: 90 }), abrio = await p(F, { hace: 200, vence: 5 }), antes = (await C.sinContestar(S(['hzl']))).cerrados; // 24 dic · el tiempo corre desde que abre el local
    await T.q(`update operations set answer_from = case when id = $1::bigint then now() + interval '80 minutes' else now() - interval '5 minutes' end where id = any(array[$1, $2]::bigint[])`, [cerr.id, abrio.id]);
    const z = await todas(S(['hzl'])); ok(!z.F.some((x) => x.num === cerr.num) && (await C.sinContestar(S(['hzl']))).cerrados === antes + 1, 'el que espera a que abra el local no sale; se cuenta aparte'); ok(z.F.find((x) => x.num === abrio.num)?.espera === 5, 'el que ya abrió cuenta desde que abrió', z.F.find((x) => x.num === abrio.num)); }
  for (let i = 0; i < 24; i++) await p(F, { hace: 6 + (i % 3) }); r = await todas(S(['hzl']));
  ok((await C.sinContestar(S(['hzl']))).filas.length === 20 && new Set(r.F.map((x) => x.num)).size === r.F.length && r.F.length === r.total, `por páginas de 20, sin repetir ni saltar (${r.F.length})`, r.total);
  ok(r.F.every((x, i, L) => !i || L[i - 1].at <= x.at), 'primero el que espera más'); ok((await C.sinContestar(S(['hzl']), "x'; --")).filas.length === 20, 'una página inventada empieza de cero');
  ok((await q1(`select indisvalid as v from pg_index where indexrelid = 'operations_por_contestar_idx'::regclass`)).v, 'con su índice');
}));
