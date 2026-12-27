/* 8i · El ÚNICO lugar del panel que ofrece Pro («Ver Pro», «Pro»): en la web, con su botón a Cobros y plan › Tu plan. Dentro de las apps de las tiendas
   (c.compraPro = false, lo decide el servidor) no se vende: ni botón, ni precio, ni frase que lo ofrezca (Apple 3.1.3(f), Pagos de Google; decisión KF,
   24 dic: hasta que el abogado diga qué se puede decir, el texto neutro). Guardián sinCompraDigitalEnApp. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Ctx } from "./Panel";

type C = Pick<Ctx, "compraPro" | "go" | "E2">;
export const planNeutro = (c: Pick<C, "E2">) => c.E2("Tu plan: Gratis. Aquí ves lo que incluye.", "Your plan: Free. Here you see what it includes.");
export function ctaPro(c: C, l: string): { cta?: string; onCta?: () => void } {
  return c.compraPro ? { cta: l, onCta: () => c.go("pay", "plan") } : {};
}
/* Una frase que menciona Pro: en la web, tal cual; en la app, `app` (lo mismo sin Pro) o el texto neutro. */
export const siVendePro = (c: C, web: string, app?: string) => (c.compraPro ? web : app ?? planNeutro(c));
/* El candado de una parte que solo trae Pro. En la app: el texto neutro y el camino a Tu plan, que ahí es solo lo que tienes. */
export function candadoPro(c: C, t: string, s: string): Bloque {
  return c.compraPro ? { type: "lock", t, s, ...ctaPro(c, c.E2("Ver Pro", "See Pro")) } : { type: "lock", t: planNeutro(c), s: "", cta: c.E2("Tu plan", "Your plan"), onCta: () => c.go("pay", "plan") };
}
