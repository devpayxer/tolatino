"use client";
/* BO (11 dic) · Super Admin › Planes › Márgenes: por ciudad, la comisión al negocio (pedidos de comida y del mercado), el cargo de servicio al cliente
   (%, mínimo, máximo), el pedido pequeño (umbral y monto) y el tope de DoorDash que cubre el negocio (preparado para el bloque de Drive).
   Versionado: cada cambio es una regla nueva con motivo y auditoría; aplica a los pedidos nuevos y se ve desde cuándo rige; la comisión cambia a 30 días.
   La pantalla NO calcula dinero: el ejemplo de un pedido de $21.19 lo calcula el servidor (margenSimular) y los valores se escriben como texto que el
   servidor lee con la regla estricta (dos decimales como mucho). Compuesta con PanelBloques (chips, kv, field, rows, note, acts) y ConfirmarMotivo. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { EjemploMargen, ValoresMargen, VistaMargenes } from "@/lib/margenes";
import { margenAnular, margenGuardar, margenSimular, type MargenTexto } from "./acciones-planes";
import { ConfirmarMotivo, Toast, useToast, type Confirmar } from "./Colas";
import type { ResAdm } from "./acciones-colas";
import { useE2 } from "./idioma-admin";
import { usd } from "@/lib/dinero-comun";

const dos = (c: number) => (c / 100).toFixed(2).replace(/\.00$/, "");
const pct = (bp: number) => `${dos(bp)} %`;
const aTexto = (v: ValoresMargen): MargenTexto => ({ comisionBp: dos(v.comisionBp), servicioBp: dos(v.servicioBp), servicioMin: (v.servicioMin / 100).toFixed(2), servicioMax: (v.servicioMax / 100).toFixed(2),
  pequenoBajo: (v.pequenoBajo / 100).toFixed(2), pequenoCargo: (v.pequenoCargo / 100).toFixed(2), driveTope: (v.driveTope / 100).toFixed(2) });

export function Margenes({ v, desk, aprobarDinero }: { v: VistaMargenes; desk: boolean; aprobarDinero: boolean }) {
  const router = useRouter(), { E2 } = useE2();
  const [t, setT] = useState<MargenTexto>(aTexto(v.vigente)), [ej, setEj] = useState<EjemploMargen>(v.ejemplo), [err, setErr] = useState<string | null>(null);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  useEffect(() => { setT(aTexto(v.vigente)); setEj(v.ejemplo); setErr(null); }, [v]);
  const puede = v.puedeCambiar && aprobarDinero;
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const sucio = JSON.stringify(t) !== JSON.stringify(aTexto(v.vigente));
  const calcular = async () => { const r = await margenSimular(t); if (r.ok) { setEj(r.ejemplo); setErr(null); } else setErr(r.mensaje); };
  if (conf) return (<div style={{ display: "flex", flexDirection: "column", gap: 14 }}><ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} /><Toast t={toast} desk={desk} /></div>);

  const V = v.vigente, P = v.programada;
  const linea = (x: ValoresMargen) => E2(`comisión ${pct(x.comisionBp)} · servicio ${pct(x.servicioBp)} (${usd(x.servicioMin)}–${usd(x.servicioMax)}) · pequeño ${usd(x.pequenoCargo)} bajo ${usd(x.pequenoBajo)}`,
    `commission ${pct(x.comisionBp)} · service ${pct(x.servicioBp)} (${usd(x.servicioMin)}–${usd(x.servicioMax)}) · small ${usd(x.pequenoCargo)} under ${usd(x.pequenoBajo)}`);
  const campo = (k: keyof MargenTexto, l: string, suf: "%" | "$", help?: string): Bloque => ({ type: "field", k: l, val: t[k], onChange: (x: string) => setT((a) => ({ ...a, [k]: x.slice(0, 9) })), im: "decimal", max: 9,
    ...(suf === "$" ? { pre: "$" } : { suf: "%" }), ...(help ? { help } : {}) });
  const B: Bloque[] = [
    { type: "note", tone: "info", icon: "info", t: E2("Lo que To’Latino gana de cada pedido con tarjeta, por ciudad: la comisión que paga el negocio y el cargo de servicio que paga el cliente (va entero a To’Latino; en efectivo o en el local no se cobra). Un cambio es una regla nueva con motivo y queda en la auditoría; aplica solo a pedidos nuevos. Un cambio de la comisión rige a 30 días.",
      "What To’Latino earns from each card order, per city: the commission the business pays and the service fee the customer pays (it all goes to To’Latino; cash or pay-at-store orders aren’t charged). A change is a new rule with a reason and stays in the audit log; it only applies to new orders. A commission change takes effect in 30 days.") },
    ...(v.ciudades.length > 1 ? [{ type: "chips" as const, k: E2("CIUDAD", "CITY"), items: v.ciudades.map((c) => ({ l: c.nombre, v: c.id === v.ciudad ? "selected" : "filter", onClick: () => router.push(`/admin/planes?tab=mar&ciudad=${c.id}`) })) }] : []),
    { type: "group", k: E2("LO QUE RIGE AHORA", "WHAT APPLIES NOW"), first: true },
    { type: "kv", cols: desk ? 3 : 2, items: [
      { k: E2("COMISIÓN AL NEGOCIO", "BUSINESS COMMISSION"), v: pct(V.comisionBp) },
      { k: E2("CARGO DE SERVICIO", "SERVICE FEE"), v: `${pct(V.servicioBp)} · ${usd(V.servicioMin)}–${usd(V.servicioMax)}` },
      { k: E2("PEDIDO PEQUEÑO", "SMALL ORDER"), v: E2(`${usd(V.pequenoCargo)} bajo ${usd(V.pequenoBajo)}`, `${usd(V.pequenoCargo)} under ${usd(V.pequenoBajo)}`) },
      { k: E2("TOPE DE DOORDASH (NEGOCIO)", "DOORDASH CAP (BUSINESS)"), v: E2(`${usd(V.driveTope)} · se conecta con Drive`, `${usd(V.driveTope)} · connects with Drive`) },
      { k: E2("DESDE", "SINCE"), v: V.desde ?? E2("De fábrica (decisión BO)", "Default (decision BO)") },
    ] },
    ...(P ? [{ type: "rows" as const, k: E2("CAMBIO PROGRAMADO", "SCHEDULED CHANGE"), items: [{ key: `p-${P.id}`, icon: "calendar", t: E2(`Rige desde el ${P.desde}`, `Takes effect on ${P.desde}`), s: `${linea(P)} · ${P.motivo} · ${P.quien}`,
      tag: E2("PROGRAMADO", "SCHEDULED"), tone: "action", chev: false,
      acts: puede ? [{ l: E2("Anular", "Cancel"), v: "secondary", onClick: () => setConf({ titulo: E2("Anular el cambio programado", "Cancel the scheduled change"), cta: E2("Anular", "Cancel it"), peligro: true,
        sub: E2("Sigue lo que rige ahora. Queda en la auditoría.", "What applies now stays. It goes in the audit log."), plantillas: [E2("Se programó por error.", "It was scheduled by mistake."), E2("Lo decidió el fundador.", "The founder decided it.")],
        nota: "interna", hacer: (m) => margenAnular(v.ciudad, P.id, m) }) }] : undefined }] }] : []),
    { type: "group", k: E2(`EJEMPLO · PEDIDO DE ${usd(ej.subtotal)} CON TARJETA`, `EXAMPLE · ${usd(ej.subtotal)} CARD ORDER`) },
    { type: "kv", cols: desk ? 3 : 2, items: [
      { k: E2("EL CLIENTE PAGA", "CUSTOMER PAYS"), v: usd(ej.total) },
      { k: E2("COMISIÓN", "COMMISSION"), v: usd(ej.comision) },
      { k: E2("CARGO DE SERVICIO", "SERVICE FEE"), v: usd(ej.servicio + ej.pequeno) },
      { k: E2("STRIPE (ESTIMADO)", "STRIPE (ESTIMATE)"), v: `−${usd(ej.stripe)}` },
      { k: E2("LE QUEDA A TO’LATINO", "TO’LATINO KEEPS"), v: usd(ej.queda), fg: ej.queda < 0 ? "var(--tl-danger)" : undefined },
    ] },
    { type: "note", tone: "ink", icon: "info", t: E2("Para recoger, sin impuesto ni propina. Stripe: 2.9 % + 30 ¢ del total cobrado. Lo calcula el servidor con los valores de arriba.", "Pickup, no tax or tip. Stripe: 2.9% + 30¢ of the total charged. The server calculates it with the values above.") },
  ];
  if (puede) B.push(
    { type: "group", k: E2("CAMBIAR", "CHANGE") },
    campo("comisionBp", E2("COMISIÓN AL NEGOCIO (0 A 30)", "BUSINESS COMMISSION (0 TO 30)"), "%", E2("Pedidos de comida y del mercado. Un cambio rige a 30 días.", "Food and market orders. A change takes effect in 30 days.")),
    campo("servicioBp", E2("CARGO DE SERVICIO (0 A 15)", "SERVICE FEE (0 TO 15)"), "%", E2("Del subtotal (menos el cupón del negocio). Solo con tarjeta.", "Of the subtotal (minus the business coupon). Card only.")),
    campo("servicioMin", E2("MÍNIMO DEL CARGO DE SERVICIO", "SERVICE FEE MINIMUM"), "$"),
    campo("servicioMax", E2("MÁXIMO DEL CARGO DE SERVICIO", "SERVICE FEE MAXIMUM"), "$"),
    campo("pequenoBajo", E2("PEDIDO PEQUEÑO: SUBTOTAL MENOR DE", "SMALL ORDER: SUBTOTAL UNDER"), "$"),
    campo("pequenoCargo", E2("CARGO DE PEDIDO PEQUEÑO", "SMALL ORDER FEE"), "$"),
    campo("driveTope", E2("TOPE DE DOORDASH QUE CUBRE EL NEGOCIO (HASTA $15)", "DOORDASH CAP THE BUSINESS COVERS (UP TO $15)"), "$", E2("Preparado: se usa cuando se conecte DoorDash Drive.", "Prepared: used once DoorDash Drive is connected.")),
    ...(err ? [{ type: "note" as const, tone: "warn" as const, icon: "warning", t: err }] : []),
    { type: "acts", items: [
      { l: E2("Calcular el ejemplo", "Calculate the example"), v: "secondary", onClick: () => { void calcular(); } },
      { l: E2("Guardar…", "Save…"), v: "action", off: !sucio, onClick: () => setConf({ titulo: E2(`Nuevos márgenes · ${v.ciudades.find((c) => c.id === v.ciudad)?.nombre ?? v.ciudad}`, `New margins · ${v.ciudades.find((c) => c.id === v.ciudad)?.nombre ?? v.ciudad}`),
        cta: E2("Guardar", "Save"), sub: E2("Aplica a los pedidos nuevos; los de antes no cambian. Si cambia la comisión, rige a 30 días. Queda en la auditoría con tu nombre.", "It applies to new orders; earlier ones don’t change. If the commission changes, it takes effect in 30 days. It goes in the audit log with your name."),
        plantillas: [E2("Decisión del fundador.", "Founder’s decision."), E2("Ajuste por costos de Stripe.", "Adjustment for Stripe costs."), E2("Promoción de apertura en la ciudad.", "City launch promotion.")],
        nota: "interna", hacer: (m) => margenGuardar(v.ciudad, t, m, V.id) }) },
      { l: E2("Descartar", "Discard"), v: "secondary", off: !sucio, onClick: () => { setT(aTexto(V)); setEj(v.ejemplo); setErr(null); } },
    ] });
  else B.push({ type: "note", tone: "ink", icon: "lock", t: !v.abierta ? E2("Esta ciudad todavía no está abierta: sus márgenes no se cambian.", "This city isn’t open yet: its margins can’t be changed.") : E2("Cambiar los márgenes pide el permiso de dinero (Planes › aprobar y Transacciones › aprobar).", "Changing margins needs the money permission (Plans › approve and Transactions › approve).") });
  B.push({ type: "rows", k: E2("HISTORIA", "HISTORY"), items: v.historial.length ? v.historial.map((h) => ({ key: h.id, icon: "dollar", t: `${E2("Desde", "From")} ${h.desde}`, s: `${linea(h)} · ${h.motivo} · ${h.quien} · ${E2("hecho", "made")} ${h.cuando}`,
    tag: h.anulada ? E2("ANULADO", "CANCELED") : h.rige ? E2("RIGE", "IN EFFECT") : h.programada ? E2("PROGRAMADO", "SCHEDULED") : E2("ANTERIOR", "PREVIOUS"), tone: h.rige ? "signal" : h.programada && !h.anulada ? "action" : "neutral", chev: false, compact: true }))
    : [{ key: "fabrica", icon: "dollar", t: E2("De fábrica", "Default"), s: E2("Sin cambios todavía en esta ciudad: rige lo que decidió el fundador (BO).", "No changes yet in this city: the founder’s decision (BO) applies."), chev: false, compact: true }] });
  return (<div style={{ display: "flex", flexDirection: "column", gap: 14 }} data-margenes={v.ciudad}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>);
}
