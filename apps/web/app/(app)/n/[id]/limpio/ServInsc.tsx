"use client";
/* 30 dic (MG) · Escuelas, niños y deporte en la página nueva: la pregunta de cada tipo, los cursos con cupo o lista de espera y la hoja. El gancho (useInsc) es el de Insc.tsx. */
import { useRouter } from "next/navigation";
import { fechaCorta, horaInsc, planTexto, usdI } from "@/lib/inscripciones-comun";
import type { In } from "../Insc";
import { enFrase } from "./Comun";
import { Aviso, Caja, HojaSvc, PestServicio, Precio, Puntos, Renglon, type FilaD } from "./PestServicio";

export function InTabL({ v, desk }: { v: In; desk: boolean }) {
  const { E2 } = v;
  const fila = (it: In["primeros"][number]): FilaD => ({ id: it.id, nombre: it.name, desc: it.desc, meta: it.meta, precio: it.price, foto: it.foto, cta: v.pro ? it.btn : undefined, al: v.pro ? () => v.abrir(it.id) : undefined });
  return <PestServicio pantalla={desk ? "Ficha · inscripciones · desktop" : "Ficha · inscripciones"} es={v.es} notas={v.notes} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    vacio={E2("Todavía no publica sus precios en To’Latino: pregúntalos al lugar.", "No prices posted on To’Latino yet: ask the place.")}
    arriba={v.top ? <div className="lcs-resp"><Caja oscuro pantalla="Ficha · inscripciones · lo que importa" t={v.top.k} v={v.top.v} s={v.top.s || null} />{v.top2 ? <Caja pantalla="Ficha · inscripciones · lo segundo" t={v.top2.k} v={v.top2.v} s={v.top2.s || null} /> : null}</div> : null} />;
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
  const ctaL = enApp ? (s.grupos.length && !s.grupos.some((g) => g.libres > 0) ? E2("Lista de espera", "Waitlist") : v.btn === "Ver" || v.btn === "See" ? E2("Inscribirme", "Sign up") : v.btn) : v.cta.l;
  return (
    <HojaSvc es={es} pantalla="Servicio · inscripción" t={nm(s.name)} foto={s.foto ?? ip.negocio.foto} cerrar={v.cerrar} pie={{ k: E2("Precio", "Price"), v: it.price, cta: ctaL, al: go, ic: enApp ? "calendar" : v.cta.icon }}>
      <Precio v={it.price} s={it.meta ? enFrase(it.meta) : null} />
      {it.desc ? <p className="lc-gris">{it.desc}</p> : null}
      {(s.cert || s.horas) && R === "edu" ? <Caja t={E2("Te llevas", "You walk away with")} v={s.cert ? `${s.oficial ? E2("Certificado oficial", "Official certificate") : E2("Constancia de la escuela", "School certificate")}: ${nm(s.cert)}` : E2("Lo que aprendes en clase", "What you learn in class")}
        s={[s.horas ? `${s.horas} ${E2("horas", "hours")}` : "", s.certBy ? `${E2("Lo da", "Issued by")} ${nm(s.certBy)}` : ""].filter(Boolean).join(", ")} /> : null}
      {s.inc.length > 0 ? <Caja t={E2("Incluye", "Includes")}><Puntos L={s.inc.map((z) => nm(z))} /></Caja> : null}
      {s.no.length > 0 ? <Caja t={E2("Va aparte", "Extra")}><Puntos ok={false} L={s.no.map((z) => nm(z))} /></Caja> : null}
      {s.grupos.length > 0 && !s.cerrado && !ip.porque ? <Caja t={E2("Grupos", "Groups")} pantalla="Servicio · grupos">{s.grupos.map((g) => <Renglon key={g.id} a={<><b>{nm(g.label)}</b><small>{`${E2("Empieza", "Starts")} ${fechaCorta(g.inicio, es)}${g.min != null && !nm(g.label).includes(horaInsc(g.min)) ? `, ${horaInsc(g.min)}` : ""}`}</small></>} b={<span className="lcs-est" data-tono={g.libres ? "ok" : undefined}>{g.libres ? E2(`${g.libres} cupos`, `${g.libres} seats`) : E2("Lleno", "Full")}</span>} />)}</Caja> : null}
      {s.cerrado && !ip.porque ? <div data-screen-label="Servicio · no se pide por la app"><Aviso ic="phone" t={nm(s.cerrado.msg)} /></div> : null}
      <Aviso ic="dollar" t={pago} />
      {!ip.booking && (!s.cerrado || ip.porque) ? <small>{ip.porque ? nm(ip.porque) : E2("Para inscribirte, llama o escribe al lugar: te dicen si hay cupo y te lo apartan.", "To enroll, call or message the place: they tell you if there is room and hold it for you.")}</small> : null}
    </HojaSvc>
  );
}
