// C-4a (K1, regla 8) · Rechazar pide un motivo de la lista: se guarda su clave, cada quien lo lee en su idioma (clienta, panel, aviso y Super Admin) y sin motivo no se rechaza.
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('Rechazo').then((T) => T.correr(async () => {
  const { P, PED, MERC, ok, q1, op, avisos } = T, DU = await T.persona('Duena'), U = await T.persona('Clienta'), F = await T.negocio('NEG-FOOD', DU), M = await T.negocio('NEG-MERC', DU);
  const LP = T.L('pedidos'), LC = T.L('pedir'), LM = T.L('mercado'), RC = T.L('rechazo-comun'); await P.sesion(DU);
  const no = (x, m, merc) => (merc ? MERC.mercPaso(M, x.num, 'rechazar', m) : PED.pedidoPaso(F, x.num, 'rechazar', m));
  for (const merc of [false, true]) {
    console.log(merc ? 'Mercados' : 'Comida'); const o = (y = {}) => ({ merc, st: 'pending', det: 'enviado', ...(merc ? { prog: 120 } : {}), ...y }), B = merc ? M : F, tpl = merc ? 'merc_no' : 'ord_no';
    const x = await T.pedido(B, U, o()), R = []; for (const m of [undefined, '', 'porque si', 'cooking', 'fuera_zona', 'toString', { a: 1 }]) R.push((await no(x, m, merc)).ok);
    ok(R.every((v) => !v) && (await op(x.id)).status === 'pending' && !(await avisos(x.num, tpl)).length, 'sin motivo, inventado o «no llegamos» sin entrega: no se rechaza', R);
    for (const m of RC.MOTIVOS_RECHAZO) {
      const y = await T.pedido(B, U, o({ envio: m === 'fuera_zona' })), r = await no(y, m, merc), z = await op(y.id), A = await avisos(y.num, tpl), t = RC.rechazoTexto(m);
      ok(r.ok && z.status === 'declined' && z.motivo === m && A.length === 1 && /Motivo: /.test(A[0].body) && A[0].body.toLowerCase().includes(t.es.toLowerCase()) && !/[{}]/.test(A[0]?.body ?? '{'), `«${t.es}»: se guarda y el aviso lo dice`, [r, z.motivo, A]);
      if (m === 'saturado') {
        const es = merc ? (await LM.vistaMercado(y.num, { userId: U })).rechazo.es : (await LC.pedidoDe(U, y.num, 'es')).rechazo, en = merc ? (await LM.vistaMercado(y.num, { userId: U })).rechazo.en : (await LC.pedidoDe(U, y.num, 'en')).rechazo;
        ok(es === t.es && en === t.en, 'la clienta lo lee en su idioma', [es, en]);
      }
    }
    const a = await q1(`select count(*)::int as n from audit_entries where target_id = $1 and action like '%rechazar%'`, [B]); if (!merc) ok(a.n === 5, 'cada rechazo queda en la auditoría', a);
  }
  { const x = await T.pedido(F, U, { st: 'pending' }), R = await Promise.all([PED.pedidoPaso(F, x.num, 'aceptar'), no(x, 'otro')]), o = await op(x.id);
    ok(R.filter((r) => r.ok).length === 1 && (o.status === 'declined') === R[1].ok && (o.motivo === 'otro') === R[1].ok, 'aceptar y rechazar a la vez: gana uno, y el motivo solo queda si se rechazó', [R, o.status, o.motivo]); }
  { const x = await T.pedido(F, U, { st: 'pending' }), MENU = await T.persona('Menu'); await P.equipoCon(F, MENU, ['cat']); await P.sesion(MENU); ok(!(await no(x, 'otro')).ok, 'sin «Hoy y pedidos» no se rechaza'); await P.sesion(DU);
    ok((await op(x.id)).status === 'pending', '… y sigue pendiente'); }
}));
