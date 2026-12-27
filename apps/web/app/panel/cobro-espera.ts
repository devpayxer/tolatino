/* 23 dic (decisión IV, POR-6 y POR-7) · Un depósito puesto sin cuenta de cobro activa queda «esperando tu cuenta de cobro»: el panel lo dice donde se pone,
   con el botón a Cobros para quien los maneja. Un solo texto para todos los editores (guardián cobrosParaTodos). `d.cobro` lo decide el servidor. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { SIGUE_PRECIO, sigueT } from "@/lib/onb/alta-auto-comun";
import { ctaPro } from "./pro-cta";
import type { Ctx } from "./Panel";

/* A dónde entra «Cobros y plan»: Cobros si cobra algo en la app (o ya tiene cuenta); si no, Tu plan. La misma regla que page.tsx. */
export const subCobros = (d: Pick<Ctx["d"], "cobro">): "plan" | null => (d.cobro.aplica || d.cobro.tiene ? null : "plan");

/* La nota de un depósito puesto que todavía no rige (vacío si no hay depósito o ya rige). `pro`: ese depósito solo se cobra con Pro (Noche, inscripciones). */
export function esperaCobro(c: Pick<Ctx, "d" | "E2" | "go" | "compraPro">, monto: number, pro = false): Bloque[] {
  const { d, E2 } = c;
  if (!(monto > 0)) return [];
  if (pro && !d.pro) return [{ type: "note", tone: "warn", icon: "star", t: E2("Guardado, pero en espera: con Free no se cobra en la app, así que tus clientes no lo ven ni se les cobra.", "Saved, but waiting: on Free nothing is charged in the app, so your clients don’t see it and are not charged."), ...ctaPro(c, "Pro") }];
  if (d.cobro.activa) return [];
  if (d.cobro.apagado) return [{ type: "note", tone: "warn", icon: "clock", t: E2("Guardado, pero en espera: los cobros con tarjeta todavía no están encendidos en To’Latino. Tus clientes no lo ven ni se les cobra.", "Saved, but waiting: card payments are not on in To’Latino yet. Your clients don’t see it and are not charged.") }];
  return [{ type: "note", tone: "warn", icon: "card", t: d.cobro.maneja
    ? E2("Esperando tu cuenta de cobro: tus clientes no lo ven ni se les cobra. Conéctala y se enciende solo.", "Waiting for your payout account: your clients don’t see it and are not charged. Connect it and it turns on by itself.")
    : E2("Esperando la cuenta de cobro del negocio: los clientes no lo ven ni se les cobra hasta que el dueño la conecte.", "Waiting for the business payout account: clients don’t see it and are not charged until the owner connects it."),
    ...(d.cobro.maneja ? { cta: E2("Conectar", "Connect"), onCta: () => c.go("pay") } : {}) }];
}
/* La coletilla de un resumen («depósito $5 · en espera»). */
export const enEspera = (c: Pick<Ctx, "d" | "E2">, monto: number, pro = false): string => (monto > 0 && (!c.d.cobro.activa || (pro && !c.d.pro)) ? c.E2(" (en espera)", " (waiting)") : "");

/* COM-41 · Comida: lo que de verdad detiene a un negocio recién publicado, el permiso y el precio, con las palabras de la última pantalla del alta (`faltaVender` lo decide el servidor). */
function faltaVender(c: Pick<Ctx, "d" | "E2" | "go" | "es">): Fila[] {
  const { E2, es } = c, { permiso, precio } = c.d.faltaVender, P = SIGUE_PRECIO.menu;
  return [
    ...(permiso ? [{ icon: "law", t: E2(`Te falta un permiso: ${permiso.es}`, `You need a permit: ${permiso.en}`), s: sigueT("permiso", es).s, chev: true, onClick: () => c.go("pag", "lic") }] : []),
    ...(precio ? [{ icon: "dollar", t: E2(...(precio === 1 ? P.uno : P.n(precio))), s: E2(...P.s), chev: true, onClick: () => c.go("mod", "menu") }] : []),
  ];
}

/* «Lo que falta» de Hoy: el permiso y el precio (Comida) y conectar la cuenta (y, en mercados y tiendas, encender la tarjeta). La cuenta, solo a quien maneja Cobros y solo si algo se cobra en la app. */
export function faltaCuenta(c: Pick<Ctx, "d" | "E2" | "go" | "es">): Bloque[] {
  const { d, E2, es } = c, q = d.cobro, bloque = (items: Fila[]): Bloque[] => (items.length ? [{ type: "rows", k: E2("LO QUE FALTA", "WHAT’S LEFT"), items }] : []);
  if (!q.maneja || q.apagado || !q.que.length || (q.activa && q.tarjeta !== false)) return bloque(faltaVender(c));
  const fila: Fila = q.activa
    ? { icon: "card", t: E2("Enciende la tarjeta", "Turn on cards"), s: E2("Tu cuenta ya está lista; falta encender el pago con tarjeta en Cobros.", "Your account is ready; card payments still need to be turned on in Payouts."), chev: true, onClick: () => c.go("pay") }
    : { icon: "card", t: E2("Conecta tu cuenta de cobro", "Connect your payout account"), s: `${E2("Sin ella no cobras en la app: ", "Without it you can’t charge in the app: ")}${q.que.map((x) => x[es ? 0 : 1]).join(", ")}.`, chev: true, onClick: () => c.go("pay") };
  return bloque([...faltaVender(c), fila]);
}
