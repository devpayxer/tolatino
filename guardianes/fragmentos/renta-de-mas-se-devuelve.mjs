// 24 dic · Guardián rentaDeMasSeDevuelve (S-82, rentas; dinero: CE, nace con su «al revés»). Lo que una renta cobró y el cliente no debía se le devuelve solo, entero y una vez; lo que hay que decidir, no.
//   (1) Qué vuelve solo: el apartado que ya no estaba, el depósito cobrado que no se debía, el día de más de quien ya la devolvió limpia. (2) Nunca con una disputa abierta ni con otra devolución de ese cobro.
//   (3) La llave es del cobro y se anota en la transacción que lo pone en el libro. (4) Las alertas lo dicen y quedan. (5) El barrido lo repara. (6) El depósito devuelto no se enseña como el de la renta.
//   (7) Una devolución ya pedida nunca deja «La recogió» en camino. (8) Con el «no» de Stripe a nadie se le dice que vuelve solo. (9) Una renta con algo cobrado no dice «No se cobró nada». (10) Lo que ya se le dejó al equipo es del equipo.
// Al revés: pruebas/alreves/alrevesRentaDeMas.cjs. De verdad: pruebas/e2e/renta-devuelve.cjs.
export const NOMBRE = "rentaDeMasSeDevuelve";
const CO = "apps/web/lib/cobros.ts", CF = "apps/web/lib/cobro-fuera.ts", RE = "apps/web/lib/rentas.ts", UI = "apps/web/app/(app)/renta/[num]/RentaEstado.tsx", PA = "apps/web/app/panel/Rentas.tsx";
export function rentaDeMasSeDevuelve({ falla, sinComent }) {
  const co = sinComent(CO), cf = sinComent(CF), re = sinComent(RE);
  const cuerpo = (s, n) => { const i = s.search(new RegExp(`\\n(?:export )?(?:async )?function ${n}\\(`)); return i < 0 ? "" : s.slice(i, s.indexOf("\n}\n", i) + 2); };
  const pide = (a, t, x, m) => { if (!t.includes(x)) falla(NOMBRE, a, 0, m); };
  pide(CO, co, `const RENTA_NO_SALIO = "(r.status in ('cancelled', 'expired') and r.out_at is null)";`, "la renta vuelve sola solo si nadie se la llevó");
  pide(CO, co, `const RENTA_SIN_DEUDA = "(r.status = 'back' and r.late_days = 0 and r.late_cents = 0 and (r.damage_status is null or r.damage_status = 'waived') and not (r.gap_cents > 0 and r.gap_decided_cents is null) and coalesce(r.late_status, '') not in ('asked', 'disputed', 'accepted'))";`, "lo de una renta que ya volvió, solo si llegó a tiempo y sin daño: lo demás lo decide el equipo");
  pide(CO, co, "const DE_MAS_DIA = `(p.kind = 'rental' and ${RENTA_SIN_DEUDA})`;", "el día de más vuelve solo si ya la había devuelto sin deber nada");
  pide(CO, co, "q.hold_end is distinct from 'booked' and (q.status = 'failed' or ${RENTA_NO_SALIO})", "el depósito que está en el libro de la renta no se devuelve por aquí");
  pide(CO, co, "not exists (select 1 from refunds d where d.payment_id = p.id and (d.status in ('pending', 'done') or ${SU_LLAVE}))", "un cobro con otra devolución (de quien sea), o con la suya ya pedida, no se devuelve otra vez");
  pide(CO, co, "(di.payment_id = p.id or di.payment_intent = p.stripe_payment_intent) and di.status <> 'won'", "con una disputa abierta no se devuelve por otro lado");
  pide(CO, co, "di.payment_intent = $1::text and di.status <> 'won'", "el depósito con una disputa abierta tampoco");
  const an = cuerpo(co, "anotarRentaDeMas");
  pide(CO, an, "where stripe_payment_intent = $1::text for update", "el cobro se toma antes de decidir: dos a la vez son una devolución");
  pide(CO, an, 'por: "policy", actorId: null, idem: `rdv-${id}`', "la llave de la devolución es la del cobro, y la pide el sistema (si Stripe dice que no, abre su alerta)");
  pide(CO, an, "centavos: p.amt", "vuelve lo que de verdad cobró Stripe, entero");
  const dd = cuerpo(co, "devolverDepositoDeMas"), ss = cuerpo(co, "soltarSuelta");
  if (!/insert into payments[\s\S]*update offsession_charges set hold_end = 'alert'[\s\S]*return anotarRentaDeMas\(c, pi, pago \? "siempre" : "deposito"\);/.test(dd)) falla(NOMBRE, CO, 0, "el depósito entra al libro, se cierra y anota su devolución en UNA transacción");
  pide(CO, ss, "const hecha = await devolverDepositoDeMas(pi, cobrado, x.pago ?? null)", "soltarSuelta no devuelve el depósito que halló cobrado y no se debía");
  // (7) y (8) Lo que dice devolverDepositoDeMas sale de la devolución que hay (la de ahora o la de antes del corte), no de si esta vuelta la anotó.
  if (!/return \(await qAcceso\([^\n]*\$\{VUELVE\}[^\n]*\)\)\.rowCount \? "vuelve" : "no";/.test(dd) || !ss.includes('return "falta" as const; });') || !ss.includes('...(hecha === "no" ? {} : { sola: true as const }), ...(hecha === "falta" ? { falta: true as const } : {})')) falla(NOMBRE, CO, 0, "«falta» es solo cuando la base falló: con la devolución ya pedida, «La recogió» quedaría en camino para siempre; y con el «no» de Stripe no se dice que vuelve sola");
  pide(CO, co, `(b.status in ('pending', 'done') or b.manual_at is not null or b.outside_at is not null or b.chargeback_at is not null)`, "una devolución que Stripe rechazó contaría como que el dinero vuelve");
  const te = cuerpo(co, "terminarRentaDeMas");
  if (!/await ejecutarDevolucionPago\([\s\S]*const x = \(await rentaDeMasDe\(intencion\)\) \?\? x0/.test(te) || !te.includes('const que: Msg = !x.vuelve ? ') || !te.includes('return x.vuelve ? "vuelve" : "no";')) falla(NOMBRE, CO, 0, "al negocio y a quien tocó se les diría que el dinero vuelve solo sin mirar lo que contestó Stripe");
  if ((re.match(/fin === "no" \? no\(/g) ?? []).length !== 2) falla(NOMBRE, RE, 0, "con la devolución rechazada, quien tocó leería que el dinero vuelve solo");
  pide(CO, cuerpo(co, "rentaDeMasDicho"), "(await rentaDeMasDe(intencion))?.vuelve", "la alerta diría que vuelve solo lo que Stripe ya rechazó");
  // (10) El barrido no toca lo que una alerta le pidió al equipo que decida.
  pide(CO, cuerpo(co, "repararRentasDeMas"), 'and not ${DEL_EQUIPO("$3")}', "el barrido devolvería solo un cobro que una alerta le dejó al equipo: dos manos sobre el mismo dinero");
  if ((ss.match(/\$\{sola \? SE_DEVUELVE_SOLO\.(es|en) : /g) ?? []).length !== 2 || !co.includes("Se le devuelve solo al cliente. No devuelvas nada a mano mientras tanto; si esa devolución falla, abre su propia alerta.")) falla(NOMBRE, CO, 0, "la alerta del depósito le pediría al equipo devolver a mano lo que vuelve solo");
  pide(CF, cuerpo(cf, "alertaSinAplicar"), '${solo?.es ?? "Decide si se devuelve."}', "la alerta del cobro sin aplicar no dice que vuelve solo (o ya no le pide al equipo que decida lo demás)");
  pide(CF, cuerpo(cf, "finDeposito"), 'if (s.e === "cobrada" && s.falta) return;', "una devolución que no quedó anotada se da por cerrada: el barrido no la retoma");
  // En rentas.ts, ningún cobro que ya no aplica entra al libro sin preguntar si se devuelve, y siempre se termina después.
  for (const [f, por] of [["cierreRecoger", "await anotarRentaDeMas(c, h.pi)"], ["cobroNoAplica", "await anotarRentaDeMas(c, pi, por)"], ["cobroHuerfano", 'await anotarRentaDeMas(c, pi, "tarde")'], ["terminarCobroRenta", 'await anotarRentaDeMas(c, h.pi, "dia")']]) {
    const c = cuerpo(re, f), i = c.indexOf(por); if (i < 0 || c.lastIndexOf("await pagoRenta(", i) < 0) falla(NOMBRE, RE, 0, `${f}: el cobro que ya no toca se anota sin su devolución en la misma transacción`);
  }
  const t = cuerpo(re, "terminarCobroRenta");
  if (/=> (?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*return )?pagoRenta\(/.test(t) || (t.match(/cobroNoAplica\(c, a, h\.pi, "(?:siempre|dia)"\)/g) ?? []).length !== 3) falla(NOMBRE, RE, 0, "un cobro que la renta ya no espera va por cobroNoAplica (al libro con su devolución), no por pagoRenta a secas");
  if ((re.match(/await terminarRentaDeMas\(a\.id\)/g) ?? []).length !== 6) falla(NOMBRE, RE, 0, "después de cada cierre que no aplicó se manda la devolución y se le dice al negocio (terminarRentaDeMas)");
  pide(RE, cuerpo(re, "barrerRentas"), "repararRentasDeMas({ negocio: f.negocio, numero: f.numero })", "el barrido de rentas no repara lo que quedó cobrado sin devolver");
  pide(RE, cuerpo(re, "depositoDe"), 'order by "deMas", p.seq desc', "el depósito que se devuelve se enseñaría como el de la renta («se descontaron»)");
  pide(RE, cuerpo(re, "depositoDe"), 'P.vuelve ? "devuelto" : "revisa"', "el depósito cuya devolución se rechazó se enseñaría como que vuelve a su tarjeta");
  // (9) Las dos pantallas y los avisos de la cancelación miran lo cobrado antes de decir «No se cobró nada».
  for (const [f, n] of [[UI, "r"], [PA, "x"]]) { const u = sinComent(f), v = u.match(/(?:r|x)\.st === "expired" \? E2\("Pasaron|E2\("(?:Volvió a la tienda\. )?No se cobró nada\."/g) ?? [];
    if (!v.length || !u.includes(`${n}.cobro ? `) || (f === UI && ((u.match(/No se cobró nada\./g) ?? []).length !== 1 || !/const nada = r\.vuelta \? [^\n]*? : r\.cobro \? [^\n]*? : E2\("No se cobró nada\."/.test(u) || !/cancelled: \[[^\n]*, nada\],/.test(u) || !/expired: \[[^\n]*\$\{nada\}`\],/.test(u)))) falla(NOMBRE, f, 0, "la renta cancelada o vencida que se cobró diría «No se cobró nada»"); }
  // Las dos cancelaciones (y la del negocio que se fue) pasan por loCobrado, el único que puede decirlo.
  if (!re.includes('const loCobrado = async (op: string): Promise<Bi> => (await vueltaDe(op))?.t ?? (await cobroDe(op, "cliente").catch(() => null)) ?? NADA_COBRADO;') || (re.match(/\bNADA_COBRADO\b/g) ?? []).length !== 2 || (re.match(/\bawait loCobrado\(x\.op\)/g) ?? []).length < 2) falla(NOMBRE, RE, 0, "el aviso de la cancelación diría «No se cobró nada» sin mirar el libro");
  pide(RE, cuerpo(re, "nadaDe"), 'if (s.e === "cobrada" && s.sola) return', "al negocio no se le dice que ese depósito vuelve solo");
}
