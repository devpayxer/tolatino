/* HGR-4 · Lo que dice la garantía, igual en la pantalla de ayuda, el panel del negocio y el Super Admin. Sin servidor: lo importan pantallas. */
import { garantiaDetalle, mesesTexto, type Garantia } from "./confianza-comun";
import type { NotaGarantia } from "./garantia-reclamo";

export const fechaGarantia = (ymd: string, es: boolean) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${ymd}T12:00:00Z`));
export function cubreTexto(es: boolean, g: Pick<NotaGarantia, "meses" | "millas" | "cubre" | "noCubre">): string {
  const k = es ? "es" : "en", dura = mesesTexto(g.meses)[k], d = garantiaDetalle(g as Pick<Garantia, "cubre" | "noCubre">)[k];
  const millas = g.millas ? (es ? ` o ${g.millas.toLocaleString("en-US")} millas, lo que pase primero` : ` or ${g.millas.toLocaleString("en-US")} miles, whichever comes first`) : "";
  return `${dura}${millas}.${d ? ` ${d}` : ""}`;
}
export const textoGarantia = (E2: (es: string, en: string) => string, es: boolean, g: NotaGarantia) =>
  `${E2(`CASO POR GARANTÍA · hasta el ${fechaGarantia(g.hasta, true)}.`, `WARRANTY CASE · until ${fechaGarantia(g.hasta, false)}.`)} ${cubreTexto(es, g)}`;
