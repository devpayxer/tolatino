"use client";
/* 9al-13 · Super Admin › Colas › Constancias RAMP (plan docs/diseno/plan/alcohol.md §7.2 «Repartidores › constancias RAMP»), con los bloques del sistema como
   Colas › Repartidores (papeles): «Ver» abre el archivo con un enlace de 5 minutos que queda en la auditoría; aprobar y rechazar (con el motivo que ve el
   negocio y el repartidor) y revocar una aprobada, con nota interna. Comparado con DoorDash (el certificado de alcohol lo revisa DoorDash antes de dejar
   recibir esos pedidos) e Instacart (la capacitación de alcohol habilita los pedidos con alcohol y se puede quitar). */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { RampFila } from "@/lib/alcohol-ramp";
import type { ResAdm } from "./acciones-colas";
import { rampEnlace, rampRevisar, rampRevocar } from "./acciones-ramp";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { cuandoDlv } from "./Repartidores";
import { fechaCorta } from "./Reparto9w";
import { useE2 } from "./idioma-admin";

type Ciu = Record<string, string>;
export function RampPorRevisar({ vista, filas, mas, rechazos, puedeRevisar, ciu = {} }: { vista: "revision" | "aprobadas"; filas: RampFila[]; mas: string | null; rechazos: { k: string; es: string; en: string }[]; puedeRevisar: boolean; ciu?: Ciu }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const ver = async (id: string) => { const r = await rampEnlace(id); if (r.ok) window.open(r.url, "_blank", "noopener"); else setToast(r.mensaje); };
  const quien = (d: RampFila) => `${d.repartidor} · ${d.negocio}`;
  const aprobar = (d: RampFila) => setConf({ titulo: E2(`Aprobar constancia RAMP · ${quien(d)}`, `Approve RAMP certificate · ${quien(d)}`), cta: E2("Aprobar", "Approve"),
    sub: E2(`Vence el ${fechaCorta(d.vence)}. Desde que la apruebes puede llevar alcohol de ${d.negocio}; deja de poder solo al vencer. Tu nota queda en la auditoría.`, `Expires ${fechaCorta(d.vence, true)}. Once approved they can carry ${d.negocio}’s alcohol; it stops on its own when it expires. Your note stays in the audit log.`),
    plantillas: [E2("Se lee bien, está vigente y es de esta persona", "Legible, current and belongs to this person"), E2("Coincide con el registro del PLCB", "Matches the PLCB record")], nota: "interna", hacer: (m) => rampRevisar(d.id, true, null, m) });
  const rechazar = (d: RampFila) => setConf({ titulo: E2(`Rechazar constancia RAMP · ${quien(d)}`, `Reject RAMP certificate · ${quien(d)}`), cta: E2("Rechazar", "Reject"), peligro: true,
    sub: E2("Elige el motivo: es lo que ven el negocio y el repartidor. Con «Protección de menores» ven el motivo general y el caso pasa a un Admin. Tu nota queda en la auditoría.", "Choose the reason: it is what the business and the driver see. With “Child protection” they see the general reason and the case goes to an Admin. Your note stays in the audit log."),
    elegir: { label: E2("MOTIVO PARA EL NEGOCIO Y EL REPARTIDOR", "REASON FOR THE BUSINESS AND THE DRIVER"), items: rechazos.map((r) => ({ k: r.k, l: en ? r.en : r.es })) },
    plantillas: [E2("Revisado contra la foto", "Checked against the photo")], nota: "interna", hacer: (m, e) => rampRevisar(d.id, false, e, m) });
  const revocar = (d: RampFila) => setConf({ titulo: E2(`Revocar constancia RAMP · ${quien(d)}`, `Revoke RAMP certificate · ${quien(d)}`), cta: E2("Revocar", "Revoke"), peligro: true,
    sub: E2("Desde ya no lleva alcohol de ese negocio (los viajes que ya salieron siguen). Tu nota queda en la auditoría.", "From now on they don’t carry that business’s alcohol (trips already out continue). Your note stays in the audit log."),
    plantillas: [E2("La constancia resultó falsa", "The certificate turned out to be fake"), E2("El PLCB la anuló", "The PLCB voided it")], nota: "interna", hacer: (m) => rampRevocar(d.id, m) });
  const rev = vista === "revision";
  const B: Bloque[] = [
    { type: "head", eye: E2("COLAS · ALCOHOL", "QUEUES · ALCOHOL"), t: E2("Constancias RAMP", "RAMP certificates"), s: E2("La capacitación RAMP del PLCB de quien entrega alcohol por un negocio. Sin una aprobada y vigente, ese repartidor no recibe pedidos con alcohol. «Ver» abre el archivo con un enlace de 5 minutos que queda en la auditoría; el archivo nunca sale en un aviso ni lo ve el negocio.", "The PLCB RAMP training of whoever delivers alcohol for a business. Without an approved, current one, that driver gets no alcohol orders. “See” opens the file with a 5-minute link that is recorded in the audit log; the file never goes in a notice and the business never sees it."), onBack: () => router.push("/admin/colas"), h1: desk ? 26 : 22 },
    { type: "tabs", items: [{ l: E2("Por revisar", "To review"), on: rev, onClick: () => router.push("/admin/colas/ramp") }, { l: E2("Aprobadas", "Approved"), on: !rev, onClick: () => router.push("/admin/colas/ramp?vista=aprobadas") }] },
  ];
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((d): Fila => ({ key: d.id, icon: "shield", t: quien(d),
    s: [ciu[d.ciudad] ?? d.ciudad.toUpperCase(), E2(`vence ${fechaCorta(d.vence)}`, `expires ${fechaCorta(d.vence, true)}`), E2(`subida ${cuandoDlv(d.subida, en)}`, `uploaded ${cuandoDlv(d.subida, en)}`)].join(" · "),
    tag: rev ? E2("POR REVISAR", "TO REVIEW") : d.vigente ? E2("APROBADA", "APPROVED") : E2("VENCIDA", "EXPIRED"), tone: rev ? "action" : d.vigente ? "signal" : "danger", chev: false,
    acts: puedeRevisar ? (rev ? [{ l: E2("Ver", "See"), v: "secondary", icon: "image", onClick: () => { void ver(d.id); } }, { l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => aprobar(d) }, { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => rechazar(d) }]
      : [{ l: E2("Ver", "See"), v: "secondary", icon: "image", onClick: () => { void ver(d.id); } }, { l: E2("Revocar", "Revoke"), v: "danger", icon: "close", onClick: () => revocar(d) }]) : undefined })) }
    : { type: "empty", icon: "check", t: rev ? E2("Nada por revisar", "Nothing to review") : E2("Ninguna aprobada", "None approved"), s: rev ? E2("Cuando un negocio suba la constancia de su repartidor, llega aquí.", "When a business uploads its driver’s certificate, it arrives here.") : E2("Las aprobadas salen aquí, las que vencen antes primero.", "Approved ones show here, soonest to expire first.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/colas/ramp?${rev ? "" : "vista=aprobadas&"}despues=${encodeURIComponent(mas)}`) }] });
  if (!puedeRevisar) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Tu rol ve la cola, pero no abre las constancias ni las aprueba, rechaza o revoca: eso lo hace quien las revisa.", "Your role sees the queue but does not open, approve, reject or revoke certificates: whoever reviews them does.") });
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo objeto={E2("Constancia RAMP", "RAMP certificate")} c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
}
