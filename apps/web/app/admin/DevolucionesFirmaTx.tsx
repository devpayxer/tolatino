"use client";
/* 9w-12r1 · ADM-TX › Devoluciones por aprobar (LAUNCH «Devolución de tramo grande sin tope con segunda firma (9w-12p2)»): las devoluciones al cliente de un
   envío que pasan lo que el equipo devuelve sin segunda firma esperan aquí a OTRA persona del equipo, con cifras, filtros y cursor, como Ajustes por aprobar
   (AjustesTx). Cada una se aprueba o rechaza con nota (ConfirmarMotivo); quien la pidió o alguien del envío solo la ve, y la función y la base lo vuelven a
   exigir (decidirDevolucionFirma, devolucion_firma_puede). Compuesto con las piezas del panel (head, kpis, tabs, chips, rows, empty, acts). */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DatosDevFirma, FiltroDevFirma } from "@/lib/admin-devoluciones";
import { repDevolucionDecidir } from "./acciones-reparto";
import type { ResAdm } from "./acciones-colas";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

type EF = (es: string, en: string) => string;
const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const EST = (E2: EF): Record<string, [string, string]> => ({
  awaiting: [E2("POR APROBAR", "TO APPROVE"), "action"], approved: [E2("APROBADA", "APPROVED"), "signal"], rejected: [E2("RECHAZADA", "REJECTED"), "neutral"],
});
const SALIDA = (E2: EF): Record<string, string> => ({ pending: E2("en camino a Stripe", "on its way to Stripe"), done: E2("devuelta al cliente", "refunded to the customer"), failed: E2("Stripe no la aceptó", "Stripe did not accept it") });
const fecha = (iso: string, en = false) => new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "");

export function DevolucionesFirmaTx({ d, f }: { d: DatosDevFirma; f: FiltroDevFirma }) {
  const router = useRouter(), desk = useAncho() >= 1024, k = d.kpi, { E2 } = useE2(), en = E2("", "x") === "x", est = EST(E2), sal = SALIDA(E2);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const BASE = "/admin/transacciones/devoluciones";
  const ir = (q: Record<string, string>) => router.push(BASE + (Object.keys(q).length ? `?${new URLSearchParams(q)}` : ""));
  const hecho = (x: ResAdm) => { setToast(x.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <PanelBloques bloques={[{ type: "head", eye: E2("TRANSACCIONES", "TRANSACTIONS"), t: E2("Devoluciones por aprobar", "Refunds to approve"), onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);
  const decidir = (a: DatosDevFirma["filas"][number], aprobar: boolean) => setConf(aprobar
    ? { titulo: E2("Aprobar la devolución", "Approve the refund"), cta: E2("Aprobar y devolver", "Approve and refund"), peligro: true,
        sub: E2(`Se le devuelven ${money(a.monto)} a la tarjeta de quien pagó${a.envio ? ` (envío ${a.envio})` : ""}, ahora. Al repartidor no se le quita nada. Queda en la auditoría con tu nota.`,
          `${money(a.monto)} is refunded to the payer’s card${a.envio ? ` (delivery ${a.envio})` : ""}, now. Nothing is taken from the driver. It’s in the audit log with your note.`),
        plantillas: [E2("Revisé el envío y el motivo: está bien", "I checked the delivery and the reason: it’s fine"), E2("Confirmado con quien pagó", "Confirmed with the payer")], nota: "interna", hacer: (m) => repDevolucionDecidir(a.id, true, m) }
    : { titulo: E2("Rechazar la devolución", "Reject the refund"), cta: E2("Rechazar", "Reject"), peligro: true,
        sub: E2("No sale nada y lo cobrado se puede volver a devolver con otro motivo. Queda en la auditoría con tu nota.", "Nothing goes out and what was charged can be refunded again with another reason. It’s in the audit log with your note."),
        plantillas: [E2("El motivo no alcanza", "The reason isn’t enough"), E2("El servicio sí se dio", "The service was provided")], nota: "interna", hacer: (m) => repDevolucionDecidir(a.id, false, m) });
  const linea = (a: DatosDevFirma["filas"][number]) => {
    const pidio = `${E2("pidió", "requested by")} ${a.quien ?? E2("Equipo", "Team")} · ${fecha(a.at, en)}`;
    if (a.estado === "awaiting") return [a.nota, pidio].join(" · ");
    return [a.nota, pidio, `${a.estado === "approved" ? E2("aprobó", "approved by") : E2("rechazó", "rejected by")} ${a.decidio ?? E2("Equipo", "Team")}${a.decidido ? ` · ${fecha(a.decidido, en)}` : ""}`,
      a.notaDecision, a.salida ? sal[a.salida] : null].filter(Boolean).join(" · ");
  };
  const B: Bloque[] = [
    { type: "head", eye: E2("TRANSACCIONES", "TRANSACTIONS"), t: E2("Devoluciones por aprobar", "Refunds to approve"),
      s: E2(`Lo que el equipo devuelve de un mismo envío sin segunda firma no pasa de ${money(d.umbral)} (Configuración › Repartidor). Lo que pasa espera aquí a que OTRA persona del equipo lo apruebe: hasta entonces no sale nada.`,
        `What the team refunds from one delivery without a second signature stays within ${money(d.umbral)} (Settings › Driver). Anything above waits here for ANOTHER team member to approve it: nothing goes out until then.`),
      h1: desk ? 26 : 22 },
    { type: "tabs", items: [{ l: E2("Transacciones", "Transactions"), on: false, onClick: () => router.push("/admin/transacciones") }, { l: E2("Disputas", "Disputes"), on: false, onClick: () => router.push("/admin/transacciones/disputas") },
      { l: E2("Envíos y Mandao", "Deliveries and errands"), on: false, onClick: () => router.push("/admin/transacciones/envios") }, { l: E2("Ajustes por aprobar", "Adjustments to approve"), on: false, onClick: () => router.push("/admin/transacciones/ajustes") },
      { l: E2("Devoluciones por aprobar", "Refunds to approve"), on: true, onClick: () => router.push(BASE) }] },
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("POR APROBAR", "TO APPROVE"), v: String(k.pendientes), s: E2("esperan a otra persona", "waiting for another person"), bg: "var(--tl-ink)", fg: "var(--tl-white)", onClick: () => ir({ f: "pendientes" }) },
      { k: E2("MÁS DE 24 H", "OVER 24 H"), v: String(k.viejas), s: k.viejas ? E2("el cliente sigue esperando", "the customer is still waiting") : E2("ninguna atrasada", "none overdue"), sFg: k.viejas ? "var(--tl-danger)" : undefined, onClick: () => ir({ f: "pendientes" }) },
      { k: E2("APROBADAS 30 D", "APPROVED 30 D"), v: String(k.aprobadas), s: E2("salieron a Stripe", "went out to Stripe"), onClick: () => ir({ f: "aprobadas" }) },
      { k: E2("RECHAZADAS 30 D", "REJECTED 30 D"), v: String(k.rechazadas), s: E2("no salieron", "didn’t go out"), onClick: () => ir({ f: "rechazadas" }) },
    ] },
    { type: "chips", items: ([["pendientes", E2("Por aprobar", "To approve")], ["aprobadas", E2("Aprobadas", "Approved")], ["rechazadas", E2("Rechazadas", "Rejected")]] as const).map(([v, l]) => ({ l, v: f === v ? "selected" : "filter", onClick: () => ir({ f: v }) })) },
    d.filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: d.filas.map((a): Fila => ({
      key: `dv${a.id}`, icon: "card", t: `${money(a.monto)} · ${a.envio ? `${E2("Envío", "Delivery")} ${a.envio}` : E2("Envío", "Delivery")}`, s: linea(a),
      tag: a.estado === "awaiting" && a.mio ? E2("LA PEDISTE TÚ", "YOU REQUESTED IT") : a.estado === "awaiting" && !a.puede ? E2("LA DECIDE OTRA PERSONA", "ANOTHER PERSON DECIDES") : est[a.estado]?.[0] ?? a.estado,
      tone: (est[a.estado]?.[1] ?? "neutral") as Fila["tone"], chev: !!a.envio, onClick: a.envio ? () => router.push(`/admin/transacciones/envio/${encodeURIComponent(a.envio!.replace(/^#/, ""))}`) : undefined,
      acts: a.estado === "awaiting" && d.puedeDecidir && a.puede ? [
        { l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => decidir(a, true) },
        { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => decidir(a, false) },
      ] : undefined,
    })) } : { type: "empty", icon: "check", t: f === "pendientes" ? E2("Nada por aprobar", "Nothing to approve") : E2("Nada aquí", "Nothing here"),
      s: E2("Aquí llegan las devoluciones de un envío que pasan lo que el equipo devuelve sin segunda firma.", "Delivery refunds over what the team refunds without a second signature land here.") },
    ...(d.sigue ? [{ type: "acts" as const, items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ f, antes: d.sigue! }) }] }] : []),
  ];
  return <><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></>;
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
