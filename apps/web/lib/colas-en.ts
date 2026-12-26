/* 25 dic · El inglés de los renglones de Colas (lib/admin-colas.ts › listaCasos): los mismos motivos y las mismas claves que sus listas en español, sin servidor ni base. */
import { REP } from "./moderacion-comun";

export const INCIDENCIA_EN: Record<string, string> = { accidente: "Accident", codigo: "Customer code", reclamo: "Claim", otro: "Incident", ubicacion: "Location that does not match" };
export const CHAT_EN: Record<string, string> = { spam: "Spam or advertising", off: "Offensive or threatening", pii: "Asks for data or money", otro: "Something else", compa: "An El Compa reply" };
export const DM_EN: Record<string, string> = { acoso: "Harassment or threats", spam: "Spam or sales", priv: "Asks for or shares private data", otro: "Something else" };
export const ESTAFA_EN: Record<string, string> = { ver: "They were charged to see the property", mudar: "They were asked for more than advertised to move in", cobro: "They were asked for money for the help" };
export const CAMBIO_EN: Record<string, string> = { deleteUser: "Delete account", mergeUser: "Merge accounts", mergeBiz: "Merge businesses", changeCategory: "Category change", transferOwner: "Transfer owner" };
export const FOTO_EN: Record<string, string> = { no_es: "Not from this business", inapropiado: "Inappropriate content", datos: "Shows personal data", spam: "It's advertising or spam", otro: "Other reason" };
export const AYUDA_EN: Record<string, string> = { appointment: "Help with an appointment", hold: "Help with a purchase", market_order: "Help with a market order", party: "Help with a party", trip: "Help with a trip", night: "Help with a night out", enrollment: "Help with an enrollment", visit: "Help with a visit", order: "Help with an order", tickets: "Help with a ticket order" };
export const RESENA_EN: Record<string, string> = { fake: "Fake review", off: "Offensive", pii: "Personal data", spam: "Spam or advertising", coi: "Written by the owner or a competitor", otro: "Other reason", negocio: "The business asked for a review" };
const REGLA_EN: Record<string, string> = { phone: "Phone number", pii: "Where someone lives", spam: "Repeated", hate: "Discriminatory language", rev5: "Review burst", img: "Photo", autohide: "Auto-hidden", red: "Possible account network", estafa: "Possible scam", migra: "Immigration", autolesion: "Self-harm", evt: "Events signal", vivienda: "Fair housing", foto1: "Photos · own model", foto2: "Photos · second opinion", foto3: "Photos · reports", foto4: "Photos · confidence" };
const REP_EN: Record<string, string> = Object.fromEntries(REP.map(([k, l]) => [k, l.en]));

/* Lo mismo que subCom de lib/admin-colas.ts, en inglés. */
export function subComEn(n: number, reason: string | null, flag: string | null) {
  const [r, ...d] = (flag ?? "").split("|");
  const rep = n ? `${REP_EN[reason ?? "otro"] ?? "Other reason"}${n > 1 ? ` · ${n} reports` : ""}` : "";
  return [rep, flag ? `Rule: ${REGLA_EN[r!] ?? r} · ${d.join("|").slice(0, 80)}` : ""].filter(Boolean).join(" · ") || "Report";
}
