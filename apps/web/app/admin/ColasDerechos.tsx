"use client";
/* 24 dic (carril Confianza, pieza 2) · Colas › Derechos de autor: el aviso con sus datos (solo aquí), lo señalado y la decisión; la respuesta de quien lo publicó, con
   su plazo; y la reincidencia. Se compone con las piezas de siempre (PanelBloques, ConfirmarMotivo). El servidor vuelve a exigir todo (acciones-colas.ts). */
import { fechaEn } from "@/lib/zona";
import { fotoFondo, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import type { Datos } from "@/lib/derechos-comun";
import { COSA_D } from "@/lib/derechos-comun";
import { decidirContra, decidirDmca, decidirReincide, senalarDmca } from "./acciones-colas";
import type { Confirmar } from "./Colas";

type EF = (es: string, en: string) => string;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };

export function tituloDerechos(k: Caso, E2: EF): string | null {
  if (k.queue !== "dmca") return null;
  const d = "dmca" in k ? k.dmca : null;
  if (!d) return E2("Derechos de autor", "Copyright");
  if (d.t === "reincide") return E2("Varios avisos aceptados", "Several accepted notices");
  return d.t === "contra" ? `${E2("Respuesta al aviso", "Answer to notice")} · ${d.numero}` : `${E2("Aviso de derechos de autor", "Copyright notice")} · ${d.numero}`;
}
export function cuerpoDerechos(k: Caso, x: { setConf: (c: Confirmar) => void; abrir: (href: string) => void; E2: EF }): { bloques: Bloque[]; acts: Acc[] } | null {
  if (k.queue !== "dmca" || !("dmca" in k)) return null;
  if (!k.dmca) return k.otraCiudad ? { bloques: [{ type: "note", tone: "warn", icon: "lock", t: x.E2("Señala algo de otra ciudad: lo ve y lo decide alguien con esa ciudad.", "It points to something in another city: someone with that city sees it and decides it.") }], acts: [] } : null;
  const { E2 } = x, en = E2("", "x") === "x", d = k.dmca;
  const cuando = (s: string) => fechaEn(s, !en, "tz" in d ? d.tz : null, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const dia = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "long", timeZone: "UTC" });
  if (d.t === "reincide") {
    const nombre = d.persona ? d.quien ?? "—" : k.negocio?.name ?? "—";
    const bloques: Bloque[] = [
      { type: "kv", cols: 3, items: [{ k: d.persona ? E2("PERSONA", "PERSON") : E2("NEGOCIO", "BUSINESS"), v: nombre }, { k: E2("COSAS OCULTAS POR AVISOS", "THINGS HIDDEN BY NOTICES"), v: String(d.n) }, { k: E2("SE OFRECE CERRAR DESDE", "OFFERED TO CLOSE FROM"), v: `${d.tope} · ${d.meses} ${E2("meses", "months")}` }] },
      { type: "rows", k: E2("LOS AVISOS", "THE NOTICES"), items: d.avisos.map((a) => ({ icon: "shield", t: a.numero, s: cuando(a.at) })) },
      { type: "note", tone: "info", icon: "shield", t: E2("Solo cuentan los avisos aceptados que no se revirtieron. Nada se cierra solo: lo decide un Admin.", "Only accepted notices that were not reverted count. Nothing closes on its own: an Admin decides.") },
    ];
    if (d.curso.length) bloques.push({ type: "rows", k: E2("LO QUE TIENE EN CURSO", "WHAT IS IN PROGRESS"), items: d.curso.map((y) => ({ icon: "clock", t: E2(y.es, y.en) })) }, { type: "note", tone: "warn", icon: "warning", t: E2("No se cierra mientras tenga algo en curso.", "It can’t be closed while something is in progress.") });
    if (!k.esAdmin) return { bloques: [...bloques, { type: "note", tone: "warn", icon: "lock", t: E2("Cerrar una cuenta lo decide solo un Admin: asígnaselo.", "Only an Admin can close an account: assign it to one.") }], acts: [] };
    return { bloques, acts: [
      { l: E2("Se queda", "It stays"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué se queda?", "Why does it stay?"), plantillas: [E2("Los avisos son de la misma obra.", "The notices are about the same work."), E2("Ya corrigió lo que publica.", "They already fixed what they post.")], nota: "interna", hacer: (m) => decidirReincide(k.id, "dejar", m) }) },
      { l: d.persona ? E2("Cerrar la cuenta", "Close the account") : E2("Cerrar el negocio", "Close the business"), v: "danger", icon: "ban", off: d.curso.length > 0, onClick: () => x.setConf({ titulo: E2("¿Por qué se cierra?", "Why is it closed?"), sub: E2("Recibe este motivo.", "They get this reason."), peligro: true, plantillas: [E2("Varios avisos de derechos de autor aceptados.", "Several accepted copyright notices.")], nota: "persona", hacer: (m) => decidirReincide(k.id, "cerrar", m) }) },
    ] };
  }
  const persona = (t: string, p: Datos | null): Bloque => ({ type: "kv", cols: 2, items: p ? [{ k: t, v: p.nombre }, { k: E2("DIRECCIÓN", "ADDRESS"), v: p.direccion }, { k: E2("TELÉFONO", "PHONE"), v: p.telefono }, ...(p.correo || t === E2("QUIEN AVISA", "WHO SENT IT") ? [{ k: E2("CORREO", "EMAIL"), v: p.correo || E2("No dejó", "None left") }] : []), { k: E2("FIRMA", "SIGNATURE"), v: p.firma }] : [{ k: t, v: "—" }] });
  const bloques: Bloque[] = [d.puede ? persona(E2("QUIEN AVISA", "WHO SENT IT"), d.datos) : { type: "note", tone: "info", icon: "lock", t: E2("Los datos de quien firma los ve quien puede decidir.", "Only those who can decide see the signer’s details.") }];
  if (d.source === "formulario" && !d.confirmado) bloques.push({ type: "note", tone: "warn", icon: "warning", t: E2("Correo sin confirmar: el aviso vale igual, pero puede que tus respuestas no lleguen.", "Email not confirmed: the notice is still valid, but your answers may not arrive.") });
  bloques.push({ type: "kv", cols: 2, items: [{ k: E2("LA OBRA", "THE WORK"), v: d.work ?? "—" }, { k: E2("LLEGÓ", "ARRIVED"), v: `${cuando(d.at)} · ${d.source === "carta" ? E2("por carta", "by mail") : d.source === "correo" ? E2("por correo", "by email") : E2("por el formulario", "through the form")}` }] });
  const EST: Record<string, string> = { reported: E2("Señalado", "Reported"), hidden: E2("Oculto", "Hidden"), kept: E2("Sin tocar", "Untouched"), restored: E2("Se ve otra vez", "Shows again") };
  bloques.push({ type: "rows", k: E2("LO QUE SEÑALA", "WHAT IT REPORTS"), items: d.S.map((i) => ({ key: i.id, icon: i.kind === "media" ? "image" : "quote", t: `${E2(COSA_D[i.kind].es, COSA_D[i.kind].en)}${i.texto ? ` · «${i.texto}»` : ""}`,
    s: [i.lado === "negocio" ? i.negocio_n : i.lado === "persona" ? i.persona ?? E2("Un vecino", "A neighbor") : "To’Latino", EST[i.status], i.detail ? `«${i.detail}»` : null, i.cuenta ? E2(`${i.cuenta} avisos aceptados antes`, `${i.cuenta} notices accepted before`) : null].filter(Boolean).join(" · "), onClick: () => x.abrir(i.foto ?? i.path) })) });
  const acts: Acc[] = [];
  if (d.t === "contra" && d.contra) {
    const c = d.contra;
    if (d.puede) bloques.push(persona(E2("QUIEN CONTESTA", "WHO ANSWERS"), d.datosContra));
    if (c.status === "sent") {
      bloques.push({ type: "kv", cols: 2, items: [{ k: E2("SE PUEDE MOSTRAR DESDE", "CAN SHOW FROM"), v: dia(c.desde!) }, { k: E2("ÚLTIMO DÍA", "LAST DAY"), v: dia(c.hasta!) }] }, { type: "note", tone: "info", icon: "clock", t: E2("El último día vuelve a mostrarse solo, salvo que anotes una demanda.", "On the last day it shows again on its own, unless you record a lawsuit.") });
      if (d.noSalio) bloques.push({ type: "note", tone: "warn", icon: "warning", t: E2("El correo a quien avisó no se pudo enviar: mándalo otra vez.", "The email to the sender could not be sent: send it again.") });
      if (d.correo === "si") acts.push({ l: E2("Mandarla otra vez", "Send it again"), v: "secondary", icon: "share", onClick: () => x.setConf({ titulo: E2("¿Por qué se manda otra vez?", "Why send it again?"), sub: E2("El plazo no cambia.", "The deadline does not change."), plantillas: [E2("El correo no le llegó.", "The email did not arrive.")], nota: "interna", hacer: (m) => decidirContra(k.id, "reenviar", m) }) });
      acts.push({ l: E2("Volver a mostrar", "Show again"), v: "action", icon: "check", off: !c.abre, onClick: () => x.setConf({ titulo: E2("¿Volver a mostrarlo?", "Show it again?"), sub: E2("Nadie avisó de una demanda.", "No one reported a lawsuit."), plantillas: [E2("Se cumplió el plazo sin una demanda.", "The deadline passed with no lawsuit.")], nota: "interna", hacer: (m) => decidirContra(k.id, "mostrar", m) }) },
        { l: E2("Avisaron una demanda", "A lawsuit was reported"), v: "danger", icon: "warning", onClick: () => x.setConf({ titulo: E2("¿Qué demanda avisaron?", "Which lawsuit was reported?"), sub: E2("Pon la corte y el número. Sigue oculto mientras dure.", "Write the court and the number. It stays hidden while it lasts."), peligro: true, nota: "interna", hacer: (m) => decidirContra(k.id, "demanda", m) }) });
    } else {
      bloques.push({ type: "note", tone: "info", icon: "shield", t: E2("Al pasarla, quien avisó recibe el nombre y la dirección de quien contesta, y empieza a correr el plazo.", "When you pass it on, the person who sent the notice gets the name and address of whoever answers, and the deadline starts.") });
      if (d.correo !== "si") bloques.push({ type: "note", tone: "warn", icon: "warning", t: d.correo === "no_dejo" ? E2("Quien avisó no dejó correo: mándale la respuesta por carta.", "The sender left no email: mail them the answer.") : E2("Su correo está sin confirmar: no se le manda ahí. Mándale la respuesta por carta.", "Their email is not confirmed: it is not sent there. Mail them the answer.") });
      acts.push(d.correo !== "si" ? { l: E2("La mandé por carta", "I sent it by mail"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("¿Cuándo y cómo la mandaste?", "When and how did you send it?"), sub: E2("Desde hoy corre el plazo.", "The deadline starts today."), plantillas: [E2("Carta certificada, hoy.", "Certified mail, today.")], nota: "interna", hacer: (m) => decidirContra(k.id, "carta", m) }) }
        : { l: E2("Pasarla a quien avisó", "Pass it on"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("¿Está completa?", "Is it complete?"), plantillas: [E2("Trae todo lo que pide la ley.", "It has everything the law asks for.")], nota: "interna", hacer: (m) => decidirContra(k.id, "pasar", m) }) },
        { l: E2("Le falta algo", "Something is missing"), v: "secondary", icon: "warning", onClick: () => x.setConf({ titulo: E2("¿Qué le falta?", "What is missing?"), sub: E2("Recibe este texto y puede mandarla otra vez.", "They get this text and can send it again."), plantillas: [E2("Falta la dirección completa.", "The full address is missing."), E2("La firma no es un nombre completo.", "The signature is not a full name.")], nota: "persona", hacer: (m) => decidirContra(k.id, "falta", m) }) },
        { l: E2("No procede", "Not accepted"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2("¿Por qué no procede?", "Why is it not accepted?"), sub: E2("Recibe este motivo.", "They get this reason."), peligro: true, plantillas: [E2("Quien contesta no es quien lo publicó.", "The person answering is not who posted it.")], nota: "persona", hacer: (m) => decidirContra(k.id, "no", m) }) });
    }
    return { bloques, acts };
  }
  const pag = d.S.filter((i) => i.kind === "page" && i.status === "reported");
  for (const i of pag) {
    const L = d.pagina[i.negocio!] ?? [];
    if (L.some((y) => y.foto)) bloques.push({ type: "photos", k: `${E2("FOTOS DE LA PÁGINA", "PAGE PHOTOS")} · ${i.negocio_n ?? ""}`, items: L.filter((y) => y.foto).map((y) => ({ key: y.k, bg: fotoFondo(y.foto!, 240), tag: y.l, onClick: () => x.abrir(y.foto!) })) });
    acts.push({ l: pag.length > 1 ? `${E2("Señalar qué es", "Point out what it is")} · ${i.negocio_n ?? ""}` : E2("Señalar qué es", "Point out what it is"), v: "action", icon: "search", onClick: () => x.setConf({ titulo: E2("¿Qué foto o qué texto es?", "Which photo or text is it?"), sub: `«${i.detail ?? ""}»`,
      elegir: { label: E2("Lo que se ve en la página (ninguna: no está)", "What the page shows (none: it isn’t there)"), multi: true, items: L.map((y) => ({ k: y.k, l: y.l })) }, plantillas: [E2("Es lo que describe el aviso.", "It is what the notice describes."), E2("No está en la página.", "It is not on the page.")], nota: "interna", hacer: (m, e) => senalarDmca(k.id, i.id, e ?? "", m) }) });
  }
  if (!pag.length) acts.push({ l: E2("Ocultar lo señalado", "Hide what was reported"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2("¿El aviso está completo?", "Is the notice complete?"), sub: E2("Se oculta solo lo señalado. Quien lo publicó recibe el nombre y la obra, y puede contestar.", "Only what was reported is hidden. Whoever posted it gets the name and the work, and can answer."), peligro: true, plantillas: [E2("Trae todo lo que pide la ley.", "It has everything the law asks for.")], nota: "interna", hacer: (m) => decidirDmca(k.id, "aceptar", m) }) });
  acts.push({ l: E2("Le falta algo", "Something is missing"), v: "secondary", icon: "warning", onClick: () => x.setConf({ titulo: E2("¿Qué le falta?", "What is missing?"), sub: E2("Se lo escribimos a su correo. El caso se cierra y puede mandar otro aviso.", "We email it to them. The case closes and they can send another notice."), plantillas: [E2("Falta decir qué obra es la tuya.", "It is missing which work is yours."), E2("El enlace no lleva a lo que describes.", "The link does not lead to what you describe.")], nota: "persona", hacer: (m) => decidirDmca(k.id, "falta", m) }) },
    { l: E2("No procede", "Not accepted"), v: "secondary", icon: "ban", onClick: () => x.setConf({ titulo: E2("¿Por qué no procede?", "Why is it not accepted?"), sub: E2("Se lo escribimos a su correo.", "We email it to them."), plantillas: [E2("Lo que señalas no usa tu obra.", "What you report does not use your work."), E2("No es un asunto de derechos de autor.", "It is not a copyright matter.")], nota: "persona", hacer: (m) => decidirDmca(k.id, "no", m) }) });
  return { bloques, acts };
}
