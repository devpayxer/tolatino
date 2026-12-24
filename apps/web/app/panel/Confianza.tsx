"use client";
/* Hogar H-3 (docs/diseno/plan/hogar-3.md) · Tu página › Confianza y garantía. Arriba la garantía de su trabajo (la de todo lo que hace y, si quiere, una por subcategoría); abajo lo que
   declara: seguro, fianza, licencia de oficio, antecedentes. Declarar se dice siempre «declarado por ti»: lo verificado solo sale de Tus licencias. Comparado (regla 4): Angi (garantía
   escrita y seguro en el perfil) y Thumbtack (licencia y antecedentes, cada uno con su estado). Todo se marca de listas cerradas: ninguna frase libre promete de más. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { CUBRE, MESES_GARANTIA, NO_CUBRE, garantiaDetalle, mesesTexto, type Bi } from "@/lib/confianza-comun";
import { fechaIso, fechaTecleada } from "@/lib/admin-alcohol-comun";
import { cajaDinero, leerDolares, malEscrito, numeroDe } from "@/lib/dinero-comun";
import { diaReal } from "@/lib/licencias-comun";
import { confianzaDeclarar, confianzaRetirar, garantiaPoner } from "./acciones-confianza";
import type { Ctx, Sec } from "./Panel";

const bi = (c: Ctx, x: Bi) => (c.es ? x.es : x.en || x.es);
const dia = (c: Ctx, iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(c.es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(/\./g, "");
const deIso = (iso: string | null) => (iso ? `${iso.slice(5, 7)}/${iso.slice(8)}/${iso.slice(0, 4)}` : "");
const VERDE = { tone: "signal", ibg: "rgba(0,229,196,.14)", ifg: "var(--tl-open-text)" }, AMBAR = { tone: "action", ibg: "rgba(255,176,32,.14)", ifg: "var(--tl-pro-ink)" }, ROJO = { tone: "danger", ibg: "rgba(192,57,43,.08)", ifg: "var(--tl-danger)" }, GRIS = { tone: "neutral", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)" };
const ICONO: Record<string, string> = { licencia: "law", registro: "law", seguro: "shield", fianza: "shield", antecedentes: "users" };

/* La fila de Tu página: qué falta, en pocas palabras. */
export function resumenConfianza(c: Ctx): string {
  const X = c.d.conf;
  if (!X) return "";
  const g = X.garantias.find((x) => !x.sub), n = X.clases.filter((x) => x.verificada || (x.d?.status === "on" && !x.d.vencida)).length;
  const a = g ? (g.meses ? c.E2(`Garantía de ${mesesTexto(g.meses).es}`, `${mesesTexto(g.meses).en} warranty`) : c.E2("Sin garantía", "No warranty")) : X.garantias.length ? c.E2("Garantía en algunos trabajos", "Warranty on some jobs") : c.E2("Falta tu garantía", "Your warranty is missing");
  return `${a} · ${c.E2(`${n} de ${X.clases.length} declaradas`, `${n} of ${X.clases.length} declared`)}`;
}

function garantiaBloques(c: Ctx): Bloque[] {
  const { E2, d, ui } = c, X = d.conf!, subs = X.subs.length > 1 ? X.subs : [], sub = subs.some((s) => s.id === ui.confSub) ? (ui.confSub as string) : null;
  const general = X.garantias.find((g) => !g.sub) ?? null, hoy = sub ? X.garantias.find((g) => g.sub === sub) ?? null : general;
  const base = { meses: hoy ? hoy.meses : null as number | null, cubre: hoy?.cubre ?? ["mano_obra"], noCubre: hoy?.noCubre ?? [] };
  const F = c.form<typeof base>(`conf-g:${d.id}:${sub ?? "todo"}`, base), v = F.d, tiene = (s: string | null) => X.garantias.some((g) => g.sub === s);
  const pon = (k: "cubre" | "noCubre", x: string) => F.set({ [k]: v[k].includes(x) ? v[k].filter((y) => y !== x) : [...v[k], x] });
  const chips = (k: "cubre" | "noCubre", D: Record<string, Bi>) => Object.keys(D).map((x) => ({ l: bi(c, D[x]!), v: v[k].includes(x) ? "selected" : "filter", onClick: d.soloVer ? undefined : () => pon(k, x) }));
  const texto = v.meses ? `${bi(c, mesesTexto(v.meses))}. ${bi(c, garantiaDetalle(v))}` : "";
  const guarda = (meses: number | null, msg: string) => c.run(() => garantiaPoner(d.id, { sub, meses, cubre: v.cubre, noCubre: v.noCubre }), msg);
  return [
    { type: "group", k: E2("GARANTÍA DE TU TRABAJO", "YOUR WORK WARRANTY"), first: true },
    ...(subs.length ? [{ type: "chips", k: E2("PARA QUÉ TRABAJO", "FOR WHICH WORK"), help: E2("La específica manda", "The specific one wins"),
      items: [{ id: null as string | null, t: { es: "Todo lo que hago", en: "Everything I do" } }, ...subs].map((s) => ({ l: `${bi(c, s.t)}${tiene(s.id) ? " ✓" : ""}`, v: s.id === sub ? "selected" : "filter", onClick: () => c.setUi({ confSub: s.id }) })) } as Bloque] : []),
    ...(sub && !hoy ? [{ type: "note", tone: "info", icon: "info", t: general ? E2(`Hoy vale la de todos tus trabajos: ${mesesTexto(general.meses).es.toLowerCase()}.`, `Today your general one applies: ${mesesTexto(general.meses).en.toLowerCase()}.`) : E2("Este trabajo todavía no tiene garantía escrita.", "This job has no written warranty yet.") } as Bloque] : []),
    { type: "chips", k: E2("CUÁNTO DURA", "HOW LONG IT LASTS"), items: MESES_GARANTIA.map((n) => ({ l: bi(c, mesesTexto(n)), v: v.meses === n ? "selected" : "filter", onClick: d.soloVer ? undefined : () => F.set({ meses: n }) })) },
    ...(v.meses ? [
      { type: "chips", k: E2("QUÉ CUBRE", "WHAT IT COVERS"), items: chips("cubre", CUBRE) } as Bloque,
      { type: "chips", k: E2("QUÉ NO CUBRE", "WHAT IT DOES NOT COVER"), items: chips("noCubre", NO_CUBRE) } as Bloque,
      { type: "note", tone: "ink", icon: "quote", t: E2(`Así lo lee el cliente: «${texto}»`, `This is what the client reads: “${texto}”`) } as Bloque] : []),
    ...(!d.soloVer && (v.meses == null || (v.meses > 0 && !v.cubre.length)) ? [{ type: "note", tone: "warn", t: v.meses == null ? E2("Para guardar falta: cuánto dura.", "To save, add: how long it lasts.") : E2("Para guardar falta: qué cubre.", "To save, add: what it covers.") } as Bloque] : []),
    ...(d.soloVer ? [] : [{ type: "acts", items: [
      { l: E2("Guardar garantía", "Save warranty"), v: "primary", icon: "check", off: c.pending || v.meses == null || (v.meses > 0 && !v.cubre.length), onClick: () => guarda(v.meses, E2("Garantía guardada. Vale para las citas nuevas.", "Warranty saved. It applies to new bookings.")) },
      ...(hoy ? [{ l: sub ? E2("Usar la de todos", "Use the general one") : E2("Quitar", "Remove"), v: "secondary", off: c.pending, onClick: () => guarda(null, E2("Garantía quitada.", "Warranty removed.")) }] : [])] } as Bloque]),
    { type: "note", tone: "info", icon: "info", t: E2("Cada cita se queda con la garantía que tenías cuando la pidieron. Si la cambias, lo ya pedido no cambia.", "Each booking keeps the warranty you had when it was made. Changing it does not affect existing bookings.") },
  ];
}

const CUBRE_HASTA = (t: unknown) => leerDolares(t, { min: 1, max: 100_000_000 }); // el tope de lib/confianza.ts
type FD = { numero: string; monto: string; vence: string };
function editor(c: Ctx, x: NonNullable<Ctx["d"]["conf"]>["clases"][number]): Bloque[] {
  const { E2, d } = c, on = x.d?.status === "on", F = c.form<FD>(`conf-d:${d.id}:${x.clase}`, { numero: x.d?.numero ?? "", monto: x.d?.monto ? String(Math.round(x.d.monto / 100)) : "", vence: deIso(x.d?.vence ?? null) }), v = F.d;
  const conMonto = x.tipo === "seguro" || x.tipo === "fianza", conNumero = x.tipo !== "antecedentes", iso = v.vence ? fechaIso(v.vence) : null, malFecha = !!v.vence && (!iso || !diaReal(iso) || iso < c.d.conf!.hoy);
  const cierra = () => c.setUi({ confDet: null });
  return [
    ...(conNumero ? [{ type: "field", k: conMonto ? E2("NÚMERO DE PÓLIZA (OPCIONAL)", "POLICY NUMBER (OPTIONAL)") : E2("NÚMERO (OPCIONAL)", "NUMBER (OPTIONAL)"), val: v.numero, max: 40, onChange: (z: string) => F.set({ numero: z.replace(/[^A-Za-z0-9 #./-]/g, "").slice(0, 40) }), help: E2("Solo lo ven tú y To’Latino.", "Only you and To’Latino see it.") } as Bloque] : []),
    ...(conMonto ? [cajaDinero(E2, { k: E2("HASTA CUÁNTO CUBRE (OPCIONAL)", "COVERAGE AMOUNT (OPTIONAL)"), val: v.monto, enteros: true, cero: false, min: 1, max: 100_000_000, ph: "1000000", onChange: (z) => F.set({ monto: z }), help: E2("Solo lo ven tú y To’Latino.", "Only you and To’Latino see it.") })] : []),
    { type: "field", k: E2("VENCE (OPCIONAL)", "EXPIRES (OPTIONAL)"), val: v.vence, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (z: string) => F.set({ vence: fechaTecleada(z) }), help: E2("Al pasar esa fecha deja de salir en tu página hasta que la actualices.", "After that date it stops showing on your page until you update it.") },
    ...(malFecha ? [{ type: "note", falta: true, tone: "warn", t: E2("La fecha va como MM/DD/AAAA y no puede haber pasado.", "Use MM/DD/YYYY, and it cannot be in the past.") } as Bloque] : []),
    { type: "acts", items: [
      { l: on ? E2("Guardar", "Save") : E2("Declarar que lo tengo", "Declare that I have it"), v: "primary", icon: "check", off: c.pending || malFecha || (conMonto && !!malEscrito(E2, v.monto, CUBRE_HASTA)), onClick: () => c.run(() => confianzaDeclarar(d.id, { clase: x.clase, numero: v.numero || null, monto: conMonto && v.monto.trim() ? numeroDe(v.monto, CUBRE_HASTA) : null, vence: iso }), E2("Guardado. Sale como «declarado por el negocio».", "Saved. It shows as “declared by the business”."), cierra) },
      ...(on ? [{ l: E2("Ya no lo tengo", "I no longer have it"), v: "secondary", off: c.pending, onClick: () => c.run(() => confianzaRetirar(d.id, x.clase), E2("Quitado de tu página.", "Removed from your page."), cierra) }] : [])] },
  ];
}

export function confianza(c: Ctx): Sec {
  const { E2, d, ui } = c, X = d.conf;
  if (!X) return { blocks: [{ type: "note", tone: "info", icon: "info", t: E2("Esta parte es para servicios del hogar.", "This part is for home services.") }], ed: null };
  const out: Bloque[] = [...garantiaBloques(c), { type: "group", k: E2("LO QUE DECLARAS", "WHAT YOU DECLARE") },
    { type: "note", tone: "ink", icon: "law", t: E2("Lo que marcas aquí sale en tu página como «declarado por el negocio», nunca como verificado. Declara solo lo que tienes: To’Latino puede pedirte el documento y retirar lo que no sea cierto.", "What you mark here shows on your page as “declared by the business”, never as verified. Declare only what you have: To’Latino may ask for the document and remove what is not true.") }];
  for (const x of X.clases) {
    const s = x.d, ab = ui.confDet === x.clase, puede = !d.soloVer && s?.status !== "removed";
    const T = x.verificada ? { ...VERDE, tag: E2("VERIFICADA", "VERIFIED"), s: E2("To’Latino la revisó en el registro oficial.", "To’Latino checked it in the official registry.") }
      : s?.status === "removed" ? { ...ROJO, tag: E2("RETIRADA", "REMOVED"), s: E2(`La retiró To’Latino: ${s.motivo}`, `Removed by To’Latino: ${s.motivo}`) }
      : s?.vencida ? { ...ROJO, tag: E2("VENCIDA", "EXPIRED"), s: E2(`Venció el ${dia(c, s.vence!)}. No sale en tu página.`, `Expired on ${dia(c, s.vence!)}. It is not on your page.`) }
      : s ? { ...AMBAR, tag: E2("DECLARADA POR TI", "DECLARED BY YOU"), s: s.vence ? E2(`Sale en tu página hasta el ${dia(c, s.vence)}`, `On your page until ${dia(c, s.vence)}`) : E2("Sale en tu página", "It shows on your page") }
      : { ...GRIS, tag: E2("SIN DECLARAR", "NOT DECLARED"), s: E2("No sale en tu página", "It is not on your page") };
    out.push({ type: "rows", items: [{ key: `conf:${x.clase}`, icon: ICONO[x.tipo] ?? "law", ibg: T.ibg, ifg: T.ifg, t: bi(c, x.t), s: T.s, tag: T.tag, tone: T.tone, chev: puede, ...(puede ? { onClick: () => c.setUi({ confDet: ab ? null : x.clase }) } : {}) } as Fila] });
    if (ab && puede) out.push(...editor(c, x));
  }
  if (d.lic && !d.soloVer) out.push({ type: "note", tone: "info", icon: "law", t: E2("¿Tienes una licencia o un registro que se pueda comprobar? Mándanos el número para que salga como verificada.", "Do you have a license or registration that can be checked? Send us the number so it shows as verified."), cta: E2("Tus licencias", "Your licenses"), onCta: () => c.go("pag", "lic") });
  return { blocks: out, ed: null };
}
