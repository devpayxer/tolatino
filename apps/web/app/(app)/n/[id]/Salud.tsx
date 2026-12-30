"use client";
/* Ficha de Doctores (4i · prototipo neg-salud-listing.js: listingAdd, sheetVals, segVals). Servicios por sección con su precio
   según TU seguro, notas (911, idioma, según ingresos, cómo funciona), «Tu seguro» (lista EN TU CUENTA / SOLO ESTA VISITA y
   formulario), la hoja del servicio (precio con o sin seguro, IMPORTANTE, ¿Con quién?) y la columna / barra. Compuesto con el
   sistema de diseño (Button, Chip, Icon). El servidor decide: la compatibilidad se vuelve a calcular al pedir la cita. */
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ComponentType, type MouseEvent } from "react";
import type { Seguro } from "@/lib/mis-seguros";
import { alSitio, mayus, preguntaSeguro, sitioSalud } from "@/lib/salud-tipo";
import { compat, nombreSeguro, precioSalud, sinCostoCon, type SeguroRef } from "@/lib/salud-compat";
import { QueTraer } from "./QueTraer";
import { Visitas } from "./Visitas";
import type { SaludPublico, SvcPub } from "@/lib/salud-publico";
import { seguroGuardar, seguroUsar } from "../../cuenta/seguros/acciones";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import type { Extra, QueHace } from "./limpio/ExtraServ";

type N = "Icon" | "Button" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<N, ComponentType<any>>;
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const stop = (e?: MouseEvent) => e?.stopPropagation();
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60";
export const TIPOS = [["medicaid", "Medicaid", "Medicaid"], ["medicare", "Medicare", "Medicare"], ["chip", "CHIP (niños)", "CHIP (kids)"], ["priv", "Seguro del trabajo o privado", "Employer or private"], ["none", "No tengo seguro", "No insurance"]] as const;
export const PARA = [["yo", "Para mí", "For me"], ["hijo", "Para mi hijo o hija", "For my child"], ["otro", "Para otra persona", "For someone else"]] as const;
const LANG = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { es: E2("Español", "Spanish"), en: E2("English", "English"), pt: E2("Português", "Portuguese"), ht: E2("Kreyòl", "Haitian Creole") }; };
type Seg = SeguroRef & { id: string; last4: string | null; para: string; cuenta: boolean };

/* alElegir: quien lleva su propia elección (el Booking) se entera solo cuando la persona elige en la hoja «Tu seguro»;
   `seg` es un objeto nuevo en cada pintado y no sirve para eso. */
export function useSalud(sp: SaludPublico | null, es: boolean, alElegir?: (id: string) => void, tope = 4) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [hoja, setHoja] = useState<string | null>(null);
  const [segHoja, setSegHoja] = useState<boolean | "form">(false); // "form" = abre ya en el formulario
  const [tmp, setTmp] = useState<Seg | null>(null); // «solo esta visita» (sin cuenta)
  const [sel, setSel] = useState<string | null>(null);
  if (!sp) return null;
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const cuenta: Seg[] = sp.segs.map((x: Seguro) => ({ id: x.id, kind: x.kind, insurer: x.insurer, plan: x.plan, st: x.st, last4: x.last4, para: x.para, cuenta: true }));
  const segs = [...cuenta, ...(tmp ? [tmp] : [])];
  const seg = segs.find((x) => x.id === sel) ?? (tmp && !cuenta.length ? tmp : null) ?? cuenta.find((x) => sp.segs.find((y) => y.id === x.id)?.principal) ?? segs[0] ?? null;
  const cp = compat(preguntaSeguro(sp.tipo) ? sp.clinica : { ...sp.clinica, sin: true }, seg, sp.cat, es); // en el veterinario no hay seguro que mirar
  const tg = (k: string) => sp.tags.includes(k);
  const medico = sp.tipo === "consulta", conSeg = preguntaSeguro(sp.tipo), sitio = sitioSalud(sp.tipo, es), Sitio = mayus(sitio); // DO-2 · cómo se le dice al lugar
  const soloSinCita = sp.servicios.every((s) => s.k === "walk");
  const meta = (s: SvcPub) => [{ cons: E2("CONSULTA", "VISIT"), tele: E2("POR VIDEO", "VIDEO"), walk: E2("SIN CITA", "WALK-IN"), free: sinCostoCon(s, sp.clinica, seg) ? E2("GRATIS CON TU SEGURO", "FREE WITH YOUR INSURANCE") : s.seg.length ? E2("GRATIS CON ALGUNOS SEGUROS", "FREE WITH SOME INSURANCE") : E2("CON CITA", "BY APPOINTMENT"), proc: E2("PRECIO FIJO", "FLAT PRICE"), desde: E2("CON CITA", "BY APPOINTMENT"), cotiza: E2("CON CITA", "BY APPOINTMENT"), pack: E2("PAQUETE", "PACKAGE") }[s.k] ?? "",
    s.k !== "walk" ? `${s.dur} MIN` : "", s.k === "walk" && sp.espera ? E2(`ESPERA ~${sp.espera.min} MIN AHORA`, `~${sp.espera.min} MIN WAIT NOW`) : ""].filter(Boolean).join(" · ");
  const item = (s: SvcPub) => { const P = precioSalud(s, sp.clinica, seg, es); return { id: s.id, name: nm(s.name), foto: s.foto, meta: `${meta(s)}${P.s ? ` · ${P.s}` : ""}`, price: P.l, walk: s.k === "walk" }; };
  const secs = [...sp.secciones.map((sc) => ({ title: nm(sc.name).toUpperCase(), items: sp.servicios.filter((s) => s.sec === sc.id).map(item) })),
    { title: E2("OTROS", "OTHER"), items: sp.servicios.filter((s) => !sp.secciones.some((sc) => sc.id === s.sec)).map(item) }].filter((x) => x.items.length);
  const notes: [string, string][] = !conSeg ? [] : [["emergency", E2("Si es una emergencia, llama al 911. Dolor de pecho, falta de aire, sangrado fuerte o señales de derrame: no esperes una cita.", "If it is an emergency, call 911. Chest pain, trouble breathing, heavy bleeding or stroke signs: do not wait for an appointment.")]];
  if (medico && tg("medesp")) notes.push(["language", E2("El médico habla español. Cada profesional dice sus idiomas en Staff.", "The doctor speaks Spanish. Each provider lists their languages in Staff.")]);
  else if (sp.h.interp) notes.push(["language", E2(`${Sitio} ofrece intérprete sin costo. Pídelo al hacer tu cita.`, `${Sitio} offers a free interpreter. Ask for one when you book.`)]);
  else if (sp.h.langs.includes("es")) notes.push(["language", E2("Personal bilingüe en recepción.", "Bilingual front desk.")]);
  if (conSeg && sp.h.escala) notes.push(["dollar", E2("Si no tienes seguro, pagas según tus ingresos.", "If uninsured, you pay based on income.") + (sp.h.sinid ? E2(" No piden papeles ni seguro social.", " No papers or SSN required.") : "")]);
  notes.push(["calendar", soloSinCita ? E2("No toma citas: llegas y te atienden por orden. La espera se actualiza aquí.", "No appointments: walk in and you are seen in order. The wait updates here.")
    : sp.debeLlamar ? E2(`No llegaste a ${sp.h.faltas.veces} citas aquí en los últimos ${sp.h.faltas.meses} meses. Para pedir otra, llama ${alSitio(sp.tipo)}.`, `You missed ${sp.h.faltas.veces} visits here in the last ${sp.h.faltas.meses} months. To request another, call ${sitio}.`)
    : !sp.h.nuevos && sp.sesion && !sp.paciente ? (conSeg ? E2("Por ahora solo atiende a sus pacientes. Si ya eres paciente, llama para pedir tu cita.", "For now it only sees its own patients. If you already are one, call to request your visit.") : E2("Por ahora solo atiende a sus clientes. Si ya lo eres, llama para pedir tu cita.", "For now it only sees its own customers. If you already are one, call to request your visit."))
    : !sp.h.nuevos ? (conSeg ? E2("Por ahora solo atiende a sus pacientes: si ya eres paciente, pide tu cita aquí.", "For now it only sees its own patients: if you already are one, request your visit here.") : sp.sinNadie ? E2("Por ahora no toma citas en línea: llama al consultorio.", "Not taking online bookings right now: call the clinic.")
        : E2("Por ahora solo atiende a sus clientes: si ya lo eres, pide tu cita aquí.", "For now it only sees its own customers: if you already are one, request your visit here."))
      : conSeg ? E2(`Booking es una solicitud: ${sitio} revisa tu seguro y confirma la hora.`, `Booking is a request: ${sitio} checks your insurance and confirms the time.`) : E2(`Booking es una solicitud: ${sitio} confirma la hora.`, `Booking is a request: ${sitio} confirms the time.`)]);
  const insL = sp.h.ins.map((k) => { const c = sp.cat.find((z) => z.key === k); return c ? nm(c.name).replace(/ \(.*\)$/, "") : k; });
  const sinL = !sp.h.sin ? E2("Solo con seguro", "Insurance only") : sp.h.cash ? usd(sp.h.cash) : E2("Pregunta el precio", "Ask the price");
  const riel = [soloSinCita || sp.espera ? { k: E2("SIN CITA AHORA", "WALK-IN NOW"), v: sp.espera ? E2(`Espera ~${sp.espera.min} min`, `~${sp.espera.min} min wait`) : E2("Llega y te atienden", "Walk in") } : { k: E2("SEGUROS", "INSURANCE"), v: `${sp.h.ins.length}` },
    { k: E2("SEGUROS", "INSURANCE"), v: insL.slice(0, 2).join(" · ") || "—" },
    medico && tg("medesp") ? { k: E2("IDIOMA", "LANGUAGE"), v: E2("El médico habla español", "Doctor speaks Spanish") } : { k: E2("SIN SEGURO", "UNINSURED"), v: sinL }];
  if (!conSeg) riel.splice(0, riel.length, { k: E2("CITA", "VISIT"), v: soloSinCita ? E2("Sin cita", "Walk-in") : E2("Con cita", "By appointment") }, { k: E2("IDIOMA", "LANGUAGE"), v: sp.h.langs.map((l) => LANG(es)[l] ?? l).join(" · ") || E2("Pregunta en recepción", "Ask the front desk") });
  else if (!(soloSinCita || sp.espera)) riel[0] = { k: E2("SIN SEGURO", "UNINSURED"), v: sinL };
  // Cada dato una sola vez: si «SIN SEGURO» pasó al primer lugar, no se repite al final.
  for (let j = riel.length - 1; j > 0; j--) if (riel.findIndex((x) => x.k === riel[j]!.k) < j) riel.splice(j, 1);
  const desde = !conSeg ? E2("Servicios", "Services") : seg && cp?.ok && !cp.sinSeguro ? E2("Con tu seguro", "With your insurance") : sp.h.sin && sp.h.cash ? `${E2("Sin seguro ", "Uninsured ")}${usd(sp.h.cash)}` : E2("Servicios", "Services");
  const llamar = () => { if (sp.negocio.telefono) location.href = `tel:${sp.negocio.telefono}`; };
  const llegar = () => abrirComoLlegar({ dir: sp.negocio.direccion ?? sp.negocio.nombre });
  return {
    sp, es, E2, medico, conSeg, sitio, Sitio, nm, secs, notes, seg, segs, cp, riel, desde, soloSinCita, insL, tg, hoja, abrir: (id: string, e?: MouseEvent) => { stop(e); setHoja(id); }, cerrar: () => setHoja(null),
    segHoja, setSegHoja, setTmp, elegir: (id: string) => { setSel(id); alElegir?.(id); }, cita: !!alElegir, sel, top: sp.servicios.slice(0, tope).map(item), total: sp.servicios.length, llamar, llegar, router,
  };
}
export type Sa = NonNullable<ReturnType<typeof useSalud>>;

/* «Tu seguro» (V.ax.veh): en la pestaña y en la hoja del servicio. */
function TuSeguro({ v, it }: { v: Sa; it?: SvcPub }) {
  const { E2 } = v, s = v.seg, cp = it && s && sinCostoCon(it, v.sp.clinica, s) ? compat(v.sp.clinica, s, v.sp.cat, v.es, true) : v.cp;
  if (!v.conSeg) return null;
  return (
    <button type="button" data-screen-label="Ficha · Tu seguro" onClick={() => v.setSegHoja(true)} className="flex w-full items-center gap-3 rounded-[15px] bg-paper px-3.5 py-[13px] text-left">
      <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name="insurance" size={20} color="var(--tl-white)" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{s ? E2("TU SEGURO", "YOUR INSURANCE") : E2("¿ACEPTAN TU SEGURO?", "DO THEY TAKE YOUR INSURANCE?")}</span>
        <span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{s ? nombreSeguro(s, v.sp.cat, v.es) : E2("Agrega tu seguro", "Add your insurance")}</span>
        {s?.last4 ? <span className="mt-[3px] block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">••• {s.last4}</span>
          : !s ? <span className="mt-[3px] block text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Te decimos si lo aceptan y el precio sin seguro.", "We tell you if they take it and the uninsured price.")}</span> : null}
        {cp && <span className="mt-1.5 flex items-center gap-[5px] text-[11.5px] font-bold" style={{ color: cp.ok ? "var(--tl-open-text)" : "var(--tl-pro-ink)" }}><Icon name={cp.ok ? "check" : "warning"} size={13} color="currentColor" />{cp.t}</span>}
      </span>
      <span className="flex-none text-[12.5px] font-bold text-action">{s ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>
    </button>
  );
}

function Fila({ v, it, tarjeta }: { v: Sa; it: Sa["top"][number]; tarjeta?: boolean }) {
  const sinNadie = !it.walk && v.sp.sinNadie, cta = it.walk ? v.E2("Cómo llegar", "Directions") : sinNadie ? v.E2("Llamar", "Call") : "Booking";
  return (
    <div className={tarjeta ? "flex items-center gap-[13px] rounded-[18px] border border-ink/[.08] bg-white p-3.5" : "flex items-center gap-[13px] border-b border-ink/[.07] py-3.5"}>
      <button type="button" onClick={(e) => v.abrir(it.id, e)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-[13px] text-left">
        <span className="h-14 w-14 flex-none rounded-[15px] bg-photo-bg" style={fondo(it.foto, 56)} />
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-bold leading-[1.3]">{it.name}</div>
          <div className="mt-1 font-mono text-[10px] font-semibold leading-[1.4] tracking-[0.04em] text-ink/60">{it.meta}</div>
          <div className="mt-1.5 font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{it.price}</div>
        </div>
      </button>
      <Button variant="soft" size="md" onClick={(e: MouseEvent) => { if (it.walk) { stop(e); v.llegar(); } else if (sinNadie && v.sp.negocio.telefono) { stop(e); v.llamar(); } else v.abrir(it.id, e); }}>{cta}</Button>
    </div>
  );
}

export function SaTab({ v, desk }: { v: Sa; desk: boolean }) {
  return (
    <div data-screen-label={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} className={desk ? "flex max-w-[760px] flex-col gap-4 pt-6" : "flex flex-col gap-4 px-5 pt-[18px]"}>
      <TuSeguro v={v} />
      {v.notes.map(([ic, t]) => (
        <div key={t} className={`flex items-start gap-[11px] rounded-2xl px-3.5 py-[13px] ${ic === "emergency" ? "bg-danger/[.07]" : "bg-action/[.07]"}`}>
          <span className="grid flex-none pt-px"><Icon name={ic} size={17} color={ic === "emergency" ? "var(--tl-danger)" : "var(--tl-action)"} /></span>
          <span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{t}</span>
        </div>
      ))}
      <div className="flex flex-col gap-[22px]">
        {v.secs.map((sc) => (
          <div key={sc.title}>
            <div className="font-mono text-[11px] font-extrabold tracking-[0.14em] text-ink/60">{sc.title}</div>
            <div className={desk ? "mt-3 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1"}>{sc.items.map((it) => <Fila key={it.id} v={v} it={it} tarjeta={desk} />)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* La hoja del servicio (sheetVals, salud: 1). */
export function SaHoja({ v }: { v: Sa }) {
  const { sp, E2, es, nm } = v;
  const [con, setCon] = useState<string>("any");
  if (!v.hoja) return null;
  const s = sp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const P = precioSalud(s, sp.clinica, v.seg, es), walk = s.k === "walk";
  const docs = sp.gente.filter((p) => !s.who.length || s.who.includes(p.id));
  const habla = (p: { langs: string[] }) => (p.langs.includes("es") ? E2("HABLA ESPAÑOL", "SPEAKS SPANISH") : sp.h.interp ? E2("HABLA INGLÉS · INTÉRPRETE GRATIS", "SPEAKS ENGLISH · FREE INTERPRETER") : p.langs.map((l) => (LANG(es)[l] ?? l)).join(" · ").toUpperCase());
  const llamar = !walk && (!sp.can || !sp.booking);
  const fila = walk && (sp.fila?.on || sp.fila?.mio != null); // DO-4 · apartar un lugar sin cita
  const cta = fila ? (sp.fila!.mio != null ? E2(`Tu número: ${sp.fila!.mio}`, `Your number: ${sp.fila!.mio}`) : E2("Apartar mi lugar", "Save my spot")) : walk ? E2("Cómo llegar", "Directions") : llamar ? (sp.negocio.telefono ? E2("Llama para tu cita", "Call to book") : E2("Pide tu cita en el local", "Book in person")) : s.k === "tele" ? E2("Elegir hora del video", "Choose video time") : E2("Elegir hora", "Choose a time");
  const go = () => {
    if (fila) return v.router.push(`/n/${sp.negocio.id}/fila?s=${s.id}`);
    if (walk) return v.llegar();
    if (llamar) return v.llamar();
    const q = new URLSearchParams({ s: s.id }); if (con !== "any") q.set("c", con); if (v.seg && v.seg.cuenta) q.set("seg", v.seg.id);
    v.router.push(`/n/${sp.negocio.id}/consulta?${q.toString()}`);
  };
  const pagoT = P.declarado ? E2(`${v.Sitio} dice que normalmente no tiene costo con tu seguro. Confírmalo antes de ir.`, `${v.Sitio} says it usually has no cost with your insurance. Confirm with them before you go.`)
    : P.copago && s.k === "pack" ? E2("Apartas la primera sesión. Pregunta cuánto cubre tu seguro del paquete; se paga en el local, nada en la app.", "You book the first session. Ask how much of the package your insurance covers; it is paid in person, nothing in the app.")
    : P.copago ? E2(`Pregunta tu copago ${alSitio(sp.tipo)} o a tu seguro. Pagas ese día; nada se cobra antes.`, `Ask ${v.sitio} or your insurer about your copay. You pay at the visit; nothing is charged before.`)
    : !sp.clinica.sin && v.cp && !v.cp.puede ? E2("Aquí solo atienden con un seguro que acepten.", "They only see patients with an insurance they take.")
      : s.k === "pack" ? E2("Apartas la primera sesión. El paquete se paga en el local; nada se cobra en la app.", "You book the first session. The package is paid in person; nothing is charged in the app.")
      : s.k === "cotiza" || s.k === "desde" ? E2(`${v.Sitio} te dice el total antes de hacer nada. Nada se cobra en la app.`, `${v.Sitio} gives you the total before doing anything. Nothing is charged in the app.`)
      : E2("Pagas en la cita. Nada se cobra antes.", "You pay at the visit. Nothing is charged before.");
  return (
    <div data-screen-label="Servicio · Salud" className="fixed inset-0 z-[60]">
      <div onClick={v.cerrar} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={nm(s.name)} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex-1 overflow-y-auto">
          <div className="relative h-[180px] flex-none bg-photo-bg" style={fondo(s.foto ?? sp.negocio.foto, 540)}>
            <button type="button" aria-label={E2("Cerrar", "Close")} onClick={v.cerrar} className="absolute right-3.5 top-3.5 grid h-9 w-9 place-items-center rounded-xl bg-white/[.94]"><Icon name="close" size={15} strokeWidth={2.4} /></button>
          </div>
          <div className="flex flex-col gap-4 px-5 pb-6 pt-[18px]">
            <div>
              <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{nm(s.name)}</div>
              <div className="mt-[9px] flex flex-wrap items-center gap-2.5"><span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{P.l}</span>{P.s && <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{P.s}</span>}</div>
              {s.k === "free" && s.seg.length > 0 && !s.gratis && <div className="mt-2 text-pretty text-[12px] font-semibold leading-[1.5] text-ink/70">{`${E2(`${v.Sitio} dice que no cuesta con: `, `${v.Sitio} says it costs nothing with: `)}${sp.cat.filter((x) => s.seg.includes(x.key) && sp.clinica.ins.includes(x.key)).map((x) => nm(x.name)).join(", ")}.`}</div>}
              {nm(s.desc) && <p className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-ink/65">{nm(s.desc)}</p>}
            </div>
            {s.no.length > 0 && (
              <div className="rounded-2xl bg-pro/[.14] px-3.5 py-3">
                <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-pro-ink">{E2("IMPORTANTE", "IMPORTANT")}</div>
                {s.no.map((z) => <div key={z.es} className="mt-1.5 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/80">{nm(z)}</div>)}
              </div>)}
            <Visitas fases={s.fases} conSeguro={v.conSeg} es={es} />
            <QueTraer trae={s.trae} tele={s.k === "tele"} quien={sp.negocio.nombre} mascota={!v.conSeg} es={es} />
            {!walk && <TuSeguro v={v} it={s} />}
            {!walk && docs.length > 0 && (
              <div>
                <div className={K}>{E2("¿CON QUIÉN?", "WITH WHOM?")}</div>
                <div role="radiogroup" aria-label={E2("¿Con quién?", "With whom?")} className="mt-2 flex flex-col gap-2">
                  {[{ id: "any", t: E2("Cualquiera", "Anyone"), s: E2("EL PRIMERO LIBRE", "FIRST AVAILABLE") }, ...docs.map((p) => ({ id: p.id, t: p.nombre, s: `${p.lic ? nm(p.lic).toUpperCase() + " · " : ""}${habla(p)}` }))].map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={con === o.id} onClick={() => setCon(o.id)} className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${con === o.id ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
                      <span className={`box-border h-5 w-5 flex-none rounded-full ${con === o.id ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
                      <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{o.t}</span><span className="mt-0.5 block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{o.s}</span></span>
                    </button>))}
                </div>
              </div>)}
            <div className="flex items-start gap-[11px] rounded-2xl bg-paper px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="card" size={16} color="rgba(11,14,18,.6)" /></span><span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{walk ? (sp.espera ? E2(`Sin cita: llegas y te atienden por orden. Espera ahora ~${sp.espera.min} min.`, `Walk-in: you are seen in order. Wait now ~${sp.espera.min} min.`) : E2("Sin cita: llegas y te atienden por orden.", "Walk-in: you are seen in order.")) : pagoT}</span></div>
          </div>
        </div>
        <div className="flex flex-none items-center gap-3.5 border-t border-ink/[.08] bg-white px-4 pb-[22px] pt-3 lg:pb-4">
          <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{!v.conSeg ? E2("PRECIO", "PRICE") : v.seg && !v.cp?.sinSeguro && v.cp?.ok ? E2("CON TU SEGURO", "WITH YOUR INSURANCE") : !sp.clinica.sin ? E2("PRECIO", "PRICE") : E2("SIN SEGURO", "UNINSURED")}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{P.l}</div></div>
          <div className="flex min-w-0 flex-1"><Button block icon={fila ? "clock" : walk ? "pin" : llamar ? "phone" : "calendar"} onClick={go}>{cta}</Button></div>
        </div>
      </div>
    </div>
  );
}

/* «Tu seguro» (segVals): lista (EN TU CUENTA / SOLO ESTA VISITA) o formulario. */
export function SaSeguro({ v }: { v: Sa }) {
  const { sp, E2, es } = v;
  const [modo, setModo] = useState<"list" | "form">(v.segs.length && v.segHoja !== "form" ? "list" : "form");
  const [f, setF] = useState({ kind: "", plan: "", num: "", para: "yo" });
  const [err, setErr] = useState(""), [busy, start] = useTransition();
  const viva = useRef(true); useEffect(() => { viva.current = true; return () => { viva.current = false; }; }, []);
  if (!v.segHoja) return null;
  const pubs = sp.cat.filter((c) => c.kind === "pub"), privs = sp.cat.filter((c) => c.kind === "priv");
  const planes = f.kind === "priv" ? privs.map((p) => ({ key: p.key, l: es ? p.name.es : p.name.en })) : (pubs.find((p) => p.key === f.kind)?.plans ?? []).filter((p) => !p.hidden).map((p) => ({ key: p.key, l: es ? p.name.es : p.name.en }));
  const can = !!f.kind && (f.kind === "none" || (f.kind === "priv" ? !!f.plan : !planes.length || !!f.plan));
  const cerrar = () => v.setSegHoja(false);
  const guardar = () => {
    if (!can) return;
    setErr("");
    if (!sp.sesion) { // sin cuenta: solo para esta visita (no se guarda en ningún lado)
      v.setTmp({ id: "tmp", kind: f.kind as SeguroRef["kind"], insurer: f.kind === "priv" ? f.plan : f.kind === "none" ? null : f.kind, plan: f.kind === "priv" || f.kind === "none" ? null : f.plan || null, st: sp.clinica.st, last4: f.num ? f.num.slice(-4).toUpperCase() : null, para: f.para, cuenta: false });
      v.elegir("tmp"); cerrar(); return;
    }
    if (v.cita && f.kind === "none") { v.elegir("none"); cerrar(); return; } // en el Booking, «No tengo seguro» ya es una opción: no se guarda otra
    start(async () => {
      const r = await seguroGuardar({ kind: f.kind, plan: f.plan || null, num: f.num || null, para: f.para, st: sp.clinica.st }).catch(() => null);
      if (!r || !r.ok) { setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar.", "Could not save.")); return; }
      if (!viva.current) { refrescar(v.router); return; } // cerró la hoja mientras guardaba: queda en su cuenta, pero lo elegido después no se pisa
      if (!v.cita) await seguroUsar(r.id).catch(() => null); // lo que se elige para UNA cita no cambia el principal de la cuenta
      v.elegir(r.id); cerrar(); refrescar(v.router);
    });
  };
  const usar = (x: Seg) => { v.elegir(x.id); if (x.cuenta && !v.cita) start(async () => { setErr(""); const r = await seguroUsar(x.id).catch(() => null); if (!r?.ok) { setErr(r ? E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.") : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); return; } refrescar(v.router); }); };
  const lista = modo === "list" && v.segs.length > 0;
  const para = (p: string) => { const x = PARA.find((z) => z[0] === p); return x ? (es ? x[1] : x[2]) : ""; };
  return (
    <div data-screen-label="Tu seguro" className="fixed inset-0 z-[70]">
      <div onClick={cerrar} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={E2("Tu seguro", "Your insurance")} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex items-start gap-3 border-b border-ink/[.07] px-5 pb-3.5 pt-5">
          <div className="min-w-0 flex-1"><div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("Tu seguro", "Your insurance")}</div><div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("En cada lugar te decimos si lo aceptan. Tu copago lo sabe tu seguro.", "We tell you at every place whether they take it. Your insurer knows your copay.")}</div></div>
          <button type="button" aria-label={E2("Cerrar", "Close")} onClick={cerrar} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {err && <div role="alert" ref={verAviso} className="rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12.5px] font-semibold text-danger">{err}</div>}
          {lista ? (<>
            <div role="radiogroup" aria-label={E2("Tus seguros", "Your insurance")} className="flex flex-col gap-2">
              {v.segs.map((x) => { const on = (v.cita ? v.sel === x.id || (v.sel === "none" && x.kind === "none") : v.seg?.id === x.id); return (
                <button key={x.id} type="button" role="radio" aria-checked={on} onClick={() => usar(x)} className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
                  <span className={`box-border h-5 w-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
                  <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{nombreSeguro(x, sp.cat, es, sp.clinica.st)}</span><span className="mt-0.5 block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{[x.last4 ? `••• ${x.last4}` : "", para(x.para)].filter(Boolean).join(" · ").toUpperCase()}</span></span>
                  <span className="flex-none font-mono text-[8.5px] font-bold tracking-[0.1em] text-open-text">{x.cuenta ? E2("EN TU CUENTA", "IN YOUR ACCOUNT") : E2("SOLO ESTA VISITA", "THIS VISIT ONLY")}</span>
                </button>); })}
            </div>
            <div className="flex"><Button variant="secondary" icon="plus" onClick={() => setModo("form")}>{E2("Agregar otro seguro", "Add another insurance")}</Button></div>
          </>) : (<>
            {v.segs.length > 0 && <button type="button" onClick={() => setModo("list")} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[12.5px] font-bold text-action"><Icon name="chevronLeft" size={14} />{E2("Tus seguros", "Your insurance")}</button>}
            <div><div className={K}>{E2("TU SEGURO", "YOUR INSURANCE")}</div><div className="mt-2 flex flex-wrap gap-2">{TIPOS.filter(([k]) => k === "none" || (k === "priv" ? privs.length > 0 : pubs.some((p) => p.key === k))).map(([k, a, b]) => <Chip key={k} variant={f.kind === k ? "selected" : "filter"} onClick={() => setF({ ...f, kind: f.kind === k ? "" : k, plan: "" })}>{es ? a : b}</Chip>)}</div>
              {f.kind === "none" && <div className="mt-2 rounded-[12px] bg-pro/[.14] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-pro-ink">{E2("Cada lugar dice su precio sin seguro. Algunos cobran según tus ingresos o no piden papeles.", "Each place shows its uninsured price. Some charge by income or ask for no papers.")}</div>}</div>
            {f.kind && f.kind !== "none" && planes.length > 0 && <div><div className={K}>{f.kind === "priv" ? E2("COMPAÑÍA", "COMPANY") : E2("PLAN", "PLAN")}</div><div className="mt-2 flex flex-wrap gap-2">{planes.map((p) => <Chip key={p.key} variant={f.plan === p.key ? "selected" : "filter"} onClick={() => setF({ ...f, plan: f.plan === p.key ? "" : p.key })}>{p.l}</Chip>)}</div></div>}
            {f.kind && f.kind !== "none" && <div><div className={K}>{E2("NÚMERO DE MIEMBRO · OPCIONAL", "MEMBER ID · OPTIONAL")}</div><input aria-label={E2("Número de miembro", "Member ID")} value={f.num} onChange={(e) => setF({ ...f, num: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 20) })} placeholder={E2("Está en tu tarjeta", "It is on your card")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />
              <div className="mt-1.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("Guardamos solo los últimos 4. Los ve quien confirma tu cita.", "We keep only the last 4. Whoever confirms your visit sees them.")}</div></div>}
            <div><div className={K}>{E2("¿PARA QUIÉN ES?", "WHO IS IT FOR?")}</div><div className="mt-2 flex flex-wrap gap-2">{PARA.map(([k, a, b]) => <Chip key={k} variant={f.para === k ? "selected" : "filter"} onClick={() => setF({ ...f, para: k })}>{es ? a : b}</Chip>)}</div></div>
            {!sp.sesion && <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Sin cuenta, lo usamos solo en esta visita. Entra para guardarlo.", "Without an account, we use it only on this visit. Sign in to save it.")}</div>}
          </>)}
          <div className="flex items-start gap-[11px] rounded-2xl bg-action/[.07] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="lock" size={16} color="var(--tl-action)" /></span><span className="flex-1 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">{E2("To’Latino no ve tu historial médico. Tu seguro solo se usa para decirte si lo aceptan.", "To’Latino never sees your medical records. Your insurance is only used to tell you if it is accepted.")}</span></div>
        </div>
        <div className="flex-none border-t border-ink/[.08] px-4 pb-[22px] pt-3 lg:pb-4">{!lista && !can && <div data-te-falta="" className="mb-2 text-center text-[12px] font-bold text-pro-ink">{!f.kind ? E2("Falta: tu seguro", "Still needed: your insurance") : f.kind === "priv" ? E2("Falta: la compañía", "Still needed: the company") : E2("Falta: el plan", "Still needed: the plan")}</div>}<div className="flex">{lista ? <Button block onClick={cerrar}>{E2("Listo", "Done")}</Button> : <Button block disabled={!can || busy} onClick={guardar}>{busy ? E2("Guardando…", "Saving…") : E2("Guardar seguro", "Save insurance")}</Button>}</div></div>
      </div>
    </div>
  );
}

export function SaResumen({ v, desk, onAll }: { v: Sa; desk: boolean; onAll?: () => void }) {
  const { E2 } = v;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px] lg:tracking-[-0.035em]">{E2("Servicios", "Services")}</div>
        {onAll && <button type="button" onClick={onAll} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Ver todos", "See all")}</button>}
      </div>
      {v.sp.espera && (
        <div data-screen-label="Resumen · sin cita ahora" className="mt-3 flex items-center gap-3 rounded-[16px] bg-signal/[.12] px-3.5 py-3">
          <Icon name="clock" size={18} color="var(--tl-open-text)" />
          <div className="min-w-0 flex-1"><div className="font-mono text-[9px] font-bold tracking-[0.14em] text-open-text">{E2("SIN CITA · AHORA", "WALK-IN · NOW")}</div><div className="mt-1 text-[14px] font-bold">{E2(`Espera ~${v.sp.espera.min} min`, `~${v.sp.espera.min} min wait`)}</div><div className="text-[11.5px] font-medium text-ink/60">{E2("Si es grave, llama al 911.", "If it is serious, call 911.")}</div></div>
          <span className="flex-none font-mono text-[9px] font-bold tracking-[0.08em] text-ink/60">{E2(`HACE ${v.sp.espera.hace} MIN`, `${v.sp.espera.hace} MIN AGO`)}</span>
        </div>)}
      {v.sp.fila && (v.sp.fila.on || v.sp.fila.mio != null) && (
        <button type="button" data-pieza="fila" onClick={() => v.router.push(`/n/${v.sp.negocio.id}/fila`)} className="mt-2.5 flex min-h-11 w-full items-center gap-3 rounded-[16px] border border-ink/[.08] bg-white px-3.5 py-3 text-left">
          <Icon name="users" size={18} color="var(--tl-action)" />
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{v.sp.fila.mio != null ? E2(`Tienes el número ${v.sp.fila.mio}`, `You have number ${v.sp.fila.mio}`) : E2("Aparta tu lugar antes de salir", "Save your spot before you leave")}</span><span className="mt-0.5 block text-[11.5px] font-medium text-ink/60">{v.sp.fila.mio != null ? E2("Mira cuántos van antes que tú.", "See how many are ahead of you.") : v.sp.fila.n === 0 ? E2("Nadie en la fila ahora. No es una cita.", "No one in line now. It is not an appointment.") : v.sp.fila.n === 1 ? E2("1 lugar en la fila. No es una cita.", "1 spot in line. It is not an appointment.") : E2(`${v.sp.fila.n} lugares en la fila. No es una cita.`, `${v.sp.fila.n} spots in line. It is not an appointment.`)}</span></span>
          <Icon name="chevronRight" size={16} color="rgba(11,14,18,.6)" />
        </button>)}
      <div data-screen-label={desk ? "Resumen desktop · servicios" : "Resumen · servicios"} className={desk ? "mt-4 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1.5"}>
        {v.top.map((it) => <Fila key={it.id} v={v} it={it} tarjeta={desk} />)}
      </div>
      <SaDatos v={v} />
    </div>
  );
}

/* Hechos (SEGUROS · SIN SEGURO · IDIOMAS · PAGO) y «Cómo funciona» en 4 pasos (listingAdd facts / how). */
/* Lo que pinta la vista de siempre y la nueva: los datos, los pasos, la nota de ley, lo que dice la columna y qué hace el botón. */
export function saDatos(v: Sa): Extra & { ley: string } {
  const { E2, sp, es } = v;
  const idiomas = v.medico && v.tg("medesp") ? E2("El médico habla español · English", "Doctor speaks Spanish · English") : sp.h.interp ? E2("Inglés · con intérprete sin costo", "English · with a free interpreter") : sp.h.langs.map((l) => (LANG(es)[l] ?? l)).join(" · ") || E2("Pregunta en recepción", "Ask the front desk");
  const facts = ([
    ["insurance", E2("SEGUROS", "INSURANCE"), v.insL.join(" · ") || E2("Pregunta en recepción", "Ask the front desk")],
    ["dollar", E2("SIN SEGURO", "UNINSURED"), `${sp.h.sin ? sp.h.cash ? E2(`Consulta ${usd(sp.h.cash)}`, `Visit ${usd(sp.h.cash)}`) : E2("Pregunta el precio", "Ask the price") : E2("No atienden sin seguro", "No uninsured visits")}${sp.h.escala ? E2(" · según tus ingresos", " · income-based") : ""}`],
    ["language", E2("IDIOMAS", "LANGUAGES"), idiomas],
    ["card", E2("PAGO", "PAYMENT"), v.conSeg ? E2("Copago o precio en la consulta", "Copay or price at the visit") : E2("En el local, ese día", "In person, that day")],
  ] as [string, string, string][]).filter(([ic]) => v.conSeg || (ic !== "insurance" && ic !== "dollar"));
  const pasos = !v.conSeg ? [E2("Elige el servicio, el día y la hora.", "Choose the service, the day and the time."), E2(`La cita es una solicitud: ${v.sitio} la confirma.`, `The visit is a request: ${v.sitio} confirms it.`), E2("Pagas en el local. Nada se cobra antes.", "You pay in person. Nothing is charged before.")] : [E2("Agrega tu seguro: te decimos si lo aceptan.", "Add your insurance: we tell you if they take it."), E2("Si no lo aceptan o no tienes, te lo decimos antes de pedir la cita.", "If they do not take it or you have none, we tell you before booking."),
    E2(`La cita es una solicitud: ${v.sitio} revisa tu seguro y confirma.`, `The visit is a request: ${v.sitio} checks your insurance and confirms.`), E2("Pagas el copago o el precio en la consulta. Nada se cobra antes.", "You pay the copay or price at the visit. Nothing is charged before.")];
  const ley = !v.conSeg ? E2("To’Latino no da consejo veterinario. Si es una emergencia con tu mascota, llama a una veterinaria de urgencias.", "To’Latino does not give veterinary advice. If your pet has an emergency, call an emergency vet.") : E2("To’Latino no da consejo médico. Aquí ves qué seguros aceptan, el precio sin seguro y quién habla español. Si es una emergencia, llama al 911.", "To’Latino does not give medical advice. Here you see which insurance they take, the uninsured price and who speaks Spanish. If it is an emergency, call 911.");
  return { facts, pasos, ley };
}
export function saTexto(v: Sa) {
  const { E2 } = v;
  return `${v.conSeg ? E2("To’Latino no da consejo médico. ", "To’Latino does not give medical advice. ") : ""}${v.soloSinCita ? E2("Ve directo: no hace falta cita.", "Just walk in.") : v.sp.sinNadie ? E2(`Por ahora no toma citas en línea: llama a ${v.sitio}.`, `Not taking online bookings right now: call ${v.sitio}.`) : v.conSeg ? E2(`Booking es una solicitud: ${v.sitio} revisa tu seguro y confirma.`, `Booking is a request: ${v.sitio} checks your insurance and confirms.`) : E2(`Booking es una solicitud: ${v.sitio} la confirma.`, `Booking is a request: ${v.sitio} confirms it.`)}`;
}
export const saQue = (v: Sa): QueHace => v.soloSinCita ? "ir" : v.sp.sinNadie ? (v.sp.negocio.telefono ? "llamar" : null) : "cita";
function SaDatos({ v }: { v: Sa }) {
  const { E2 } = v, { facts, pasos, ley } = saDatos(v);
  return (
    <div className="mt-6 flex flex-col gap-4">
      <div data-screen-label="Resumen · datos de salud" className="rounded-[18px] border border-ink/[.08] bg-white px-4">
        {facts.map(([ic, k, val], i) => (
          <div key={k} className={`flex items-start gap-3 py-3.5 ${i ? "border-t border-ink/[.06]" : ""}`}>
            <span className="grid flex-none pt-0.5"><Icon name={ic} size={17} color="rgba(11,14,18,.6)" /></span>
            <div className="min-w-0 flex-1"><div className="font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</div><div className="mt-1 text-pretty text-[13.5px] font-semibold leading-[1.45]">{val}</div></div>
          </div>))}
      </div>
      <div data-screen-label="Resumen · cómo funciona">
        <div className="font-display text-[16px] font-extrabold tracking-[-0.02em]">{E2("Cómo funciona", "How it works")}</div>
        <div className="mt-2.5 flex flex-col gap-2.5">{pasos.map((p, i) => (
          <div key={p} className="flex items-start gap-3"><span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-ink font-mono text-[11px] font-bold text-white">{i + 1}</span><span className="flex-1 text-pretty pt-0.5 text-[13px] font-medium leading-[1.5] text-ink/75">{p}</span></div>))}</div>
        <div className="mt-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{ley}</div>
      </div>
    </div>
  );
}
export function SaRiel({ v, onCta }: { v: Sa; onCta: () => void }) {
  const { E2 } = v;
  return (
    <div data-screen-label="Ficha · Booking · columna" className="flex flex-col gap-4 rounded-[22px] border border-ink/10 bg-white p-[22px] shadow-[0_24px_48px_-34px_rgba(11,14,18,.45)]">
      <div className="font-display text-[28px] font-extrabold leading-none tracking-[-0.04em]">{v.desde}</div>
      <TuSeguro v={v} />
      <div className="grid grid-cols-3 gap-2">
        {v.riel.map((m) => <div key={m.k} className="min-w-0 rounded-[14px] bg-paper px-2.5 py-[11px]"><div className="font-mono text-[8.5px] font-bold tracking-[0.1em] text-ink/60">{m.k}</div><div className="mt-1.5 text-[13px] font-bold leading-[1.3]">{m.v}</div></div>)}
      </div>
      <div className="text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/60">{saTexto(v)}</div>
      <div className="flex">{v.soloSinCita ? <Button icon="pin" block onClick={v.llegar}>{E2("Cómo llegar", "Directions")}</Button> : v.sp.sinNadie ? v.sp.negocio.telefono && <Button icon="phone" block onClick={v.llamar}>{E2("Llamar", "Call")}</Button> : <Button icon="calendar" block onClick={onCta}>Booking</Button>}</div>
    </div>
  );
}
export function SaBarra({ v, onCta }: { v: Sa; onCta: () => void }) {
  const { E2 } = v;
  if (v.hoja || v.segHoja) return null;
  return (
    <div data-screen-label="Ficha · barra de citas" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[22px] pt-[13px] backdrop-blur-[14px] lg:hidden">
      <div className="min-w-0 flex-1">
        <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{v.desde}</div>
        <div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{`${v.riel[0]!.k} · ${v.riel[0]!.v}`.toUpperCase()}</div>
      </div>
      {v.soloSinCita ? <Button icon="pin" onClick={v.llegar}>{E2("Cómo llegar", "Directions")}</Button> : v.sp.sinNadie ? v.sp.negocio.telefono && <Button icon="phone" onClick={v.llamar}>{E2("Llamar", "Call")}</Button> : <Button icon="calendar" onClick={onCta}>Booking</Button>}
    </div>
  );
}
