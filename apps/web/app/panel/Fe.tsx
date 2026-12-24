"use client";
/* Lo que vendes › Tu herramienta de Iglesias. Diseño: Panel v2 · dash2-cat.js HEAD L447 y blocksE L488–507: misa → MISA EN ESPAÑOL y
   culto → TUS CULTOS DE LA SEMANA (atajos que se prenden y apagan; al menos uno), También en inglés, AYUDA GRATIS · SALE EN BUSCAR,
   Catecismo · inscripciones abiertas; despensa → «La ayuda de hoy» (Se acabó por hoy, Sin papeles, ropa, CADA CUÁNTO PUEDE VENIR UNA
   FAMILIA); funeraria → «Precios y repatriación» (Las 24 horas, PRECIO TOTAL por servicio, piezas, lista de precios con fecha y
   países de repatriación con sus días: Ig-2); REGLAS · NO SE APAGAN. Plan fase4-iglesias-inmuebles-autos.md §4ia y §5. La hora libre fuera de los atajos va en «Otro horario».
   Cada toque se guarda en el servidor (acciones-fe.ts) con su línea en la auditoría. */
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import {
  AYUDA, DIAS_REP_MAX, DIA_FE, LANG_FE, MODO_FE, PAISES_REP, QUE_FE, REGLAS_FE, REGLAS_FUN, atajosDe, ayudaHoyTexto, conHorarios, cortoFe, enlaceTransmision, fechaFeTexto, fechasGrandes, diasRep, horaFe, listaAl, listaTexto, llevaDespensa, masDias, pideUnHorario, preguntasDe, rangoFe,
  resumenFe, respuestaFe, tituloFe, type HerrFe, type HorarioFe, type ModoFechaFe,
} from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { feGuardar } from "./acciones-fe";
import { velorioBloques, velorioDetalle } from "./Velorios";
import { usd as usdC } from "@/lib/dinero-comun";
import type { Ctx, Sec } from "./Panel";

const lock = (t: string, s: string): Fila => ({ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", t, s, compact: true });
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;

export function filaHerramientaFe(c: Ctx): Fila | null {
  const h = c.svc?.fe, { E2, es } = c;
  if (!h) return null;
  if (h.kind === "tienda") return { icon: "bell", t: E2("Tu herramienta", "Your tool"), s: E2("Tu tienda va por contacto: la gente te llama o te escribe. Lo que vendes va en Servicios.", "Your store works by contact: people call or message you. What you sell goes in Services."), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action" };
  return { icon: "bell", t: tituloFe(h, es), s: resumenFe(h, es), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") };
}

export function herramientaFeBloques(c: Ctx): Sec {
  const h = c.svc!.fe!, { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const ok = E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.");
  const save = (p: Parameters<typeof feGuardar>[1], m = ok) => c.run(() => feGuardar(c.d.id, p), m);
  const HEAD = h.kind === "fun" ? E2("Cuándo atiendes, el precio total de cada servicio y cuánto tarda la repatriación. Lo que pongas aquí es lo que sale en tu página.", "When you answer, the total price of each service and how long repatriation takes. What you set here shows on your page.")
    : h.kind === "ayuda" ? E2("Si hoy queda comida, si pides papeles y cada cuánto puede venir una familia. La ayuda no pregunta estatus.", "Whether there is food left today, whether you ask for papers and how often a family can come. Help never asks about status.")
    : h.kind === "misa" ? E2("A qué hora es la misa en español y qué ayuda das gratis. La ayuda no pregunta estatus.", "When the Spanish mass is and what free help you give. Help never asks about status.")
    : E2("A qué hora son tus cultos, en qué idioma y qué ayuda das gratis. La ayuda no pregunta estatus.", "When your services are, in which language and what free help you give. Help never asks about status.");
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: () => c.go("mod"), t: tituloFe(h, es), s: HEAD }];
  const reglas = (R: typeof REGLAS_FE) => out.push({ type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: R.map(([t, s]) => lock(es ? t.es : t.en, es ? s.es : s.en)) });

  // Ig-1 · LO QUE LA GENTE PREGUNTA: la página contesta solo lo que se contesta aquí; tocar otra vez la respuesta la quita.
  const preguntas = () => {
    const Q = preguntasDe(h); if (!Q.length) return;
    out.push({ type: "rows", k: E2("LO QUE LA GENTE PREGUNTA", "WHAT PEOPLE ASK"), cols: cols2, items: Q.map((q) => {
      const a = respuestaFe(h.resp, q.k, es);
      return { key: q.k, icon: "help", t: es ? q.q.es : q.q.en, compact: true, s: a ? `${E2("Tu página dice", "Your page says")}: ${a}` : q.k === "estatus" ? E2("Sin contestar: tu página no lo menciona.", "Not answered: your page does not mention it.") : E2("Sin contestar: tu página dice «Pregúntales».", "Not answered: your page says «Ask them»."),
        acts: q.op.map((o) => { const on = h.resp[q.k] === o.v; return { l: es ? o.l.es : o.l.en, v: on ? "primary" as const : "soft" as const, icon: on ? "check" : undefined, off: c.pending, onClick: () => save({ resp: { k: q.k, v: on ? null : o.v } }) }; }) }; }) });
  };
  // S5 · Cuándo es la ayuda y «Se acabó por hoy»: también en una iglesia con despensa.
  const hoyAyuda = () => {
    const x = ayudaHoyTexto(h, es);
    out.push({ type: "rows", k: E2("LA AYUDA DE HOY", "TODAY’S HELP"), items: [{ icon: "bag", t: E2("Se acabó por hoy", "Out for today"),
      s: h.agotado ? E2("Tu página dice «Se acabó por hoy». Mañana se apaga solo.", "Your page says «Out for today». It turns off by itself tomorrow.") : E2("Préndelo si ya no queda comida; así nadie viene de balde.", "Turn it on when food runs out, so nobody comes for nothing."),
      tgOn: h.agotado, onTg: () => save({ agotado: !h.agotado }) }] });
    if (!h.agotado) out.push({ type: "note", tone: x.v && !h.ayudaDia?.pregunta ? "info" : "warn", icon: "clock", t: h.ayudaDia?.pregunta ? E2("Pon cuándo es la ayuda: hoy tu página dice «Pregunta el horario».", "Set when help is given: today your page says «Ask for the hours».") : `${E2("Tu página dice", "Your page says")}: ${[x.v, x.s].filter(Boolean).join(" · ")}` });
  };
  const horarioAyuda = () => {
    // Ig-6 · Los turnos tienen su propia pantalla (cupos, la lista de hoy, cerrar el día). «Se acabó por hoy» también suelta los de hoy.
    if (h.turnos && llevaDespensa(h) && !c.d.soloVer) out.push({ type: "rows", items: [{ icon: "users", t: E2("Turnos", "Turns"), s: E2("Para que nadie haga fila: cupos por hora, con un apodo.", "So nobody waits in line: spots per hour, with a nickname."), chev: true, onClick: () => location.assign(`/panel/${c.d.id}/turnos`) }] });
    out.push({ type: "group", k: E2("CUÁNDO ES LA AYUDA", "WHEN HELP IS GIVEN"), link: E2("Agregar día", "Add day"), onLink: () => c.det("fe:ayu:new") });
    if (h.ayudaHor.length) out.push({ type: "rows", cols: cols2, items: h.ayudaHor.map((x) => ({ key: x.id, icon: "clock", t: `${DIA_FE(es)[x.dow]![1].replace(/^./, (z) => z.toUpperCase())} ${rangoFe(x.min, x.fin, es)}`, s: x.que === "ropa" ? E2("Ropa", "Clothing") : E2("Despensa", "Food pantry"), compact: true,
      acts: [{ l: E2("Quitar", "Remove"), v: "soft", off: c.pending, onClick: () => save({ quitarAyudaHor: x.id }, E2("Quitado · ya no sale en tu página.", "Removed · no longer on your page.")) }] })) });
    else out.push({ type: "note", tone: "info", icon: "clock", t: h.kind === "ayuda" ? E2("Sin días aquí, vale el horario de tu página y sus días especiales.", "With no days here, your page hours and special days apply.") : E2("Pon los días y las horas para que nadie venga de balde.", "Set the days and hours so nobody comes for nothing.") });
  };

  if (h.kind === "ayuda") {
    hoyAyuda(); horarioAyuda();
    out.push({ type: "rows", k: E2("CÓMO AYUDAS", "HOW YOU HELP"), items: [
      { icon: "heart", t: E2("También das ropa", "You also give clothing"), tgOn: h.help.includes("ropa"), onTg: () => save({ ayuda: { k: "ropa", on: !h.help.includes("ropa") } }), compact: true }] });
    preguntas();
    reglas(REGLAS_FE);
    return { blocks: out, ed: null };
  }

  if (h.kind === "fun") {
    out.push({ type: "rows", k: E2("CUÁNDO ATIENDES", "WHEN YOU ANSWER"), items: [{ icon: "clock", t: E2("Las 24 horas", "24 hours"),
      s: h.h24 ? E2("Tu página dice «Atiende las 24 horas», también domingos.", "Your page says «Open 24 hours», Sundays too.") : E2("Tu página dice tu horario.", "Your page shows your hours."),
      tgOn: h.h24, onTg: () => save({ h24: !h.h24 }) }] });
    out.push({ type: "group", k: E2("PRECIO TOTAL · SALE EN TU PÁGINA", "TOTAL PRICE · SHOWS ON YOUR PAGE") });
    if (!h.totales.length) out.push({ type: "note", tone: "warn", icon: "info", t: E2("Primero agrega tus servicios con «Precio total por escrito» en Servicios.", "First add your services with “Written total price” in Services."), cta: E2("Servicios", "Services"), onCta: () => c.go("mod", "servicios") });
    for (const it of h.totales) out.push(pasoSrv({ t: es ? it.name.es : it.name.en || it.name.es, s: E2("El total por escrito; lo que va aparte se dice.", "The written total; anything extra is stated."), n: it.cents, fmt: usd,
      sig: (n, d) => d < 0 ? Math.max(50000, Math.ceil(n / 10000) * 10000 - 10000) : Math.min(3000000, Math.max(50000, Math.floor(n / 10000) * 10000 + 10000)), save: (n) => save({ precio: { item: it.id, cents: n } }) }));
    // Ig-2 · Las piezas sueltas (su precio se cambia en el servicio), la lista de precios con su fecha y los países de repatriación.
    out.push({ type: "group", k: E2("PIEZAS SUELTAS", "SINGLE ITEMS"), link: E2("Agregar", "Add"), onLink: () => c.det("svc:new") });
    if (h.piezas.length) out.push({ type: "rows", cols: cols2, items: h.piezas.map((x) => ({ key: x.id, icon: "bag", t: es ? x.name.es : x.name.en || x.name.es, s: `${x.cents ? usdC(x.cents) : E2("Sin precio", "No price")}${x.vende ? "" : E2(" · oculta", " · hidden")}`, chev: true, compact: true, onClick: () => c.det(`svc:${x.id}`) })) });
    else out.push({ type: "note", tone: "info", icon: "bag", t: E2("Una urna, una copia del certificado, flores: agrégalas en Servicios como «Pieza suelta».", "An urn, a certificate copy, flowers: add them in Services as “Single item”.") });
    const al = listaAl(h.preciosAl, [...h.totales, ...h.piezas].filter((x) => x.vende));
    out.push({ type: "rows", k: E2("TU LISTA DE PRECIOS", "YOUR PRICE LIST"), items: [{ icon: al ? "check" : "dollar", t: al ? listaTexto(al, h.hoy, es) : E2("Sin lista de precios", "No price list"),
      s: !al ? E2("Tu página dice «Pregunta el precio». Si los precios de arriba son los de hoy, ponle la fecha.", "Your page says “Ask for the price”. If the prices above are today’s, date the list.")
        : al < masDias(h.hoy, -180) ? E2("Tu página dice «precio claro». Hace más de 6 meses: revisa que sigan iguales.", "Your page says “clear price”. It has been over 6 months: check they are still right.") : E2("Tu página dice «precio claro». Si cambias un precio, la fecha cambia sola.", "Your page says “clear price”. If you change a price, the date updates by itself."),
      acts: [{ l: al ? E2("Siguen iguales", "Still the same") : E2("Son los de hoy", "They are today’s"), v: al ? "soft" as const : "primary" as const, off: c.pending, onClick: () => save({ lista: true }, E2("Lista con la fecha de hoy.", "List dated today.")) },
        ...(al ? [{ l: E2("Quitar", "Remove"), v: "soft" as const, off: c.pending, onClick: () => save({ lista: false }, E2("Quitada · tu página dice «Pregunta el precio».", "Removed · your page says “Ask for the price”.")) }] : [])] }] });
    out.push({ type: "group", k: E2("REPATRIACIÓN · PAÍSES Y DÍAS", "REPATRIATION · COUNTRIES AND DAYS"), link: E2("Agregar país", "Add country"), onLink: () => c.det("fe:pais:new") });
    if (h.paises.length) out.push({ type: "rows", cols: cols2, items: h.paises.map((x) => ({ key: x.p, icon: "globe", t: es ? PAISES_REP[x.p]!.es : PAISES_REP[x.p]!.en, s: diasRep(x, es), compact: true,
      acts: [{ l: E2("Quitar", "Remove"), v: "soft", off: c.pending, onClick: () => save({ quitarPais: x.p }, E2("Quitado · ya no sale en tu página.", "Removed · no longer on your page.")) }] })) });
    else out.push({ type: "note", tone: h.repatria ? "warn" : "info", icon: "globe", t: h.repatria ? E2("Ofreces repatriación y no has dicho a qué países: tu página dice «Pregunta a qué países».", "You offer repatriation but have not said where: your page says “Ask to which countries”.") : E2("¿Envías restos a otro país? Agrega cada uno con los días que tarda.", "Do you send remains abroad? Add each country with the days it takes.") });
    out.push(...velorioBloques(c)); // Ig-7
    reglas(REGLAS_FUN);
    return { blocks: out, ed: null };
  }

  // Misa, culto y los demás con horarios (grupo, sacramentos, consejería, oración): los atajos son los del prototipo.
  const SL = atajosDe(h.kind), mi = h.kind === "misa", unoMin = pideUnHorario(h.kind);
  const at = (dow: number, min: number) => h.horarios.some((x) => x.dow === dow && x.min === min);
  out.push({ type: "chips", k: mi ? E2("MISA EN ESPAÑOL", "SPANISH MASS") : h.kind === "culto" ? E2("TUS CULTOS DE LA SEMANA", "YOUR WEEKLY SERVICES") : E2("TUS HORARIOS DE LA SEMANA", "YOUR WEEKLY SCHEDULE"), help: E2("toca para prender o apagar", "tap to turn on or off"),
    items: SL.map((m) => { const on = at(m[2], m[3]); return { l: es ? m[0] : m[1], v: on ? "selected" : "filter", onClick: () => {
      if (on && unoMin && h.horarios.every((x) => x.dow === m[2] && x.min === m[3])) { c.toast(mi ? E2("Deja al menos una misa.", "Keep at least one mass.") : E2("Deja al menos un culto.", "Keep at least one service.")); return; }
      save({ atajo: { dow: m[2], min: m[3], on: !on } }); } }; }) });
  const otros = h.horarios.filter((x) => !SL.some((m) => m[2] === x.dow && m[3] === x.min));
  out.push({ type: "group", k: E2("OTROS HORARIOS", "OTHER TIMES"), link: E2("Agregar", "Add"), onLink: () => c.det("fe:hor:new") });
  if (otros.length) out.push({ type: "rows", cols: cols2, items: otros.map((x) => ({ key: x.id, icon: "calendar", t: `${es ? x.label.es : x.label.en || x.label.es} · ${cortoFe(x.dow, x.min, es)}`, s: `${es ? QUE_FE[x.kind].es : QUE_FE[x.kind].en} · ${es ? LANG_FE[x.lang].es : LANG_FE[x.lang].en}`, compact: true,
    acts: [{ l: E2("Quitar", "Remove"), v: "soft", off: c.pending, onClick: () => { if (unoMin && h.horarios.length <= 1) { c.toast(mi ? E2("Deja al menos una misa.", "Keep at least one mass.") : E2("Deja al menos un culto.", "Keep at least one service.")); return; } save({ quitar: x.id }, E2("Quitado · ya no sale en tu página.", "Removed · no longer on your page.")); } }] })) });
  else out.push({ type: "note", tone: "info", icon: "calendar", t: E2("¿Una hora que no está arriba, un grupo de jóvenes o una oración? Agrégala aquí.", "A time not listed above, a youth group or a prayer? Add it here.") });
  if (h.horarios.length) out.push({ type: "rows", cols: cols2, items: [
    { icon: "clock", t: E2("Hora de fin · opcional", "End time · optional"), s: `${h.horarios.filter((x) => x.fin).length} ${E2("de", "of")} ${h.horarios.length} ${E2("la dicen", "show it")}`, chev: true, onClick: () => c.det("fe:fin"), compact: true },
    { icon: "check", t: h.confirmado ? `${E2("Actualizados el", "Updated on")} ${fechaCorta(h.confirmado, es)}` : E2("Sin confirmar", "Not confirmed"), s: h.confirmado && h.confirmado >= masDias(h.hoy, -90) ? E2("Tu página lo dice.", "Your page says so.") : E2("Tu página pide llamar antes de ir.", "Your page asks people to call first."), compact: true,
      acts: [{ l: E2("Siguen igual", "Still the same"), v: "soft", off: c.pending, onClick: () => save({ confirmar: true }, E2("Confirmados con la fecha de hoy.", "Confirmed with today’s date.")) }] }] });
  out.push({ type: "group", k: E2("FECHAS ESPECIALES", "SPECIAL DATES"), link: E2("Agregar fecha", "Add date"), onLink: () => c.det("fe:fecha:new") });
  if (h.fechas.length) out.push({ type: "rows", cols: cols2, items: h.fechas.map((x) => ({ key: x.id, icon: "calendar", t: fechaFeTexto(x, es), s: es ? MODO_FE[x.modo].es : MODO_FE[x.modo].en, compact: true,
    acts: [{ l: E2("Quitar", "Remove"), v: "soft", off: c.pending, onClick: () => save({ quitarFecha: x.id }, E2("Quitada · ese día vuelve a lo de siempre.", "Removed · that day goes back to the usual.")) }] })) });
  else out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Navidad, Semana Santa o un día sin servicio: ponlo aquí y tu página lo dice.", "Christmas, Holy Week or a day with no service: set it here and your page says so.") });
  out.push({ type: "rows", items: [{ icon: "globe", t: E2("Transmisión en video", "Video livestream"), s: h.transmision ?? E2("Sin enlace. Se abre en YouTube, Facebook u otro sitio de video.", "No link. It opens on YouTube, Facebook or another video site."), chev: true, onClick: () => c.det("fe:video") }] });
  out.push({ type: "rows", items: [{ icon: "language", t: E2("También en inglés", "Also in English"), s: h.bil ? E2("Tu página dice «Español e inglés».", "Your page says «Spanish and English».") : E2("Tu página dice «Español».", "Your page says «Spanish»."), tgOn: h.bil, onTg: () => save({ bil: !h.bil }) }] });
  out.push({ type: "rows", k: E2("AYUDA GRATIS · SALE EN BUSCAR", "FREE HELP · SHOWS IN SEARCH"), cols: cols2, items: AYUDA.map(([k, le, ln]) => ({ key: k, icon: k === "despensa" ? "restaurant" : k === "jovenes" || k === "ninos" ? "users" : k === "transporte" ? "pin" : "heart",
    t: es ? le : ln, tgOn: h.help.includes(k), onTg: () => save({ ayuda: { k, on: !h.help.includes(k) } }), compact: true })) });
  if (llevaDespensa(h)) hoyAyuda();
  if (llevaDespensa(h) || h.help.includes("ropa")) horarioAyuda();
  preguntas();
  if (mi) out.push({ type: "rows", items: [{ icon: "calendar", t: E2("Catecismo · inscripciones abiertas", "Catechism · registration open"),
    s: !h.hayCurso ? E2("Agrega el catecismo en Servicios (curso con grupos) para que salga.", "Add catechism in Services (course with groups) so it shows.") : h.catequesis ? E2("Las familias se inscriben en la app.", "Families register in the app.") : E2("Cerradas: no sale para inscribirse.", "Closed: not open for registration."),
    tgOn: h.catequesis, onTg: () => save({ catequesis: !h.catequesis }) }] });
  out.push(...velorioBloques(c)); // Ig-7
  reglas(REGLAS_FE);
  return { blocks: out, ed: null };
}

/* «Hora de fin · opcional»: −/+ de 15 minutos; bajar hasta la hora de empezar la quita. */
const pasoFin = (E2: Ctx["E2"], min: number, fin: number | null, on: (f: number | null) => void, t?: string): Bloque => ({ type: "step", t: t ?? E2("Hora de fin · opcional", "End time · optional"),
  s: fin ? E2("Baja hasta quitarla si no la quieres decir.", "Go down to remove it.") : E2("Sin hora de fin.", "No end time."), v: fin ? horaFe(fin % 1440) : E2("No se dice", "Not shown"),
  onM: () => on(fin === null || fin - 15 <= min ? null : fin - 15), onP: () => on(Math.min(min + 720, fin === null ? min + 60 : fin + 15)) });
const kindDe = (h: HerrFe): HorarioFe["kind"] => (h.kind === "misa" ? "misa" : h.kind === "oracion" ? "oracion" : h.kind === "grupo" ? "grupo" : "culto");

/* «Fecha especial» (fe:fecha:new): el día en el calendario o con un toque (Navidad, Semana Santa), qué pasa ese día y la hora. */
function fechaNueva(c: Ctx, h: HerrFe): Sec {
  const { E2, es } = c, fin = masDias(h.hoy, 365);
  const F = c.form("det:fe:fecha:new", { ymd: h.hoy, mes: 0, modo: "suma" as ModoFechaFe, min: 600, fin: null as number | null, label: "", en: "", lang: "es" as keyof typeof LANG_FE, kind: kindDe(h) }), z = F.d;
  const [y0, m0] = h.hoy.split("-").map(Number) as [number, number], y = y0 + Math.floor((m0 - 1 + z.mes) / 12), m = (m0 - 1 + z.mes) % 12, dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const mesDe = (d: string) => (Number(d.slice(0, 4)) - y0) * 12 + Number(d.slice(5, 7)) - m0, puestas = new Set(h.fechas.map((x) => x.ymd));
  const days: { n: string; bg?: string; fg?: string; ring?: string; fw?: number; dot?: string; off?: boolean; onClick?: () => void; label?: string }[] = Array.from({ length: lead }, () => ({ n: "", off: true }));
  for (let i = 1; i <= dim; i++) {
    const d = `${y}-${String(m + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`, off = d < h.hoy || d > fin, on = d === z.ymd;
    days.push({ n: String(i), off, bg: on ? "var(--tl-ink)" : "transparent", fg: on ? "var(--tl-white)" : off ? "rgba(11,14,18,.22)" : "var(--tl-ink)", ring: d === h.hoy && !on ? "inset 0 0 0 1.5px rgba(11,14,18,.55)" : "none", fw: on ? 800 : 600,
      dot: puestas.has(d) ? "var(--tl-pro)" : "transparent", label: fechaCorta(d, es), onClick: () => F.set({ ymd: d }) });
  }
  while (days.length % 7) days.push({ n: "", off: true });
  const cristiana = !h.subs.some((s) => s === "Mezquita" || s === "Sinagoga"), G = cristiana ? fechasGrandes(h.hoy) : [], hora = z.modo !== "sin";
  return { blocks: [
    { type: "head", eye: E2("HORARIOS Y AYUDA", "SCHEDULE AND HELP"), t: E2("Fecha especial", "Special date"), s: E2("Tu página dice lo de ese día en vez de lo de siempre.", "Your page shows that day instead of the usual."), onBack: c.closeDet },
    G.length ? { type: "chips", k: E2("CON UN TOQUE", "ONE TAP"), items: G.map((g) => ({ l: `${es ? g.n.es : g.n.en} · ${fechaCorta(g.ymd, es)}`, v: z.ymd === g.ymd && z.label === g.n.es ? "selected" : "filter", onClick: () => F.set({ ymd: g.ymd, mes: mesDe(g.ymd), label: g.n.es, en: g.n.en }) })) } : null,
    { type: "cal", month: new Date(Date.UTC(y, m, 1)).toLocaleDateString(es ? "es-US" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" }), prevOff: z.mes <= 0, nextOff: z.mes >= 12, onPrev: () => F.set({ mes: z.mes - 1 }), onNext: () => F.set({ mes: z.mes + 1 }),
      wd: es ? ["L", "M", "X", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"], days, s: fechaCorta(z.ymd, es) },
    { type: "chips", k: E2("QUÉ PASA ESE DÍA", "WHAT HAPPENS THAT DAY"), items: (Object.keys(MODO_FE) as ModoFechaFe[]).map((q) => ({ l: es ? MODO_FE[q].es : MODO_FE[q].en, v: z.modo === q ? "selected" : "filter", onClick: () => F.set({ modo: q }) })) },
    { type: "field", k: E2("NOMBRE · LO VE LA GENTE", "NAME · PEOPLE SEE IT"), val: z.label, max: 40, count: `${z.label.length}/40`, ph: E2("Ej. Misa de Gallo", "e.g. Midnight Mass"), onChange: (v) => F.set({ label: v.slice(0, 40) }) },
    { type: "field", k: E2("NOMBRE EN INGLÉS · OPCIONAL", "NAME IN ENGLISH · OPTIONAL"), val: z.en, max: 40, ph: E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one."), onChange: (v) => F.set({ en: v.slice(0, 40) }) },
    hora ? { type: "step", t: E2("Hora", "Time"), v: horaFe(z.min), onM: () => F.set({ min: Math.max(0, z.min - 15), fin: null }), onP: () => F.set({ min: Math.min(1425, z.min + 15), fin: null }) } : null,
    hora ? pasoFin(E2, z.min, z.fin, (f) => F.set({ fin: f })) : null,
    hora ? { type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), items: (Object.keys(QUE_FE) as (keyof typeof QUE_FE)[]).map((q) => ({ l: es ? QUE_FE[q].es : QUE_FE[q].en, v: z.kind === q ? "selected" : "filter", onClick: () => F.set({ kind: q }) })) } : null,
    hora ? { type: "chips", k: E2("IDIOMA", "LANGUAGE"), items: (["es", "bil", "en", "otro"] as const).map((l) => ({ l: es ? LANG_FE[l].es : LANG_FE[l].en, v: z.lang === l ? "selected" : "filter", onClick: () => F.set({ lang: l }) })) } : null,
  ], ed: { F, l: E2("Agregar", "Add"), always: true, valid: z.label.trim().length >= 2,
    apply: (d) => feGuardar(c.d.id, { fecha: { ymd: d.ymd, modo: d.modo, min: d.modo === "sin" ? null : d.min, fin: d.modo === "sin" ? null : d.fin, label: { es: d.label, en: d.en }, lang: d.lang, kind: d.kind } }),
    toast: E2("Agregada · ya sale en tu página.", "Added · it shows on your page now."), onDone: () => c.closeDet() } };
}
/* «Día de ayuda» (fe:ayu:new): despensa o ropa, el día y de qué hora a qué hora. */
function ayudaNueva(c: Ctx, h: HerrFe): Sec {
  const { E2, es } = c, F = c.form("det:fe:ayu:new", { que: (llevaDespensa(h) ? "despensa" : "ropa") as "despensa" | "ropa", dow: 6, min: 540, fin: 720 }), z = F.d;
  return { blocks: [
    { type: "head", eye: E2("CUÁNDO ES LA AYUDA", "WHEN HELP IS GIVEN"), t: E2("Día de ayuda", "Help day"), s: E2("Tu página dice si hoy hay y cuándo es la próxima.", "Your page says if there is help today and when the next one is."), onBack: c.closeDet },
    h.help.includes("ropa") && llevaDespensa(h) ? { type: "chips", k: E2("QUÉ DAS", "WHAT YOU GIVE"), items: (["despensa", "ropa"] as const).map((q) => ({ l: q === "ropa" ? E2("Ropa", "Clothing") : E2("Despensa", "Food pantry"), v: z.que === q ? "selected" : "filter", onClick: () => F.set({ que: q }) })) } : null,
    { type: "chips", k: E2("DÍA", "DAY"), items: DIA_FE(es).map((d, i) => ({ l: d[0], v: z.dow === i ? "selected" : "filter", onClick: () => F.set({ dow: i }) })) },
    { type: "step", t: E2("Desde", "From"), v: horaFe(z.min), onM: () => F.set({ min: Math.max(0, z.min - 15) }), onP: () => F.set({ min: Math.min(z.fin - 15, z.min + 15) }) },
    { type: "step", t: E2("Hasta", "Until"), v: horaFe(z.fin % 1440), onM: () => F.set({ fin: Math.max(z.min + 15, z.fin - 15) }), onP: () => F.set({ fin: Math.min(1440, z.fin + 15) }) },
  ], ed: { F, l: E2("Agregar", "Add"), always: true, valid: z.fin > z.min, apply: (d) => feGuardar(c.d.id, { ayudaHor: { que: d.que, dow: d.dow, min: d.min, fin: d.fin } }),
    toast: E2("Agregado · ya sale en tu página.", "Added · it shows on your page now."), onDone: () => c.closeDet() } };
}
/* «Transmisión en video» (fe:video): solo un enlace a un sitio de video; nunca a una página para dar dinero. */
function videoFe(c: Ctx, h: HerrFe): Sec {
  const { E2 } = c, F = c.form("det:fe:video", { url: h.transmision ?? "" }), z = F.d, mal = z.url.trim().length > 0 && !enlaceTransmision(z.url);
  return { blocks: [
    { type: "head", eye: E2("HORARIOS Y AYUDA", "SCHEDULE AND HELP"), t: E2("Transmisión en video", "Video livestream"), s: E2("Tu página pone un botón que abre tu video en su sitio.", "Your page shows a button that opens your video on its site."), onBack: c.closeDet },
    { type: "field", k: E2("ENLACE", "LINK"), val: z.url, max: 300, im: "url", ph: "youtube.com/@tuiglesia/live", help: E2("YouTube, Facebook, Instagram, TikTok, Twitch o Vimeo. Déjalo vacío para quitarlo.", "YouTube, Facebook, Instagram, TikTok, Twitch or Vimeo. Leave it empty to remove it."), onChange: (v) => F.set({ url: v.slice(0, 300) }) },
    mal ? { type: "note", falta: true, tone: "warn", icon: "info", t: E2("Ese enlace no sirve: tiene que ser tu video, no una página para dar dinero.", "That link does not work: it has to be your video, not a page for giving money.") } : null,
  ], ed: { F, l: E2("Guardar", "Save"), valid: !mal, apply: (d) => feGuardar(c.d.id, { transmision: d.url }), toast: E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."), onDone: () => c.closeDet() } };
}
/* «País de repatriación» (fe:pais:new): el país y los días que tarda, de menos a más. Volver a poner un país cambia sus días. */
function paisNuevo(c: Ctx, h: HerrFe): Sec {
  const { E2, es } = c, F = c.form("det:fe:pais:new", { p: "", a: 0, b: 0 }), z = F.d, dia = (n: number) => (n ? `${n} ${n === 1 ? E2("día", "day") : E2("días", "days")}` : E2("Sin poner", "Not set"));
  return { blocks: [
    { type: "head", eye: E2("PRECIOS Y REPATRIACIÓN", "PRICES AND REPATRIATION"), t: E2("País de repatriación", "Repatriation country"), s: E2("Pon los días que de verdad tardas. Salen en tu página.", "Set the days it really takes you. They show on your page."), onBack: c.closeDet },
    { type: "chips", k: E2("PAÍS", "COUNTRY"), items: Object.entries(PAISES_REP).map(([k, n]) => ({ l: es ? n.es : n.en, v: z.p === k ? "selected" : "filter", onClick: () => { const x = h.paises.find((q) => q.p === k); F.set(x ? { p: k, a: x.a, b: x.b } : { p: k }); } })) },
    { type: "step", t: E2("Mínimo", "At least"), v: dia(z.a), onM: () => F.set({ a: Math.max(1, z.a - 1) }), onP: () => F.set({ a: Math.min(DIAS_REP_MAX, z.a + 1), b: Math.max(z.b, Math.min(DIAS_REP_MAX, z.a + 1)) }) },
    { type: "step", t: E2("Máximo", "At most"), v: dia(z.b), onM: () => F.set({ b: Math.max(z.a, 1, z.b - 1) }), onP: () => F.set({ b: Math.min(DIAS_REP_MAX, z.b + 1) }) },
  ], ed: { F, l: E2("Agregar", "Add"), always: true, valid: !!z.p && z.a >= 1 && z.b >= z.a, apply: (d) => feGuardar(c.d.id, { pais: { p: d.p, a: d.a, b: d.b } }),
    toast: E2("Agregado · ya sale en tu página.", "Added · it shows on your page now."), onDone: () => c.closeDet() } };
}
/* «Hora de fin» (fe:fin): una línea por horario; cada toque se guarda. */
function finDeHorarios(c: Ctx, h: HerrFe): Sec {
  const { E2, es } = c;
  return { blocks: [{ type: "head", eye: E2("HORARIOS Y AYUDA", "SCHEDULE AND HELP"), t: E2("Hora de fin", "End time"), s: E2("Opcional: así la gente sabe a qué hora sale.", "Optional: so people know when it ends."), onBack: c.closeDet },
    ...h.horarios.map((x) => pasoFin(E2, x.min, x.fin, (f) => c.run(() => feGuardar(c.d.id, { fin: { id: x.id, fin: f } }), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.")), `${es ? x.label.es : x.label.en || x.label.es} · ${cortoFe(x.dow, x.min, es)}`))], ed: null };
}

/* Detalle «Otro horario» (fe:hor:new): día, hora, nombre, idioma y qué es. */
export function feDetalle(c: Ctx, id: string): Sec {
  if (id.startsWith("fe:vel:")) return velorioDetalle(c, id); // Ig-7
  const { E2, es } = c, h = c.svc?.fe;
  if (h && conHorarios(h.kind)) { if (id === "fe:fecha:new") return fechaNueva(c, h); if (id === "fe:video") return videoFe(c, h); if (id === "fe:fin") return finDeHorarios(c, h); }
  if (h?.kind === "fun" && id === "fe:pais:new") return paisNuevo(c, h);
  if (h && id === "fe:ayu:new" && (llevaDespensa(h) || h.help.includes("ropa"))) return ayudaNueva(c, h);
  if (!h || id !== "fe:hor:new") return { blocks: [{ type: "head", t: E2("Ya no está", "No longer here"), onBack: c.closeDet }], ed: null };
  const k0 = kindDe(h);
  const F = c.form("det:fe:hor:new", { dow: 0, min: 600, fin: null as number | null, label: "", en: "", lang: "es" as keyof typeof LANG_FE, kind: k0 as keyof typeof QUE_FE }), z = F.d;
  const out: (Bloque | null)[] = [
    { type: "head", eye: E2("HORARIOS Y AYUDA", "SCHEDULE AND HELP"), t: E2("Otro horario", "Other time"), s: E2("Sale en tu página con su nombre, el día y la hora.", "Shows on your page with its name, day and time."), onBack: c.closeDet },
    { type: "chips", k: E2("DÍA", "DAY"), items: DIA_FE(es).map((d, i) => ({ l: d[0], v: z.dow === i ? "selected" : "filter", onClick: () => F.set({ dow: i }) })) },
    { type: "step", t: E2("Hora", "Time"), s: cortoFe(z.dow, z.min, es), v: horaFe(z.min), onM: () => F.set({ min: Math.max(0, z.min - 15), fin: null }), onP: () => F.set({ min: Math.min(1425, z.min + 15), fin: null }) },
    pasoFin(E2, z.min, z.fin, (f) => F.set({ fin: f })),
    { type: "field", k: E2("NOMBRE · LO VE LA GENTE", "NAME · PEOPLE SEE IT"), val: z.label, max: 40, count: `${z.label.length}/40`, ph: E2("Ej. Jóvenes, Estudio bíblico", "e.g. Youth, Bible study"), onChange: (v) => F.set({ label: v.slice(0, 40) }) },
    { type: "field", k: E2("NOMBRE EN INGLÉS · OPCIONAL", "NAME IN ENGLISH · OPTIONAL"), val: z.en, max: 40, ph: E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one."), onChange: (v) => F.set({ en: v.slice(0, 40) }) },
    { type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), items: (Object.keys(QUE_FE) as (keyof typeof QUE_FE)[]).map((q) => ({ l: es ? QUE_FE[q].es : QUE_FE[q].en, v: z.kind === q ? "selected" : "filter", onClick: () => F.set({ kind: q }) })) },
    { type: "chips", k: E2("IDIOMA", "LANGUAGE"), items: (["es", "bil", "en", "otro"] as const).map((l) => ({ l: es ? LANG_FE[l].es : LANG_FE[l].en, v: z.lang === l ? "selected" : "filter", onClick: () => F.set({ lang: l }) })) },
  ];
  return { blocks: out, ed: { F, l: E2("Agregar", "Add"), always: true, valid: z.label.trim().length >= 2,
    apply: (d) => feGuardar(c.d.id, { nuevo: { dow: d.dow, min: d.min, fin: d.fin, label: { es: d.label, en: d.en }, lang: d.lang, kind: d.kind } }),
    toast: E2("Agregado · ya sale en tu página.", "Added · it shows on your page now."), onDone: () => c.closeDet() } };
}

export type { HerrFe };
