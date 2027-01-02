"use client";
/* Tu plan (Panel v2 · DASH-COBROS sub «plan», prototipo pro-trial.js): la prueba Pro (quedan N días, qué pasa el día 30,
   seguir con tarjeta o no seguir), Pro (próximo cobro, pasar a Free), Free (tu contenido Pro está guardado, volver a Pro),
   cortesía y recibos. El servidor decide el plan; aquí solo se muestra y se piden los cambios. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Plan } from "@/lib/suscripcion";
import { planDeshacer, planFree } from "./acciones-cobros";
import type { Ctx } from "./Panel";
import { planNeutro } from "./pro-cta";

export type PlanPanel = { plan: Plan; recibos: { at: string; monto: number }[]; modo: "stripe" | "simulador" | "apagado"; pk: string | null; tarjetas: { pm: string; marca: string; ultimos4: string; vence: string; def: boolean }[] };
import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const DIA = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
export const fechaPlan = (es: boolean, iso: string | null, tz: string) => {
  if (!iso) return "—";
  const d = new Date(new Date(iso).toLocaleString("en-US", { timeZone: tz }));
  return es ? `${DIA(es)[d.getDay()]!} ${d.getDate()} ${MES(es)[d.getMonth()]!}` : `${DIA(es)[d.getDay()]!} ${MES(es)[d.getMonth()]!} ${d.getDate()}`;
};
const tarjL = (t: { marca: string; ultimos4: string } | null) => (t ? `${t.marca.toUpperCase()} ·· ${t.ultimos4}` : "—");

export function planBloques(c: Ctx, x: PlanPanel | undefined): Bloque[] {
  const { E2, es, d } = c;
  if (!x) return [];
  // 8i · Dentro de las apps de las tiendas (Apple 3.1.3(f), Pagos de Google): solo el estado del plan y los recibos; ni precio, ni botón, ni
  // enlace para comprar o cambiar Pro (guardián sinCompraDigitalEnApp). En la web, todo como siempre.
  if (!c.compraPro) return estadoPlan(c, x);
  const p = x.plan, fin = fechaPlan(es, p.fin, d.hoy.tz), mes = money(p.precios.month), anual = money(p.precios.year);
  const seguir = (ciclo: "month" | "year" = p.ciclo) => c.setUi({ planHoja: { ciclo } });
  const out: Bloque[] = [];
  if (x.modo === "simulador") out.push({ type: "note", tone: "info", icon: "info", t: E2("Sandbox: el cobro de Pro va contra el simulador de To’Latino. Ninguna tarjeta real se cobra.", "Sandbox: Pro charges run against To’Latino’s simulator. No real card is charged.") });
  const duerme: Fila = { icon: "lock", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t: E2("Se duerme · queda guardado", "Goes to sleep · stays saved"), s: d.duerme, chev: false, compact: true };
  // S-47 · Antes de los botones que lo bajan de Pro: qué pasa con su video (solo si tiene uno aprobado).
  if (p.st !== "free" && d.videoAprobado) out.push({ type: "note", tone: "info", icon: "image", t: E2("Si pasas a Free, tu video deja de verse en tu página. Queda guardado y vuelve solo cuando recuperes Pro.", "If you switch to Free, your video stops showing on your page. It stays saved and comes back on its own when you get Pro again.") });
  if (p.st === "trial") {
    out.push({ type: "rows", items: [{ icon: "star", t: E2(`Pro · prueba · quedan ${p.quedan} ${p.quedan === 1 ? "día" : "días"}`, `Pro · trial · ${p.quedan} ${p.quedan === 1 ? "day" : "days"} left`),
      s: E2(`Termina el ${fin}.`, `Ends ${fin}.`), tag: "PRO", tone: "action", chev: false }] });
    if (p.decision === "card") out.push({ type: "rows", k: E2("TU TARJETA", "YOUR CARD"), items: [{ icon: "card", t: tarjL(p.tarjeta),
      s: `${p.ciclo === "year" ? E2(`Anual · ${anual} al año`, `Yearly · ${anual} a year`) : E2(`Mensual · ${mes} al mes`, `Monthly · ${mes} a month`)}${E2(" · primer cobro el ", " · first charge ")}${fin}`, chev: false,
      acts: [{ l: p.ciclo === "year" ? E2("Cambiar a mensual", "Switch to monthly") : E2("Cambiar a anual · 2 meses gratis", "Switch to yearly · 2 months free"), v: "secondary", onClick: () => seguir(p.ciclo === "year" ? "month" : "year") },
        { l: E2("No seguir con Pro", "Don’t keep Pro"), v: "secondary", off: c.pending, onClick: () => c.run(() => planFree(d.id), E2(`Listo. El ${fin} pasas a Free; nada se borra.`, `Done. On ${fin} you switch to Free; nothing is deleted.`)) }] }] });
    else if (p.decision === "no_continue") out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Decidiste no seguir. Puedes cambiar de idea hasta el ${fin}.`, `You chose not to continue. You can change your mind until ${fin}.`), cta: E2("Seguir con Pro", "Keep Pro"), onCta: () => c.run(() => planDeshacer(d.id), E2("Listo: sigues con la prueba. Elige tu tarjeta para seguir con Pro.", "Done: you keep the trial. Choose your card to keep Pro.")) });
    else {
      out.push({ type: "note", tone: "info", icon: "star", t: E2(`Todo esto sigue por ${mes} al mes (o ${anual} al año: 2 meses gratis). Hoy no se cobra nada: el primer cobro es el ${fin}.`, `All of this continues for ${mes} a month (or ${anual} a year: 2 months free). Nothing is charged today: the first charge is ${fin}.`) });
      out.push({ type: "acts", items: [{ l: E2("Seguir con Pro", "Keep Pro"), v: "primary", icon: "star", onClick: () => seguir("month") },
        { l: E2("No seguir con Pro", "Don’t keep Pro"), v: "secondary", off: c.pending, onClick: () => c.run(() => planFree(d.id), E2(`Listo. El ${fin} pasas a Free; nada se borra.`, `Done. On ${fin} you switch to Free; nothing is deleted.`)) }] });
    }
    out.push({ type: "timeline", k: E2("LO QUE PASA EN TU PRUEBA", "WHAT HAPPENS IN YOUR TRIAL"), items: [
      { t: E2("Día 0 · empezó con todo Pro", "Day 0 · started with everything Pro"), s: E2("HECHO", "DONE"), now: false },
      { t: E2("Día 20 · lo que pasó en tu prueba", "Day 20 · what happened in your trial"), s: p.dia >= 20 ? E2("HECHO", "DONE") : "", now: p.dia < 25 && p.dia >= 20, future: p.dia < 20 },
      { t: E2("Día 25 · te avisamos", "Day 25 · we remind you"), s: p.dia >= 25 ? E2("HECHO", "DONE") : "", now: p.phase === "d25", future: p.dia < 25 },
      { t: p.decision === "card" ? E2(`Día 30 · primer cobro · ${p.ciclo === "year" ? anual : mes}`, `Day 30 · first charge · ${p.ciclo === "year" ? anual : mes}`) : E2("Día 30 · pasa a Free · nada se borra", "Day 30 · switches to Free · nothing is deleted"), s: fin, now: p.phase === "last", future: p.phase !== "last" },
    ] as never });
    out.push({ type: "rows", k: p.decision === "card" ? E2("SI UN DÍA PASAS A FREE", "IF YOU EVER SWITCH TO FREE") : E2(`EL ${fin.toUpperCase()}, SI NO SIGUES`, `ON ${fin.toUpperCase()}, IF YOU STOP`), items: [duerme] });
  } else if (p.st === "pro" || p.st === "courtesy") {
    if (p.st === "courtesy") out.push({ type: "rows", items: [{ icon: "star", t: E2("Pro de cortesía", "Courtesy Pro"), s: E2(`Sin cobro hasta el ${fin}. Después vuelve a Free y tu contenido Pro se guarda.`, `No charge until ${fin}. Then it goes back to Free and your Pro content is saved.`), tag: "PRO", tone: "action", chev: false }] });
    else {
      const per = p.ciclo === "year" ? E2("/año", "/yr") : E2("/mes", "/mo");
      if (p.phase === "past_due") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`No pudimos cobrar Pro (intento ${p.intentos} de 3). Cambia la tarjeta o al tercer intento tu página pasa a Free; nada se borra.`, `We could not charge Pro (try ${p.intentos} of 3). Change the card or on the third try your page switches to Free; nothing is deleted.`), cta: E2("Cambiar tarjeta", "Change card"), onCta: () => seguir() });
      out.push({ type: "rows", items: [{ icon: "star", t: `Pro · ${money(p.cobro)}${per}`,
        s: p.phase === "leaving" ? E2(`Pasa a Free el ${fin}. No se cobra más.`, `Switches to Free on ${fin}. No more charges.`) : E2(`Próximo cobro: ${fechaPlan(es, p.proximo, d.hoy.tz)} a ${tarjL(p.tarjeta)}.`, `Next charge: ${fechaPlan(es, p.proximo, d.hoy.tz)} to ${tarjL(p.tarjeta)}.`),
        tag: "PRO", tone: "action", chev: false,
        acts: p.phase === "leaving" ? [{ l: E2("Seguir con Pro", "Keep Pro"), v: "primary", off: c.pending, onClick: () => c.run(() => planDeshacer(d.id), E2("Listo: sigues con Pro.", "Done: you keep Pro.")) }]
          : [{ l: E2("Cambiar tarjeta", "Change card"), v: "secondary", onClick: () => seguir() }, { l: E2("Pasar a Free", "Switch to Free"), v: "secondary", off: c.pending, onClick: () => c.run(() => planFree(d.id), p.phase === "past_due" ? E2("Listo. Tu página pasó a Free y no se cobra más.", "Done. Your page is now on Free and nothing more is charged.") : E2(`Listo. Sigues con Pro hasta el ${fin}.`, `Done. You keep Pro until ${fin}.`)) }] }] });
      if (p.sube) { const dia = fechaPlan(es, p.sube.dia, d.hoy.tz);
        out.push({ type: "note", tone: "warn", icon: "info", t: E2(`Desde el cobro del ${dia}, tu plan cuesta ${money(p.sube.monto)}${per}. Hasta ese día pagas lo mismo. Si no quieres seguir, pasa a Free antes: no se cobra más y nada se borra.`, `Starting with the ${dia} charge, your plan costs ${money(p.sube.monto)}${per}. Until then you pay the same. If you do not want to continue, switch to Free before that: no more charges and nothing is deleted.`) }); }
      if (p.phase === "leaving") out.push({ type: "rows", k: E2(`EL ${fin.toUpperCase()} SE DUERME · QUEDA GUARDADO`, `ON ${fin.toUpperCase()} GOES TO SLEEP · STAYS SAVED`), items: [duerme] });
    }
  } else {
    out.push({ type: "rows", items: [{ icon: "star", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t: "Free", s: p.desde ? E2(`Desde el ${fechaPlan(es, p.desde, d.hoy.tz)}.`, `Since ${fechaPlan(es, p.desde, d.hoy.tz)}.`) : d.citasSinTope ? E2("Una sola página y citas en línea sin límite.", "Single page and unlimited online visits.") : E2(`Una sola página y hasta ${d.tope} pedidos o citas en línea al mes.`, `Single page and up to ${d.tope} online orders or bookings a month.`), tag: "FREE", tone: "neutral", chev: false }] });
    out.push({ type: "lock", t: E2("Tu contenido Pro está guardado", "Your Pro content is saved"), s: `${d.duerme.charAt(0).toUpperCase()}${d.duerme.slice(1)}. ${E2("Vuelve igual que lo dejaste, cuando quieras.", "It comes back as you left it, whenever you want.")}`,
      cta: p.pruebaUsada ? E2(`Volver a Pro · ${mes}/mes`, `Back to Pro · ${mes}/mo`) : E2(`Pro · ${mes}/mes`, `Pro · ${mes}/mo`), onCta: () => seguir("month") });
    if (p.pruebaUsada) out.push({ type: "note", tone: "ink", icon: "info", t: E2("Ya usaste tu prueba: al volver a Pro se cobra el primer mes ese día.", "You already used your trial: coming back to Pro charges the first month that day.") });
  }
  if (x.recibos.length) out.push({ type: "rows", k: E2("RECIBOS", "RECEIPTS"), items: x.recibos.map((r, i): Fila => ({ key: String(i), icon: "card", t: `Pro · ${money(r.monto)}`, s: fechaPlan(es, r.at, d.hoy.tz), chev: false, compact: true })) });
  out.push({ type: "note", tone: "ink", icon: "shield", t: E2("Siempre igual: pasar a Free nunca borra nada; Pro se cobra al mes (o al año con 2 meses gratis) y lo cancelas cuando quieras.", "Always the same: switching to Free never deletes anything; Pro is charged monthly (or yearly with 2 months free) and you cancel anytime.") });
  return out;
}

/* 8i · El plan dentro de las apps: qué plan tienes, hasta cuándo y tus recibos, sin comprar nada aquí. KF (24 dic) · Cancelar sí se puede: «Pasar a Free»,
   con su confirmación, porque volver atrás es de la web. En Free, el texto neutro y lo que incluye. */
function estadoPlan(c: Ctx, x: PlanPanel): Bloque[] {
  const { E2, es, d } = c, p = x.plan, fin = fechaPlan(es, p.fin, d.hoy.tz);
  const fila: Fila = p.st === "trial" ? { icon: "star", t: E2(`Pro · prueba · quedan ${p.quedan} ${p.quedan === 1 ? "día" : "días"}`, `Pro · trial · ${p.quedan} ${p.quedan === 1 ? "day" : "days"} left`), s: E2(`Termina el ${fin}.`, `Ends ${fin}.`), tag: "PRO", tone: "action", chev: false }
    : p.st === "courtesy" ? { icon: "star", t: E2("Pro de cortesía", "Courtesy Pro"), s: E2(`Hasta el ${fin}.`, `Until ${fin}.`), tag: "PRO", tone: "action", chev: false }
    : p.st === "pro" ? { icon: "star", t: "Pro", s: p.phase === "leaving" ? E2(`Pasa a Free el ${fin}.`, `Switches to Free on ${fin}.`) : p.proximo ? E2(`Renueva el ${fechaPlan(es, p.proximo, d.hoy.tz)}.`, `Renews ${fechaPlan(es, p.proximo, d.hoy.tz)}.`) : E2("Activo.", "Active."), tag: "PRO", tone: "action", chev: false }
    : { icon: "star", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t: "Free", s: p.desde ? E2(`Desde el ${fechaPlan(es, p.desde, d.hoy.tz)}.`, `Since ${fechaPlan(es, p.desde, d.hoy.tz)}.`) : E2("Una sola página.", "A single page."), tag: "FREE", tone: "neutral", chev: false };
  const out: Bloque[] = [{ type: "rows", items: [fila] }];
  if (p.st === "pro" && p.phase === "past_due") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`No pudimos cobrar tu plan (intento ${p.intentos} de 3). Si el tercero no pasa, tu página queda en Free; nada se borra.`, `We could not charge your plan (try ${p.intentos} of 3). If the third one does not go through, your page moves to Free; nothing is deleted.`) });
  if (p.sube) { const dia = fechaPlan(es, p.sube.dia, d.hoy.tz); out.push({ type: "note", tone: "warn", icon: "info", t: E2(`El precio de tu plan cambia desde el cobro del ${dia}. El monto está en el aviso y en el correo que te mandamos. Si no quieres seguir, pasa a Free antes: no se cobra más y nada se borra.`, `Your plan price changes starting with the ${dia} charge. The amount is in the notification and the email we sent you. If you do not want to continue, switch to Free before that: no more charges and nothing is deleted.`) }); }
  if (p.st === "free") out.push({ type: "note", tone: "info", icon: "info", t: planNeutro(c) }, { type: "rows", k: E2("LO QUE INCLUYE", "WHAT IT INCLUDES"), items: [
    { icon: "store", t: E2("Tu página, con tu teléfono y tu horario", "Your page, with your phone and hours"), chev: false, compact: true },
    { icon: "grid", t: E2(`${d.itemsFree} artículos o servicios a la vista`, `${d.itemsFree} items or services shown`), chev: false, compact: true },
    { icon: "image", t: E2(`${d.fotosFree} fotos en la galería`, `${d.fotosFree} gallery photos`), chev: false, compact: true },
    { icon: "calendar", t: E2(`Hasta ${d.tope} pedidos o citas en línea al mes`, `Up to ${d.tope} online orders or bookings a month`), chev: false, compact: true }] });
  if ((p.st === "trial" && p.decision !== "no_continue") || (p.st === "pro" && p.phase !== "leaving")) out.push(c.ui.planSale
    ? { type: "note", tone: "warn", icon: "info", t: p.phase === "past_due" ? E2("Tu página pasa a Free hoy: no se intenta cobrar más y nada se borra. ¿Seguro?", "Your page switches to Free today: no more charge attempts and nothing is deleted. Are you sure?") : E2(`Sigues con todo hasta el ${fin}. Ese día tu página pasa a Free, no se cobra más y nada se borra. ¿Seguro?`, `You keep everything until ${fin}. That day your page switches to Free, nothing more is charged and nothing is deleted. Are you sure?`), cta: E2("Sí, pasar a Free", "Yes, switch to Free"), onCta: () => c.run(() => planFree(d.id), p.phase === "past_due" ? E2("Listo. Tu página pasó a Free.", "Done. Your page is now on Free.") : E2(`Listo. El ${fin} pasas a Free.`, `Done. On ${fin} you switch to Free.`)) }
    : { type: "acts", items: [{ l: E2("Pasar a Free", "Switch to Free"), v: "secondary", off: c.pending, onClick: () => c.setUi({ planSale: true }) }] });
  if (x.recibos.length) out.push({ type: "rows", k: E2("RECIBOS", "RECEIPTS"), items: x.recibos.map((r, i): Fila => ({ key: String(i), icon: "card", t: `Pro · ${money(r.monto)}`, s: fechaPlan(es, r.at, d.hoy.tz), chev: false, compact: true })) });
  out.push({ type: "note", tone: "ink", icon: "shield", t: E2("Pasar a Free nunca borra nada: tu contenido Pro queda guardado.", "Switching to Free never deletes anything: your Pro content stays saved.") });
  return out;
}
