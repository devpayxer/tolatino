"use client";
/* Ficha de Iglesias y Religión (4id · prototipo neg-fe-kind.js metaOf L98–102, priceL L103, btnOf L104, tabL L105, post L108–159). Línea
   fija (nunca se suaviza): «La ayuda de la iglesia es gratis; nunca se cobra por despensa, ropa ni oración.»; funeraria «El precio total va
   por escrito antes de firmar, con todo lo que va aparte.»; tienda «El precio de aquí es el de la caja.». La tarjeta de arriba responde la pregunta de cada
   tipo («¿HAY QUE INSCRIBIRSE?», «¿PIDEN PAPELES?», «¿ME DAN EL PRECIO ANTES?»). Iglesias no cobra nada en la app: el donativo es
   sugerido («si no puedes, no se cobra») y la funeraria da el total por escrito. 4ie: «Pedir fecha» e
   «Inscribirme» llevan a la solicitud por el motor de inscripciones ($0); con Free, la fila va directo. La funeraria «Pedir información» es
   contacto, sin presión. */
import { useState, type MouseEvent } from "react";
import { fechaCorta, usdI, type Bi } from "@/lib/inscripciones-comun";
import { PAGO_ALLA, REGLAS_FUN, ayudaDiasTexto, ayudaHoyTexto, cortoFe, costoFe, fechaFeTexto, horaFe, listaTexto, paisTexto, papelesFe, respuestaFe } from "@/lib/fe-comun";
import type { FePublica, SvcFePub } from "@/lib/fe-publico";
import { Barra, Button, Caja, Hoja, Icon, Lista, Nota, Renglon, Resumen, Riel, Top, stop, type Cta, type Item, type TopT } from "./Kit4i";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Acc = { llamar: () => void; escribir: (srv?: string) => void; llegar: () => void; irTab: () => void; pedir: (href: string) => void };
const lst = (L: string[]) => L.join(" · ");
export function useFe(fp: FePublica | null, es: boolean, pro: boolean, acc: Acc, tope = 4) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [hoja, setHoja] = useState<string | null>(null);
  const [contacto, setContacto] = useState(false);
  if (!fp) return null;
  const nm = (b: Bi | null | undefined) => (b ? (es ? b.es : b.en || b.es) : "");
  const k = fp.kind, linea = nm(fp.linea);
  const horasDe = (s: SvcFePub) => fp.horarios.filter((h) => h.label.es === s.name.es).sort((a, b) => a.dow - b.dow || a.min - b.min).map((h) => cortoFe(h.dow, h.min, es));
  // metaOf (L98–102) y priceL (L103).
  const meta = (s: SvcFePub) => {
    if (s.forma === "curso") { const g = s.grupos.find((x) => x.libres > 0); return [s.don ? E2("DONATIVO SUGERIDO · SI NO PUEDES, NO SE COBRA", "SUGGESTED DONATION · NO CHARGE IF YOU CANNOT") : E2("GRATIS", "FREE"), g ? E2(`EMPIEZA ${fechaCorta(g.inicio, true).toUpperCase()}`, `STARTS ${fechaCorta(g.inicio, false).toUpperCase()}`) : nm(s.dur).toUpperCase()].filter(Boolean).join(" · "); }
    if (s.forma === "don") return E2("DONATIVO SUGERIDO · SI NO PUEDES, NO SE COBRA", "SUGGESTED DONATION · NO CHARGE IF YOU CANNOT");
    if (s.forma === "tot") return E2("PRECIO TOTAL POR ESCRITO", "WRITTEN TOTAL PRICE");
    if (s.forma === "pcaja") return E2("PRECIO DE CAJA · SE PAGA ALLÁ", "REGISTER PRICE · PAID THERE");
    if (s.forma === "pieza") return E2("PIEZA SUELTA · SE PAGA ALLÁ", "SINGLE ITEM · PAID THERE");
    if (s.dur) return `${nm(s.dur).toUpperCase()}${E2(" · GRATIS", " · FREE")}`;
    return lst(horasDe(s)).toUpperCase();
  };
  const precio = (s: SvcFePub) => (s.cents ? usdI(s.cents) : E2("Gratis", "Free"));
  const btnDe = (s: SvcFePub) => (s.forma === "tot" || s.forma === "pieza" ? E2("Pedir información", "Ask for info") : s.forma === "pcaja" ? E2("Ver detalles", "See details") : s.forma === "curso" ? E2("Inscribirme", "Sign up") : s.forma === "don" || s.dur ? E2("Pedir fecha", "Ask for a date") : k === "consejo" || k === "oracion" ? E2("Pedir cita", "Book") : E2("Ver detalles", "See details"));
  // 4ie · Se pide en la app: «Pedir fecha» (donativo o con cita) e «Inscribirme» (catecismo). Lo demás: llegas a la hora.
  // Ig-2 · Lo que tiene precio de caja o es una pieza suelta nunca pide fecha: se paga allá.
  const conPrecio = (s: SvcFePub) => s.forma === "pcaja" || s.forma === "pieza" || s.forma === "tot";
  const pide = (s: SvcFePub) => !conPrecio(s) && (s.forma === "curso" || s.forma === "don" || !!s.dur || k === "consejo" || k === "oracion"), pedirHref = (id: string) => `/n/${fp.negocio.id}/inscribirme?svc=${id}`;
  const item = (s: SvcFePub): Item => ({ id: s.id, name: nm(s.name), desc: nm(s.desc), foto: s.foto, price: precio(s), meta: meta(s), btn: pro || pide(s) ? btnDe(s) : "" });
  const secs = [...fp.secciones.map((sc) => ({ title: nm(sc.name).toUpperCase(), items: fp.servicios.filter((s) => s.sec === sc.id).map(item) })),
    { title: fp.secciones.length ? E2("OTROS", "OTHER") : E2("SERVICIOS", "SERVICES"), items: fp.servicios.filter((s) => !fp.secciones.some((sc) => sc.id === s.sec)).map(item) }].filter((x) => x.items.length);
  // tabL (L105).
  const tabL = fp.sobria ? E2("Servicios", "Services") : k === "misa" ? E2("Misas y sacramentos", "Masses & sacraments") : k === "culto" || k === "grupo" ? E2("Cultos y grupos", "Services & groups")
    : k === "ayuda" ? E2("Ayuda", "Help") : k === "tienda" ? E2("Productos", "Products") : E2("Servicios", "Services");
  // La tarjeta de arriba (L140–142) y la segunda con datos reales (la próxima misa, la repatriación, la despensa de hoy).
  const nx = fp.proximo, nxK = k === "misa" ? E2("PRÓXIMA MISA", "NEXT MASS") : k === "grupo" ? E2("PRÓXIMA REUNIÓN", "NEXT MEETING") : E2("PRÓXIMO SERVICIO", "NEXT SERVICE");
  const nxV = !nx ? "" : nx.dias === 0 ? `${E2("Hoy", "Today")} ${horaFe(nx.min)}` : nx.dias === 1 ? `${E2("Mañana", "Tomorrow")} ${horaFe(nx.min)}` : nx.dias > 7 ? `${fechaCorta(nx.ymd, es)} · ${horaFe(nx.min)}` : cortoFe(nx.dow, nx.min, es);
  // Ig-1 · Solo lo que el lugar contestó; la ayuda de hoy sale de su horario (S4, S5).
  const dice = (q: Parameters<typeof respuestaFe>[1]) => respuestaFe(fp.resp, q, es), hoyA = ayudaHoyTexto(fp, es, fp.ahora), coste = costoFe(fp, es), estatus = dice("estatus"), miembro = dice("miembro");
  const NO_DICE = E2("No lo dice en su página.", "Their page does not say.");
  const top: TopT = k === "fun" ? { k: E2("¿ME DAN EL PRECIO ANTES?", "DO I GET THE PRICE FIRST?"), v: fp.lista ? E2("Sí, precio claro", "Yes, clear price") : E2("Pregunta el precio", "Ask for the price"),
      s: fp.lista ? `${listaTexto(fp.lista, fp.hoy, es)}. ${E2("El total va por escrito antes de firmar.", "The total is in writing before you sign.")}` : E2("No ha puesto su lista de precios aquí. Por teléfono te los tienen que decir y en persona te dan la lista.", "They have not posted their price list here. They have to tell you prices by phone and give you the list in person.") }
    : k === "ayuda" ? { k: E2("¿PIDEN PAPELES?", "DO THEY ASK FOR PAPERS?"), v: fp.resp.papeles === "no" ? "No" : papelesFe(fp, es), s: `${fp.resp.papeles ? "" : `${NO_DICE} `}${E2("La ayuda es gratis.", "Help is free.")}` }
    : k === "tienda" ? { k: E2("¿EL PRECIO ES EL DE LA CAJA?", "IS IT THE REGISTER PRICE?"), v: E2("Sí", "Yes"), s: linea }
    : k === "consejo" ? { k: E2("¿CUÁNTO CUESTA?", "HOW MUCH IS IT?"), v: coste.v, s: E2("No es terapia médica. Si piensas hacerte daño, llama o escribe al 988.", "It is not medical therapy. If you think of hurting yourself, call or text 988.") }
    : { k: E2("¿HAY QUE INSCRIBIRSE?", "DO I NEED TO SIGN UP?"), v: E2("No: llegas al servicio", "No: just come to the service"), s: miembro ?? "" };
  const top2: TopT = k === "fun" ? (fp.repatria ? { k: E2("REPATRIACIÓN", "REPATRIATION"), v: fp.paises[0] ? paisTexto(fp.paises[0], es) : E2("Pregunta a qué países", "Ask to which countries"), s: fp.paises[0] ? E2("Los días los pone la funeraria; los papeles pueden alargarlos.", "The funeral home sets the days; paperwork can make it longer.") : E2("Y cuántos días tarda cada uno.", "And how many days each one takes.") } : null)
    : k === "ayuda" ? { k: E2("LA AYUDA DE HOY", "TODAY’S HELP"), v: hoyA.v, s: hoyA.s }
    : k === "consejo" && dice("privado") ? { k: E2("¿ES PRIVADO?", "IS IT PRIVATE?"), v: fp.resp.privado === "si" ? E2("Sí, con una excepción", "Yes, with one exception") : E2("No del todo", "Not entirely"), s: dice("privado")!.replace(/^(Sí|Yes|No del todo|Not entirely)\. /, "") }
    : nx ? { k: nxK, v: nxV, s: `${nm(nx.label)}${nx.fin ? ` · ${E2("termina", "ends")} ${horaFe(nx.fin % 1440)}` : ""} · ${({ es: E2("en español", "in Spanish"), en: E2("en inglés", "in English"), bil: E2("español e inglés", "Spanish and English"), otro: E2("otro idioma", "another language") } as Record<string, string>)[nx.lang]}` } : null;
  // Notas (máx. 4; L137–139): la línea fija y lo de cada tipo; los sellos solo de una licencia verificada.
  const notes: [string, string][] = [["dollar", linea]];
  if (k !== "ayuda" && fp.despensa) notes.push(["bag", `${E2("Despensa", "Food pantry")}: ${[hoyA.v, hoyA.s, fp.resp.papeles ? dice("papeles") : ""].filter(Boolean).join(" · ")}`]);
  if (k === "misa" || k === "culto") notes.push(["check", E2("Para el servicio no hay que inscribirse ni pagar. Los bautizos y bodas piden fecha.", "No signup or payment for the service. Baptisms and weddings need a date.")]);
  if (k === "fun") notes.push(["check", E2("Lo que va aparte (terreno del cementerio, flores) se dice antes de firmar.", "What is extra (cemetery plot, flowers) is stated before you sign.")]);
  if (estatus) notes.push(["verified", estatus]);
  else if (k === "ayuda" && fp.resp.papeles === "no") notes.push(["verified", dice("papeles")!]);
  for (const s of fp.sellos) notes.push(["verified", `${nm(s.titulo)}${s.numero ? ` · ${s.etiqueta} ${s.numero}` : ""}`]);
  const libre = k === "fun" || k === "tienda" ? E2("Llama o escribe para preguntar.", "Call or write to ask.") : E2("Pide la fecha aquí o llama a la oficina.", "Ask for the date here or call the office.");
  if (!pro) notes.unshift(["phone", libre]);
  // fromLabel y CTA (L129–136, L149–151).
  const algoConFecha = fp.servicios.some((s) => !conPrecio(s) && (s.forma === "don" || s.forma === "curso" || s.dur));
  const desde = pro ? (k === "fun" ? (fp.lista ? E2("Precio claro", "Clear price") : E2("Pregunta el precio", "Ask for the price")) : k === "ayuda" ? E2("La ayuda es gratis", "Help is free") : k === "tienda" ? E2("Precios de la caja", "Register prices")
      : k === "oracion" ? (fp.h24 ? E2("Gratis · a cualquier hora", "Free · any time") : E2("Gratis", "Free")) : k === "consejo" || k === "sacr" ? coste.v : E2("El servicio es gratis", "The service is free"))
    : k === "misa" ? E2("Ve a misa", "Go to mass") : k === "culto" ? E2("Ve al servicio", "Go to the service") : k === "ayuda" ? E2("Ve en su horario", "Go during hours") : k === "fun" ? (fp.h24 ? E2("Llama a cualquier hora", "Call any time") : E2("Llama", "Call")) : k === "grupo" ? E2("Ve a la reunión", "Go to the meeting") : E2("Llama", "Call");
  const llamarC: Cta = fp.negocio.telefono ? { l: E2("Llamar", "Call"), icon: "phone", go: acc.llamar } : { l: E2("Escribir", "Message"), icon: "bubble", go: () => acc.escribir() };
  // Ig-4 · Lo de cada fecha, los días de la ayuda, cuándo se confirmaron los horarios y la transmisión (se abre fuera; sin reproductor propio).
  const dias = (["despensa", "ropa"] as const).map((q) => [q === "despensa" ? E2("Despensa", "Food pantry") : E2("Ropa", "Clothing"), ayudaDiasTexto(fp, q, es)] as const).filter((x) => x[1]).map((x) => `${x[0]}: ${x[1]}`);
  const alDia = !fp.horarios.length ? "" : fp.confirmado ? `${E2("Horarios actualizados el", "Times updated on")} ${fechaCorta(fp.confirmado, es)}${fp.viejo ? E2(". Llama antes de ir.", ". Call before you go.") : ""}` : E2("Llama antes de ir: no han confirmado sus horarios.", "Call before you go: they have not confirmed their times.");
  const cta: Cta = !pro ? (fp.negocio.telefono ? llamarC : { l: E2("Cómo llegar", "Directions"), icon: "pin", go: acc.llegar })
    : k === "fun" ? { l: E2("Pedir información", "Ask for info"), icon: "phone", go: () => setContacto(true) }
    : k === "ayuda" ? { l: E2("Ver la ayuda", "See the help"), icon: "bag", go: acc.irTab }
    : k === "tienda" ? llamarC
    : k === "oracion" ? { l: E2("Llamar ahora", "Call now"), icon: "phone", go: llamarC.go }
    : algoConFecha ? { l: E2("Pedir fecha", "Ask for a date"), icon: "calendar", go: acc.irTab } : { l: E2("Ver horarios", "See times"), icon: "calendar", go: acc.irTab };
  const sub = k === "fun" ? (fp.h24 ? E2("ATIENDE LAS 24 HORAS", "OPEN 24 HOURS") : "") : k === "ayuda" ? hoyA.v.toUpperCase() : nx ? `${nxK} · ${nxV}` : fp.h24 ? E2("ATIENDE LAS 24 HORAS", "OPEN 24 HOURS") : "";
  return { turnos: fp.turnos, irTurno: () => acc.pedir(`/n/${fp.negocio.id}/turno`), fp, es, E2, nm, pro, secs, notes: notes.slice(0, 4), desde, linea, tabL, top, top2, hoja, cta, llamarC, acc, sub, td: fp.td ?? [], contacto, setContacto, especiales: fp.fechas.slice(0, 6).map((x) => ({ id: x.id, t: fechaFeTexto(x, es) })), dias, alDia, transmision: fp.transmision, libre, conPrecio, paises: fp.paises.length > 1 ? fp.paises.map((x) => ({ id: x.p, t: paisTexto(x, es) })) : [],
    abrir: (id: string, ev?: MouseEvent) => { stop(ev); if (pro) setHoja(id); else acc.pedir(pedirHref(id)); }, cerrar: () => setHoja(null), primeros: fp.servicios.slice(0, tope).map(item), total: fp.servicios.length, item, pide, pedirHref };
}
export type FeV = NonNullable<ReturnType<typeof useFe>>;

/* Ig-4 · FECHAS ESPECIALES, cuándo es la ayuda, «Horarios actualizados el…» y el botón a la transmisión. */
function FeHorarios({ v }: { v: FeV }) {
  const { E2 } = v;
  if (!v.especiales.length && !v.dias.length && !v.alDia && !v.transmision && !v.paises.length && !v.turnos && !v.fp.velorios) return null;
  return (
    <div data-screen-label="Iglesia · horarios al día" className="flex flex-col gap-2.5">
      {v.especiales.length > 0 && <Caja k={E2("FECHAS ESPECIALES", "SPECIAL DATES")}>{v.especiales.map((x) => <Renglon key={x.id} t={x.t} />)}</Caja>}
      {v.paises.length > 0 && <Caja k={E2("REPATRIACIÓN · DÍAS QUE TARDA", "REPATRIATION · DAYS IT TAKES")}>{v.paises.map((x) => <Renglon key={x.id} t={x.t} />)}</Caja>}
      {v.dias.length > 0 && <Caja k={E2("CUÁNDO ES LA AYUDA", "WHEN HELP IS GIVEN")}>{v.dias.map((t) => <Renglon key={t} t={t} />)}</Caja>}
      {v.turnos && <div data-turnos className="flex flex-col gap-1.5"><div className="flex"><Button variant="primary" icon="clock" block onClick={v.irTurno}>{E2("Apartar turno", "Book a turn")}</Button></div>
        <span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Gratis y con un apodo. No es obligatorio: sin turno te atienden igual.", "Free, with a nickname. Not required: you are helped without a turn too.")}</span></div>}
      {v.transmision && <Button variant="secondary" icon="globe" block onClick={() => window.open(v.transmision!, "_blank", "noopener,noreferrer")}>{E2("Ver la transmisión", "Watch the livestream")}</Button>}
      {/* Ig-7 · Solo el enlace: ningún nombre queda en el HTML de la ficha. */}
      {v.fp.velorios && <Button variant="secondary" icon="calendar" block onClick={() => window.location.assign(`/aviso/negocio/${v.fp.negocio.id}`)}>{E2("Avisos de velorio", "Funeral notices")}</Button>}
      {v.alDia && <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{v.alDia}</div>}
    </div>
  );
}
export function FeTab({ v, desk }: { v: FeV; desk: boolean }) {
  return (
    <div data-screen-label={desk ? "Ficha · iglesia · desktop" : "Ficha · iglesia"} className={desk ? "flex max-w-[760px] flex-col gap-4 pt-6" : "flex flex-col gap-4 px-5 pt-[18px]"}>
      <Top top={v.top} top2={v.top2} label="iglesia" />
      <FeHorarios v={v} />
      {v.notes.map(([ic, t]) => <Nota key={t} ic={ic} t={t} />)}
      <Lista secs={v.secs} desk={desk} can abrir={v.abrir} vacio={v.E2("Todavía no publica sus servicios en To’Latino: pregúntalos a la oficina.", "No services posted on To’Latino yet: ask the office.")} />
    </div>
  );
}
/* La hoja (L145–148): el servicio con su texto; la funeraria lleva a «Pedir información» (contacto). */
export function FeHoja({ v }: { v: FeV }) {
  const { fp, E2, nm, es } = v;
  if (!v.hoja) return null;
  const s = fp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const it = v.item(s);
  const info = s.forma === "tot" || s.forma === "pieza";
  const con = s.forma === "tot" ? v.linea
    : s.forma === "pcaja" || s.forma === "pieza" ? nm(PAGO_ALLA)
    : v.pide(s) ? `${s.don ? E2("El donativo es sugerido: si no puedes, no se cobra. ", "The donation is suggested: if you cannot, there is no charge. ") : E2("Es gratis. ", "It is free. ")}${s.forma === "curso" ? E2("Te inscribes aquí y la oficina te confirma el lugar.", "Sign up here and the office confirms your spot.") : E2("Pides la fecha aquí y la oficina te la confirma.", "Ask for the date here and the office confirms it.")}`
    : `${E2("Es gratis y no hay que inscribirse: llegas a la hora. ", "It is free and there is no signup: just arrive on time. ")}${v.linea}`;
  const cta: Cta = info ? { l: E2("Pedir información", "Ask for info"), icon: "phone", go: () => { v.cerrar(); v.setContacto(true); } }
    : v.pide(s) ? { l: it.btn, icon: "calendar", go: () => { v.cerrar(); v.acc.pedir(v.pedirHref(s.id)); } } : { l: E2("Entendido", "Got it"), icon: "check", go: v.cerrar };
  return (
    <Hoja label="Servicio · iglesia" titulo={it.name} fotos={[s.foto ?? fp.negocio.foto].filter((x): x is string => !!x)} price={it.price} meta={it.meta} desc={it.desc} cerrar={v.cerrar} cerrarL={E2("Cerrar", "Close")}
      pieK={s.forma === "tot" ? E2("PRECIO TOTAL", "TOTAL PRICE") : s.forma === "pcaja" ? E2("PRECIO DE CAJA", "REGISTER PRICE") : s.forma === "pieza" ? E2("PRECIO DE LA PIEZA", "ITEM PRICE") : s.don ? E2("DONATIVO SUGERIDO", "SUGGESTED DONATION") : E2("COSTO", "COST")} pieV={it.price} cta={cta}>
      {s.inc.length > 0 && <Caja k={E2("INCLUYE", "INCLUDES")}>{s.inc.map((z) => <Renglon key={z.es} t={nm(z)} ok />)}</Caja>}
      {s.no.length > 0 && <Caja k={E2("VA APARTE", "EXTRA")}>{s.no.map((z) => <Renglon key={z.es} t={nm(z)} />)}</Caja>}
      {s.grupos.length > 0 && (
        <div data-screen-label="Servicio · grupos" className="rounded-2xl border border-ink/[.08] px-4 py-1">
          {s.grupos.map((g, i) => (
            <div key={g.id} className={`flex items-center justify-between gap-3 py-3 ${i ? "border-t border-ink/[.06]" : ""}`}>
              <div className="min-w-0"><div className="text-[13.5px] font-bold">{nm(g.label)}</div><div className="mt-0.5 font-mono text-[10px] font-semibold tracking-[0.04em] text-ink/60">{`${E2("EMPIEZA", "STARTS")} ${fechaCorta(g.inicio, es).toUpperCase()}`}</div></div>
              <div className="flex-none font-mono text-[10px] font-bold tracking-[0.08em]" style={{ color: g.libres ? "var(--tl-open-text)" : "rgba(11,14,18,.6)" }}>{g.libres ? E2(`${g.libres} CUPOS`, `${g.libres} SEATS`) : E2("LLENO", "FULL")}</div>
            </div>))}
        </div>)}
      <Nota ic={v.conPrecio(s) ? "dollar" : "check"} t={con} />
    </Hoja>
  );
}
/* «Pedir información» de la funeraria (L110, L132; §6 #7): llamar, WhatsApp o escribir. Sin presión; no se cobra por preguntar. */
export function FeContacto({ v }: { v: FeV }) {
  const { fp, E2, nm } = v;
  if (!v.contacto) return null;
  const tel = fp.negocio.telefono, wa = tel && fp.negocio.whatsapp ? `https://wa.me/${tel.replace(/\D/g, "")}` : null;
  const cerrar = () => v.setContacto(false);
  return (
    <div data-screen-label="Funeraria · pedir información" className="fixed inset-0 z-[60]">
      <div onClick={cerrar} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={E2("Pedir información", "Ask for info")} className="absolute inset-x-0 bottom-0 flex flex-col gap-4 rounded-t-[26px] bg-white px-5 pb-[26px] pt-5 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[460px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex items-start justify-between gap-3">
          <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{E2("Pedir información", "Ask for info")}</div>
          <button type="button" aria-label={E2("Cerrar", "Close")} onClick={cerrar} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        </div>
        <div className="text-pretty text-[13px] font-medium leading-[1.6] text-ink/65">{`${fp.negocio.nombre}. ${E2("Te dan el total por escrito antes de firmar.", "They give you the written total before you sign.")}`}</div>
        <div className="rounded-2xl bg-paper px-4 py-3">
          <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{nm(REGLAS_FUN[1]![0]).toUpperCase()}</div>
          <div className="mt-1 text-pretty text-[13px] font-semibold leading-[1.5]">{nm(REGLAS_FUN[1]![1])}</div>
        </div>
        <div className="flex flex-col gap-2">
          {tel && <Button icon="phone" block onClick={() => { cerrar(); v.acc.llamar(); }}>{E2("Llamar", "Call")}</Button>}
          {wa && <Button variant="secondary" icon="chat" block onClick={() => window.open(wa, "_blank", "noopener")}>WhatsApp</Button>}
          <Button variant={tel ? "secondary" : "primary"} icon="bubble" block onClick={() => { cerrar(); v.acc.escribir(); }}>{E2("Escribir", "Message")}</Button>
        </div>
      </div>
    </div>
  );
}
export function FeResumen({ v, desk, onAll }: { v: FeV; desk: boolean; onAll?: () => void }) {
  return <Resumen titulo={v.tabL} primeros={v.primeros} desk={desk} can abrir={v.abrir} onAll={onAll} verTodo={v.E2("Ver todo", "See all")}
    top={<div className="flex flex-col gap-3">{v.pro && <Top top={v.top} top2={v.top2} label="iglesia" />}<FeHorarios v={v} /></div>}
    pie={!v.pro ? <div className="mt-3 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{v.libre}</div> : undefined} />;
}
export function FeRiel({ v }: { v: FeV }) {
  return <Riel desde={v.desde} td={v.pro ? v.td : []} linea={v.linea} cta={v.cta} label="iglesia" />;
}
export function FeBarra({ v }: { v: FeV }) {
  if (v.hoja || v.contacto) return null;
  return <Barra desde={v.desde} sub={v.sub} cta={v.cta} label="iglesia" />;
}
