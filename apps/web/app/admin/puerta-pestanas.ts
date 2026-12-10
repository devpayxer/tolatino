/* 9a-adm · Las pestañas de Eventos y boletos que ven las pantallas de la puerta (Modo puerta, Incidencias de puerta, Auditoría): una sola lista, en los dos idiomas. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";

export function pestanasPuerta(E2: (es: string, en: string) => string, on: "puerta" | "inc", ir: (href: string) => void, abiertas?: number): Bloque {
  return { type: "tabs", items: [
    { l: E2("Eventos", "Events"), on: false, onClick: () => ir("/admin/eventos") }, { l: E2("Buscar boleto", "Find a ticket"), on: false, onClick: () => ir("/admin/eventos?tab=bol") },
    { l: E2("Modo puerta", "Door mode"), on: on === "puerta", onClick: () => ir("/admin/eventos/puerta") },
    { l: E2("Incidencias de puerta", "Door incidents"), n: abiertas ? String(abiertas) : undefined, on: on === "inc", onClick: () => ir("/admin/eventos/puerta/incidencias") },
    { l: E2("Organizadores", "Organizers"), on: false, onClick: () => ir("/admin/eventos?tab=org") }] };
}
