"use client";
/* Lo que vendes › Tu herramienta de Fiestas («Calendario y depósito»). Diseño: Panel v2 · dash2-cat.js TOOLS['NEG-FIESTA']
   (blocksD, state L193); plan fase4-fiestas-transporte.md §4t y §5. Cada toque se guarda en el servidor (acciones-fiesta.ts)
   y la página y Buscar lo dicen al momento («Libre este sábado»). El calendario es un hueco del diseño (#1 del plan),
   compuesto con chips por fin de semana y un campo para cualquier otra fecha (REVISION). */
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { resumenFiesta } from "@/lib/fiestas-comun";
import { POLITICAS, POLITICA_L } from "@/lib/fiestas-politica";
import { FORMA_NOTA_PANEL } from "@/lib/formas-lugar-comun";
import { fiestaDia, fiestaGuardar, type FiestaIn } from "./acciones-fiesta";
import type { Ctx, Sec } from "./Panel";
import { esperaCobro } from "./cobro-espera";
import { dosIdiomas } from "@/lib/dos-idiomas";

const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const DS = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
const MS = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const lock = (t: string, s: string): Fila => ({ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", t, s, compact: true });
const sumar = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* La fila de Lo que vendes (entre Servicios y Citas). */
export function filaHerramientaFiesta(c: Ctx): Fila | null {
  const h = c.svc?.fiesta, { E2 } = c;
  if (!h) return null;
  return { icon: "calendar", t: E2("Calendario y depósito", "Calendar and deposit"), s: resumenFiesta(h, c.es, !c.d.cobro.activa), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") };
}

export function herramientaFiestaBloques(c: Ctx): Sec {
  const h = c.svc!.fiesta!, { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const ok = E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.");
  const save = (p: FiestaIn) => c.run(() => fiestaGuardar(c.d.id, p), ok);
  const diaL = (ymd: string) => { const d = new Date(`${ymd}T12:00:00Z`); return es ? `${DS(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MS(es)[d.getUTCMonth()]}` : `${DS(es)[d.getUTCDay()]} ${MS(es)[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  // Los fines de semana (vie, sáb, dom) de las próximas 9 semanas: lo que más se aparta.
  const finde: string[] = [];
  for (let i = 0; i < 63; i++) { const d = sumar(h.hoy, i), w = new Date(`${d}T12:00:00Z`).getUTCDay(); if (w === 5 || w === 6 || w === 0) finde.push(d); }
  const est = (d: string) => h.dias.find((x) => x.day === d);
  const otra = (c.ui.fiOtra as string | undefined) ?? "";
  const out: (Bloque | null)[] = [
    { type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: () => c.go("mod"), t: E2("Calendario y depósito", "Calendar and deposit"),
      s: E2("Las fechas que ya están tomadas y lo que se deja para apartar una. Tu página dice «Libre el sábado» u «Ocupada» con esto.", "The dates already taken and what it takes to hold one. Your page says “Free on Saturday” or “Booked” from this.") },
    c.d.cerradas?.includes("fiesta_deposito") ? { type: "note", tone: "warn", icon: "info", t: E2(FORMA_NOTA_PANEL.fiesta_deposito.es, FORMA_NOTA_PANEL.fiesta_deposito.en) } : null, // DI (0789)
    pasoSrv({ t: E2("Depósito para apartar la fecha", "Deposit to hold the date"), s: E2("Se retiene al pedir y se cobra cuando confirmas. Si no confirmas, se libera completo.", "Held when they ask and charged when you confirm. If you do not confirm, it is fully released."),
      n: h.dep, fmt: (n) => n ? usd(n) : E2("Sin depósito", "No deposit"), sig: (n, d) => d < 0 ? Math.max(0, n - 5000) : Math.min(300000, n + 5000), save: (n) => save({ dep: n }) }), ...esperaCobro(c, h.dep),
    pasoSrv({ t: E2("Invitados como máximo", "Maximum guests"), s: E2("Si piden más, la app dice «No caben». En 0 no aplica (DJ, fotos…).", "If they ask for more, the app says “Won’t fit”. At 0 it does not apply (DJ, photos…)."),
      n: h.guests ?? 0, fmt: (n) => n ? String(n) : E2("No aplica", "N/A"), sig: (n, d) => d < 0 ? (n <= 10 ? 0 : n - 10) : Math.min(1000, n + 10), save: (n) => save({ guests: n || null }) }),
    pasoSrv({ t: E2("Eventos el mismo día", "Events the same day"), s: E2("Cuántas fiestas puedes atender en un día. Al llenarse, la fecha sale ocupada.", "How many parties you can serve in a day. When full, the date shows as booked."),
      n: h.perDay, fmt: String, sig: (n, d) => d < 0 ? Math.max(1, n - 1) : Math.min(20, n + 1), save: (n) => save({ perDay: n }) }),
    pasoSrv({ t: E2("Hasta dónde vas", "How far you travel"), s: E2("Millas desde tu dirección. En 0 solo en tu local.", "Miles from your address. At 0 only at your place."),
      n: h.zone ?? 0, fmt: (n) => n ? `${n} mi` : E2("Solo aquí", "Here only"), sig: (n, d) => d < 0 ? Math.max(0, n - 5) : Math.min(150, n + 5), save: (n) => save({ zone: n }) }),
    { type: "chips", k: E2("SI EL CLIENTE CANCELA", "IF THE CUSTOMER CANCELS"), help: E2("LO YA PEDIDO NO CAMBIA", "EXISTING REQUESTS DO NOT CHANGE"),
      items: POLITICAS.map((p) => ({ l: `${es ? POLITICA_L[p].es : POLITICA_L[p].en} · ${E2(`${h.politicas[p]} días`, `${h.politicas[p]} days`)}`, v: h.plazo.politica === p ? "selected" : "filter", onClick: () => save({ politica: p }) })) },
    { type: "note", tone: h.plazo.limitada ? "warn" : "info", icon: h.plazo.limitada ? "warning" : "info", t: h.plazo.limitada
      ? E2(`En tu estado, por ahora, cancelar es gratis hasta ${h.plazo.dias} días antes, aunque elijas más. Si cancelan después, el depósito se queda contigo.`, `In your state, for now, cancelling is free up to ${h.plazo.dias} days before, even if you pick more. If they cancel later, you keep the deposit.`)
      : E2(`Gratis hasta ${h.plazo.dias} días antes de la fiesta. Si cancelan después, el depósito se queda contigo. Si cancelas tú, o no llegas y el cliente lo dice, vuelve completo.`, `Free up to ${h.plazo.dias} days before the party. If they cancel later, you keep the deposit. If you cancel, or do not show up and the customer says so, it goes back in full.`) },
    { type: "chips", k: E2("SE APARTA EN LA APP HASTA", "BOOKED IN THE APP UP TO"), help: E2("MÁS LEJOS: «LLAMA PARA ESA FECHA»", "FURTHER OUT: “CALL FOR THAT DATE”"),
      items: ([90, 180, 365] as const).map((d) => ({ l: E2(`${d} días`, `${d} days`), v: h.ahead === d ? "selected" : "filter", onClick: () => save({ ahead: d }) })) },
    { type: "group", k: E2("TUS FECHAS · TOCA PARA MARCAR OCUPADA O LIBRE", "YOUR DATES · TAP TO MARK BOOKED OR FREE") },
    { type: "chips", items: finde.map((d) => { const e = est(d), res = e?.reservas.length ?? 0;
      return { l: `${diaL(d)}${res ? ` · ${e!.reservas.map((r) => r.num).join(", ")}` : e?.manual ? E2(" · ocupada", " · booked") : ""}`, v: e?.ocupada ? "selected" : "filter",
        onClick: () => c.run(() => fiestaDia(c.d.id, d, !e?.manual), e?.manual ? E2(`Libre el ${diaL(d)}.`, `Free on ${diaL(d)}.`) : E2(`Ocupada el ${diaL(d)}.`, `Booked on ${diaL(d)}.`)) }; }) },
    { type: "field", k: E2("OTRA FECHA · AAAA-MM-DD", "ANOTHER DATE · YYYY-MM-DD"), val: otra, max: 10, ph: sumar(h.hoy, 90), onChange: (v) => c.setUi({ fiOtra: v.replace(/[^0-9-]/g, "").slice(0, 10) }) },
    { type: "acts", items: [
      { l: E2("Marcar ocupada", "Mark booked"), v: "secondary", icon: "calendar", off: c.pending || !/^\d{4}-\d{2}-\d{2}$/.test(otra), onClick: () => c.run(() => fiestaDia(c.d.id, otra, true), E2("Ocupada.", "Booked."), () => c.setUi({ fiOtra: "" })) },
      { l: E2("Marcar libre", "Mark free"), v: "ghost", icon: "check", off: c.pending || !/^\d{4}-\d{2}-\d{2}$/.test(otra), onClick: () => c.run(() => fiestaDia(c.d.id, otra, false), E2("Libre.", "Free."), () => c.setUi({ fiOtra: "" })) }] },
  ];
  const lejos = h.dias.filter((x) => x.ocupada && !finde.includes(x.day));
  if (lejos.length) out.push({ type: "rows", k: E2("OTRAS FECHAS OCUPADAS", "OTHER BOOKED DATES"), cols: cols2, items: lejos.map((x): Fila => ({ key: x.day, icon: "calendar", t: diaL(x.day), s: x.reservas.length ? x.reservas.map((r) => r.num).join(", ") : E2("Marcada por ti", "Marked by you"), compact: true, chev: false })) });
  out.push({ type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: [
    lock(E2("La fecha no es suya hasta que confirmas", "The date is not theirs until you confirm"), E2("Pedir una fecha no la aparta.", "Asking for a date does not hold it.")),
    lock(E2("Lo que no está escrito, no está incluido", "What is not written is not included"), E2("El paquete dice lo que incluye.", "The package says what it includes.")),
    lock(E2("Una fecha con fiesta no se libera", "A date with a party cannot be freed"), E2("Primero se cancela la fiesta.", "Cancel the party first."))] });
  return { blocks: out, ed: null };
}
