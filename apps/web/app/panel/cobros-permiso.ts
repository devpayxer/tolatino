/* 23 dic · Seguridad · S-50 · Cancelar algo con dinero que devolver pide «Cobros» (lib/devolucion-cancelar › faltaCobros lo decide en el servidor). Aquí solo se
   dice: quien no tiene el permiso ve por qué y a quién pedírselo, en el sitio del botón; nunca un botón que falla. Sin dinero de por medio, null (el botón sale). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { FALTA_COBROS } from "@/lib/devolucion-cancelar";
import type { Ctx } from "./Panel";

export const tieneCobros = (c: Ctx) => c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay");
/* La salida que mueve dinero (cancelar, soltar) la ofrece el texto a quien la tiene; al resto, a quién avisarle. */
export const oAvisa = (c: Ctx, puede: string): string => (tieneCobros(c) ? puede : c.E2("avísale a quien lleva los cobros", "tell whoever handles payments"));
export const notaCobros = (c: Ctx, hayDinero: boolean): Bloque | null => (hayDinero && !tieneCobros(c) ? { type: "note", tone: "info", icon: "shield", t: c.E2(FALTA_COBROS.es, FALTA_COBROS.en) } : null);
