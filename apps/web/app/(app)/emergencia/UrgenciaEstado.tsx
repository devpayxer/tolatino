"use client";
/* 24 dic · Una urgencia que se cae (Hogar y grúa): lo que ve la persona en su solicitud (/pre/E-…) y en su cita (/cita/C-…). La pantalla solo pinta lo que dice el servidor
   (lib/urgencia-otra.ts › urgenciaVista). Comparado con Uber («finding another driver», sin pedir un toque) y AAA (avisa que va en camino, pero no dice qué pasa si no llega: aquí se
   pregunta a la hora prometida y se ofrece buscar a otro). Sin hooks condicionales: cada pieza es su propio componente. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import type { UrgenciaVista } from "@/lib/urgencia-otra";
import { refrescar } from "@/lib/nativo/senal";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { citaAccion } from "../cita/[num]/acciones";
import { urgenciaDireccionBien } from "../pre/[num]/acciones-urgencia";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<"Icon" | "Button", ComponentType<any>>;

/* icono · fondo · color · pastilla · título · línea */
export type Cabeza = [string, string, string, string, string, string];
const ROJO = ["bg-danger/10", "var(--tl-danger)"] as const, AZUL = ["bg-action/10", "var(--tl-action)"] as const, GRIS = ["bg-ink/[.06]", "rgba(11,14,18,.6)"] as const;
const solto = (p: string) => p === "cancelled" || p === "address";

/* Lo que se dice de una caída: se está buscando a otro, o ya no queda nadie. «No se cobró nada» solo si en esa cita no hubo ningún pago. */
function cayo(u: UrgenciaVista, es: boolean, hayLista: boolean): Cabeza | null {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), x = u.cayo;
  if (!x) return null;
  const n = x.negocio, pago = x.dinero ? E2("Lo que pasó con tu pago está en esa visita.", "What happened with your payment is in that visit.") : E2("No se cobró nada.", "Nothing was charged.");
  const mas = (es1: string, en1: string) => E2(es1, en1);
  if (u.st === "sent") {
    const a = mas(`Se la mandamos a ${u.salioA} ${u.salioA === 1 ? "negocio" : "negocios"}.`, `We sent it to ${u.salioA} ${u.salioA === 1 ? "business" : "businesses"}.`);
    return ["warning", ...ROJO, E2("BUSCANDO A OTRO", "FINDING SOMEONE ELSE"), solto(x.porque) ? E2(`${n} no puede ir. Estamos buscando a otro.`, `${n} cannot make it. We are looking for someone else.`) : E2("Estamos buscando a otro", "We are looking for someone else"),
      solto(x.porque) ? `${a} ${E2("No tienes que hacer nada.", "You do not need to do anything.")} ${pago}` : `${E2(`Le dijimos a ${n} que no vaya.`, `We told ${n} not to come.`)} ${a} ${pago}`];
  }
  if (u.st === "nobody" && !u.busco) return ["warning", ...ROJO, E2("YA NO VA NADIE", "NOBODY IS COMING"), E2(`${n} ya no va`, `${n} is no longer coming`),
    `${pago} ${E2("Mándala otra vez para buscar a otro, o llama directo. Si hay peligro, llama al 911.", "Send it again to find someone else, or call directly. If there is danger, call 911.")}`];
  if (u.st === "nobody") return ["warning", ...ROJO, E2("NADIE DISPONIBLE", "NOBODY AVAILABLE"), E2("Nadie más puede ir ahora", "Nobody else can come right now"),
    `${E2(`${n} ya no va.`, `${n} is no longer coming.`)} ${pago} ${hayLista ? E2("Llama directo a uno de estos.", "Call one of these directly.") : E2("No tenemos otro negocio que llegue ahora a donde estás. Si hay peligro, llama al 911.", "We have no other business that can reach you right now. If there is danger, call 911.")}`];
  return null;
}
/* Quién canceló la urgencia. Sin una visita (la canceló mientras se buscaba), la persona. */
export function quienCancelo(u: UrgenciaVista | null, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), c = u?.cita, por = c?.st === "cancelled" ? c.por : "user";
  return por === "user" ? E2("La cancelaste", "You cancelled it") : por === "business" ? E2(`${c!.negocio} la canceló`, `${c!.negocio} cancelled it`) : E2("Se canceló", "It was cancelled");
}
/* La solicitud E-…: null = la pantalla de siempre. */
export function cabezaSolicitud(u: UrgenciaVista | null, es: boolean, hayLista: boolean): Cabeza | null {
  if (!u) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (u.st === "sent" || u.st === "nobody") return cayo(u, es, hayLista);
  const c = u.cita;
  if (u.st !== "taken" || !c) return null;
  const n = c.negocio;
  if (c.nadie) return ["info", ...ROJO, E2("DIJERON QUE NO HABÍA NADIE", "THEY SAID NOBODY WAS THERE"), E2(`${n} dice que no había nadie`, `${n} says nobody was there`), c.reciente ? E2("Si no fue así, busca a otro: sale a los demás negocios y no te cuesta nada.", "If that is not right, find someone else: it goes to the other businesses at no cost.") : E2("Si todavía necesitas ayuda, pide otra urgencia.", "If you still need help, ask for another emergency.")];
  if (c.st === "done") return ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("TERMINADA", "DONE"), n, E2("La visita ya terminó. Mira cómo quedó en tu visita.", "The visit is over. See how it ended in your visit.")];
  if (c.st === "cancelled") return ["close", ...GRIS, E2("CANCELADA", "CANCELLED"), quienCancelo(u, es), E2("Ya no va nadie. Si todavía necesitas ayuda, pide otra.", "Nobody is coming. If you still need help, ask for another.")];
  if (c.st !== "confirmed") return ["info", ...GRIS, E2("CERRADA", "CLOSED"), n, E2("Esa visita quedó cerrada. Mira cómo terminó en tu visita.", "That visit was closed. See how it ended in your visit.")];
  if (c.pregunta) return ["clock", ...ROJO, E2("¿YA LLEGÓ?", "ARE THEY THERE?"), E2(`¿Ya llegó ${n}?`, `Has ${n} arrived?`), E2(`Prometió llegar cerca de las ${c.hora}. Buscar a otro cancela con ${n} y no te cuesta nada.`, `They promised to arrive around ${c.hora}. Finding someone else cancels with ${n} at no cost.`)];
  if (c.dice) return ["info", ...AZUL, E2("MARCÓ QUE LLEGÓ", "MARKED AS ARRIVED"), E2(`${n} dice que ya llegó. ¿No hay nadie?`, `${n} says they arrived. Is nobody there?`), E2(`Si no hay nadie, busca a otro: cancela con ${n} y no te cuesta nada.`, `If nobody is there, find someone else: it cancels with ${n} at no cost.`)];
  if (c.paso !== "" && c.paso !== "road") return ["wrench", ...AZUL, E2("YA LLEGÓ", "ARRIVED"), n, E2("Ya llegó. Lo que sigue está en tu visita.", "They are there. What comes next is in your visit.")];
  return null; // en camino: la pantalla de siempre, con la hora (lineaEnCamino)
}
export const lineaEnCamino = (u: UrgenciaVista, es: boolean): string => dosIdiomas(es, `Llega cerca de las ${u.cita?.hora}. Si no llega, desde las ${u.cita?.desde} puedes buscar a otro.`, `Arrives around ${u.cita?.hora}. If they do not, from ${u.cita?.desde} you can find someone else.`);

/* La cita C-…: la que sigue en pie (en camino, ¿llegó?, dice que llegó) o la que se cayó. */
export function cabezaCita(u: UrgenciaVista | null, numero: string, es: boolean): Cabeza | null {
  if (!u) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), c = u.cita;
  if (c && c.numero === numero) {
    if (c.st !== "confirmed" && !c.nadie) return null;
    if (c.pregunta || c.dice || c.nadie) return cabezaSolicitud(u, es, true);
    return c.paso === "road" || c.paso === "" ? ["truck", ...AZUL, E2("VA EN CAMINO", "ON THE WAY"), E2(`${c.negocio} va en camino`, `${c.negocio} is on the way`), lineaEnCamino(u, es)] : null;
  }
  if (u.cayo?.cita !== numero) return null;
  if (u.st === "taken" && c) return ["check", ...AZUL, E2("LA TOMÓ OTRO", "SOMEONE ELSE TOOK IT"), c.negocio, E2("Otro negocio tomó tu urgencia. Mira la hora en tu urgencia.", "Another business took your emergency. See the time in your emergency.")];
  return cayo(u, es, true);
}

/* «Buscar a otro», «Ya no la necesito» y llamar: solo con la hora ya pasada sin «Llegué», o con «Llegué» y sin estimado. Tras un «No había nadie», buscar a otro o pedir otra. */
export function UrgenciaBotones({ u, es, aLaSolicitud, limpio }: { u: UrgenciaVista; es: boolean; aLaSolicitud?: boolean; limpio?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), c = u.cita;
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  if (!c || !(c.nadie || (c.st === "confirmed" && (c.pregunta || c.dice)))) return null;
  const tocar = async (que: "nollego" | "cancelar") => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await citaAccion(c.numero, que, c.dice ? 1 : undefined).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!r.ok) { setError(es ? r.msg.es : r.msg.en); refrescar(router); return; }
    if (aLaSolicitud) router.push(`/pre/${u.numero}`); else refrescar(router);
  };
  if (limpio) return (
    <div data-pieza="urgencia-botones" className="ci-deci">
      {error && <p role="alert" className="lf-err">{error}</p>}
      {c.nadie && !c.reciente ? <button type="button" className="lc-gde ci-gde" onClick={() => router.push("/emergencia")}>{E2("Pedir otra urgencia", "Ask for another emergency")}</button>
        : <button type="button" className="lc-gde ci-gde" disabled={ocupado} onClick={() => void tocar("nollego")}>{E2("Buscar a otro", "Find someone else")}</button>}
      {c.telefono && <button type="button" className="lc-b2 ci-sec" onClick={() => { window.location.assign(`tel:${c.telefono}`); }}>{E2(`Llamar a ${c.negocio}`, `Call ${c.negocio}`)}</button>}
      {!c.nadie && <button type="button" className="lc-b2 ci-sec" disabled={ocupado} onClick={() => void tocar("cancelar")}>{E2("Ya no la necesito", "No longer needed")}</button>}
    </div>
  );
  return (
    <div data-pieza="urgencia-botones" className="flex flex-col gap-2">
      {error && <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
      {c.nadie && !c.reciente ? <div className="grid"><Button block icon="warning" onClick={() => router.push("/emergencia")}>{E2("Pedir otra urgencia", "Ask for another emergency")}</Button></div>
        : <div className="grid"><Button block icon="search" disabled={ocupado} onClick={() => void tocar("nollego")}>{E2("Buscar a otro", "Find someone else")}</Button></div>}
      {c.telefono && <div className="grid"><Button block variant="secondary" icon="phone" onClick={() => { window.location.assign(`tel:${c.telefono}`); }}>{E2(`Llamar a ${c.negocio}`, `Call ${c.negocio}`)}</Button></div>}
      {!c.nadie && <div className="grid"><Button block variant="secondary" icon="close" disabled={ocupado} onClick={() => void tocar("cancelar")}>{E2("Ya no la necesito", "No longer needed")}</Button></div>}
    </div>
  );
}
/* Quien la dejó dijo que la dirección está mal: se le enseña a la persona, y puede decir que no fue así, aunque después la haya dejado otro. */
export function UrgenciaDireccion({ u, es, limpio }: { u: UrgenciaVista; es: boolean; limpio?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), x = u.direccion;
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  // La respuesta ya anotada se deja de enseñar cuando otro la toma; sin contestar, se sigue enseñando para que la persona pueda decir que no fue así.
  if (!x || (x.negada && u.st === "taken") || u.st === "cancelled") return null;
  const L = x.negocios, solo = L.length === 1, n = solo ? L[0]! : `${L.slice(0, -1).join(", ")} ${E2("y", "and")} ${L[L.length - 1]}`;
  const bien = async () => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await urgenciaDireccionBien(u.numero).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false); if (!r.ok) setError(es ? r.msg.es : r.msg.en); refrescar(router);
  };
  const dice = x.negada ? E2(`${n} ${solo ? "dijo" : "dijeron"} que la dirección está mal y tú contestaste que está bien. Quedó anotado.`, `${n} said the address is wrong and you answered that it is right. It is noted.`)
        : E2(`${n} ${solo ? "dijo" : "dijeron"} que la dirección está mal. Si está mal, cancela esta urgencia y pídela otra vez con la correcta.`, `${n} said the address is wrong. If it is, cancel this emergency and ask again with the right one.`);
  if (limpio) return (
    <div data-pieza="urgencia-direccion" className="lf-aviso" data-tono="av"><b>{E2("La dirección", "The address")}</b><p>{dice}</p>{error && <p role="alert" className="lf-err">{error}</p>}
      {!x.negada && <div className="lf-acts"><button type="button" className="lc-b2" disabled={ocupado} onClick={() => void bien()}>{E2("La dirección está bien", "The address is right")}</button></div>}</div>
  );
  return (
    <div data-pieza="urgencia-direccion" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("LA DIRECCIÓN", "THE ADDRESS")}</div>
      <p className="m-0 mt-2 text-pretty text-[13px] font-semibold leading-[1.5]">{dice}</p>
      {error && <div role="alert" className="mt-2 text-[12.5px] font-semibold text-danger">{error}</div>}
      {!x.negada && <div className="mt-3 grid"><Button block variant="secondary" size="md" icon="check" disabled={ocupado} onClick={() => void bien()}>{E2("La dirección está bien", "The address is right")}</Button></div>}
    </div>
  );
}
/* En la cita: el 911, los botones y el camino de vuelta a la urgencia. Se mira sola cada 30 s mientras hay quien vaya o se está buscando. */
export function UrgenciaEnCita({ u, numero, es, limpio }: { u: UrgenciaVista; numero: string; es: boolean; limpio?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), viva = u.st === "sent" || (u.st === "taken" && u.cita?.st === "confirmed");
  useEffect(() => { if (!viva) return; const t = setInterval(() => refrescar(router), 30000); return () => clearInterval(t); }, [viva, router]);
  const caida = u.cayo?.cita === numero;
  const n911 = u.rubro === "auto" ? E2("Si hay heridos o el carro estorba en la vía, llama primero al 911.", "If anyone is hurt or the car is blocking traffic, call 911 first.") : E2("Si huele a gas, hay chispas o humo, sal de la casa y llama al 911.", "If you smell gas, see sparks or smoke, leave the house and call 911.");
  if (limpio) return (
    <>
      <div role="note" data-screen-label="Emergencia · 911" className="lf-aviso" data-tono="ro"><b>{n911}</b></div>
      {u.cita?.numero === numero && <UrgenciaBotones u={u} es={es} aLaSolicitud limpio />}
      {caida && <button type="button" className="lc-gde ci-gde" onClick={() => router.push(`/pre/${u.numero}`)}>{u.st === "nobody" ? E2("Ver a quién llamar", "See who to call") : E2("Ver tu urgencia", "See your emergency")}</button>}
    </>
  );
  return (
    <>
      <div role="note" data-screen-label="Emergencia · 911" className="flex items-start gap-2.5 rounded-[14px] bg-danger/[.09] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span>
        <span className="text-pretty text-[13px] font-extrabold leading-[1.4] text-danger">{n911}</span></div>
      {u.cita?.numero === numero && <UrgenciaBotones u={u} es={es} aLaSolicitud />}
      {caida && <div className="grid"><Button block icon="warning" onClick={() => router.push(`/pre/${u.numero}`)}>{u.st === "nobody" ? E2("Ver a quién llamar", "See who to call") : E2("Ver tu urgencia", "See your emergency")}</Button></div>}
    </>
  );
}
