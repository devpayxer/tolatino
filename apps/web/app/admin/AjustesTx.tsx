"use client";
/* 9w-12j3 · ADM-TX › Ajustes por aprobar (LAUNCH «No hay una cola global "Ajustes por aprobar"»): los ajustes al saldo de repartidores que pasaron el tope
   del día de quien los pidió, en una cola con cifras, filtros y cursor, como Disputas (DisputasTx). Cada pendiente se aprueba o rechaza con nota
   (ConfirmarMotivo, como en el 360° del repartidor); quien lo pidió solo lo ve («LO PEDISTE TÚ»), y la función lo vuelve a exigir todo (decidirAjuste).
   Compuesto con las piezas del panel (head, kpis, tabs, chips, rows, empty, acts). */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DatosAjustes, FiltroAjustes } from "@/lib/admin-ajustes";
import { repAjusteDecidir } from "./acciones-reparto";
import type { ResAdm } from "./acciones-colas";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

type EF = (es: string, en: string) => string;
const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const EST = (E2: EF): Record<string, [string, string]> => ({
  pending: [E2("POR APROBAR", "TO APPROVE"), "action"], approved: [E2("APROBADO", "APPROVED"), "signal"], rejected: [E2("RECHAZADO", "REJECTED"), "neutral"], expired: [E2("VENCIDO", "EXPIRED"), "neutral"],
});
const fecha = (iso: string, en = false) => new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "");

export function AjustesTx({ d, f }: { d: DatosAjustes; f: FiltroAjustes }) {
  const router = useRouter(), desk = useAncho() >= 1024, k = d.kpi, { E2 } = useE2(), en = E2("", "x") === "x", est = EST(E2);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const BASE = "/admin/transacciones/ajustes";
  const ir = (q: Record<string, string>) => { const x = { ...(d.repartidor ? { r: d.repartidor } : {}), ...q }; router.push(BASE + (Object.keys(x).length ? `?${new URLSearchParams(x)}` : "")); };
  const hecho = (x: ResAdm) => { setToast(x.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <PanelBloques bloques={[{ type: "head", eye: E2("TRANSACCIONES", "TRANSACTIONS"), t: E2("Ajustes por aprobar", "Adjustments to approve"), onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);
  const decidir = (a: DatosAjustes["filas"][number], aprobar: boolean) => setConf(aprobar
    ? { titulo: E2("Aprobar el ajuste", "Approve the adjustment"), cta: E2("Aprobar", "Approve"), peligro: true,
        sub: E2(`Suma ${money(a.monto)} al saldo de ${a.nombre ?? "este repartidor"} (un asiento nuevo, a tu nombre). Queda en la auditoría con tu nota.`, `Adds ${money(a.monto)} to ${a.nombre ?? "this driver"}’s balance (a new entry, under your name). It’s in the audit log with your note.`),
        plantillas: [E2("Revisé el motivo y está bien", "I checked the reason and it’s fine"), E2("Confirmado con el repartidor", "Confirmed with the driver")], nota: "interna", hacer: (m) => repAjusteDecidir(a.id, true, m) }
    : { titulo: E2("Rechazar el ajuste", "Reject the adjustment"), cta: E2("Rechazar", "Reject"), peligro: true,
        sub: E2("No entra al libro. Queda en la auditoría con tu nota.", "It doesn’t go into the ledger. It’s in the audit log with your note."),
        plantillas: [E2("El motivo no alcanza", "The reason isn’t enough"), E2("Ya se pagó por otro lado", "It was already paid another way")], nota: "interna", hacer: (m) => repAjusteDecidir(a.id, false, m) });
  const linea = (a: DatosAjustes["filas"][number]) => {
    const pidio = `${E2("pidió", "requested by")} ${a.quien ?? E2("Equipo", "Team")} · ${fecha(a.at, en)}`;
    if (a.estado === "pending") return [a.nota, pidio, `${E2("vence", "expires")} ${fecha(a.vence, en)}`].join(" · ");
    if (a.estado === "expired") return [a.nota, pidio, `${E2("venció", "expired")} ${fecha(a.decidido ?? a.vence, en)}`].join(" · ");
    return [a.nota, pidio, `${a.estado === "approved" ? E2("aprobó", "approved by") : E2("rechazó", "rejected by")} ${a.decidio ?? E2("Equipo", "Team")}${a.decidido ? ` · ${fecha(a.decidido, en)}` : ""}`, a.notaDecision].filter(Boolean).join(" · ");
  };
  const B: Bloque[] = [
    { type: "head", eye: E2("TRANSACCIONES", "TRANSACTIONS"), t: E2("Ajustes por aprobar", "Adjustments to approve"),
      s: E2("Los ajustes al saldo de un repartidor que pasan el tope del día de quien los pide no entran al libro: esperan a que OTRA persona del equipo los apruebe. Si nadie los decide en su plazo, vencen y no entran.", "Driver balance adjustments over the requester’s daily cap don’t go into the ledger: they wait for ANOTHER team member to approve them. If nobody decides them in time, they expire and don’t go in."),
      h1: desk ? 26 : 22, ...(d.repartidor ? { onBack: () => router.push(`/admin/repartidores/${d.repartidor}`) } : {}) },
    { type: "tabs", items: [{ l: E2("Transacciones", "Transactions"), on: false, onClick: () => router.push("/admin/transacciones") }, { l: E2("Disputas", "Disputes"), on: false, onClick: () => router.push("/admin/transacciones/disputas") },
      { l: E2("Envíos y Mandao", "Deliveries and errands"), on: false, onClick: () => router.push("/admin/transacciones/envios") }, { l: E2("Ajustes por aprobar", "Adjustments to approve"), on: true, onClick: () => router.push(BASE) },
      { l: E2("Devoluciones por aprobar", "Refunds to approve"), on: false, onClick: () => router.push("/admin/transacciones/devoluciones") }] },
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("POR APROBAR", "TO APPROVE"), v: String(k.pendientes), s: E2("esperan a otra persona", "waiting for another person"), bg: "var(--tl-ink)", fg: "var(--tl-white)", onClick: () => ir({ f: "pendientes" }) },
      { k: E2("VENCEN HOY", "EXPIRE TODAY"), v: String(k.vencenHoy), s: k.vencenHoy ? E2("decide antes de 24 h", "decide within 24 h") : E2("ninguno cerca del plazo", "none near the deadline"), sFg: k.vencenHoy ? "var(--tl-danger)" : undefined, onClick: () => ir({ f: "pendientes" }) },
      { k: E2("APROBADOS 30 D", "APPROVED 30 D"), v: String(k.aprobados), s: E2("entraron al libro", "went into the ledger"), onClick: () => ir({ f: "aprobados" }) },
      { k: E2("RECHAZADOS O VENCIDOS 30 D", "REJECTED OR EXPIRED 30 D"), v: String(k.cerrados), s: E2("no entraron al libro", "didn’t go into the ledger"), onClick: () => ir({ f: "rechazados" }) },
    ] },
    { type: "chips", items: ([["pendientes", E2("Por aprobar", "To approve")], ["aprobados", E2("Aprobados", "Approved")], ["rechazados", E2("Rechazados", "Rejected")], ["vencidos", E2("Vencidos", "Expired")]] as const).map(([v, l]) => ({ l, v: f === v ? "selected" : "filter", onClick: () => ir({ f: v }) })) },
    d.filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: d.filas.map((a): Fila => ({
      key: `aj${a.id}`, icon: "dollar", t: `+${money(a.monto)} · ${a.nombre ?? E2("Repartidor", "Driver")}`, s: linea(a),
      tag: a.estado === "pending" && a.mio ? E2("LO PEDISTE TÚ", "YOU REQUESTED IT") : a.estado === "pending" && a.suyo ? E2("ES TU CUENTA", "IT’S YOUR ACCOUNT") : est[a.estado]?.[0] ?? a.estado,
      tone: (est[a.estado]?.[1] ?? "neutral") as Fila["tone"], chev: true, onClick: () => router.push(`/admin/repartidores/${a.repartidor}`),
      acts: a.estado === "pending" && d.puedeDecidir && !a.mio && !a.suyo ? [
        { l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => decidir(a, true) },
        { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => decidir(a, false) },
      ] : undefined,
    })) } : { type: "empty", icon: "check", t: f === "pendientes" ? E2("Nada por aprobar", "Nothing to approve") : E2("Nada aquí", "Nothing here"),
      s: E2("Aquí llegan los ajustes que pasan el tope del día de quien los pide (Configuración › Repartidor).", "Adjustments over the requester’s daily cap land here (Settings › Driver).") },
    ...(d.sigue ? [{ type: "acts" as const, items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ f, antes: d.sigue! }) }] }] : []),
  ];
  return <><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></>;
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
