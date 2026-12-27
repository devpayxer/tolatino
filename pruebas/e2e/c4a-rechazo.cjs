// C-4a (K1, regla 8) · Mercados: rechazar pide un motivo de la misma lista que Comida (pedido-cancelar-comun): se guarda con el pedido, cada quien lo lee en su idioma y sin motivo no se rechaza.
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('Rechazo').then((T) => T.correr(async () => {
  const { P, PED, MERC, ok, op, avisos } = T, DU = await T.persona('Duena'), U = await T.persona('Clienta'), F = await T.negocio('NEG-FOOD', DU), M = await T.negocio('NEG-MERC', DU);
  const LM = T.L('mercado'), LC = T.L('pedir'), RC = T.L('pedido-cancelar-comun'), una = (t) => (String(t).match(/Motivo: /g) ?? []).length === 1; await P.sesion(DU);
  const o = (y = {}) => ({ merc: true, st: 'pending', det: 'enviado', prog: 120, ...y }), no = (x, m, t = '') => MERC.mercPaso(M, x.num, 'rechazar', m === undefined ? undefined : { m, t });
  const x = await T.pedido(M, U, o()), R = []; for (const m of [undefined, '', 'porque si', 'cooking', 'fuera_zona', 'sin_reparto', 'toString', { a: 1 }]) R.push((await no(x, m)).ok); R.push((await no(x, 'otro', 'x')).ok, (await no(x, 'otro', 'llámame al 570-555-0101')).ok);
  ok(R.every((v) => !v) && (await op(x.id)).status === 'pending' && !(await avisos(x.num, 'merc_no')).length, 'sin motivo, inventado, de entrega sin entrega, u «otro» sin texto o con un teléfono: no se rechaza', R);
  for (const m of RC.MOTIVOS_CX_NEG) {
    const y = await T.pedido(M, U, o({ envio: RC.SOLO_ENTREGA_CX.includes(m) })), r = await no(y, m, m === 'otro' ? 'Se dañó el refrigerador' : ''), z = await op(y.id), A = await avisos(y.num, 'merc_no'), t = RC.motivoCxNegTexto(m, m === 'otro' ? 'Se dañó el refrigerador' : null), v = (await LM.vistaMercado(y.num, { userId: U })).rechazo;
    ok(r.ok && z.status === 'declined' && z.details.cxNeg?.m === m && A.length === 1 && una(A[0].body) && A[0].body.includes(t.es) && !/[{}]/.test(A[0].body) && v.es === t.es && v.en === t.en, `«${t.es}»: se guarda, el aviso lo dice una vez y la clienta lo lee en su idioma`, [r, z.details.cxNeg, A, v]);
  }
  { const y = await T.pedido(F, U, { st: 'pending' }), r = await PED.pedidoPaso(F, y.num, 'rechazar', false, { m: 'agotado', t: '' }), A = await avisos(y.num, 'ord_no'), v = await LC.pedidoDe(U, y.num, 'es');
    ok(r.ok && A.length === 1 && una(A[0].body) && v.cxNeg === RC.MOTIVO_CX_NEG_L.agotado.es && !('rechazo' in v), 'Comida: el motivo sale una vez, en su aviso y en su pedido', [r, A, v.cxNeg]); }
  { const y = await T.pedido(M, U, o()), Q = await Promise.all([MERC.mercPaso(M, y.num, 'aceptar'), no(y, 'cierre')]), z = await op(y.id);
    ok(Q.filter((r) => r.ok).length === 1 && (z.status === 'declined') === Q[1].ok && (z.details.cxNeg?.m === 'cierre') === Q[1].ok, 'aceptar y rechazar a la vez: gana uno, y el motivo solo queda si se rechazó', [Q, z.status]); }
  { const y = await T.pedido(M, U, o()), MENU = await T.persona('Menu'); await P.equipoCon(M, MENU, ['cat']); await P.sesion(MENU); ok(!(await no(y, 'cierre')).ok && (await op(y.id)).status === 'pending', 'sin permiso no se rechaza'); await P.sesion(DU); }
}));
