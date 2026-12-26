"use client";
/* TIE-0 · S4 · «Ya no puedo dárselo»: la tienda suelta un apartado que ya había confirmado. Pide el motivo, cuál artículo falta si hay varios, y dice antes lo que
   pasa con el dinero y con las existencias. Lo decide el servidor (lib/apartado-soltar.ts). Un encargo y un envío que ya salió tienen lo suyo. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { ApartadoPanelVista } from "@/lib/apartados";
import { MOTIVO_SOLTAR_L, MOTIVOS_SOLTAR, SIN_UNIDAD, type MotivoSoltar } from "@/lib/apartado-soltar-comun";
import { usd as money } from "@/lib/dinero-comun";
import { OTRO_MAX, OTRO_MIN } from "@/lib/pedido-cancelar-comun";
import { apartadoSoltar } from "./acciones-apartados";
import type { Ctx } from "./Panel";

type Hoja = { m: MotivoSoltar | null; t: string; f: string[] };
export function soltarBloques(c: Ctx, x: ApartadoPanelVista): Bloque[] {
  if (x.st !== "confirmed" || x.encargo || x.etapa === "on_the_way") return [];
  const { E2, es } = c, key = `aptS:${x.numero}`, h = c.ui[key] as Hoja | undefined, nombre = x.cliente.split(" ")[0]!, vivas = x.lineas.filter((l) => l.st === "ok"), P = x.plan;
  const dinero = x.pagado || x.ship || !!P, cobros = c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay");
  if (dinero && !cobros) return [{ type: "note", tone: "info", icon: "lock", t: E2("¿Ya no puedes dárselo? Soltarlo mueve dinero: lo hace el dueño o quien tiene «Cobros».", "Can’t hand it over anymore? Releasing it moves money: the owner or someone with “Payouts” does it.") }];
  if (!h) return [{ type: "acts", items: [{ l: E2("Ya no puedo dárselo", "I can’t hand it over anymore"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ [key]: { m: null, t: "", f: [] } }) }] }];
  const pon = (z: Partial<Hoja>) => c.setUi({ [key]: { ...h, ...z } }), sin = !!h.m && SIN_UNIDAD.includes(h.m), elige = sin && vivas.length > 1;
  const out: Bloque[] = [{ type: "chips", k: E2("¿POR QUÉ? · LO VE EL CLIENTE", "WHY? · THE CLIENT SEES IT"), items: MOTIVOS_SOLTAR.map((m) => ({ l: es ? MOTIVO_SOLTAR_L[m].es : MOTIVO_SOLTAR_L[m].en, v: h.m === m ? "selected" : "filter", onClick: () => pon({ m }) })) }];
  if (h.m === "otro") out.push({ type: "field", k: E2("CUÉNTALE EL MOTIVO", "TELL THEM THE REASON"), val: h.t, max: OTRO_MAX, count: `${h.t.length}/${OTRO_MAX}`, onChange: (v: string) => pon({ t: v.slice(0, OTRO_MAX) }) });
  if (elige) out.push({ type: "rows", k: E2("¿CUÁL YA NO TIENES?", "WHICH ONE DON’T YOU HAVE?"), items: vivas.map((l): Fila => { const si = h.f.includes(l.id); return { key: `s${l.id}`, icon: si ? "check" : "bag", t: es ? l.n.es : l.n.en || l.n.es, s: `${l.talla ? `${E2("Talla", "Size")} ${l.talla} · ` : ""}× ${l.qty}`,
    tag: si ? E2("YA NO LO TENGO", "I DON’T HAVE IT") : null, tone: "action", chev: false, onClick: () => pon({ f: si ? h.f.filter((z) => z !== l.id) : [...h.f, l.id] }) }; }) });
  const plata = P ? (P.pagado ? E2(`A ${nombre} le vuelve todo lo que abonó (${money(P.pagado)}), sin cargo por cancelar${P.enTienda ? `: ${money(P.enTienda)} se los devuelves tú, porque los pagó en la tienda; lo demás vuelve a su tarjeta` : ""}.`, `${nombre} gets back everything they paid (${money(P.pagado)}), with no cancellation fee${P.enTienda ? `: you give back ${money(P.enTienda)} because they paid it at the store; the rest goes back to their card` : ""}.`)
      : E2(`Se suelta el abono retenido en la tarjeta de ${nombre}.`, `The down payment held on ${nombre}’s card is released.`))
    : dinero && x.sinCobro ? E2(`Se suelta el apartado de ${nombre}. No se le cobra nada.`, `${nombre}’s hold is released. They are not charged.`) : dinero ? E2(`Se suelta lo retenido en la tarjeta de ${nombre}. No se le cobra nada.`, `The hold on ${nombre}’s card is released. They are not charged.`) : !cobros ? "" : E2(`${nombre} no ha pagado nada: no hay dinero que devolver.`, `${nombre} has not paid anything: there is no money to return.`);
  const estante = !h.m || vivas.every((l) => l.item === null) /* una pieza pedida no sale de tus existencias */ ? "" : !sin ? E2(" Vuelve a tus existencias.", " It goes back to your stock.") : elige ? E2(" Lo que marques no vuelve a tus existencias; lo demás sí.", " What you mark does not go back to your stock; the rest does.") : E2(" No vuelve a tus existencias.", " It does not go back to your stock.");
  out.push({ type: "note", tone: "warn", icon: "warning", t: `${plata}${estante} ${E2("El cliente recibe el aviso con el motivo. No se puede deshacer.", "The customer is told, with the reason. This cannot be undone.")}` });
  out.push({ type: "acts", items: [{ l: E2("Sí, cancelar el apartado", "Yes, cancel the hold"), v: "primary", icon: "close", off: c.pending || !h.m || (h.m === "otro" && h.t.trim().length < OTRO_MIN) || (elige && !h.f.length),
    onClick: () => c.run(() => apartadoSoltar(c.d.id, x.numero, h.m!, h.t, elige ? h.f : []), (r: { dinero: { es: string; en: string } }) => E2(`Listo: ${nombre} lo sabe. ${r.dinero.es}`, `Done: ${nombre} knows. ${r.dinero.en}`), () => c.setUi({ [key]: undefined })) },
    { l: E2("Volver", "Back"), v: "secondary", off: c.pending, onClick: () => c.setUi({ [key]: undefined }) }] });
  return out;
}
