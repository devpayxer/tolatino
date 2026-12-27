// 23 dic (Fiestas · FI-1a, P1; decisión GO, D5) · Guardián fiestasPolitica: qué pasa con el depósito al cancelar una fiesta es dinero, y se decide en un solo sitio.
//   (1) los días que rigen salen de fiesta_plazo (la política con la regla de cada estado): nadie lee cancel_full_days ni cancel_policy por su cuenta para decidir;
//   (2) al pedir se comparan con los que vio el cliente ANTES de retener, y se copian los que rigen;
//   (3) al cancelar decide razonCancelar con el reloj de la base; con «gratis» en pantalla y ya fuera de plazo, no se cancela;
//   (4) la app nunca escribe las reglas de los estados (cambian por migración, con su fuente).
// Al revés: pruebas/alreves/alrevesFiestasDia.cjs. Prueba: pruebas/e2e/fi1a-politica.cjs.
const G = "fiestasPolitica";
const orden = (t, ...p) => { let i = 0; for (const x of p) { i = t.indexOf(x, i); if (i < 0) return false; i += x.length; } return true; };
export const NOMBRE = G;
const R = "apps/web/lib/fiestas-reservas.ts", P = "apps/web/lib/fiestas-politica.ts";
const u = (t) => t.replace(/\s+/g, " ");

export function fiestasPolitica({ readdirSync, existsSync, falla, sinComent }) {
  for (const f of [R, P]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la política de cancelar de Fiestas");
  for (const raiz of ["apps/web/app", "apps/web/lib"]) for (const r of readdirSync(raiz, { recursive: true })) {
    const f = `${raiz}/${r}`;
    if (!/\.tsx?$/.test(f)) continue;
    const t = sinComent(f);
    if (/\bfrom fiesta_settings\b/.test(t) && /cancel_full_days/.test(t)) falla(G, f, 0, "lee cancel_full_days: los días para cancelar una fiesta salen de fiesta_plazo");
    if (/(insert\s+into|update|delete\s+from)\s+fiesta_cancel_rules/i.test(t)) falla(G, f, 0, "escribe las reglas de cancelar de los estados: cambian solo por migración, con su fuente");
  }
  const t = u(sinComent(R)), pedir = t.slice(t.indexOf("export async function pedirFecha("), t.indexOf("export async function fiestaCliente(")), cli = t.slice(t.indexOf("export async function fiestaCliente("));
  const vio = pedir.indexOf("if (dep > 0 && plazo.dias > ("), ret = pedir.indexOf("await pasarela.retener(");
  if (!pedir.includes("await plazoFiesta(c, negocio, lugar)") || vio < 0 || ret < vio) falla(G, R, 0, "retiene el depósito sin comparar antes los días que rigen con los que vio el cliente");
  if (!pedir.includes("pol: plazo.politica, cancel: plazo.dias, arrH: arr.h, arrD: arr.d")) falla(G, R, 0, "no guarda con la solicitud los días que rigen (terms)");
  if (!/const razon = razonDe\(o\)/.test(cli) || !cli.includes('if (razon === "empezo") return no(') || !cli.includes("const pierde = pierdeDeposito(razon) &&") || !orden(cli, "const queda = Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0));", "const cargo = pierde ? queda : 0;", "const k = cargoVisto(cargoQueVio, cargo);", "if (!k.vale) return no(", "update operations set status = 'cancelled'"))
    falla(G, R, 0, "la cancelación del cliente no decide con razonCancelar, o cancela cobrando cuando la pantalla decía «gratis»");
  if (!t.includes("razonCancelar({ status: o.status, pasada: o.past, diasFaltan: o.days_to, minConfirmada: o.conf_min,") || !t.includes("extract(epoch from now() - o.confirmed_at)")) falla(G, R, 0, "la regla de cancelar no usa el reloj de la base");
  if (!u(sinComent(P)).includes('r === "tarde"')) falla(G, P, 0, "el depósito se pierde solo cancelando tarde");
}
