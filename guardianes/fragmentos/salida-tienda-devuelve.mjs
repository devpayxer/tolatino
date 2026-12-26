// 24 dic · Guardián salidaTiendaDevuelve (S-82; dinero: CE, nace con su «al revés»). Todo lo de una tienda que termina sin que la persona lo reciba devuelve solo. Afirma:
//   (1) En cada salida, en este orden: los cobros con candado, el cambio de estado, la deuda en la MISMA transacción, saldar después del commit, el aviso con lo que saldar leyó y dicho al final.
//   (2) Layaway: cobros → plan → operación en todos; la cuenta se hace con los candados puestos y se queda solo el cargo del acuerdo; un plan cerrado no cobra una cuota más: la suelta.
//   (3) Nadie resta lo devuelto por su cuenta (cobro_queda) y la deuda se abre solo si hay dinero vivo, declarando quién lee.
// Al revés: pruebas/alreves/alrevesSalidaTiendaDevuelve.cjs. De verdad: pruebas/e2e/salidas-tienda.cjs.
import { existsSync } from "node:fs";
export const NOMBRE = "salidaTiendaDevuelve";
const L = "apps/web/lib/", A = `${L}apartados.ts`, LA = `${L}layaway.ts`, E = `${L}encargos.ts`, C = `${L}encargos-ciclo.ts`, AE = `${L}apartados-encargo.ts`, NE = `${L}encargo-no-entregado.ts`, S = `${L}salida-tienda.ts`;
const TOMA = "await tomarCobros(c, x.op);", DEBE = "await deber(c, {";
const SALIDAS = [
  [A, "apartadoCliente", [TOMA, "planTomado(c, x.op)", "set status = 'cancelled'", "await deber(c, { opId: x.op, idem, motivo: { es: \"Canceló el apartado", "await saldar(idem)", "await avisarSuDinero(idem, L)", '"biz_apartado"', "conDinero(", "await dicho(idem)"]],
  [A, "apartadoNegocio", ['if (a?.que === "no") {', TOMA, "set status = 'declined'", DEBE, "await saldar(idem)", '"apt_no"', "dineroCliente(L)", "await dicho(idem)", "dinero: dineroNegocio(L)"]],
  [A, "barrerApartados", [TOMA, "planTomado(c, x.op)", "set status = 'expired'", DEBE, "await saldar(idem)", "dineroCliente(L)", "if (!(await voyADecirlo(idem))) return;", '"apt_vence"', "conDinero(queN, L)", "await dicho(idem)"]],
  [A, "pasarACaja", ["await tomarCobros(c, op);", "set status = 'confirmed'", "await deberCaja(c, op, u.num);", "await saldar(`caja-", "dineroCliente(L)", '"apt_caja"']],
  [A, "cobrarApartado", ["if (monto <= 0) {", "await tomarCobros(c, opId);", "idem: `cero-${p.num}`", "await saldar(`cero-${p.num}`)", "if (hecho && enCaja) {", "await deberCaja(c, opId, p.num);", "await saldar(`caja-${p.num}`)"]],
  [A, "repararApartados", [TOMA, DEBE, "await saldar(idem)"]],
  [LA, "cancelarPlan", [TOMA, "await planTomado(c, x.op)", "for no key update", "await planDe(x.op, c)", "update layaway_plans set status = 'cancelled'", "await deberPlan(c, x, v.siCancela.cargo,", "await soltarCuotas(x.op)", "await saldar(llavePlan(x.numero))", '"lay_cancelado"', '"biz_apartado"', "await dicho(llavePlan(x.numero))"]],
  [LA, "pagarCuota", ["await planTomado(c, x.op)", 'if (vivo !== "active" && vivo !== "late") return no(', "cob.retenerPedido(", "await liquidarCuota(", "if (l.cancelado) return { ...(l.ok ? no("]],
  [LA, "liquidarCuota", ["if (!p.vivo) { await soltarCuotas(p.op, p.id); return", "await pasarela.cobrar(", "if (!vivo) return {", "if (hecho?.vivo) await avisarPago("]],
  // Otra talla de algo «Agotado» ni se ofrece ni se acepta; si era lo único, termina con su deuda.
  [A, "apartadoCliente", ["await estaAgotado(c, l.item)", "await cerrarPropuestas(c, x.op, \"expired\")", "await deber(c, { opId: x.op, idem, motivo: { es: \"La otra talla ya no estaba\""]],
  [A, "apartadoNegocio", ["ln.item ? await estaAgotado(c, ln.item)", "if (ago) return no("]],
  [LA, "activarPlan", ["await tomarCobros(c, opId);", "for update of lp"]],
  [LA, "soltarCuotas", ["interval '10 minutes'", "lp.status = 'cancelled'", "await cob.soltarSuelta("]],
  [LA, "reembolsarPlan", ["await soltarCuotas(opId);", "await tomarCobros(c, opId); await deberPlan(c, p, p.kept,", "await saldar("]],
  [LA, "repararPlanes", ['if (x.kind === "balance" && x.lst === "cancelled") await soltarCuotas(x.op);', "await liquidarCuota(x.pid,", 'else if (["cancelled", "declined", "expired"].includes(x.ost) && !x.debe)', DEBE]],
  [E, "cancelarEncargo", ["await tomarCobro(c, numero);", "set status = 'cancelled'", DEBE, "await devolverEncargo("]],
  [E, "cancelarEncargoNegocio", ["await tomarCobro(c, x.numero);", "set status = 'cancelled'", DEBE, "await devolverEncargo("]],
  [C, "cobrarEncargo", ["await tomarCobros(c, opId);", "for update of o`", "set status = 'cancelled'", "await deber(c, { opId, idem: `ccx-${opId}`"]],
  [C, "terminarAceptar", ["await devolverEncargo(opId, null)", '"enc_tarjeta"', "await decirNegocio(", "await encargoDicho(opId)"]],
  [C, "avisarEncargoVencido", ["await devolverEncargo(opId, null)", "if (!(await voyADecirlo(`ccx-${opId}`))) return;", '"enc_exp"', "await decirNegocio(", "await encargoDicho(opId)"]],
  [AE, "encargoNegocio", ['if (a.que === "no") await tomarCobros(c, x.op);', "await conCandado(", "update operations set status", 'if (a.que === "no") await deber(c, {']],
  [AE, "soltarSinRespuesta", ["await tomarCobros(c, op);", "set status = 'expired'", "await deber(c, {"]],
  [NE, "noEntregado", ["await cuentaDe(c, o0.id, true)", "set status = 'cancelled'", "if (sola) await deber(c, {", "await trasCerrar(o0.id)"]],
  [NE, "avisarNormal", ["refund_dues where idem_key", '"dlv_no_entregado"', "await dicho(llave)"]],
];
const cuerpo = (t, n) => { const i = t.search(new RegExp(`(?:^|\\n)(?:export )?async function ${n}\\(`)); if (i < 0) return ""; const j = t.slice(i + 1).search(/\n(?:export |async function |function |const |type )/); return j < 0 ? t.slice(i) : t.slice(i, i + 1 + j); };
export function salidaTiendaDevuelve({ falla, sinComent }) {
  const mal = (f, m) => falla(NOMBRE, f, 0, m);
  for (const f of [A, LA, E, C, AE, NE, S]) if (!existsSync(f)) return mal(f, "falta el archivo de una salida de la tienda");
  const t = Object.fromEntries([A, LA, E, C, AE, NE, S].map((f) => [f, sinComent(f)]));
  for (const [f, n, pasos] of SALIDAS) {
    const c = cuerpo(t[f], n); let i = 0;
    for (const p of pasos) { const j = c.indexOf(p, i); if (j < 0) { mal(f, `${n}: falta o está fuera de orden «${p}» (candado, estado, deuda, commit, saldar, avisar, dicho)`); break; } i = j + 1; }
  }
  for (const f of [LA, A, E]) if (/(?:amount_cents|monto|amt|cobrado) ?- ?(?:p\.)?refunded_cents/.test(t[f])) mal(f, "resta lo devuelto por su cuenta: usa cobro_queda (lib/cobro-queda.ts)");
  if (!/cargo = p\.sigue \? Math\.round\(\(pagado \* p\.cargo\) \/ 100\) : 0,/.test(cuerpo(t[LA], "planDe"))) mal(LA, "lo que se queda la tienda es el cargo del acuerdo aceptado sobre lo abonado, o nada si la tienda se fue");
  const d = cuerpo(t[S], "deber"), c = cuerpo(t[S], "tomarCobros");
  if (!/p\.operation_id = \$1::bigint order by p\.id for update`/.test(c)) mal(S, "tomarCobros: los cobros se toman por id");
  for (const b of [c, d]) if (!b.includes('if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });')) mal(S, "sin declarar quién lee salen cero cobros y parecería que no se debe nada");
  if (!/p\.status in \('held', 'captured', 'partially_refunded'\)/.test(d) || !d.includes("await seDebe(c, d);")) mal(S, "deber: la deuda se abre con dinero retenido o cobrado");
  if (!d.includes("if (dicha) await c.query(`update refund_dues set told_at = now()")) mal(S, "deber: solo nace dicha la de una operación que sigue viva");
}
