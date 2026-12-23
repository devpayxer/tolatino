"use client";
/* A-1, pieza 8 · El detalle de un pedido cerrado sin entregarse o cancelado (Transacciones › «Ver cierre»): quién lo cerró, el motivo, qué pasó con el dinero y las
   pruebas de «nadie abre» (Llegué, llamadas y foto). La foto se abre por la vía privada de las entregas, que deja cada vez su renglón de auditoría. */
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useE2 } from "./idioma-admin";
import { usd } from "@/lib/dinero-comun";
import type { CierreTx } from "@/lib/admin-pedidos-cierre";
import { fechaConSigla } from "@/lib/zona";

export function CierrePedido({ x, desk, onBack }: { x: CierreTx; desk: boolean; onBack: () => void }) {
  const { E2 } = useE2();
  const cuando = (iso: string | null) => (iso ? fechaConSigla(iso, E2("es-US", "en-US") === "es-US", x.tz, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
  const n = x.k === "order" ? `#${x.num}` : x.num, P = x.pruebas;
  const quien = x.por === "admin" ? E2("El equipo de To’Latino", "The To’Latino team") : x.por === "business" ? E2("El negocio", "The business") : x.por === "user" ? E2("El cliente", "The customer") : E2("El sistema", "The system");
  const ST: Record<string, string> = { held: E2("Retenido, sin soltar todavía", "Held, not released yet"), released: E2("Retención soltada", "Hold released"), captured: E2("Cobrado", "Charged"), partially_refunded: E2("Cobrado, devuelto en parte", "Charged, partly refunded"), refunded: E2("Devuelto", "Refunded"), failed: E2("Falló", "Failed") };
  const B: Bloque[] = [
    { type: "head", eye: `${E2("TRANSACCIONES", "TRANSACTIONS")} · ${x.bname.toUpperCase()}`, t: E2(`Cómo se cerró · ${n}`, `How it closed · ${n}`), s: cuando(x.cuando), onBack, h1: desk ? 26 : 22 },
    { type: "kv", items: [{ k: E2("LO CERRÓ", "CLOSED BY"), v: x.quien ? `${quien} · ${x.quien}` : quien }, { k: E2("MOTIVO", "REASON"), v: E2(x.motivo.es, x.motivo.en) }] },
    ...(x.relato?.es ? [{ type: "note" as const, tone: "ink" as const, icon: "bubble", t: E2(x.relato.es, x.relato.en ?? x.relato.es) }] : []),
    { type: "rows", k: E2("EL DINERO", "THE MONEY"), items: x.cobros.length ? x.cobros.map((c, i) => ({ key: `c${i}`, icon: "card", t: ST[c.st] ?? c.st, s: c.devuelto ? E2(`Devuelto ${usd(c.devuelto)}`, `${usd(c.devuelto)} refunded`) : "", r: usd(c.monto), compact: true, chev: false }))
      : [{ key: "c0", icon: "card", t: x.efectivo ? E2("Pagaba en efectivo: nada se cobró en la app", "Paying cash: nothing was charged in the app") : E2("Sin cobro en la app", "No charge in the app"), compact: true, chev: false }] },
    ...(P ? [{ type: "rows" as const, k: E2("PRUEBAS DE «NADIE ABRE»", "PROOF THAT NOBODY ANSWERED"), items: [
      { key: "p1", icon: "pin", t: E2("Llegué", "I’m here"), s: `${P.rep ? `${P.rep} · ` : ""}${cuando(P.llego)}`, compact: true, chev: false },
      { key: "p2", icon: "phone", t: E2("Llamadas al cliente después de llegar", "Calls to the customer after arriving"), r: String(P.llamadas), compact: true, chev: false },
      { key: "p3", icon: "image", t: E2("Foto de la puerta", "Photo of the door"), s: P.foto ? E2("Abrirla queda en la auditoría", "Opening it goes into the audit log") : E2("No hay", "None"), compact: true, chev: false }] },
      ...(P.foto ? [{ type: "acts" as const, items: [{ l: E2("Ver foto", "View photo"), v: "secondary" as const, icon: "image", onClick: () => window.open(`/api/entrega/foto/${P.foto}`, "_blank", "noopener") }] }] : [])] : []),
  ];
  return <PanelBloques bloques={B} />;
}
