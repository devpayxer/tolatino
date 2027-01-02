"use client";
/* 6g · Panel › Eventos › la PUERTA (Panel negocio v2.dc.html evView L2996–2997 «PORTEROS · ESCANEAN EN LA PUERTA» y «REGLAS DE PUERTA»,
   doorDet L3091 «modo puerta»; apps-delivery-checkin.md §2.5 Monitor en vivo). En vez del «Código de un uso · sin cuenta» del prototipo,
   el portero entra con SU cuenta + el código de invitación (§6 #11), como el Repartidor. El modo puerta del panel abre la sesión de esta
   persona como miembro del negocio y escanea con la misma pieza de To'Latino Puerta (Escanear), con los mismos resultados. Sin montos (D1). */
import { avisoPanel } from "@/app/_aviso/avisoPanel";
import { refrescar } from "@/lib/nativo/senal";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { bi, diaCorto, hora } from "@/lib/evt-comun";
import type { EvtPanel } from "@/lib/evt";
import type { PorteroPanel, ReglasCambio } from "@/lib/puerta-equipo";
import { APARATO, lineaUltimo, MOTIVOS_MANUAL, puertaClave, puertaNombre, QUE_HACER, RESULTADO, textoIncidencia, type FilaPuerta } from "@/lib/puerta-comun";
import { accionCierre, accionHistorial, cabeceraPuerta, cierreBloques, entregasBloques, historialBloques, mesasBloques, pestanaDe, reglasAforoFilas, vivoAlerta, vivoCifras, vivoGraficos, vivoIncidencias, vivoMesas } from "./PuertaPestanas";
import { puertaBuscar } from "../(puerta)/puerta/acciones";
import { Escanear, mandar } from "../(puerta)/puerta/Escanear";
import { evtIncidenciaCerrar, evtPorteroAsignar, evtPorteroDesasignar, evtPorteroDevolver, evtPorteroInvitar, evtPorteroQuitar, evtPorteroReenviar, evtPuertaAbrir, evtPuertaCerrarSesion, evtPuertaReglas, evtPuertaRevocar, evtTelefonoDecidir, evtTelefonoReabrir } from "./acciones-puerta";
import type { Ctx, Sec } from "./Panel";
import { uuid } from "@/lib/uuid";
import { enteroDe, leerEntero, malEscrito, tecleo, cajaCantidad } from "@/lib/dinero-comun";

type Bi = { es: string; en: string };
const CIERRE: [number | null, string, string][] = [[null, "Sin hora", "No time"], [60, "1 h después de empezar", "1 h after start"], [120, "2 h después", "2 h after"], [180, "3 h después", "3 h after"]];

/* El motivo y el botón de quitar: los mismos con Pro y sin él. */
function quitarForm(c: Ctx): Bloque[] {
  const { E2, ui } = c, quitar = ui.pQuitar as { id: string; m: string } | undefined, out: Bloque[] = [];
  if (quitar) {
    out.push({ type: "field", k: E2("¿POR QUÉ LO QUITAS?", "WHY ARE YOU REMOVING THEM?"), val: quitar.m, max: 200, onChange: (x: string) => c.setUi({ pQuitar: { ...quitar, m: x.slice(0, 200) } }) });
    out.push({ type: "acts", items: [{ l: E2("Quitar portero", "Remove door staff"), v: "danger", icon: "trash", off: c.pending || quitar.m.trim().length < 3,
      onClick: () => c.run(() => evtPorteroQuitar(c.d.id, quitar.id, quitar.m), E2("Quitado: su puerta se cerró al momento.", "Removed: their door closed right away."), () => c.setUi({ pQuitar: undefined })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ pQuitar: undefined }) }] });
  }
  return out;
}
/* 24 dic (S-72) · Sin Pro, Eventos sale con candado, pero quitar a un portero es un permiso, no una función del plan: quien lleva Eventos los ve y los quita siempre. */
export function porterosSinPro(c: Ctx, L: PorteroPanel[]): Bloque[] {
  const { E2 } = c;
  if (!L.length) return [];
  return [{ type: "rows", k: E2("PORTEROS · PUEDES QUITARLOS SIEMPRE", "DOOR STAFF · YOU CAN ALWAYS REMOVE THEM"), items: L.map((p): Fila => ({ key: p.id, icon: "key", t: p.nombre, compact: true, chev: false,
    s: [`··${p.tel4}`, p.enPuerta ? E2("En la puerta ahora", "At the door now") : null, p.sinCuenta ? E2("Su cuenta de To’Latino no puede entrar ahora: no escanea. Pon a otra persona", "Their To’Latino account can’t sign in right now: they can’t scan. Put someone else") : p.cambio === "hoy" ? E2("Termina el evento que ya le tocaba y se cierra", "Finishes the event they already had, then closes") : p.cambio ? E2("No escanea", "Does not scan") : null].filter(Boolean).join(" · "),
    tag: p.sinCuenta ? E2("SIN ACCESO", "NO ACCESS") : p.cambio === "hoy" ? E2("SE CIERRA", "CLOSING") : p.cambio ? E2("CERRADO", "CLOSED") : p.estado === "active" ? E2("ACTIVO", "ACTIVE") : E2("INVITADO", "INVITED"), tone: p.sinCuenta ? "danger" : p.cambio ? "neutral" : p.estado === "active" ? "signal" : "pro",
    acts: [{ l: E2("Quitar", "Remove"), v: "secondary", icon: "trash", onClick: () => c.setUi({ pQuitar: { id: p.id, m: "" } }) }] })) }, ...quitarForm(c)];
}

/* S-147 · A quién pedirle acceso, sin nombres: al aparato que está fuera no se le dice quién es quién. */
export const pideAcceso = (c: Ctx, equipo = false): string => equipo ? c.E2("Pide permiso: lo da el dueño o quien lleve Eventos en el equipo.", "Ask for permission: the owner, or whoever runs Events on the team, gives it.") : c.E2("Pídele acceso al dueño o a quien lleve Eventos en el equipo: lo dan desde un aparato que sí abra la puerta. ¿Eres el dueño? Entra desde otro aparato en el que ya entrabas.", "Ask the owner, or whoever runs Events on the team, for access: they give it from a device that can open the door. Are you the owner? Sign in from another device you already used.");
/* S-147 · Quien lo aprueba sabe que esa persona tiene otro aparato de baja, y cuál. */
const conOtro = (E2: Ctx["E2"], es: boolean, otro: string | null): string | null => (otro ? E2(`tiene otro aparato dado de baja: ${bi(APARATO[otro] ?? APARATO.otro!, es)}`, `has another device removed: ${bi(APARATO[otro] ?? APARATO.otro!, es)}`) : null);
/* S-67 · TELÉFONOS DE LA PUERTA: los que esperan permiso y los revocados. Sale arriba en Eventos y en «Porteros y reglas»; con o sin Pro, porque es un permiso, no una función del plan. */
export function telefonosBloques(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.evt?.telefonos ?? [], ap = (k: string) => bi(APARATO[k] ?? APARATO.otro!, es);
  const out: Bloque[] = [], fuera = c.evt?.puertaFuera ?? null;
  if (fuera) out.push({ type: "note", tone: "danger", icon: "lock", t: `${bi(fuera, es)} ${E2("Desde aquí tampoco se ve la puerta ni quién va, ni se invita a nadie.", "From here you cannot see the door or who is going, or invite anyone.")}`, cta: E2("Ver qué puedo hacer", "See my options"), onCta: () => c.nav("/puerta") });
  if (fuera) out.push({ type: "note", tone: "info", icon: "users", t: pideAcceso(c) });
  if (!L.length) return out;
  const espera = L.filter((x) => x.que === "espera");
  if (espera.length) out.push({ type: "note", tone: "warn", icon: "phone", t: E2("Antes de permitir un teléfono, llama a esa persona o míralo tú: quien tenga el teléfono perdido también puede pedirlo.", "Before you allow a phone, call that person or see it yourself: whoever has the lost phone can also ask.") });
  out.push({ type: "rows", k: E2("TELÉFONOS DE LA PUERTA", "DOOR PHONES"), items: L.map((x): Fila => ({ key: `${x.que}${x.id}`, icon: "phone", t: `${x.nombre}${x.dueno ? E2(" · dueño", " · owner") : x.miembro ? E2(" · equipo", " · team") : ""}`, compact: true, chev: false,
    s: [ap(x.aparato), x.que === "espera" ? E2("pide permiso", "asks for permission") : E2("no abre la puerta ni ve la lista", "cannot open the door or see the list"), diaCorto(x.cuando.slice(0, 10), es), conOtro(E2, es, x.otroDeBaja), x.motivo].filter(Boolean).join(" · "),
    tag: x.que === "espera" ? E2("ESPERA PERMISO", "WAITING") : E2("REVOCADO", "REVOKED"), tone: x.que === "espera" ? "pro" : "danger",
    acts: x.que === "espera" ? [
      { l: E2("Permitir", "Allow"), v: "primary", onClick: () => c.run(() => evtTelefonoDecidir(c.d.id, x.id, true), E2("Permitido: ese aparato ya vale en tu puerta.", "Allowed: that device now works at your door.")) },
      { l: E2("No es suyo", "Not theirs"), v: "secondary", onClick: () => c.run(() => evtTelefonoDecidir(c.d.id, x.id, false), E2("Listo: ese teléfono no abre.", "Done: that phone cannot open.")) }]
      : [{ l: E2("Permitir otra vez", "Allow again"), v: "secondary", onClick: () => { if (window.confirm(E2("¿Permitir otra vez este teléfono? Hazlo solo si ya lo tiene su dueño en la mano.", "Allow this phone again? Only if its owner has it in their hands."))) c.run(() => evtTelefonoReabrir(c.d.id, x.id), E2("Permitido otra vez.", "Allowed again.")); } }] })) });
  return out;
}

/* En la ficha del evento: PUERTA (adentro, abrir el modo puerta), PORTEROS y REGLAS DE PUERTA. */
export function puertaFicha(c: Ctx, e: EvtPanel): Bloque[] {
  const { E2, es, ui } = c, P = c.evt?.puerta, out: Bloque[] = [];
  if (c.evt?.puertaFuera) return telefonosBloques(c);
  if (!P || ["draft", "cancelled", "rejected"].includes(e.st)) return out;
  const v = e.pending ? e.vivo : e.d;
  out.push({ type: "group", k: E2("PUERTA", "DOOR") });
  if (P.fecha && P.r) out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [
    { k: E2("ADENTRO", "INSIDE"), v: String(P.r.adentro), s: P.r.aforo ? E2(`de ${P.r.aforo}`, `of ${P.r.aforo}`) : E2("ahora", "now"), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
    { k: E2("ENTRARON", "CAME IN"), v: String(P.r.entraron), s: E2(`de ${P.r.esperados}`, `of ${P.r.esperados}`) },
    { k: E2("INCIDENCIAS", "INCIDENTS"), v: String(P.incidencias.length), s: P.incidencias.some((x) => x.st === "open") ? E2("abiertas", "open") : E2("ninguna abierta", "none open") }] });
  if (P.fecha) out.push({ type: "acts", items: [{ l: E2("Abrir modo puerta", "Open door mode"), v: "primary", icon: "grid", onClick: () => c.det(`door:${e.id}@${P.fecha}`) }] });
  out.push(...puertaReglasBloques(c, e));
  return out;
}

/* PORTEROS · ESCANEAN EN LA PUERTA, REGLAS DE PUERTA, hora de cerrar, aforo por puerta y lo que se entrega a las mesas: la pestaña «Porteros y reglas» del
   modo puerta y, igual, en la ficha del evento (una sola función: lo que se cambia en un lado se ve en el otro). */
export function puertaReglasBloques(c: Ctx, e: EvtPanel): Bloque[] {
  const { E2, es, ui } = c, P = c.evt!.puerta!, out: Bloque[] = [...telefonosBloques(c)], v = e.pending ? e.vivo : e.d;
  // PORTEROS · ESCANEAN EN LA PUERTA (Agregar: nombre + teléfono + este evento o todos → código de 7 días).
  const nuevo = ui.pAdd as { n: string; t: string; todos: boolean } | undefined;
  // KG · Cambió el dueño: los porteros del anterior esperan a que este decida.
  const esperan = P.porteros.filter((p) => p.cambio).length;
  if (esperan) out.push({ type: "note", tone: "warn", icon: "key", t: E2(`Cambió el dueño: ${esperan === 1 ? "1 portero del anterior espera" : `${esperan} porteros del anterior esperan`} por ti. Solo terminan el evento que ya empezó o que empezaba en las 12 horas siguientes. Tú decides quién sigue.`, `New owner: ${esperan === 1 ? "1 previous door staffer is" : `${esperan} previous door staff are`} waiting on you. They only finish the event that had started or was starting within 12 hours. You decide who continues.`) });
  out.push({ type: "rows", k: E2("PORTEROS · ESCANEAN EN LA PUERTA", "DOOR STAFF · SCAN AT THE DOOR"), link: nuevo ? "" : E2("Agregar", "Add"), onLink: () => c.setUi({ pAdd: { n: "", t: "", todos: false }, pCode: null }),
    items: P.porteros.length ? P.porteros.map((p): Fila => {
      const aqui = p.todos || p.eventos.includes(e.id);
      return { key: p.id, icon: "key", t: p.nombre, compact: true, chev: false, dim: !aqui && !p.cambio && !p.sinCuenta,
        s: [`··${p.tel4}`, p.todos ? E2("Todos tus eventos", "All your events") : aqui ? E2("Este evento", "This event") : E2("Otros eventos", "Other events"),
          p.estado === "invited" ? E2(`Código ${p.codigo} · vence ${new Date(p.vence!).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "short", timeZone: c.d.hoy.tz })}`, `Code ${p.codigo} · expires ${new Date(p.vence!).toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: c.d.hoy.tz })}`) : p.enPuerta ? E2("En la puerta ahora", "At the door now") : null, p.sinCuenta ? E2("Su cuenta de To’Latino no puede entrar ahora: no escanea. Pon a otra persona", "Their To’Latino account can’t sign in right now: they can’t scan. Put someone else") : p.cambio === "hoy" ? E2("Termina el evento que ya le tocaba y se cierra", "Finishes the event they already had, then closes") : p.cambio ? E2("No escanea hasta que tú digas", "Does not scan until you say so") : null].filter(Boolean).join(" · "),
        tag: p.sinCuenta ? E2("SIN ACCESO", "NO ACCESS") : p.cambio === "hoy" ? E2("SE CIERRA", "CLOSING") : p.cambio ? E2("CERRADO", "CLOSED") : p.estado === "active" ? E2("ACTIVO", "ACTIVE") : E2("INVITADO", "INVITED"), tone: p.sinCuenta ? "danger" : p.cambio ? "neutral" : p.estado === "active" ? "signal" : "pro",
        acts: [...(p.cambio ? [{ l: E2("Darle lo mismo", "Give the same"), v: "primary", onClick: () => c.run(() => evtPorteroDevolver(c.d.id, p.id), E2(`${p.nombre} vuelve a escanear como antes.`, `${p.nombre} scans again as before.`)) }]
          : !aqui ? [{ l: E2("Poner en este evento", "Add to this event"), v: "secondary", onClick: () => c.run(() => evtPorteroAsignar(c.d.id, p.id, e.id), E2(`${p.nombre} ya escanea en este evento.`, `${p.nombre} now scans this event.`)) }]
          : !p.todos && p.eventos.length > 1 ? [{ l: E2("Quitar de este evento", "Remove from this event"), v: "secondary", onClick: () => c.run(() => evtPorteroDesasignar(c.d.id, p.id, e.id), E2("Listo.", "Done.")) }] : []),
          ...(p.estado === "invited" ? [{ l: E2("Mandar el código otra vez", "Send the code again"), v: "secondary", onClick: () => c.run(() => evtPorteroReenviar(c.d.id, p.id), "", (r: { codigo?: string }) => c.setUi({ pCode: r.codigo ?? null })) }] : []),
          { l: E2("Quitar", "Remove"), v: "secondary", icon: "trash", onClick: () => c.setUi({ pQuitar: { id: p.id, m: "" } }) }] };
    }) : [{ key: "x", icon: "key", t: E2("Sin porteros", "No door staff"), s: E2("Tú puedes escanear desde aquí con «Abrir modo puerta».", "You can scan from here with “Open door mode”."), compact: true, chev: false }] });
  if (ui.pCode) out.push({ type: "note", tone: "ok", icon: "key", t: E2(`Código ${ui.pCode as string}: le llegó por SMS. Vale 7 días y solo con su teléfono. Entra a To’Latino Puerta con su cuenta y lo escribe.`, `Code ${ui.pCode as string}: sent by text. Valid 7 days and only with their phone. They open To’Latino Door with their account and type it.`) });
  if (nuevo) {
    out.push({ type: "field", k: E2("NOMBRE DEL PORTERO", "DOOR STAFF NAME"), val: nuevo.n, max: 40, onChange: (x: string) => c.setUi({ pAdd: { ...nuevo, n: x.slice(0, 40) } }) });
    out.push({ type: "field", k: E2("SU TELÉFONO · CON ÉL ENTRA A LA PUERTA", "THEIR PHONE · THEY SIGN IN WITH IT"), val: nuevo.t, im: "tel", pre: "+1", ph: "(570) 555-0100", onChange: (x: string) => c.setUi({ pAdd: { ...nuevo, t: x.slice(0, 20) } }) });
    out.push({ type: "chips", k: E2("¿EN QUÉ EVENTOS ESCANEA?", "WHICH EVENTS DO THEY SCAN?"), items: [{ l: E2("Solo este evento", "Only this event"), v: nuevo.todos ? "filter" : "selected", onClick: () => c.setUi({ pAdd: { ...nuevo, todos: false } }) },
      { l: E2("Todos tus eventos", "All your events"), v: nuevo.todos ? "selected" : "filter", onClick: () => c.setUi({ pAdd: { ...nuevo, todos: true } }) }] });
    out.push({ type: "note", tone: "ink", icon: "shield", t: E2("Entra con su propia cuenta de To’Latino y el código que le mandamos. Solo escanea: no vende, no ve teléfonos ni lo que pagó cada quien.", "They sign in with their own To’Latino account and the code we text them. They only scan: no selling, no phones, no payment details.") });
    out.push({ type: "acts", items: [{ l: E2("Invitar", "Invite"), v: "primary", icon: "check", off: c.pending || nuevo.n.trim().length < 2 || nuevo.t.replace(/\D/g, "").length < 10,
      onClick: () => c.run(() => evtPorteroInvitar(c.d.id, nuevo.n, nuevo.t, nuevo.todos ? null : e.id), "", (r: { codigo?: string }) => c.setUi({ pAdd: undefined, pCode: r.codigo ?? null })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ pAdd: undefined }) }] });
  }
  out.push(...quitarForm(c));
  // REGLAS DE PUERTA (reentrada, pedir ID, hora de cerrar la puerta, aforo por puerta).
  const R = P.reglas, fc = e.fechas.find((x) => x.id === P.fecha), guardar = (x: ReglasCambio) => c.run(() => evtPuertaReglas(c.d.id, e.id, x), E2("Reglas de puerta guardadas.", "Door rules saved."));
  out.push({ type: "rows", k: E2("REGLAS DE PUERTA", "DOOR RULES"), items: [
    { key: "re", icon: "shield", t: E2("Se puede salir y volver a entrar", "Re-entry allowed"), s: E2("El QR marca la salida y deja volver.", "The QR marks the exit and lets them back in."), compact: true, tgOn: R.reentrada, onTg: () => guardar({ reentrada: !R.reentrada }) },
    ...(v.edad > 0 ? [{ key: "id", icon: "shield", t: E2(`Pedir ID · ${v.edad}+`, `Check ID · ${v.edad}+`), s: E2("El portero confirma la edad antes de marcar cada entrada.", "Door staff confirm age before marking each entry."), compact: true, tgOn: R.pideId, onTg: () => guardar({ pideId: !R.pideId }) } as Fila] : []),
    ...reglasAforoFilas(c, e, P),
  ] });
  out.push({ type: "chips", k: E2("HORA DE CERRAR LA PUERTA", "DOOR CLOSING TIME"), help: E2("DESPUÉS NO ENTRA NADIE NUEVO", "NO NEW ENTRIES AFTER"), items: CIERRE.map(([m, a, b]) => ({ l: `${es ? a : b}${m != null && R.cierre === m && fc ? ` · ${hora(fc.h0 + m)}` : ""}`, v: R.cierre === m ? "selected" : "filter", onClick: () => guardar({ cierre: m }) })) });
  const capN = (ui.pCap as { n: string; v: string } | undefined) ?? { n: "", v: "" }, caps = Object.entries(R.caps);
  out.push({ type: "rows", k: E2("AFORO POR PUERTA", "CAPACITY BY DOOR"), items: caps.length ? caps.map(([n, x]): Fila => ({ key: n, icon: "key", t: puertaNombre(n, es), r: String(x), compact: true, chev: false,
    acts: [{ l: E2("Quitar", "Remove"), v: "secondary", onClick: () => guardar({ cap: { puerta: n, n: null } }) }] }))
    : [{ key: "n", icon: "key", t: E2("Sin aforo por puerta", "No capacity by door"), s: E2("Cada puerta deja entrar sin tope propio.", "Each door lets people in with no cap of its own."), compact: true, chev: false }] });
  if (caps.length < 6) {
    out.push({ type: "field", k: E2("NOMBRE DE LA PUERTA", "DOOR NAME"), val: capN.n, ph: E2("Principal", "Main"), max: 30, onChange: (x: string) => c.setUi({ pCap: { ...capN, n: x.slice(0, 30) } }) });
    out.push(cajaCantidad(E2, { k: E2("AFORO DE ESA PUERTA", "THAT DOOR’S CAPACITY"), val: capN.v, decimales: 0, onChange: (x: string) => c.setUi({ pCap: { ...capN, v: x } }) }));
    out.push({ type: "acts", items: [{ l: E2("Poner aforo", "Set capacity"), v: "secondary", icon: "plus", off: c.pending || !capN.n.trim() || !(enteroDe(capN.v) >= 1), onClick: () => { guardar({ cap: { puerta: puertaClave(capN.n), n: enteroDe(capN.v) } }); c.setUi({ pCap: { n: "", v: "" } }); } }] });
  }
  out.push(...entregasBloques(c, e, P));
  return out;
}

/* El modo puerta del panel (doorDet) + el Monitor en vivo de esa fecha. */
export function puertaDetalle(c: Ctx): Sec {
  const { E2, es, ui } = c, X = c.evt!, P = X.puerta, e = X.det, out: Bloque[] = [];
  const [eid = ""] = c.ruta.det!.slice(5).split("@");
  if (!e || e.id !== eid || !P || !P.fecha) return { blocks: [{ type: "head", t: E2("Ya no está", "No longer here"), onBack: () => c.closeDet() }], ed: null };
  const tab = pestanaDe(c.ruta.det), v = e.pending ? e.vivo : e.d, tix = v.entrada === "tickets";
  // 9a · Las cinco pestañas (pantallas 36 a 41): la cabecera con su exportar y el contenido de cada una; «En vivo» es donde llegan los avisos y «Abrir modo puerta».
  out.push(...cabeceraPuerta(c, e, P, tab, tab === "historial" ? accionHistorial(c, e, P) : tab === "cierre" ? accionCierre(c, e, P) : undefined));
  if (tab === "reglas") return { blocks: [...out, ...puertaReglasBloques(c, e)], ed: null };
  if (tab === "historial") return { blocks: [...out, ...historialBloques(c, e, P)], ed: null };
  if (tab === "mesas") return { blocks: [...out, ...mesasBloques(c, e, P)], ed: null };
  if (tab === "cierre") return { blocks: [...out, ...cierreBloques(c, e, P)], ed: null };
  if (e.kind === "span") out.push({ type: "chips", k: E2("ESTÁS EN LA PUERTA DEL", "YOU ARE AT THE DOOR ON"), items: e.fechas.filter((x) => x.st === "scheduled" || x.st === "done").map((x, i) => ({ l: `${E2("Día", "Day")} ${i + 1} · ${diaCorto(x.dia, es)}`, v: x.id === P.fecha ? "selected" : "filter", onClick: () => c.det(`door:${e.id}@${x.id}.vivo`) })) });
  if (v.edad > 0) out.push({ type: "note", tone: "ink", icon: "shield", t: `${P.reglas.pideId ? E2(`Pide ID: ${v.edad}+.`, `Check ID: ${v.edad}+.`) : E2(`Evento ${v.edad}+.`, `${v.edad}+ event.`)} ${P.reglas.reentrada ? E2("Pueden salir y volver a entrar.", "Re-entry allowed.") : E2("Sin reentrada.", "No re-entry.")}` });
  out.push(...vivoAlerta(c, e, P), ...vivoCifras(c, e, P));
  const esc: Bloque[] = [];
  // MONITOR EN VIVO: por portero y puerta, incidencias.
  out.push({ type: "group", k: E2("MONITOR EN VIVO", "LIVE MONITOR") });
  // 6h · Cada puerta es un teléfono: lo que subió sin conexión, los repetidos, el reloj y «Revocar este teléfono» (lo que no subió ya no entra).
  out.push(...vivoGraficos(c, P));
  out.push(P.equipo.length ? { type: "rows", k: E2("POR PORTERO · CADA PUERTA ES UN TELÉFONO", "BY DOOR STAFF · EACH DOOR IS A PHONE"), items: P.equipo.map((x): Fila => ({ key: x.sesion, icon: "key", t: `${x.nombre}${x.miembro ? E2(" · equipo", " · team") : ""}`,
    s: [x.sinCuenta ? E2("Su cuenta de To’Latino no puede entrar ahora: pon a otra persona", "Their To’Latino account can’t sign in right now: put someone else") : null, `${E2("Puerta", "Door")} ${puertaNombre(x.puerta, es)} · ${E2("desde", "since")} ${x.desde}${x.ultimo ? ` · ${E2("último", "last")} ${x.ultimo}` : ""}`, x.rechazos ? E2(`${x.rechazos} rechazos`, `${x.rechazos} rejections`) : null, x.sinConexion ? E2(`${x.sinConexion} sin conexión (subió ${x.subio})`, `${x.sinConexion} offline (uploaded ${x.subio})`) : null,
      x.repetidos ? E2(`${x.repetidos} repetidos`, `${x.repetidos} repeated`) : null, x.desfase != null && Math.abs(x.desfase) > 120000 ? (x.desfase < 0 ? E2(`reloj adelantado ${Math.round(-x.desfase / 60000)} min`, `clock ${Math.round(-x.desfase / 60000)} min ahead`) : E2(`reloj atrasado ${Math.round(x.desfase / 60000)} min`, `clock ${Math.round(x.desfase / 60000)} min behind`)) : null].filter(Boolean).join(" · "),
    r: String(x.entradas), tag: x.sinCuenta ? E2("SIN ACCESO", "NO ACCESS") : x.activa ? E2("ABIERTA", "OPEN") : x.cerradaPor === "revoked" ? E2("REVOCADO", "REVOKED") : E2("CERRADA", "CLOSED"), tone: x.sinCuenta ? "danger" : x.activa ? "signal" : x.cerradaPor === "revoked" ? "danger" : "neutral", compact: true, chev: false,
    acts: x.sesion === P.miSesion ? undefined : [
      ...(x.activa || x.sinCuenta ? [{ l: E2("Cerrar su puerta", "Close their door"), v: "secondary", onClick: () => c.run(() => evtPuertaCerrarSesion(c.d.id, x.sesion), E2("Puerta cerrada. Lo que escaneó sin señal todavía sube.", "Door closed. What they scanned offline can still upload.")) }] : []),
      ...(x.revocable ? [{ l: E2("Revocar este teléfono", "Revoke this phone"), v: "danger", onClick: () => { if (window.confirm(E2("¿Revocar este teléfono? No vuelve a abrir tu puerta, con ninguna cuenta, hasta que tú lo permitas. Se borra su lista en la próxima señal y lo que no haya subido ya no cuenta.", "Revoke this phone? It cannot open your door again, with any account, until you allow it. Its list is wiped on the next signal and anything not uploaded no longer counts."))) c.run(() => evtPuertaRevocar(c.d.id, x.sesion), E2("Teléfono revocado.", "Phone revoked.")); } }] : []),
    ] })) }
    : { type: "note", tone: "info", icon: "key", t: E2("Ninguna puerta abierta todavía.", "No door open yet.") });
  out.push(...vivoIncidencias(c, P), ...vivoMesas(c, e, P));
  // 9a · Como en la maqueta: escanear y buscar van al final, junto a «Ver el historial» (el monitor sube; los últimos escaneos viven en el historial).
  if (ui.pRes) { const z = ui.pRes as { t: string; tone: "ok" | "danger" }; esc.push(z.tone === "ok" ? { type: "note", tone: "ok", icon: "check", t: z.t } : avisoPanel(z.t)); }
  if (P.miSesion) {
    esc.push({ type: "acts", items: [{ l: tix ? E2("Escanear boleto", "Scan ticket") : v.entrada === "free" ? E2("Contar en la puerta", "Count at the door") : E2("Escanear o marcar llegada", "Scan or mark arrival"), v: "primary", icon: "grid", onClick: () => c.setUi({ puertaCam: P.miSesion }) },
      { l: E2("Abrir en To’Latino Puerta", "Open in To’Latino Door"), v: "secondary", icon: "key", onClick: () => c.nav(`/puerta/s/${P.miSesion}`) }] });
    // Buscar por nombre o código (entrada a mano con motivo; RSVP: llegó).
    const q = (ui.pQ as string) ?? "", L = (ui.pL as FilaPuerta[] | null) ?? null, man = ui.pMan as { x: FilaPuerta; motivo: string } | undefined;
    const buscar = async (s: string) => { c.setUi({ pQ: s }); if (s.trim().length < 2) { c.setUi({ pL: null }); return; } const z = await puertaBuscar(P.miSesion!, s.trim()).catch(() => null); if (z?.ok) c.setUi({ pL: (z as unknown as { filas: FilaPuerta[] }).filas }); };
    const entrar = async (x: FilaPuerta, n: number, motivo?: string) => {
      const id = uuid(), z = await mandar(x.kind === "rsvp" ? { sesion: P.miSesion, tipo: "rsvp", rsvp: x.id, id, at: Date.now(), n } : { sesion: P.miSesion, tipo: "boleto", boleto: x.id, motivo, id, at: Date.now(), n, previo: false });
      if (!z.ok) { c.setUi({ pRes: { t: es ? z.msg.es : z.msg.en, tone: "danger" }, pMan: undefined }); return; }
      const res = "v" in z ? z.v.res : (z as unknown as { res: keyof typeof RESULTADO }).res, R0 = RESULTADO[res], h = QUE_HACER[res];
      c.setUi({ pMan: undefined, pRes: { t: R0.tono === "ok" ? E2(`VÁLIDO · ${x.nombre} entró${n > 1 ? ` (${n})` : ""}.`, `VALID · ${x.nombre} is in${n > 1 ? ` (${n})` : ""}.`) : `${bi(R0.t, es)} · ${x.nombre}${"v" in z && z.v.ya ? E2(` · entró por ${puertaNombre(z.v.ya.puerta, es)} a las ${z.v.ya.hora}`, ` · in through ${puertaNombre(z.v.ya.puerta, es)} at ${z.v.ya.hora}`) : ""}${h ? ` · ${bi(h, es)}` : ""}`, tone: R0.tono === "ok" ? "ok" : "danger" } });
      void buscar(q); c.nav(`/panel/${c.d.id}/eventos?det=door:${e.id}@${P.fecha}`);
    };
    esc.push({ type: "search", val: q, ph: E2("Buscar por nombre o código", "Search by name or code"), onChange: (s: string) => void buscar(s), onClear: () => c.setUi({ pQ: "", pL: null }) });
    if (man) {
      esc.push({ type: "chips", k: E2(`${man.x.nombre.toUpperCase()} · ¿POR QUÉ ENTRA SIN ESCANEAR?`, `${man.x.nombre.toUpperCase()} · WHY NO SCAN?`), items: MOTIVOS_MANUAL.map((o) => ({ l: bi(o.l, es), v: man.motivo === bi(o.l, es) ? "selected" : "filter", onClick: () => c.setUi({ pMan: { ...man, motivo: bi(o.l, es) } }) })) });
      esc.push({ type: "acts", items: [{ l: E2("Dejar entrar", "Let in"), v: "primary", icon: "check", off: !man.motivo, onClick: () => void entrar(man.x, man.x.de - man.x.entraron, man.motivo) }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ pMan: undefined }) }] });
    }
    if (L) esc.push(L.length ? { type: "rows", items: L.map((x): Fila => {
      const quedan = x.de - x.entraron, vivo = ["valid", "used", "going", "attended", "expired"].includes(x.estado);
      return { key: `${x.kind}${x.id}`, icon: x.kind === "rsvp" ? "users" : "ticket", t: x.nombre, s: [x.tipo, x.code, x.de > 1 ? E2(`entraron ${x.entraron} de ${x.de}`, `${x.entraron} of ${x.de} in`) : null].filter(Boolean).join(" · "), compact: true, chev: false, dim: !vivo,
        tag: !vivo ? E2("NO ENTRA", "NO ENTRY") : quedan <= 0 ? E2("ADENTRO", "INSIDE") : E2("DEJAR ENTRAR", "LET IN"), tone: !vivo ? "danger" : quedan <= 0 ? "neutral" : "action",
        onClick: vivo && quedan > 0 ? () => (x.kind === "rsvp" ? void entrar(x, quedan) : c.setUi({ pMan: { x, motivo: "" } })) : undefined };
    }) } : { type: "empty", icon: "ticket", t: E2("No hay nadie con eso", "Nobody matches"), s: "" });
  } else if (P.abrible) {
    esc.push({ type: "acts", items: [{ l: E2("Empezar a escanear", "Start scanning"), v: "primary", icon: "grid", off: c.pending, onClick: () => c.run(() => evtPuertaAbrir(c.d.id, P.fecha!, E2("Panel", "Panel")), E2("Modo puerta abierto.", "Door mode open.")) }] });
  } else esc.push({ type: "note", tone: "info", icon: "clock", t: E2(`El modo puerta se activa el día del evento: ${P.ventanaH} ${P.ventanaH === 1 ? "hora" : "horas"} antes de abrir las puertas y hasta ${P.ventanaH} ${P.ventanaH === 1 ? "hora" : "horas"} después de terminar.`, `Door mode turns on the day of the event: ${P.ventanaH} ${P.ventanaH === 1 ? "hour" : "hours"} before doors open until ${P.ventanaH} ${P.ventanaH === 1 ? "hour" : "hours"} after it ends.`) });
  out.push(...esc);
  out.push({ type: "acts", items: [{ l: E2("Ver el historial", "See the history"), v: "secondary", icon: "clock", onClick: () => c.det(`door:${e.id}@${P.fecha}.historial`) }] });
  // La maqueta no los tiene; evt6h lee ahí el «REPETIDO · sin conexión». Van al final, bajo el escaneo, para no empujar el monitor.
  if (P.ultimos.length) out.push({ type: "rows", k: E2("ÚLTIMOS EN LA PUERTA", "LATEST AT THE DOOR"), items: P.ultimos.map((x): Fila => ({ key: x.id, icon: RESULTADO[x.res].tono === "bad" ? "warning" : "check", t: x.nombre,
    s: lineaUltimo(x, es), m: x.hora, compact: true, chev: false,
    ibg: RESULTADO[x.res].tono === "bad" ? "rgba(192,57,43,.1)" : "rgba(0,229,196,.18)", ifg: RESULTADO[x.res].tono === "bad" ? "var(--tl-danger)" : "var(--tl-open-text)" })) });
  return { blocks: out, ed: null };
}

/* La cámara del modo puerta del panel (la misma pieza de To'Latino Puerta) a pantalla completa. */
export function PuertaCamaraPanel({ tz, sesion, es, reentrada, libre, onCerrar }: { tz: string; sesion: string; es: boolean; reentrada: boolean; libre: boolean; onCerrar: () => void }) {
  const router = useRouter();
  return (
    <div role="dialog" aria-modal="true" aria-label={es ? "Modo puerta" : "Door mode"} style={{ position: "fixed", inset: 0, zIndex: 95, background: "var(--tl-dark-1)", overflowY: "auto" }}>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "18px 16px 30px", display: "flex", flexDirection: "column", gap: 12, boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <span style={{ font: "800 20px Sora,sans-serif", color: "var(--tl-white)" }}>{es ? "Modo puerta" : "Door mode"}</span>
          <span role="button" tabIndex={0} onClick={() => { onCerrar(); refrescar(router); }} onKeyDown={(e) => { if (e.key === "Enter") { onCerrar(); refrescar(router); } }}
            style={{ height: 44, padding: "0 16px", borderRadius: 13, border: "1px solid var(--tl-dark-line)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "700 13px Manrope,sans-serif", cursor: "pointer" }}>{es ? "Listo" : "Done"}</span>
        </div>
        <Escanear tz={tz} sesion={sesion} es={es} reentrada={reentrada} libre={libre} onCerrada={() => { onCerrar(); refrescar(router); }} />
      </div>
    </div>);
}

/* El Monitor en vivo: el SSE de esa fecha (miembro con «evt») refresca la ficha; si se cae, cada 5 s. */
export function PuertaVivo({ negocio, fecha }: { negocio: string; fecha: string }) {
  const router = useRouter(), ultimo = useRef(0);
  useEffect(() => {
    let s: EventSource | null = null, poll: ReturnType<typeof setInterval> | null = null;
    try {
      s = new EventSource(`/api/puerta/vivo?negocio=${encodeURIComponent(negocio)}&fecha=${fecha}`);
      s.addEventListener("resumen", () => { if (Date.now() - ultimo.current > 3000) { ultimo.current = Date.now(); refrescar(router); } });
      s.onerror = () => { if (!poll) poll = setInterval(() => refrescar(router), 5000); };
      s.onopen = () => { if (poll) { clearInterval(poll); poll = null; } };
    } catch { poll = setInterval(() => refrescar(router), 5000); }
    return () => { s?.close(); if (poll) clearInterval(poll); };
  }, [negocio, fecha, router]);
  return null;
}
