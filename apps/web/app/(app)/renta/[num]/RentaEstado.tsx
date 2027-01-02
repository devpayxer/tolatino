"use client";
/* APP-NEG-RENTAR-ESTADO (diseño neg-hogar-plan.js › rentStatus, sobre la vista del estado del pre-estimado): apartada ·
   la tienes · devuelta · cancelada · vencida; los pasos, tu renta (herramienta, días, renta, depósito, devolver, dónde) y
   Cómo llegar · Ya no la necesito · Un día más · Llamar. Si el negocio enseña un daño, la foto y el monto con «Está bien» o
   «No estoy de acuerdo» (compuesto como «algo más» del estimado, 4d).
   Seguridad · S-86 · «Ya la devolví» (foto; en vehículos, las millas) para la cuenta ese día. Los días tarde llegan como una cuenta con 24 h para contestar; nada se cobra al marcar.
   29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · Si el banco pide confirmar «Un día más», la hoja del banco se abre aquí mismo
   (useVerificacion). Al confirmarla, el servidor ya aplicó el día (la verificación sigue la renta por su cierre, una vez): la pantalla solo vuelve a leer la
   renta y nunca vuelve a pedir otro día (como «Volver a Pro» en el panel). Si la cierra, la renta lo dice con «Confirmar con mi banco», que lleva a la hoja
   de ESA verificación (/pago/verificar), como los días tarde que esperan al banco (ya devuelta): ningún botón viejo pide otro día. */
import { volverA } from "@/lib/volver-atras";
import { verAlerta, verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { RentaVista } from "@/lib/rentas";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../pago/MetodoPago";
import { useVerificacion } from "../../pago/Verificacion";
import { Foto } from "@/app/(app)/n/[id]/encargo";
import { rentaAccion, rentaDevuelta } from "./acciones";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useLlave } from "../../llave/useLlave"; // Seguridad · S-65
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
import { tecleo, usd as dinero } from "@/lib/dinero-comun";
import { fechaConSigla, type Zonas } from "@/lib/zona";
const DL = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const MO = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const hL = (h: string) => { const [a, b] = h.split(":").map(Number); const H = (a ?? 0) % 24; return `${H % 12 || 12}${b ? `:${String(b).padStart(2, "0")}` : ""} ${H < 12 ? "AM" : "PM"}`; };
const horaZ = (t: string | null, z: Zonas) => (t ? fechaConSigla(t, false, z.tz, { hour: "numeric", minute: "2-digit" }, z.yo) : "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const LISTO = { ok: true as const };
export function RentaEstado({ z, r, es, pago, franja = null }: { z: Zonas; franja?: ReactNode; r: RentaVista; es: boolean; pago: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null }) {
  const hora = (t: string | null) => horaZ(t, z);
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [flash, setFlash] = useState<string | null>(null), [hoja, setHoja] = useState(false), [confirmar, setConfirmar] = useState(false);
  const [volvi, setVolvi] = useState(false), [foto, setFoto] = useState(""), [subiendo, setSubiendo] = useState(false), [millas, setMillas] = useState("");
  useEffect(() => { if (r.bajo && r.st === "held") verAlerta("bajo"); }, [r.bajo, r.st]);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []);
  // 9t8 · La clave del toque de «Un día más»: la misma mientras no llegue una respuesta del servidor (si la red se corta, repetir no cobra otro día); otra después.
  const llave = useLlave("renta_dia", r.numero, es, r.st === "out"), clave = llave.clave; // Seguridad · S-65
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  const fL = (f: string) => { const d = new Date(`${f}T12:00:00Z`); return es ? `${DL(es)[d.getUTCDay()]} ${d.getUTCDate()} de ${MO(es)[d.getUTCMonth()]}` : `${DL(es)[d.getUTCDay()]}, ${MO(es)[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const hacer = async (que: "cancelar" | "dia" | "tarjeta" | "dano_ok" | "dano_no" | "tarde_ok" | "tarde_no" | "adelanto_si" | "adelanto_no", ok: string, pm?: string) => {
    if (ocupado) return; setOcupado(true); setError(null);
    if (que === "dia") { const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; } }
    let red = false;
    const x = await rentaAccion(r.numero, que, pm, que === "dia" ? clave.current : que === "adelanto_si" || que === "adelanto_no" ? r.adelanto?.id : undefined, que === "tarde_ok" ? r.lateAsk : undefined, que === "dia" ? r.due : undefined).catch(() => { red = true; return { ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }; });
    // 29 nov (LAUNCH 9q) · El banco pide confirmar «Un día más»: la hoja aquí mismo. Al confirmarla, el servidor ya aplicó el día: solo se vuelve a leer la renta.
    const pide = !x.ok && que === "dia" && V.pide(x, () => { setFlash(E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it")); void llave.contesto(LISTO); setTimeout(() => setFlash(null), 3200); refrescar(router); });
    if (que === "dia" && !red) { const no = !x.ok && !("verificar" in x && x.verificar); await llave.contesto(x); if (no) void llave.otra(); }
    setOcupado(false); setConfirmar(false);
    if (x.ok) { setFlash("ya" in x && x.ya ? E2("Ese día más ya estaba puesto: no se cobró otra vez", "That extra day was already added: you were not charged again") : ok); setTimeout(() => setFlash(null), 3200); refrescar(router); } else if (pide) refrescar(router); else setError(es ? x.msg.es : x.msg.en);
  };
  const devolver = async () => {
    if (ocupado || !foto) return; setOcupado(true); setError(null);
    const x = await rentaDevuelta(r.numero, foto, millas).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false); setVolvi(false);
    if (x.ok) { setFoto(""); setMillas(""); setFlash(E2("Listo: el negocio ya lo sabe", "Done: the business knows")); setTimeout(() => setFlash(null), 3200); refrescar(router); } else setError(es ? x.msg.es : x.msg.en);
  };
  const diasL = (n: number) => E2(`${n} ${n === 1 ? "día" : "días"}`, `${n} ${n === 1 ? "day" : "days"}`);
  const pickRel = r.pick === r.hoy ? E2("hoy", "today") : r.pick > r.hoy && new Date(`${r.pick}T12:00:00Z`).getTime() - new Date(`${r.hoy}T12:00:00Z`).getTime() === 86400000 ? E2("mañana", "tomorrow") : `${E2("el ", "on ")}${fL(r.pick)}`;
  const card = (r.sinTarjeta ? null : r.tarjeta) ?? E2("tu tarjeta", "your card");
  const difP = r.dif > 0 && r.difD == null, espera = r.lateSt === "asked" || r.dmgSt === "asked"; // S-86 · espera: te toca contestar
  const backS = (() => {
    // S-86 · Con algo abierto no se cobra ni se suelta nada: se dice qué espera a quién. «Se cobró» o «se descontó», solo cuando pasó.
    const reten = r.dep && r.depSt === "retenido" ? E2(" El depósito sigue retenido hasta que se cierre.", " The deposit stays held until it is closed.") : "";
    if (r.perdido && !r.abierta) return E2("La retención del depósito ya no está en tu tarjeta: no se descontó nada. Lo revisa To'Latino.", "The deposit hold is no longer on your card: nothing was deducted. To'Latino is reviewing it.");
    if (r.abierta) {
      const p: string[] = [];
      if (r.lateSt === "asked") p.push(E2(`${r.bname} pide ${dinero(r.lateAsk)} por ${diasL(r.lateD)} tarde.`, `${r.bname} asks for ${dinero(r.lateAsk)} for ${diasL(r.lateD)} late.`));
      if (r.lateSt === "disputed") p.push(r.lateCalla ? E2("La cuenta de los días tarde la está revisando To'Latino.", "To'Latino is reviewing the late-days bill.") : E2("No estás de acuerdo con los días tarde: To'Latino lo revisa con los dos.", "You disagree with the late days: To'Latino reviews it with both of you."));
      if (difP) p.push(E2(`${r.bname} dice que la recibió el ${fL(r.recibida ?? r.hoy)} y tú dijiste el ${fL(r.dicho ?? r.hoy)}: la diferencia (${dinero(r.dif)}) la decide To'Latino.`, `${r.bname} says they received it on ${fL(r.recibida ?? r.hoy)} and you said ${fL(r.dicho ?? r.hoy)}: To'Latino decides the difference (${dinero(r.dif)}).`));
      if (r.dmgSt === "asked") p.push(E2(`${r.bname} pide descontar ${dinero(r.dmgC ?? 0)} del depósito por un daño. Mira la foto y decide.`, `${r.bname} asks to take ${dinero(r.dmgC ?? 0)} from the deposit for damage. See the photo and decide.`));
      if (r.dmgSt === "disputed") p.push(r.dmgCalla ? E2("No contestaste a tiempo el daño; lo está revisando To'Latino.", "You did not answer about the damage in time; To'Latino is reviewing it.") : E2("No estás de acuerdo con el daño: To'Latino lo revisa con los dos.", "You disagree with the damage: To'Latino reviews it with both of you."));
      return p.join(" ") + reten;
    }
    if (r.perdida) return `${E2("To'Latino cerró esta renta: la herramienta no volvió.", "To'Latino closed this rental: the item did not come back.")}${r.lateSt === "charged" ? r.dep ? E2(` ${dinero(r.lateC)} salieron del depósito${r.dep > r.depCobrado ? ` y se liberaron ${dinero(r.dep - r.depCobrado)}` : ""}.`, ` ${dinero(r.lateC)} came out of the deposit${r.dep > r.depCobrado ? ` and ${dinero(r.dep - r.depCobrado)} was released` : ""}.`) : E2(` Se cobraron ${dinero(r.lateC)} a ${card}.`, ` ${dinero(r.lateC)} was charged to ${card}.`)
      : r.lateSt === "accepted" ? E2(` Se van a cobrar ${dinero(r.fijo ?? r.lateC)}. Te avisamos cuando pase.`, ` ${dinero(r.fijo ?? r.lateC)} will be charged. We will let you know when it happens.`) : r.lateSt === "failed" ? E2(` No se pudieron cobrar ${dinero(r.lateAsk)} en la app: se arregla en el local.`, ` ${dinero(r.lateAsk)} could not be charged in the app: it is settled in person.`) : E2(" No se te cobró nada más.", " Nothing more was charged.")}`;
    if (r.lateSt === "accepted" || r.dmgSt === "accepted") return E2(`Se van a cobrar ${dinero(r.fijo ?? (r.lateC + (r.dmgSt === "accepted" ? r.dmgDec ?? r.dmgC ?? 0 : 0)))}. Te avisamos cuando pase.`, `${dinero(r.fijo ?? (r.lateC + (r.dmgSt === "accepted" ? r.dmgDec ?? r.dmgC ?? 0 : 0)))} will be charged. We will let you know when it happens.`) + reten;
    // 29 nov (LAUNCH 9q) · Sin nada cobrado por los días tarde (esperan al banco, no pasaron o se arreglan en el local), no se dice «se cobraron $0».
    const tarde = r.lateD ? (r.lateSt === "waived" ? E2(` Llegó ${diasL(r.lateD)} tarde: no se te cobra.`, ` ${diasL(r.lateD)} late: you are not charged.`) : r.lateSt === "failed" ? E2(` Llegó ${diasL(r.lateD)} tarde: no se cobró en la app; se arregla en el local.`, ` ${diasL(r.lateD)} late: not charged in the app; it is settled in person.`) : r.lateC > 0 ? r.dep ? E2(` Llegó ${diasL(r.lateD)} tarde: ${dinero(r.lateC)} salieron del depósito.`, ` ${diasL(r.lateD)} late: ${dinero(r.lateC)} came out of the deposit.`) : E2(` Llegó ${diasL(r.lateD)} tarde: se cobraron ${dinero(r.lateC)} a ${card}.`, ` ${diasL(r.lateD)} late: ${dinero(r.lateC)} was charged to ${card}.`)
      : E2(` Llegó ${r.lateD} ${r.lateD === 1 ? "día" : "días"} tarde.`, ` ${r.lateD} ${r.lateD === 1 ? "day" : "days"} late.`)) : "";
    const dn = r.dmgSt === "charged" ? E2(` Se descontaron ${dinero(r.dmgDec ?? r.dmgC ?? 0)} por el daño.`, ` ${dinero(r.dmgDec ?? r.dmgC ?? 0)} deducted for the damage.`) : r.dmgSt === "waived" ? E2(" To'Latino decidió no descontar el daño.", " To'Latino decided not to deduct the damage.") : "";
    if (!r.dep) return `${E2("Gracias por devolverla.", "Thanks for returning it.")}${tarde}`;
    const lib = r.depSt === "liberado" ? r.dep : Math.max(0, r.dep - r.depCobrado);
    if (r.depSt === "devuelto") return `${E2(`El depósito de ${dinero(r.dep)} vuelve a ${card}.`, `The ${dinero(r.dep)} deposit goes back to ${card}.`)}${dn}`;
    if (r.depSt === "revisa") return `${E2("Gracias por devolverla.", "Thanks for returning it.")} ${E2("El depósito salió cobrado y todavía no vuelve: lo revisa To'Latino.", "The deposit was charged and has not come back yet: To'Latino is reviewing it.")}${dn}`;
    return `${lib > 0 ? E2(`Se liberó ${lib === r.dep ? "el depósito de " : ""}${dinero(lib)} a ${card}.`, `${dinero(lib)}${lib === r.dep ? " deposit" : ""} released to ${card}.`) : E2("El depósito se usó completo.", "The whole deposit was used.")}${tarde}${dn}`;
  })();
  // REN-6 · Lo que se discute sigue a la vista (el monto, la foto, la nota); ya contestó: sin botones, y dice dónde explicar por qué.
  const NO_DE_ACUERDO = E2(" Dijiste que no estás de acuerdo: lo decide To'Latino. ¿Quieres explicar por qué? Toca «Ayuda».", " You said you disagree: To'Latino decides. Want to explain why? Tap “Help”.");
  const nada = r.vuelta ? nm(r.vuelta.t) : r.cobro ? nm(r.cobro) : E2("No se cobró nada.", "Nothing was charged."); // S-70 · «nada» solo si es verdad: pudo cobrarse por una entrega que se deshizo
  const H: Record<RentaVista["st"], [string, string, string, string, string, string]> = {
    // 27 nov (LAUNCH 9q) · Al recogerla, el banco pide que confirmes el depósito: «Confirmar con mi banco» abre la hoja (/pago/verificar).
    // 28 nov (LAUNCH 9q) · O el COBRO de la renta (el depósito ya retenido): lo mismo, con lo que se cobra.
    held: r.banco?.que === "renta" ? ["card", "bg-action/10", "var(--tl-action)", E2("CONFIRMA CON TU BANCO", "CONFIRM WITH YOUR BANK"), E2("Tu banco pide confirmar el cobro de la renta", "Your bank asks you to confirm the rent charge"),
      r.dep ? E2(`Para entregártela, ${r.bname} cobra ${dinero(r.rent)} de renta; el depósito de ${dinero(r.dep)} ya quedó retenido. Confírmalo con tu banco en los próximos ${r.banco.min} min; si no, no se cobra nada, se suelta el depósito y sigue apartada.`, `To hand it to you, ${r.bname} charges ${dinero(r.rent)} rent; the ${dinero(r.dep)} deposit is already held. Confirm it with your bank within the next ${r.banco.min} min; otherwise nothing is charged, the deposit is released and it stays on hold.`)
        : E2(`Para entregártela, ${r.bname} cobra ${dinero(r.rent)} de renta. Confírmalo con tu banco en los próximos ${r.banco.min} min; si no, no se cobra nada y sigue apartada.`, `To hand it to you, ${r.bname} charges ${dinero(r.rent)} rent. Confirm it with your bank within the next ${r.banco.min} min; otherwise nothing is charged and it stays on hold.`)]
      : r.banco ? ["card", "bg-action/10", "var(--tl-action)", E2("CONFIRMA CON TU BANCO", "CONFIRM WITH YOUR BANK"), E2("Tu banco pide confirmar el depósito", "Your bank asks you to confirm the deposit"),
      E2(`Para entregártela, ${r.bname} retiene un depósito de ${dinero(r.dep)}. Confírmalo con tu banco en los próximos ${r.banco.min} min; si no, no se cobra nada y sigue apartada.`, `To hand it to you, ${r.bname} holds a ${dinero(r.dep)} deposit. Confirm it with your bank within the next ${r.banco.min} min; otherwise nothing is charged and it stays on hold.`)]
      : ["bag", "bg-action/10", "var(--tl-action)", E2("APARTADA", "ON HOLD"), r.vuelta && r.vuelta.st !== "hecha" ? E2("Tu dinero todavía no vuelve", "Your money is not back yet") : `${E2("Recógela ", "Pick it up ")}${pickRel}`, r.cardFailed ? E2("Tu banco no dejó cobrar al recoger. Cambia la tarjeta y avísale al negocio.", "Your bank declined at pickup. Change the card and let the business know.") : r.adelanto?.st === "accepted" ? E2("Aceptaste que te la entreguen antes: se cobra cuando te la entreguen. Hasta entonces la puedes cancelar gratis.", "You agreed to get it early: you are charged when it is handed to you. Until then you can cancel for free.")
      : r.vuelta && r.vuelta.st !== "hecha" ? `${E2("Se deshizo la entrega que se marcó antes de su día.", "The handover marked before its day was undone.")} ${nm(r.vuelta.t)} ${E2("No se te cobra otra vez hasta que vuelva.", "You are not charged again until it is back.")}`
      : r.vuelta ? `${E2("Se deshizo la entrega que se marcó antes de su día.", "The handover marked before its day was undone.")} ${nm(r.vuelta.t)} ${E2("Se cobra cuando la recojas.", "You are charged when you pick it up.")}`
      : E2("Te la guardan 48 horas. Hoy no se cobró nada.", "Held 48 hours. Nothing charged today.")],
    // 29 nov (LAUNCH 9q) · «Un día más» esperando que lo confirmes con tu banco (cerraste la hoja): «Confirmar con mi banco» la vuelve a abrir.
    out: r.banco?.que === "dia" ? ["card", "bg-action/10", "var(--tl-action)", E2("CONFIRMA CON TU BANCO", "CONFIRM WITH YOUR BANK"), E2("Tu banco pide confirmar el día de más", "Your bank asks you to confirm the extra day"),
      E2(`Para quedártela un día más se cobran ${dinero(r.p)}. Confírmalo con tu banco en los próximos ${r.banco.min} min; si no, no se cobra nada y la devuelves el ${fL(r.due)}.`, `To keep it one more day, ${dinero(r.p)} is charged. Confirm it with your bank within the next ${r.banco.min} min; otherwise nothing is charged and you return it on ${fL(r.due)}.`)]
      // S-86 · Ya dijiste que la devolviste (o la revisa el equipo): la cuenta paró ese día.
      : r.dicho || r.revisa ? ["clock", "bg-action/10", "var(--tl-action)", r.revisa ? E2("LO REVISA TO'LATINO", "TO'LATINO IS REVIEWING IT") : E2("FALTA QUE EL NEGOCIO CONFIRME", "WAITING FOR THE BUSINESS"), r.dicho ? E2(`Dijiste que la devolviste el ${fL(r.dicho)}`, `You said you returned it on ${fL(r.dicho)}`) : E2("El negocio dice que no se la has devuelto", "The business says you have not returned it"),
        `${r.revisa ? E2("To'Latino habla con los dos y decide. No se cobra nada mientras tanto.", "To'Latino talks to both of you and decides. Nothing is charged meanwhile.") + (r.dicho ? "" : E2(" Si ya la devolviste, dilo aquí con tu foto: el equipo ve las dos versiones.", " If you already returned it, say so here with your photo: the team sees both versions.")) : E2(`${r.bname} confirma qué día la recibió. Si no contesta en 48 horas, lo revisa To'Latino.`, `${r.bname} confirms which day they received it. If they do not answer in 48 hours, To'Latino reviews it.`)}${r.dicho ? E2(" Desde ese día no suman días tarde.", " No late days add up after that day.") : ""}${r.dep && r.depSt === "retenido" ? E2(" El depósito sigue retenido hasta que se cierre.", " The deposit stays held until it is closed.") : ""}`]
      : ["wrench", "bg-pro/20", "var(--tl-pro-ink)", r.tardeHoy ? E2("SE PASÓ EL DÍA", "PAST DUE") : E2("LA TIENES", "YOU HAVE IT"), `${E2("Devuélvela el ", "Return it on ")}${fL(r.due)}`,
      r.tardeHoy ? E2(`Se tenía que devolver el ${fL(r.due)}. Cada día tarde cuesta ${dinero(r.p)}, hasta ${dinero(r.tope)}. Si ya la devolviste, dilo aquí para que no sumen más días.${r.tardeHoy > 1 ? " Ya no se agrega «Un día más»: uno no la pone al corriente." : ""}`, `It was due on ${fL(r.due)}. Each late day costs ${dinero(r.p)}, up to ${dinero(r.tope)}. If you already returned it, say so here so no more days add up.${r.tardeHoy > 1 ? " “One more day” is no longer offered: one day would not catch it up." : ""}`)
        : r.dep && !r.sinDep ? E2(`Cobrado ${dinero(r.rent)} de renta. Depósito de ${dinero(r.dep)} retenido en ${card}.`, `${dinero(r.rent)} rent charged. ${dinero(r.dep)} deposit held on ${card}.`) : E2(`Cobrado ${dinero(r.rent)} de renta.`, `${dinero(r.rent)} rent charged.`)],
    // 29 nov (LAUNCH 9q) · Ya devuelta, con el cobro de los días tarde esperando que lo confirmes con tu banco (el aviso con el enlace).
    back: r.banco?.que === "tarde" ? ["card", "bg-action/10", "var(--tl-action)", E2("CONFIRMA CON TU BANCO", "CONFIRM WITH YOUR BANK"), r.perdida ? E2("Tu banco pide confirmar el cobro", "Your bank asks you to confirm the charge") : E2("Tu banco pide confirmar el cobro de los días tarde", "Your bank asks you to confirm the late-days charge"),
      r.perdida ? E2(`To'Latino cerró la renta porque la herramienta no volvió: se cobran ${dinero(r.fijo ?? r.lateC)}. Confírmalo con tu banco en las próximas ${Math.max(1, Math.round(r.banco.min / 60))} h; si no, no se cobra nada y se arregla en el local.`, `To'Latino closed the rental because the item did not come back: ${dinero(r.fijo ?? r.lateC)} is charged. Confirm it with your bank within the next ${Math.max(1, Math.round(r.banco.min / 60))} h; otherwise nothing is charged and it is settled in person.`) : E2(`La devolviste ${r.lateD} ${r.lateD === 1 ? "día" : "días"} tarde: ${r.bname} cobra ${dinero(r.fijo ?? r.lateD * r.p)}. Confírmalo con tu banco en las próximas ${Math.max(1, Math.round(r.banco.min / 60))} h; si no, no se cobra nada y se arregla en el local.`,
        `You returned it ${r.lateD} ${r.lateD === 1 ? "day" : "days"} late: ${r.bname} charges ${dinero(r.fijo ?? r.lateD * r.p)}. Confirm it with your bank within the next ${Math.max(1, Math.round(r.banco.min / 60))} h; otherwise nothing is charged and it is settled in person.`)]
      : r.abierta || r.perdido ? ["warning", "bg-pro/20", "var(--tl-pro-ink)", espera ? (r.lateSt === "asked" ? E2("FALTA TU RESPUESTA", "YOUR ANSWER IS NEEDED") : E2("TE ENSEÑAN UN DAÑO", "DAMAGE SHOWN")) : E2("EN REVISIÓN", "UNDER REVIEW"), r.perdida ? E2("No volvió", "Not returned") : E2("Devuelta", "Returned"), backS]
      : r.perdida ? ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("CERRADA", "CLOSED"), E2("No volvió", "Not returned"), backS]
      : ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("DEVUELTA", "RETURNED"), E2("Gracias", "Thanks"), backS],
    cancelled: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADA", "CANCELLED"), r.cxBy === "business" ? E2(`${r.bname} canceló el apartado`, `${r.bname} cancelled the hold`) : E2("Ya no la necesitas", "No longer needed"), nada],
    expired: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("VENCIDA", "EXPIRED"), E2("Pasaron las 48 horas", "The 48 hours passed"), `${E2("Volvió a la tienda.", "It went back on the shelf.")} ${nada}`],
  };
  const h = H[r.st];
  const steps = [{ label: E2("Apartada", "On hold"), time: hora(r.at), state: "done" }, { label: E2("Recogida", "Picked up"), time: hora(r.outAt), state: ["out", "back"].includes(r.st) ? "done" : r.st === "held" ? "current" : "next" },
    { label: r.perdida ? E2("Cerrada", "Closed") : E2("Devuelta", "Returned"), time: hora(r.backAt), state: r.st === "back" ? "done" : r.st === "out" ? "current" : "next" }];
  const llegar = () => abrirComoLlegar({ dir: r.dir || r.bname });
  const acts: [string, string, () => void][] = r.st === "held" ? [["pin", E2("Cómo llegar", "Directions"), llegar], ["close", E2("Ya no la necesito", "No longer needed"), () => setConfirmar(true)]]
    : r.st === "out" ? [...(r.dicho || r.revisa || r.tardeHoy > 1 ? [] : [["calendar", `${E2("Un día más · ", "One more day · ")}${dinero(r.p)}`, () => void hacer("dia", E2(`Listo: la devuelves el ${fL(new Date(new Date(`${r.due}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10))}`, "Done: one more day"))] as [string, string, () => void]]), ...(r.tel ? [["phone", E2("Llamar", "Call"), () => { location.href = `tel:${r.tel}`; }] as [string, string, () => void]] : []), ["info", E2("Ayuda", "Help"), () => router.push(`/renta/${r.numero}/ayuda`)]]
      : r.st === "back" || r.st === "cancelled" || r.st === "expired" ? [["wrench", E2("Rentar otra vez", "Rent again"), () => router.push(`/n/${r.biz}/rentar?a=${r.itemId}`)], ...(r.st === "back" ? [["info", E2("Ayuda", "Help"), () => router.push(`/renta/${r.numero}/ayuda`)] as [string, string, () => void]] : [])] : [];
  const depV = `${dinero(r.dep)}${r.depSt === "retenido" ? E2(" · retenido", " · held") : r.depSt === "soltando" ? E2(" · se está soltando", " · being released") : r.depSt === "liberado" ? E2(" · liberado", " · released") : r.depSt === "descontado" || r.depSt === "parcial" ? `${E2(" · se descontaron ", " · ")}${dinero(r.depCobrado)}${es ? "" : " deducted"}` : r.depSt === "no_retenido" ? E2(" · ya no retenido", " · no longer held") : r.depSt === "devuelto" ? E2(" · vuelve a tu tarjeta", " · goes back to your card") : r.depSt === "revisa" ? E2(" · lo revisa To'Latino", " · To'Latino is reviewing it") : E2(" · al recoger", " · at pickup")}`;
  const rows: [string, string][] = [[E2("HERRAMIENTA", "TOOL"), nm(r.n)], [E2("DÍAS", "DAYS"), `${r.dias}${r.week ? E2(" · semana, paga 5", " · week, pays 5") : ""}`], [E2("RENTA", "RENT"), `${dinero(r.rent)}${r.st === "held" ? E2(" · al recoger", " · at pickup") : ""}`],
    ...(r.dep ? [[E2("DEPÓSITO", "DEPOSIT"), depV] as [string, string]] : []), [E2("DEVOLVER", "RETURN BY"), `${cap(fL(r.due))}${r.close && r.close !== "24:00" ? ` · ${hL(r.close)}` : ""}`], [E2("DÓNDE", "WHERE"), r.dir.replace(/, Hazleton,? PA.*$/i, "") || r.bname],
    ...(r.st !== "cancelled" && r.st !== "expired" && r.tarjeta ? [[E2("TARJETA", "CARD"), r.sinTarjeta ? E2("Sin tarjeta: elige una", "No card: choose one") : r.tarjeta] as [string, string]] : [])];
  return (
    <div data-screen-label="APP-NEG-RENTAR-ESTADO" className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver al negocio", "Back to the business")} onClick={() => volverA(router, `/n/${r.biz}?tab=shop`)} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{nm(r.n)}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${E2("RENTA #", "RENTAL #")}${r.numero} · ${r.bname}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {franja}
        {flash && <div role="status" className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{flash}</span></div>}
        {r.bajo && r.st === "held" && <div role="status" data-bajo className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{r.dep > 0 ? E2(`El precio bajó desde que lo viste: la renta quedó en ${dinero(r.rent)} y el depósito en ${dinero(r.dep)}.`, `The price went down since you saw it: the rental is now ${dinero(r.rent)} and the deposit ${dinero(r.dep)}.`) : E2(`El precio bajó desde que lo viste: la renta quedó en ${dinero(r.rent)}.`, `The price went down since you saw it: the rental is now ${dinero(r.rent)}.`)}</span></div>}
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <div data-screen-label="Renta · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${h[1]}`}><Icon name={h[0]} size={26} color={h[2]} strokeWidth={2.2} /></div>
          <div className="mt-[13px] font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <h1 className="m-0 mt-2 font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.04em]">{cap(h[4])}</h1>
          <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{h[5]}</p>
        </div>
        {(r.st === "held" || (r.st === "out" && r.banco?.que === "dia") || (r.st === "back" && r.banco?.que === "tarde")) && r.banco?.pi && <div className="grid"><Button block icon="card" onClick={() => router.push(`/pago/verificar?pi=${encodeURIComponent(r.banco!.pi)}`)}>{E2("Confirmar con mi banco", "Confirm with my bank")}</Button></div>}
        {(((r.cardFailed || r.sinTarjeta) && !r.banco && (r.st === "held" || r.st === "out")) || (r.cambiaTarjeta && !r.banco)) && pago &&<div className="grid"><Button block icon="card" onClick={() => setHoja(true)}>{r.sinTarjeta ? E2("Elegir otra tarjeta", "Choose another card") : E2("Cambiar la tarjeta", "Change the card")}</Button></div>}
        {/* S-70 · Te piden entregarla antes de su día: qué cambia, y sí o no (compuesto como el daño: el dato y dos botones). */}
        {r.st === "held" && r.adelanto?.st === "open" && (
          <div data-screen-label="Renta · entregarla antes" className="rounded-[18px] border-[1.5px] border-action bg-white p-4">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-action">{E2("TE PIDEN ENTREGÁRTELA ANTES", "THEY ASK TO HAND IT TO YOU EARLY")}</div>
            <p className="m-0 mt-2.5 text-pretty text-[13.5px] font-semibold leading-[1.5]">{nm(r.adelanto.detalle)}</p>
            <div className="mt-1.5 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Si no contestas o dices que no, todo sigue para su día.", "If you do not answer or say no, everything stays for its day.")}</div>
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <div className="grid"><Button size="md" disabled={ocupado} onClick={() => void hacer("adelanto_si", E2("Listo: ya te la pueden entregar", "Done: they can hand it to you now"))}>{E2("Sí, antes", "Yes, early")}</Button></div>
              <div className="grid"><Button variant="secondary" size="md" disabled={ocupado} onClick={() => void hacer("adelanto_no", E2("Listo: sigue para su día", "Done: it stays for its day"))}>{E2("No, en su día", "No, on its day")}</Button></div>
            </div>
          </div>
        )}
        {/* REN-1 · También si el negocio dijo antes que no se la han devuelto: mientras no se decida, siempre puede decirlo y poner su foto. */}
        {r.st === "out" && !r.dicho && r.banco?.que !== "dia" && <div className="grid"><Button block icon="check" disabled={ocupado} onClick={() => setVolvi(true)}>{E2("Ya la devolví", "I returned it")}</Button></div>}
        {/* S-86 · La cuenta de los días tarde (compuesta como el daño): de dónde sale el monto, hasta dónde llega, qué pasa si no contestas, y dos botones. */}
        {(r.lateSt === "asked" || r.lateSt === "disputed") && (
          <div data-screen-label="Renta · días tarde" className="rounded-[18px] border-[1.5px] border-pro bg-white p-4">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-pro-ink">{E2("LA CUENTA DE LOS DÍAS TARDE", "THE LATE-DAYS BILL")}</div>
            <div className="mt-3 flex items-baseline justify-between gap-3"><span className="text-pretty text-[13.5px] font-bold leading-[1.4]">{E2(`${diasL(r.lateD)} tarde × ${dinero(r.p)}`, `${diasL(r.lateD)} late × ${dinero(r.p)}`)}</span><span className="flex-none font-display text-[18px] font-extrabold tracking-[-0.03em]">{dinero(r.lateAsk)}</span></div>
            <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2(`Se tenía que devolver el ${fL(r.due)}${r.dicho && r.dicho <= (r.recibida ?? r.dicho) ? ` y dijiste que la devolviste el ${fL(r.dicho)}` : r.recibida ? ` y ${r.bname} la recibió el ${fL(r.recibida)}` : ""}.`, `It was due on ${fL(r.due)}${r.dicho && r.dicho <= (r.recibida ?? r.dicho) ? ` and you said you returned it on ${fL(r.dicho)}` : r.recibida ? ` and ${r.bname} received it on ${fL(r.recibida)}` : ""}.`)}
              {r.lateD * r.p > r.lateAsk ? E2(` El tope es ${dinero(r.tope)} (${r.dep ? "el depósito" : "lo que costó tu renta"}): lo que pasa de ahí no se cobra en la app.`, ` The cap is ${dinero(r.tope)} (${r.dep ? "the deposit" : "what your rental cost"}): anything above it is not charged in the app.`) : ""}
              {r.dep && r.sinDep ? E2(" La retención del depósito ya no está en tu tarjeta.", " The deposit hold is no longer on your card.") : r.dep ? E2(` Sale del depósito de ${dinero(r.dep)}.`, ` It comes out of the ${dinero(r.dep)} deposit.`) : E2(` Se cobra a ${card}.`, ` It is charged to ${card}.`)}
              {r.lateSt === "disputed" ? r.lateCalla ? E2(" Lo está revisando To'Latino; todavía puedes contestar.", " To'Latino is reviewing it; you can still answer.") : NO_DE_ACUERDO : r.lateHasta ? E2(` Tienes hasta ${r.lateHasta.es} para contestar; si no contestas, ${r.revisa ? "lo decide To'Latino y mientras tanto no se cobra nada" : "queda aceptada y se cobra"}.`, ` You have until ${r.lateHasta.en} to answer; if you do not answer, ${r.revisa ? "To'Latino decides and nothing is charged meanwhile" : "it counts as accepted and is charged"}.`) : ""}</div>
            {(r.lateSt === "asked" || r.lateCalla) && <div className="mt-3.5 grid grid-cols-2 gap-2">
              <div className="grid"><Button size="md" disabled={ocupado} onClick={() => void hacer("tarde_ok", E2("Listo: aceptaste la cuenta", "Done: you accepted the bill"))}>{E2("Está bien", "That is fine")}</Button></div>
              <div className="grid"><Button variant="secondary" size="md" disabled={ocupado} onClick={() => void hacer("tarde_no", E2("Listo: To'Latino lo revisa", "Done: To'Latino reviews it"))}>{E2("No estoy de acuerdo", "I disagree")}</Button></div>
            </div>}
          </div>
        )}
        {(r.dmgSt === "asked" || r.dmgSt === "disputed") && (
          <div data-screen-label="Renta · daño" className="rounded-[18px] border-[1.5px] border-pro bg-white p-4">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-pro-ink">{E2("EL DAÑO · CON FOTO", "THE DAMAGE · WITH PHOTO")}</div>
            {r.dmgFoto && <div className="mt-2.5 aspect-[4/3] w-full rounded-[14px] bg-photo-bg" style={{ backgroundImage: fotoFondo(r.dmgFoto, 540), backgroundSize: "cover", backgroundPosition: "center" }} role="img" aria-label={E2("Foto del daño", "Damage photo")} />}
            <div className="mt-3 flex items-baseline justify-between gap-3"><span className="text-pretty text-[13.5px] font-bold leading-[1.4]">{r.dmgNota ? `«${r.dmgNota}»` : ""}</span><span className="flex-none font-display text-[18px] font-extrabold tracking-[-0.03em]">{dinero(r.dmgC ?? 0)}</span></div>
            <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2(`Sale del depósito de ${dinero(r.dep)}; lo demás vuelve a ${card}.`, `Comes out of the ${dinero(r.dep)} deposit; the rest returns to ${card}.`)}{r.dmgEsperaH != null ? E2(` Si no respondes en ${r.dmgEsperaH} h, lo revisa To'Latino.`, ` If you do not answer in ${r.dmgEsperaH} h, To'Latino reviews it.`) : ""}{r.dmgSt === "disputed" ? r.dmgCalla ? E2(" Lo está revisando To'Latino; todavía puedes contestar.", " To'Latino is reviewing it; you can still answer.") : NO_DE_ACUERDO : ""}</div>
            {(r.dmgSt === "asked" || r.dmgCalla) && <div className="mt-3.5 grid grid-cols-2 gap-2">
              <div className="grid"><Button size="md" disabled={ocupado} onClick={() => void hacer("dano_ok", E2("Listo: aceptaste el daño", "Done: you accepted the damage"))}>{E2("Está bien", "That is fine")}</Button></div>
              <div className="grid"><Button variant="secondary" size="md" disabled={ocupado} onClick={() => void hacer("dano_no", E2("Listo: To'Latino lo revisa", "Done: To'Latino reviews it"))}>{E2("No estoy de acuerdo", "I disagree")}</Button></div>
            </div>}
          </div>
        )}
        {r.dichoFoto && (r.st === "out" || r.abierta) && (
          <div data-screen-label="Renta · tu foto" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("TU FOTO DE LA DEVOLUCIÓN", "YOUR RETURN PHOTO")}</div>
            <div className="mt-2.5 aspect-[4/3] w-full rounded-[14px] bg-photo-bg" style={{ backgroundImage: fotoFondo(r.dichoFoto, 540), backgroundSize: "cover", backgroundPosition: "center" }} role="img" aria-label={E2("Tu foto de la devolución", "Your return photo")} />
            {r.dichoMi != null && <div className="mt-2 text-[12px] font-semibold text-ink/70">{E2(`Millas que escribiste: ${r.dichoMi.toLocaleString("en-US")}`, `Miles you typed: ${r.dichoMi.toLocaleString("en-US")}`)}</div>}
          </div>
        )}
        <div className="grid"><OrderTracker steps={steps} /></div>
        <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="flex items-center gap-3 border-b border-ink/[.07] px-[15px] py-3">
            {r.foto && <span className="h-11 w-11 flex-none rounded-xl bg-photo-bg" style={{ backgroundImage: fotoFondo(r.foto, 44), backgroundSize: "cover", backgroundPosition: "center" }} />}
            <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU RENTA", "YOUR RENTAL")}</span></div>
          <div className="px-[15px] py-0.5">{rows.map(([k, v], n) => (
            <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-pretty text-right text-[13px] font-semibold leading-[1.45]">{v}</span></div>))}</div>
        </div>
        {(r.st === "held" || r.st === "out") && r.dep > 0 && <div className="flex items-start gap-2 rounded-[14px] bg-white px-3.5 py-3"><span className="grid flex-none pt-0.5"><Icon name="shield" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2("Si llega dañada, te enseñan el daño con foto antes de descontar del depósito.", "If damaged, they show you with a photo before deducting from the deposit.")}</span></div>}
        {acts.length > 0 && <div className="grid grid-cols-2 gap-2">{acts.map(([icon, l, on]) => <div key={l} className="grid"><Button variant="secondary" size="md" icon={icon} disabled={ocupado} onClick={on}>{l}</Button></div>)}
          <div className="grid"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${r.biz}`)}>{E2("Mensaje", "Message")}</Button></div></div>}
      </div>
      {confirmar && (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => setConfirmar(false)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={E2("¿Ya no la necesitas?", "No longer needed?")} className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-5 pb-7 pt-6 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("¿Ya no la necesitas?", "No longer needed?")}</div>
            <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{E2("Se suelta el apartado y vuelve a la tienda. No se cobra nada.", "The hold is released and it goes back on the shelf. Nothing is charged.")}</p>
            <div className="mt-5 flex flex-col gap-2">
              <div className="grid"><Button variant="danger" disabled={ocupado} onClick={() => void hacer("cancelar", E2("Listo: ya no está apartada", "Done: no longer on hold"))}>{E2("Sí, ya no la necesito", "Yes, I don't need it")}</Button></div>
              <div className="grid"><Button variant="secondary" onClick={() => setConfirmar(false)}>{E2("No, la quiero", "No, keep it")}</Button></div>
            </div>
          </div>
        </div>
      )}
      {volvi && (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => setVolvi(false)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={E2("Ya la devolví", "I returned it")} data-screen-label="Renta · ya la devolví" className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[26px] bg-white px-5 pb-7 pt-6 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("¿Ya la devolviste?", "Did you return it?")}</div>
            <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{E2(`Queda con la fecha de hoy y no se puede quitar. Desde hoy no suman días tarde. ${r.bname} confirma qué día la recibió.`, `It is recorded with today's date and cannot be undone. No late days add up from today. ${r.bname} confirms which day they received it.`)}</p>
            <div className="mt-4 font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{r.vehiculo ? E2("FOTO DEL TABLERO, CON LAS MILLAS", "PHOTO OF THE DASHBOARD, WITH THE MILES") : E2("FOTO DE DÓNDE LA DEJASTE", "PHOTO OF WHERE YOU LEFT IT")}</div>
            <Foto id={foto} nombre={E2("Foto de la devolución", "Return photo")} err={false} onId={setFoto} es={es} sesion volver={`/renta/${r.numero}`} onSubiendo={setSubiendo} boton={E2("Tomar o subir foto", "Take or upload photo")} />
            {r.vehiculo && <label className="mt-3 block"><span className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("MILLAS QUE MARCA (SI QUIERES)", "MILES IT SHOWS (OPTIONAL)")}</span>
              <input inputMode="numeric" value={millas} onChange={(e) => setMillas(tecleo(e.target.value))} placeholder={r.odoOut != null ? String(r.odoOut) : ""} className="mt-1.5 h-12 w-full rounded-[14px] border border-ink/[.14] bg-white px-3.5 text-[16px] font-semibold outline-none focus:border-action" /></label>}
            <div className="mt-5 flex flex-col gap-2">
              <div className="grid"><Button disabled={ocupado || subiendo || !foto} onClick={() => void devolver()}>{E2("Sí, ya la devolví", "Yes, I returned it")}</Button></div>
              <div className="grid"><Button variant="secondary" onClick={() => setVolvi(false)}>{E2("Todavía no", "Not yet")}</Button></div>
            </div>
          </div>
        </div>
      )}
      {V.hoja}
      {llave.hoja}
      {hoja && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={null} declinada={null} modo={pago.modo} pk={pago.pk} guardarSiempre nota={r.st === "back" ? E2("Lo que quede por cobrar de esta renta va a esta tarjeta.", "Anything left to charge for this rental goes to this card.") : E2("La renta se cobra con esta tarjeta al recogerla.", "The rental is charged to this card at pickup.")}
          onClose={() => setHoja(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setHoja(false); void hacer("tarjeta", E2(`Listo: se cobra con ${tarjetaL(t)}`, `Done: charged to ${tarjetaL(t)}`), t.pm); }} />
      )}
    </div>
  );
}
