import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { PaseRep } from "@/lib/repartidor-pase-comun";
import { numVisible } from "@/lib/reparto-comun";
import { usd } from "@/lib/dinero-comun";

/* repartidor2-6 · «Te pasan un pedido» (a quien lo recibe) y «Pásaselo a…» (a quien lo lleva), con los bloques del sistema. Cambia de manos solo con «Ya lo tengo». */
type Tr = (a: string, b: string) => string;
type Fn = () => void;
export function bloquesPase(a: { E2: Tr; x: PaseRep; pend: boolean; tengo: Fn; noPuedo: Fn; llamar: Fn | null }): Bloque[] {
  const { E2, x } = a, n = numVisible(x.numero), donde = x.donde ?? E2("El local", "The store");
  if (!x.entra) return [{ type: "note", tone: "warn", icon: "truck", t: E2(`Pásale ${n} a ${x.otro ?? "otra persona"} en: ${donde}. Sigue siendo tuyo hasta que confirme que lo tiene.`, `Hand ${n} to ${x.otro ?? "someone else"} at: ${donde}. It is still yours until they confirm they have it.`) }];
  return [
    { type: "head", eye: x.negocio.nombre.toUpperCase(), t: E2("Te pasan un pedido", "An order is being handed to you"), s: E2("Acéptalo cuando lo tengas en la mano, no antes.", "Confirm once it is in your hands, not before.") },
    { type: "kv", items: [{ k: E2("PEDIDO", "ORDER"), v: n }, { k: E2("TE LO DA", "FROM"), v: x.otro ?? x.negocio.nombre }, { k: E2("DÓNDE", "WHERE"), v: donde }, { k: E2("LLEVAS A", "DELIVER TO"), v: x.calle ?? "—" },
      ...(x.efectivo != null ? [{ k: E2("COBRAS EN EFECTIVO", "COLLECT IN CASH"), v: usd(x.efectivo) }] : [])] },
    ...(x.alcohol ? [{ type: "note" as const, tone: "info" as const, icon: "shield", t: E2("Lleva alcohol: tú revisas la identificación al entregar, aunque ya la hayan revisado.", "It has alcohol: you check the ID at delivery, even if it was already checked.") }] : []),
    { type: "acts", items: [{ l: E2("Ya lo tengo", "I have it"), v: "primary", icon: "check", off: a.pend, onClick: a.tengo }, { l: E2("No puedo", "I can't"), v: "secondary", off: a.pend, onClick: a.noPuedo },
      ...(a.llamar ? [{ l: E2("Llamar al negocio", "Call the business"), v: "ghost" as const, icon: "phone", onClick: a.llamar }] : [])] },
  ];
}
