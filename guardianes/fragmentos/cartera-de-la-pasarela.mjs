/* Comida (W1 y W2) · Con qué se paga lo dice la pasarela: todo pago con tarjeta en la app de un pedido pasa por carteraVale antes de retener, con o sin cartera dicha por la pantalla; si es una cartera,
   vale con su interruptor, su día y su alcohol, y queda en el cobro. Al revés: pruebas/alreves/alrevesCarteraDeLaPasarela.cjs. De verdad: pruebas/e2e/c7-carteras-base.cjs. */
const G = "carteraDeLaPasarela";
export const NOMBRE = G;
const CA = "apps/web/lib/pagos/carteras.ts", PA = "apps/web/lib/pagos/pasarela.ts", PE = "apps/web/lib/pedir.ts";
export function carteraDeLaPasarela({ existsSync, falla, sinComent }) {
  for (const f of [CA, PA, PE]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), ca = sinComent(CA), pe = sinComent(PE).replace(/\s+/g, " "), pa = sinComent(PA);
  const i = ca.indexOf("export async function carteraVale("), v = ca.slice(i, ca.indexOf("\nexport ", i + 1)).replace(/\s+/g, " ");
  const orden = ["const real = await pasarela.carteraDe(pm);", `if (real === "sin_respuesta") return no(`, "const mira = real ?? ", "if (mira && !(await carterasDe(negocio, p)).some((x) => x.k === mira)) return no(", "return { ok: true, cartera: real };"].map((t) => v.indexOf(t));
  if (i < 0 || orden.some((n, k) => n < 0 || (k && n < orden[k - 1])) || (v.match(/ok: true/g) ?? []).length !== 2) no(CA, "la cartera de verdad se pregunta siempre, pasa por sus reglas y es la que se devuelve");
  // Dentro de «con tarjeta», sin condición delante, y su respuesta es la que se anota.
  if (!pe.includes("if (conTarjeta && T?.cuenta && pm) { const w = await carteraVale(b.id, p.pago?.cartera, pm, {") || !pe.includes("cartera = w.cartera;") || (pe.match(/\bcartera = /g) ?? []).length !== 1) no(PE, "todo pedido con tarjeta pasa por carteraVale antes de retener, y se anota lo que dijo la pasarela");
  if (!/alcohol: conAlcohol, cartera, regla/.test(pe) || !/pm: pm \?\? undefined, cartera \}/.test(pe)) no(PE, "la cartera de verdad va al cobro y queda anotada en él");
  const d = pa.slice(pa.indexOf("async carteraDe(pm: string)"));
  if (!/catch \(e\) \{ return e instanceof ErrorStripe && \(e\.estado === 400 \|\| e\.estado === 404\) \? null : "sin_respuesta"; \}/.test(d.slice(0, 1200))) no(PA, "sin una respuesta clara de la pasarela no se da por tarjeta");
}
