"use client";
/* 30 dic (MG, MJ) · Escuelas, niños y deporte en la página nueva: los próximos grupos y las preguntas del Resumen, los cursos y la hoja. El gancho (useInsc) es el de Insc.tsx.
   Aquí viven también las piezas que comparten Noche, Inscripciones e Iglesias (Kaj, Gru, Qa, Lista, Leg). */
import "./propio-a.css";
import { Ic, mayu } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { fechaCorta, horaInsc, planTexto, precioInsc, usdI } from "@/lib/inscripciones-comun";
import { usdD } from "@/lib/deporte-comun";
import { licTexto } from "@/lib/ninos-comun";
import type { In } from "../Insc";
import { enFrase } from "./Comun";
import { Aviso, Caja, HojaSvc, PestServicio, type FilaD } from "./PestServicio";

export const coma = (t: string) => t.replace(/ · /g, ", ");
export const punto = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/* «11 de enero» / «January 11». */
export const fechaLarga = (ymd: string, es: boolean) => { const d = new Date(`${ymd}T12:00:00Z`), m = new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", month: "long" }).format(d); return es ? `${d.getUTCDate()} de ${m}` : `${m} ${d.getUTCDate()}`; };
export const Kaj = ({ t, x, pantalla, children }: { t: string; x?: string; pantalla: string; children?: ReactNode }) => <section className="lcs-kaj" data-screen-label={pantalla}><h2>{t}</h2>{x ? <p className="lc-gris">{x}</p> : null}{children}</section>;
export const Gru = ({ t, s, ojo, mas, b, al, href, fuerte }: { t: string; s?: string; ojo?: boolean; mas?: string; b?: ReactNode; al?: () => void; href?: string; fuerte?: boolean }) => {
  const x = <><span><b>{t}</b>{s ? <small data-ojo={ojo ? "" : undefined}>{s}</small> : null}{mas ? <small>{mas}</small> : null}</span>{typeof b === "string" ? <span className={fuerte ? "lc-b1" : "lc-b2"}>{b}</span> : b}</>;
  return href ? <Link className="lcs-agru" href={href} prefetch={false}>{x}</Link> : al ? <button type="button" className="lcs-agru" onClick={al}>{x}</button> : <div className="lcs-agru">{x}</div>;
};
export const Pil = ({ ok, children }: { ok?: boolean; children: ReactNode }) => <span className="lcs-apil" data-ok={ok ? "" : undefined}>{children}</span>;
export const Qa = ({ q, a }: { q: string; a: string }) => <div className="lcs-qa"><b>{q}</b><p>{a}</p></div>;
export const Lista = ({ t, L, no }: { t: string; L: string[]; no?: boolean }) => (L.length ? <div><h3>{t}</h3><ul className="lcs-li" data-no={no ? "" : undefined}>{L.map((x) => <li key={x}><Ic n={no ? "x" : "ok"} s={18} /><span>{x}</span></li>)}</ul></div> : null);
export const Leg = ({ children }: { children: ReactNode }) => <p className="lc-gris lcs-aleg">{children}</p>;
/* Lo primero de la hoja: qué es, cuánto cuesta y lo que va con el precio. */
export const Cabeza = ({ d, p, s }: { d?: string; p: string; s?: string }) => <div>{d ? <p className="lcs-ades">{d}</p> : null}<p className="lcs-pr">{p}</p>{s ? <small>{s}</small> : null}</div>;

type Curso = In["ip"]["cursos"][number];
const cierraCupo = (v: In, s: Curso) => !!s.cerrado || !!v.ip.porque;
/* «$240 en total», «$165 la semana», «$450 por equipo»: la misma cuenta del gancho, dicha entera. */
const precioL = (v: In, s: Curso, hoy: string) => {
  const { E2, ip, es } = v;
  if (s.gratis || !s.cents) return hoy;
  if (s.k !== "curso") return precioInsc(s.cents, s.k, es);
  return ip.rubro === "dep" ? `${usdI(s.cents)} ${s.team ? E2("por equipo", "per team") : E2("por jugador", "per player")}` : E2(`${usdI(s.cents)} en total`, `${usdI(s.cents)} total`);
};
const verboIn = (v: In, lleno = false) => (lleno ? v.E2("Anotarme", "Join waitlist") : v.ip.ninos?.cuidado ? v.E2("Pedir cupo", "Request a spot") : v.E2("Inscribirme", "Sign up"));

/* Las preguntas de cada tipo: solo las que el negocio (o la regla de To'Latino) contesta de verdad. */
function preguntas(v: In): [string, string][] {
  const { ip, E2, es, nm } = v, ni = ip.ninos, dp = ip.dep, L: [string, string][] = [];
  if (ip.rubro === "edu") {
    const c = ip.cursos.find((x) => x.k === "curso" && x.cert);
    if (c) L.push([E2("¿Qué te llevas al final?", "What do you walk away with?"), `${c.oficial ? E2("Un certificado oficial", "An official certificate") : E2("Una constancia de la escuela", "A school certificate")}: ${nm(c.cert)}${c.horas ? E2(`, con tus ${c.horas} horas`, `, with your ${c.horas} hours`) : ""}.`]);
    if (ip.tags.includes("princ")) L.push([E2("¿Necesitas experiencia?", "Do you need experience?"), E2("No. Hay grupos para principiantes.", "No. There are beginner groups.")]);
    if (ip.tipo === "tutor" && ip.cursos[0] && nm(ip.cursos[0].desc)) L.push([E2("¿Para qué grados?", "Which grades?"), punto(nm(ip.cursos[0].desc))]);
    if (ip.tipo === "coach" && ip.cursos.some((x) => x.g1)) L.push([E2("¿Cómo empiezas?", "How do you start?"), E2("Con una primera clase gratis.", "With a free first class.")]);
  } else if (ip.rubro === "ninos" && ni) {
    if (ni.cuidado) L.push([E2("¿Tiene licencia?", "Is it licensed?"), ni.lic.estado === "valid" ? E2("Sí, del estado (DHS). La revisamos con el registro público.", "Yes, from the state (DHS). We checked it against the public registry.") : `${licTexto(ni.lic, es)}. ${v.linea}`]);
    if (ni.recibe !== false) L.push([E2("¿Quién puede recoger a mi niño?", "Who can pick up my child?"), E2("Solo las personas que tú autorices, con identificación.", "Only the people you authorize, with ID.")]);
    if (ni.ccis) L.push([E2("¿Acepta subsidio?", "Does it take subsidies?"), E2("Sí, CCIS. El lugar te dice cuánto te toca pagar.", "Yes, CCIS. The place tells you how much you pay.")]);
    if (ip.tipo === "terapia" && v.top2) L.push([E2("¿Cuánto tarda la evaluación?", "How long until the evaluation?"), [v.top2.v, v.top2.s].filter(Boolean).map(punto).join(" ")]);
  } else if (dp?.memb) {
    L.push([E2("¿Hay contrato?", "Is there a contract?"), !dp.contrato ? E2("No. Cancelas cuando quieras y no cuesta nada.", "No. Cancel any time, at no cost.")
      : `${E2(`Sí, de ${dp.contrato} meses.`, `Yes, ${dp.contrato} months.`)} ${dp.salir ? E2(`Cancelar antes cuesta ${usdD(dp.salir)}.`, `Cancelling early costs ${usdD(dp.salir)}.`) : E2("Cancelar antes no cuesta.", "There is no early cancellation fee.")}`]);
    const inc = (ip.cursos.find((x) => x.k === "mes")?.inc ?? []).map((x) => nm(x)).filter((x) => x && !/^(sin|no) /i.test(x)).map((x) => x.charAt(0).toLowerCase() + x.slice(1));
    if (inc.length) L.push([E2("¿Qué incluye la cuota?", "What does the fee include?"), `${mayu(inc.length > 1 ? `${inc.slice(0, -1).join(", ")} ${E2("y", "and")} ${inc[inc.length - 1]}` : inc[0]!)}.`]);
  } else if (dp?.liga && v.top) L.push([E2("¿Qué incluye la cuota?", "What does the fee include?"), punto(coma(v.top.v))]);
  return L;
}

/* Lo primero del Resumen: los próximos grupos del primer curso que los tiene (o «¿Hay cupo?») y las preguntas. En deporte, solo las preguntas. */
/* La caja «Hoy»: cuándo empieza el próximo grupo, cuántos cupos quedan o si hay contrato; con lo que el negocio dice de verdad. */
export function hoyInsc(v: In): string {
  const { ip, E2, es } = v, n = v.td.find((x) => /^(CONTRATO|CONTRACT)$/i.test(x.k));
  if (n && /^no$/i.test(n.v)) return E2("Sin contrato", "No contract");
  const c = ip.rubro === "dep" ? null : ip.cursos.find((x) => x.grupos.length && !cierraCupo(v, x)), libres = c ? c.grupos.reduce((a, g) => a + g.libres, 0) : 0, g = c?.grupos.find((x) => x.libres);
  if (ip.rubro === "ninos" && c && libres) return libres === 1 ? E2("Queda 1 cupo", "1 spot left") : E2(`Quedan ${libres} cupos`, `${libres} spots left`);
  return g ? E2(`El próximo grupo empieza el ${fechaLarga(g.inicio, true)}`, `The next group starts ${fechaLarga(g.inicio, es)}`) : "";
}
/* La segunda línea de la barra y de la tarjeta: «Empieza el 11 de enero», «Quedan 3 cupos» o «Sin contrato». */
export function barraInsc(v: In): string {
  const { ip, E2, es } = v, g = ip.rubro === "edu" ? ip.cursos.find((x) => x.grupos.length && !cierraCupo(v, x))?.grupos.find((x) => x.libres) : null;
  return g ? E2(`Empieza el ${fechaLarga(g.inicio, true)}`, `Starts ${fechaLarga(g.inicio, es)}`) : ip.rubro === "edu" ? "" : hoyInsc(v);
}
export function GruposDeInsc({ v }: { v: In; ir: (tab: string) => void }) {
  const { ip, E2, es, nm, pro } = v, c = ip.rubro === "dep" ? null : ip.cursos.find((x) => x.grupos.length && !cierraCupo(v, x)), Q = preguntas(v), ninos = ip.rubro === "ninos";
  if (!c && !Q.length) return null;
  const va = () => v.abrir(c!.id), pagina = ip.booking && c ? `/n/${ip.negocio.id}/inscribirme?svc=${c.id}` : undefined;
  return <>
    {c ? <Kaj t={ninos ? E2("¿Hay cupo?", "Any openings?") : E2("Próximos grupos", "Upcoming groups")} x={coma(nm(c.name))} pantalla="Resumen · grupos">{c.grupos.map((g) => {
      const l = nm(g.label), n = g.libres, dia = l.includes(fechaCorta(g.inicio, es)) ? "" : E2(`Empieza el ${fechaLarga(g.inicio, true)}`, `Starts ${fechaLarga(g.inicio, false)}`), q = n ? (n === 1 ? E2("queda 1 cupo", "1 spot left") : E2(`quedan ${n} cupos`, `${n} spots left`)) : E2("lista de espera", "waitlist");
      return <Gru key={g.id} t={coma(l) + (g.min != null && !l.includes(horaInsc(g.min)) ? `, ${horaInsc(g.min)}` : "")} s={mayu([dia, q].filter(Boolean).join(", "))} ojo={!n} b={ip.booking || pro ? verboIn(v, !n) : undefined} href={pagina} al={!ip.booking && pro ? va : undefined} />; })}</Kaj> : null}
    {Q.map(([q, a]) => <Qa key={q} q={q} a={a} />)}
  </>;
}

export const filaInsc = (v: In) => (it: In["primeros"][number]): FilaD => ({ id: it.id, nombre: coma(it.name), desc: it.desc, meta: v.pro ? undefined : it.meta, precio: precioL(v, v.ip.cursos.find((x) => x.id === it.id)!, it.price), foto: it.foto, al: v.pro ? () => v.abrir(it.id) : undefined });
export function InTabL({ v, desk }: { v: In; desk: boolean }) {
  const { E2, ip } = v, cur = (id: string) => ip.cursos.find((x) => x.id === id)!;
  /* Lo que va con el precio (matrícula, cuándo empieza) está en la hoja; sin hoja (Free), sigue en la fila. */
  const fila = filaInsc(v);
  const hay = (k: Curso["k"]) => ip.cursos.some((x) => x.k === k && x.cents > 0);
  const nota = !ip.cursos.some((x) => x.cents > 0) ? "" : ip.rubro === "edu" ? (hay("curso") ? E2("El precio es el total del curso.", "The price is the course total.") : E2("Se paga en el lugar.", "Paid at the place."))
    : ip.rubro === "ninos" ? (hay("semana") ? E2("La semana se paga en el lugar.", "The week is paid at the place.") : E2("Se paga en el lugar.", "Paid at the place.")) : hay("mes") || hay("curso") ? E2("La cuota se paga en el lugar.", "The fee is paid at the place.") : E2("Se paga en el lugar.", "Paid at the place.");
  return <div className="lcs-its"><PestServicio pantalla={desk ? "Ficha · inscripciones · desktop" : "Ficha · inscripciones"} es={v.es} notas={v.pro ? [] : v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    vacio={E2("Todavía no publica sus precios en To’Latino: pregúntalos al lugar.", "No prices posted on To’Latino yet: ask the place.")} despues={nota ? <Leg>{nota}</Leg> : null} /></div>;
}

export function InHojaL({ v }: { v: In }) {
  const { ip, E2, es, nm } = v, router = useRouter();
  if (!v.hoja) return null;
  const s = ip.cursos.find((x) => x.id === v.hoja);
  if (!s) return null;
  const it = v.secs.flatMap((x) => x.items).find((x) => x.id === s.id)!;
  const R = ip.rubro;
  // Cómo se paga (payT L92; deporte L134–137; §6 #1: se retiene al enviar y se cobra al confirmar).
  const pago = s.gratis ? E2("Es gratis: no se paga nada.", "It is free: nothing to pay.") : s.k === "curso" && s.mat ? E2(`Para apartar el lugar se retienen ${usdI(s.mat)} (${R === "dep" ? "depósito" : R === "ninos" ? "inscripción" : "matrícula"}); se cobran cuando confirman y se descuentan del total. Si no confirman o no abre, se libera completo. ${R === "edu" ? planTexto(s.cents, s.mat, s.plan, true) + ", en la escuela." : "El resto se paga en el lugar."}`,
      `To hold the spot ${usdI(s.mat)} is held (${R === "dep" ? "deposit" : R === "ninos" ? "signup fee" : "registration"}); it is charged when they confirm and comes off the total. If they do not confirm or it does not open, it is released in full. ${R === "edu" ? planTexto(s.cents, s.mat, s.plan, false) + ", at the school." : "The rest is paid at the place."}`)
    : s.k === "curso" ? E2("Se paga en el lugar el primer día.", "Paid at the place on day one.")
    : s.g1 ? E2("La primera clase es gratis, sin tarjeta y sin compromiso: pagas solo si te quedas.", "The first class is free, no card and no commitment: you pay only if you stay.")
    : s.k === "semana" ? E2("Pagas la semana en el lugar.", "You pay the week at the place.") : s.k === "mes" ? ip.dep?.inscripcion ? E2(`Pagas el mes en el lugar, más ${usdI(ip.dep.inscripcion)} de inscripción una sola vez. To’Latino no cobra la mensualidad.`, `You pay the month at the place, plus a one-time ${usdI(ip.dep.inscripcion)} signup fee. To’Latino does not charge the monthly fee.`) : E2("Pagas el mes en el lugar. To’Latino no cobra la mensualidad.", "You pay the month at the place. To’Latino does not charge the monthly fee.") : E2("Se paga en el lugar.", "Paid at the place.");
  const enApp = ip.booking && !s.cerrado;
  // 4ee: con un negocio Pro (booking) la hoja lleva a inscribirse; si no, a llamar o escribir.
  const go = () => { v.cerrar(); if (enApp) router.push(`/n/${ip.negocio.id}/inscribirme?svc=${s.id}`); else if (ip.negocio.telefono) v.acc.llamar(); else v.acc.escribir(s.id); };
  const ctaL = enApp ? (s.grupos.length && !s.grupos.some((g) => g.libres > 0) ? E2("Lista de espera", "Waitlist") : verboIn(v)) : v.cta.l;
  return (
    <HojaSvc es={es} pantalla="Servicio · inscripción" t={coma(nm(s.name))} foto={s.foto ?? ip.negocio.foto} cerrar={v.cerrar} pie={{ cta: ctaL, al: go }}>
      <Cabeza d={it.desc} p={precioL(v, s, it.price)} s={it.meta ? enFrase(it.meta) : ""} />
      {s.grupos.length > 0 && !cierraCupo(v, s) ? <div data-screen-label="Servicio · grupos"><h3>{E2("Grupos", "Groups")}</h3>{s.grupos.map((g) => { const l = nm(g.label); return <Gru key={g.id} t={coma(l)} s={`${E2("Empieza el", "Starts")} ${fechaLarga(g.inicio, es)}${g.min != null && !l.includes(horaInsc(g.min)) ? `, ${horaInsc(g.min)}` : ""}`}
        b={<Pil ok={g.libres > 0}>{g.libres ? (g.libres === 1 ? E2("Queda 1", "1 left") : E2(`Quedan ${g.libres}`, `${g.libres} left`)) : E2("Lleno", "Full")}</Pil>} />; })}</div> : null}
      <Lista t={E2("Incluye", "Includes")} L={s.inc.map((z) => nm(z))} />
      <Lista t={E2("Va aparte", "Extra")} L={s.no.map((z) => nm(z))} no />
      {(s.cert || s.horas) && R === "edu" ? <Caja t={E2("Te llevas", "You walk away with")} v={s.cert ? `${s.oficial ? E2("Certificado oficial", "Official certificate") : E2("Constancia de la escuela", "School certificate")}: ${nm(s.cert)}` : E2("Lo que aprendes en clase", "What you learn in class")}
        s={[s.horas ? `${s.horas} ${E2("horas", "hours")}` : "", s.certBy ? `${E2("Lo da", "Issued by")} ${nm(s.certBy)}` : ""].filter(Boolean).join(", ")} /> : null}
      {s.cerrado && !ip.porque ? <div data-screen-label="Servicio · no se pide por la app"><Aviso ic="phone" t={nm(s.cerrado.msg)} /></div> : null}
      <Leg>{[pago, s.k === "mes" && ip.dep?.inscripcion === 0 ? E2("Sin cuota de inscripción.", "No signup fee.") : "", enApp && R === "ninos" ? E2("Es una solicitud: te confirman el cupo antes de empezar.", "This is a request: they confirm your spot before you start.") : "", ip.how.linea ? E2("Clases en línea: el enlace llega solo a los inscritos.", "Online classes: only enrolled students get the link.") : ""].filter(Boolean).join(" ")}</Leg>
      {!ip.booking && (!s.cerrado || ip.porque) ? <Leg>{ip.porque ? nm(ip.porque) : E2("Para inscribirte, llama o escribe al lugar: te dicen si hay cupo y te lo apartan.", "To enroll, call or message the place: they tell you if there is room and hold it for you.")}</Leg> : null}
    </HojaSvc>
  );
}
