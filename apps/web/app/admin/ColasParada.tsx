"use client";
/* DO-3 (decisión 6) · En Colas, dentro de «Ayuda con pedidos y citas»: a quién hay que llamar porque su cita de hoy con un consultorio se canceló y no lo ha abierto en la app
   (lib/salud-parada.ts). Con las piezas de siempre. Enseña el nombre y la hora: ni el servicio, ni el motivo de la cita, ni el seguro. El teléfono se ve en su 360°, como siempre. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import { paradaLlamada } from "./acciones-negocios";
import type { Confirmar } from "./Colas";

type EF = (es: string, en: string) => string;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };

export const tituloParada = (k: Caso, E2: EF): string | null => ("paradas" in k ? E2(`Avisar por teléfono · ${k.negocio?.name ?? ""}`, `Call to let them know · ${k.negocio?.name ?? ""}`) : null);
export function cuerpoParada(k: Caso, x: { setConf: (c: Confirmar) => void; usuario: (id: string) => void; E2: EF }): { bloques: Bloque[]; acts: Acc[] } | null {
  if (!("paradas" in k) || !k.paradas) return null;
  const { E2 } = x, L = k.paradas;
  if (!L.length) return { bloques: [{ type: "empty", icon: "check", t: E2("Ya no falta nadie", "No one left to call"), s: E2("Todas las personas de hoy ya lo saben.", "Everyone booked today already knows.") }], acts: [] };
  return {
    bloques: [
      { type: "note", tone: "warn", icon: "phone", t: E2("Su cita de hoy se canceló y no lo han abierto en la app. Llámales antes de su hora. Di que el consultorio no puede atender ese día, que no es por algo que hicieron, y ofréceles buscar otro. No digas por qué.", "Their appointment today was cancelled and they have not opened it in the app. Call them before their time. Say the office cannot see patients that day, that it is not because of anything they did, and offer to find another one. Do not say why.") },
      { type: "rows", k: E2("POR LLAMAR · PRIMERO QUIEN VA ANTES", "TO CALL · EARLIEST FIRST"), items: L.map((p) => ({ key: p.num, icon: "phone", t: `${p.hora} · ${p.quien}`, s: E2(`Cita #${p.num} · abre su ficha para ver el teléfono`, `Appointment #${p.num} · open their page for the phone`), chev: true, onClick: () => x.usuario(p.uid) })) },
    ] as Bloque[],
    acts: L.slice(0, 12).map((p) => ({ l: E2(`Ya hablé con ${p.quien}`, `I talked to ${p.quien}`), icon: "check", onClick: () => x.setConf({ titulo: E2(`${p.quien} · ${p.hora}`, `${p.quien} · ${p.hora}`), cta: E2("Guardar", "Save"),
      sub: E2("Sale de la lista. Queda en la auditoría con tu nombre.", "They leave the list. It stays in the audit log with your name."),
      plantillas: [E2("Contestó y ya lo sabe", "They answered and know"), E2("Le dejé un mensaje de voz", "I left a voice message"), E2("Contestó alguien de su casa y le avisa", "Someone at home answered and will tell them")], nota: "interna", hacer: (m) => paradaLlamada(k.id, p.num, m) }) })),
  };
}
