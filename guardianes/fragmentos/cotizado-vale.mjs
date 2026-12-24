// 24 dic (Seguridad · S-107) · Guardián cotizadoVale (dinero): lo que vale una cita de Auto u Hogar sale de UNA cuenta, y todos dicen lo mismo.
//   (1) valeCita (lib/oficios-texto.ts) es la única cuenta: el servidor al guardar y al dar las horas, la ficha y el Booking la llaman; nadie más compara lo cotizado con el precio de lista;
//   (2) la cita guarda el total que sale de ahí, su precio abierto (desde) y su tope (hasta); el depósito y la línea también salen de ahí;
//   (3) el servidor lee lo cotizado por la solicitud de esa persona y no reserva si no es lo que enseñó la pantalla, ni si cambió entre leerlo y usarlo;
//   (4) sin un precio cerrado no se pasa a «Listo» (sinPrecio incluye sinMedida);
//   (5) cliente, panel, Super Admin, Soporte y El Compa leen el precio abierto con precioDe o con CITA_DESDE/CITA_HASTA, nunca el total a secas;
//   (6) «hay que verlo» en Hogar: la fila y el botón salen de visitaDe; y con las cotizaciones en pausa, cotEnPausa manda en la ficha, la página, las horas y la reserva.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCotizadoVale.cjs. Lo que pasa de verdad: pruebas/e2e/cotizado-vale.cjs.
const G = "cotizadoVale";
export const NOMBRE = G;
const OT = "apps/web/lib/oficios-texto.ts", V = "apps/web/lib/visitas.ts", S = "apps/web/lib/solicitudes.ts", SC = "apps/web/lib/solicitudes-comun.ts", CP = "apps/web/lib/cita-precio.ts", N = "apps/web/app/(app)/n/[id]/", P = "apps/web/app/(app)/pre/[num]/Solicitud.tsx";

export function cotizadoVale({ falla, sinComent, archivos }) {
  const una = (f) => sinComent(f).replace(/\s+/g, " "), si = (ok, f, msg) => { if (!ok) falla(G, f, 0, msg); };
  const ot = una(OT), v = una(V), s = una(S), sc = una(SC), cp = una(CP), of = una(`${N}Oficios.tsx`), vi = una(`${N}visita/Visita.tsx`), pg = una(`${N}visita/page.tsx`), so = una(P), env = v.slice(v.indexOf("export async function enviarVisita("));
  si(ot.includes("if (s.visita != null || seDescuenta(s.k)) return { total: lista, hasta: null, abierto: false, cot: false };")
    && ot.includes("if (cot && cot.lo > 0) return { total: cot.lo + extras, hasta: cot.hi > cot.lo ? cot.hi + extras : null, abierto: cot.hi > cot.lo || cot.ver === true, cot: true };")
    && ot.includes('abierto: s.k === "desde" || s.k === "cotiza", cot: false };'), OT, "valeCita: con cotización manda lo cotizado y los extras; un rango, «hay que verlo», «desde» y «se cotiza» quedan abiertos");
  si(ot.includes("(v.cot || v.abierto) && v.total > 0 ? { ...s, visita: v.total } : s"), OT, "paraDeposito: con precio cotizado o abierto, el depósito no pasa de lo que se sabe que va a pagar");
  si(env.includes("const vale = warr ? null : valeCita(s, calc.cents, extrasDe(calc), deCot?.cot), sd = vale ? paraDeposito(s, vale) : s;") && env.includes("if (vale?.cot) Object.assign(calc, { cents: vale.total, linea: { n: 1, unit: vale.total - extrasDe(calc) },")
    && env.indexOf("valeCita(") < env.indexOf("depositoDe(pol, sd,") && env.includes("...(vale?.abierto ? { desde: true, ...(vale.hasta != null ? { hasta: vale.hasta } : {}) } : {}),") && v.includes("cents: calc ? valeCita(P.s, calc.cents, extrasDe(calc), cot).total : null"),
    V, "la reserva y las horas guardan lo que dice valeCita: el total, la línea, el depósito, el precio abierto y su tope");
  si(env.includes("const deCot = f.pre ? await visitaDeCot(c, userId, f.pre, negocio, P.s.id) : null") && env.includes("(vale.cot || visto?.hasta !== undefined) && (visto?.hasta ?? null) !== vale.hasta") && env.includes("(puedeNoSaber(calc.u) || !!vale?.cot) && !warr")
    && env.includes("if (pre && JSON.stringify(pre.cot ?? null) !== JSON.stringify(deCot?.cot ?? null)) { await c.query(\"rollback\"); return no(PRECIO_CAMBIO.es") && env.indexOf("JSON.stringify(pre.cot ?? null)") < env.indexOf("pasarela.retener("),
    V, "se reserva lo cotizado que la pantalla enseñó, con su tope, y lo mismo que se leyó: si no, no se reserva ni se retiene nada");
  si(s.includes("const COT = `case when t.item_id = $4::bigint and") && (s.match(/\$\{VISITA_COT\} as visita, \$\{COT\} as cot/g) ?? []).length === 3, S, "lo cotizado se lee con la visita, solo para el servicio cotizado, en los tres lugares (la pantalla, el servidor y al usarla)");
  si(ot.includes('export const sinPrecio = (det: unknown): boolean => sinMedida(det) || (precioDe(det).desde && ["auto", "hogar"].includes('), OT, "sinPrecio: sin la medida, o con el precio abierto en Auto y Hogar");
  const quien = archivos.filter((f) => /^apps\/web\/.*\.(ts|tsx)$/.test(f) && !f.includes("/.next/") && /\bvaleCita\(/.test(sinComent(f))).sort().join(" ");
  si(quien === [`${N}Oficios.tsx`, `${N}visita/Visita.tsx`, OT, V].sort().join(" "), OT, `valeCita la llaman la ficha, el Booking y lib/visitas.ts, y nadie más (hoy: ${quien})`);
  si(of.includes("const vale = valeCita(s, total,") && of.includes("depositoVer(op, sDep, total,") && vi.includes("vale = valeCita(s, total, extrasC, warr ? null : pre?.cot)") && vi.includes("depositoVer(op, sDep, total,") && vi.includes("al), hasta: warr ? null : vale.hasta }"), `${N}visita/Visita.tsx`, "la ficha y el Booking enseñan lo que dice valeCita y mandan el tope que se vio");
  si(cp.includes("${o}.details->>'desde', '') = 'true' and not exists (select 1 from estimates ce where ce.operation_id = ${o}.id)") && cp.includes("case when ${CITA_DESDE(o)} and ${o}.details->>'hasta'"), CP, "CITA_DESDE y CITA_HASTA: el precio abierto hasta que hay un estimado");
  for (const f of ["admin-tx", "admin-buscar", "admin-negocio-oper", "soporte", "soporte-equipo", "mi-casa", "vehiculos", "compa/contexto-vecino"]) { const t = una(`apps/web/lib/${f}.ts`); si(t.includes('${CITA_DESDE("o")}') && t.includes('${CITA_HASTA("o")}'), `apps/web/lib/${f}.ts`, "una lista con el total de una cita dice también si su precio está abierto (CITA_DESDE y CITA_HASTA)"); }
  for (const f of ["citas", "citas-panel"]) si(una(`apps/web/lib/${f}.ts`).includes("? { desde: false, hasta: null } : precioDe(r.det))"), `apps/web/lib/${f}.ts`, "la cita del cliente y la del panel leen el precio abierto con precioDe, y con un estimado manda el estimado");
  for (const [f, t] of [["app/admin/Transacciones.tsx", "x.desde ? precioCitaL(x.total, x,"], ["app/admin/N360Oper.tsx", "x.desde ? precioCitaL(x.total, x,"], ["app/admin/SoporteAdmin.tsx", "k.op.desde ? precioCitaL(k.op.total, k.op,"], ["app/panel/Citas.tsx", "x.desde ? precioCitaL(x.total, x,"], ["app/(app)/cita/[num]/Estado.tsx", "precioCitaL(c.total, c, es)"]])
    si(una(`apps/web/${f}`).includes(t), `apps/web/${f}`, "la pantalla escribe el precio abierto con precioCitaL");
  si(sc.includes('const suya = pq ? d.reply?.visita ?? d.vista ?? d.precio : d.k === "visita" ? d.precio : null;') && so.includes("z = visitaDe(x, true), vis = z?.cents ?? 0") && so.includes('reservar(z?.svc ?? x.item ?? "", x.negocio.id)') && so.includes('visitaDe(d, s.mode === "pq")') && so.includes("dinero(ver.cents)") && so.includes("reservar(ver.svc)"),
    P, "«hay que verlo» en Hogar: la fila, el botón y el toque salen de visitaDe (el mismo servicio y su precio)");
  si(sc.includes('k === "cotiza" && pausa && !conCot;') && env.includes("if (cotEnPausa(P.s.k, !!P.x.off.cot, !!f.pre || !!f.warr)) { await c.query(\"rollback\"); return no(") && v.includes("if (cotEnPausa(P.s.k, !!P.x.off.cot, conPre)) return null;") && of.includes("(cotEnPausa(s.k, op.cotOff, pre) && !a.walk) ||") && pg.includes("if (cotEnPausa(s.k, op.cotOff, !!pre || !!warr)) redirect("),
    SC, "con las cotizaciones en pausa, lo que «Se cotiza» no se reserva: la ficha llama, la página vuelve y el servidor lo rechaza (cotEnPausa)");
}
