/* Formas de cobro de Noche. La app no vende tragos, botellas ni hookah: solo estas seis (guardianes alcoholNoSeVende y alcoholFinal, que leen ESTA línea «kinds»). Una más es decisión del fundador (F5). */
import type { CobroCat } from "./tipo";
export const NOCHE = {
  cat: "NEG-NOCHE",
  motor: "apps/web/lib/servicios.ts#limpiarNoche",
  kinds: ["cover", "lista", "mesa", "vip", "evento", "fecha"],
  pide: { lista: ["until"], mesa: ["pax", "dep"], vip: ["pax", "dep"] },
  etiquetas: {
    cover: { es: "Entrada", en: "Entry" },
    lista: { es: "Lista", en: "List" },
    mesa: { es: "Mesa", en: "Table" },
    vip: { es: "VIP", en: "VIP" },
    evento: { es: "Noche especial", en: "Special night" },
    fecha: { es: "Por fecha", en: "By date" },
  },
} as const satisfies CobroCat;
