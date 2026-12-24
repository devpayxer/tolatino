"use client";
/* 9dd-10 · «Por firmar» en Colas (k.queue === "firmar"): la liberación a dos firmas de una entrega de DoorDash que quedó en soporte
   (lib/drive-liberar.ts) y espera su segunda firma. Se compone con las piezas de siempre (PanelBloques, ConfirmarMotivo): nota, datos, filas y acciones.
   Firma solo quien nombró la primera persona, con su sesión; la acción es la de Transacciones › DoorDash (driveLiberar) y el servidor vuelve a exigir
   todo (permiso de dinero, ciudad, que no sea su pedido ni su negocio, las dos personas distintas). La pantalla solo ofrece lo que él aceptaría. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import { driveLiberar } from "./acciones-drive";
import type { Confirmar } from "./Colas";
import { fechaCasa, fechaConSigla } from "@/lib/zona";

type EF = (es: string, en: string) => string;
const ES: EF = (es) => es;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };
type Ctx = { setConf: (c: Confirmar) => void; abrir: (h: string) => void; E2?: EF };
const DIA_HORA: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };
const cuando = (d: string, en: boolean) => fechaCasa(d, !en, DIA_HORA);

export function tituloDrive(k: Caso, E2: EF = ES): string | null {
  if (k.queue === "firmar") return E2(`Por firmar · ${k.negocio?.name ?? ""}`, `To sign · ${k.negocio?.name ?? ""}`);
  return null;
}
export function cuerpoDrive(k: Caso, x: Ctx): { bloques: Bloque[]; acts: Acc[] } | null {
  if (k.queue !== "firmar" || !("firmar" in k)) return null;
  const E2 = x.E2 ?? ES, en = E2("", "x") === "x", f = k.firmar;
  if (!f) return { bloques: [{ type: "empty", icon: "edit", t: E2("Esa firma ya no vale", "That signature is no longer valid"), s: E2("Pasó de 24 horas, o la entrega ya no está en soporte. Si hace falta, se vuelve a empezar desde la entrega.", "It went over 24 hours, or the delivery is no longer in support. If needed, start again from the delivery.") }], acts: [] };
  const puede = "puedeFirmar" in k && !!k.puedeFirmar;
  const aviso = f.suya ? E2(`Tú firmaste para liberarla. Falta la firma de ${f.para}, con su sesión: no puedes firmar las dos.`, `You signed to release it. ${f.para}'s signature is missing, with their session: you cannot sign both.`)
    : f.mia ? E2(`${f.quien} firmó para liberarla y te nombró a ti. Firma solo si DoorDash confirmó, por teléfono o con su soporte, que no tiene la entrega.`, `${f.quien} signed to release it and named you. Sign only if DoorDash confirmed, by phone or with their support, that it does not have the delivery.`)
    : E2(`${f.quien} firmó para liberarla y nombró a ${f.para}. Solo ${f.para} puede completar la firma, con su sesión: a ti no te toca nada.`, `${f.quien} signed to release it and named ${f.para}. Only ${f.para} can complete the signature, with their session: nothing is needed from you.`);
  const bloques: Bloque[] = [
    { type: "note", tone: f.mia ? "danger" : "warn", icon: "edit", t: aviso },
    { type: "kv", cols: 2, items: [{ k: E2("PEDIDO", "ORDER"), v: `#${f.numero}` }, { k: E2("EN SOPORTE DESDE", "IN SUPPORT SINCE"), v: f.soporteDesde ? fechaConSigla(f.soporteDesde, !en, f.tz, DIA_HORA) : "—" },
      { k: E2("FIRMÓ", "SIGNED"), v: `${f.quien} · ${cuando(f.desde, en)}` }, { k: E2("NOMBRÓ A", "NAMED"), v: f.para }, { k: E2("LA FIRMA VALE HASTA", "THE SIGNATURE IS VALID UNTIL"), v: cuando(f.vence, en) }] },
    ...(f.motivo ? [{ type: "rows", k: E2(`MOTIVO DE ${f.quien.toUpperCase()}`, `${f.quien.toUpperCase()}'S REASON`), items: [{ key: "m", icon: "chat", t: f.motivo, compact: true }] } as Bloque] : []),
  ];
  const acts: Acc[] = [
    ...(puede ? [{ l: E2("Firmar y liberar", "Sign and release"), v: "danger", icon: "edit", onClick: () => x.setConf({
      titulo: E2(`DoorDash confirmó que no la tiene · #${f.numero}`, `DoorDash confirmed it does not have it · #${f.numero}`), cta: E2("Firmar y liberar", "Sign and release"), peligro: true,
      sub: E2(`${f.quien} ya firmó y te nombró. Con tu firma la entrega sale de soporte y el pedido vuelve al panel del negocio. El motivo es de 10 a 200 letras; queda en la auditoría con las dos firmas.`, `${f.quien} already signed and named you. With your signature the delivery leaves support and the order goes back to the business dashboard. The reason is 10 to 200 characters; it stays in the audit log with both signatures.`),
      plantillas: [E2("DoorDash confirmó por teléfono que no tiene la entrega", "DoorDash confirmed by phone that it does not have the delivery"), E2("El soporte de DoorDash confirmó que la entrega no existe allá", "DoorDash support confirmed the delivery does not exist there")],
      nota: "interna", hacer: (m) => driveLiberar(f.entrega, m, f.quienId) }) }] : []),
    { l: E2("Ver la entrega en DoorDash", "See the delivery in DoorDash"), icon: "truck", onClick: () => x.abrir("/admin/transacciones/doordash?tab=soporte") },
  ];
  return { bloques, acts };
}
