"use client";
/* APP-NEG-MERC-ESTADO (neg-merc-flow.js · s.mped): el encabezado de cada estado (enviado · preparando · así lo pesaron · listo /
   en camino · recogido / entregado · no aceptaron · sin respuesta · cancelado), lo que se cambió (con tu OK), cada línea con «Pediste
   3 lb · pesó 2.84 lb» y la FOTO DE LA BALANZA, el dinero (estimado · peso real · retenido · se cobra · se libera), «Está bien,
   cobrar», la línea de tiempo (OrderTracker) y cancelar mientras no lo acepten. El servidor decide; aquí solo se muestra.
   9n-4 · «Pide tu OK por $X más» (el peso real pasa lo retenido): «Está bien, cobrar» retiene esos $X en la misma tarjeta (con la hoja del banco si
   pide 3-D Secure) o «No, que corten»; el sustituto por libra dice su precio por libra.
   9n · Con el repartidor del mercado: quién lo lleva, el mapa en vivo desde «Recogí» (MapaVivo, como un pedido de comida), tu código para recibir,
   lo que te escribió y la foto de la entrega. Lo real se cobra cuando el repartidor marca «Entregado». */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import { cancelaMercado } from "@/lib/puede-cancelar";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { MercadoVista } from "@/lib/mercado";
import { dicePago, diceVuelta, quedoCobro, diceEligeOtra, rotuloPago } from "@/lib/como-se-pago";
import { mercAprobar, mercCancelar, mercNoMas, mercSustituto } from "./acciones";
import { useVerificacion } from "../../pago/Verificacion";
import { MapaVivo } from "@/app/_ruta/MapaVivo";
import type { ModoTarjeta } from "../../pago/MetodoPago";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { opcionesTexto } from "@/lib/merc-texto";
import { fotoFondo } from "@tolatino/ui";
import { plazoFrase } from "@/lib/plazo-txt";
import type { DriveVista } from "@/lib/drive-cliente";
import { AvisoAyuda } from "../../pedido/AvisoAyuda";
import type { CierreCliente } from "@/lib/cierre-cliente";
import { LlamarRepartidor } from "@/app/_llamada/LlamarRepartidor";
import { ContactoRepartidor } from "@/app/_llamada/ContactoRepartidor";
import { usd as money } from "@/lib/dinero-comun";
import type { AlcoholDelPedido } from "@/lib/alcohol-pedido";
import { alcoholSinEntregar, AvisoEstadoAlcohol, PasosAlcoholNoEntregado, resumenAlcohol } from "../../pago/EstadoAlcohol";

type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-4";

export function MercadoEstado({ v, es, pago = null, ruta = false, llamarRep = false, chatRep = null, alc = null, cierre = null, ayuda = null, franja = null, bajo = false, drive = null, sinCobro = false }: { sinCobro?: boolean /* el banco ya soltó lo retenido: primero otra tarjeta */; drive?: DriveVista | null; bajo?: boolean; franja?: ReactNode; cierre?: CierreCliente | null; ayuda?: { ya: boolean; puede: boolean; sinLlegar: boolean; noEntregado: boolean } | null; alc?: AlcoholDelPedido | null; v: MercadoVista; es: boolean; pago?: { modo: ModoTarjeta; pk: string | null } | null; ruta?: boolean; llamarRep?: boolean; chatRep?: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const router = useRouter();
  const [cx, setCx] = useState(false); // CAT-7 · cancelar pregunta antes, como en mayoreo, citas y apartados
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [flash, setFlash] = useState<string | null>(bajo ? (v.local ? E2(`El precio bajó: ahora son ${money(v.t.est)}.`, `The price went down: it is now ${money(v.t.est)}.`) : E2(`El precio bajó: se retuvieron ${money(v.t.ret)}.`, `The price went down: ${money(v.t.ret)} was held.`)) : null), [foto, setFoto] = useState<string | null>(null);
  // Lo que cambia por el mercado (acepta, pesa, propone) se ve sin recargar: se vuelve a leer cada 15 s mientras sigue vivo.
  useEffect(() => { if (!["pending", "confirmed"].includes(v.st)) return; const t = setInterval(() => refrescar(router), 15000); return () => clearInterval(t); }, [v.st, router]);
  // CAT-7 · «Pesar» solo se dice si el pedido lleva algo por peso; si no, «Preparado».
  const conPeso = v.lineas.some((l) => l.peso), DD = drive && drive.fase !== "fallo" ? drive : null, contestan = v.plazo ? plazoFrase({ ...v.plazo, poco: false }, v.negocio.nombre, es) : "";
  const t = v.t, del = v.modo === "delivery", D = v.detalle, R = v.reparto, rep = R?.rep?.nombre ?? null;
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  // «Está bien, cobrar» (con el OK por más si lo piden). Si el banco pide confirmar, la hoja y otra vez lo mismo (la misma llave).
  const aprobar = async () => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await mercAprobar(v.numero, { total: t.real, ...(v.okMas != null ? { deposito: v.okMas } : {}) }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not do it. Check your connection." } }));
    setOcupado(false);
    if (r.ok) { setFlash(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("Listo.", "Done.")); refrescar(router); return; }
    if (V.pide(r, () => { void aprobar(); })) return;
    if ("cambio" in r && r.cambio) refrescar(router); // S-48 · cambió lo que veía: la pantalla trae el total de ahora y la persona decide otra vez
    setError(es ? r.msg.es : r.msg.en);
  };
  const TZ = "America/New_York", cuando = new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(v.cuando)).replace(/\./g, "");
  const horaDe = (x: string) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(x));
  const hacer = async (f: () => Promise<{ ok: true; mensaje?: { es: string; en: string } } | { ok: false; msg: { es: string; en: string } }>, ok: string) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await f().catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not do it. Check your connection." } }));
    setOcupado(false);
    if (r.ok) { setFlash(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : ok); refrescar(router); } else setError(es ? r.msg.es : r.msg.en);
  };
  // 9v (sexta tanda) · Un pedido que no se dio (no aceptaron, sin respuesta, cancelado) dice lo que de verdad pasó con la tarjeta (de la base: t.retenido,
  // t.liberado, t.cobrado, t.devuelto): soltado, todavía retenido o cobrado y devuelto; nunca «No se cobró nada» ni «Liberamos» fijos.
  // Lo de más que se retuvo y no hacía falta no es algo por cobrar: solo falta lo que cuesta de verdad.
  const quedo = quedoCobro({ cob: t.cobrado, pend: t.retenido, nunca: t.noSale ? 1 : 0 }, t.real);
  const noSeDio = v.local ? E2("No se cobró nada.", "Nothing was charged.")
    : t.retenido > 0 ? E2(`No se cobró nada, pero la retención de ${money(t.retenido + t.soltando)} todavía no se soltó de tu tarjeta: la seguimos soltando sola.`, `Nothing was charged, but the ${money(t.retenido + t.soltando)} hold has not come off your card yet: we keep releasing it automatically.`)
      : t.soltando > 0 && !t.cobrado ? E2(`No se cobró nada. Se están soltando ${money(t.soltando)} de tu tarjeta.`, `Nothing was charged. ${money(t.soltando)} is being released from your card.`)
      : t.cobrado > 0 ? diceVuelta(t.cobrado, t.devuelto, E2)
        : t.liberado > 0 ? E2(`Liberamos los ${money(t.liberado)}. No se cobró nada.`, `We released the ${money(t.liberado)}. Nothing was charged.`) : E2("No se cobró nada.", "Nothing was charged.");
  const noEnt = alcoholSinEntregar(alc) && alc && v.st !== "declined" && v.st !== "expired" && v.st !== "cancelled"; // 9al-8 · el alcohol vuelve o volvió a la tienda: nunca «Entregado»
  const H: [string, string, string, string, string] =
    // A-1 · Cerrado sin que la persona lo cancelara: qué pasó y qué fue de su dinero. Nunca «cancelaste».
    cierre ? ["close", cierre.noEntregado ? "var(--tl-danger)" : "rgba(11,14,18,.6)", cierre.noEntregado ? E2("NO SE ENTREGÓ", "NOT DELIVERED") : E2("CANCELADO", "CANCELLED"),
      cierre.noEntregado ? E2("Tu pedido no se entregó", "Your order was not delivered") : cierre.por === "equipo" ? E2("El equipo de To’Latino canceló tu pedido", "The To’Latino team cancelled your order") : E2("El mercado canceló tu pedido", "The market cancelled your order"), `${nm(cierre.motivo)}. ${nm(cierre.dinero)}`]
    : noEnt ? ["warning", "var(--tl-danger)", alc.fase === "vuelta" ? E2("EN PROCESO", "IN PROGRESS") : E2("DEVUELTO", "RETURNED"), resumenAlcohol(alc, es)!.t, resumenAlcohol(alc, es)!.s]
    : v.st === "pending" ? ["clock", "var(--tl-action)", E2("PEDIDO ENVIADO", "ORDER SENT"), E2(`Esperando a ${v.negocio.nombre}`, `Waiting for ${v.negocio.nombre}`), v.local ? E2(`Pagas en el mercado al recoger. ${contestan} Si no, se cancela.`, `You pay at the market at pickup. ${contestan} Otherwise it is cancelled.`) : sinCobro ? `${diceEligeOtra(E2)} ${contestan}` : E2(`Se retuvieron ${money(t.ret)}. ${contestan} Si no, se libera.`, `${money(t.ret)} was held. ${contestan} Otherwise it is released.`)]
      : v.corrige ? [conPeso ? "scale" : "bag", "var(--tl-pro-ink)", E2("CORRIGIENDO", "CORRECTING"), E2("El mercado está corrigiendo tu pedido", "The market is correcting your order"), v.local ? E2("Espera el nuevo total. El de antes ya no vale.", "Wait for the new total. The previous one no longer applies.") : E2("Espera el nuevo total. El de antes ya no vale y no se cobró nada.", "Wait for the new total. The previous one no longer applies and nothing was charged.")]
      : v.st === "confirmed" && D === "preparando" ? ["bag", "var(--tl-action)", E2("PREPARANDO", "PREPARING"), E2("Están armando tu pedido", "Your order is being prepared"), conPeso ? E2("Te mandan la foto de la balanza de lo que va por peso.", "They send the scale photo for by-weight items.") : E2("Te avisan cuando esté preparado.", "They let you know when it is prepared.")]
      : v.st === "confirmed" && D === "pesado" && !v.aprobado && v.noMas ? ["bag", "var(--tl-pro-ink)", E2("EL MERCADO LO ESTÁ CORRIGIENDO", "THE MARKET IS FIXING IT"), E2("Te mandan el total otra vez", "They will send the total again"), ""]
      : v.st === "confirmed" && D === "pesado" && !v.aprobado ? [conPeso ? "scale" : "bag", "var(--tl-pro-ink)", conPeso ? E2("ASÍ LO PESARON", "HERE IS THE WEIGHT") : E2("PREPARADO", "PREPARED"), `${E2("Total real: ", "Real total: ")}${money(t.real)}`, v.local ? E2("Lo pagas en el mercado al recoger.", "You pay it at the market at pickup.") : sinCobro ? diceEligeOtra(E2) : E2("Revísalo. Se cobra cuando digas que está bien.", "Check it. It is charged when you say it is OK.")]
      : v.st === "confirmed" && D === "camino" ? ["truck", "var(--tl-open-text)", E2("EN CAMINO", "ON THE WAY"), DD ? E2(`Lo lleva DoorDash${DD.dasher ? `: ${DD.dasher.replace(/\.$/, "")}` : ""}`, `DoorDash has it${DD.dasher ? `: ${DD.dasher.replace(/\.$/, "")}` : ""}`) : rep ? (R?.llego ? E2(`${rep} llegó con tu pedido`, `${rep} is here with your order`) : E2(`${rep} te lo lleva`, `${rep} is bringing it`)) : E2("Tu pedido va en camino", "Your order is on the way"), v.win ? E2(`Llega antes de las ${v.win}.`, `Arrives before ${v.win}.`) : ""]
      : v.st === "confirmed" && D === "listo" && del ? ["truck", "var(--tl-open-text)", E2("LISTO · SALE PRONTO", "READY · LEAVING SOON"), rep ? E2(`${rep} va por tu pedido`, `${rep} is picking up your order`) : E2("Tu pedido está listo para salir", "Your order is ready to go out"), v.win ? E2(`Llega antes de las ${v.win}.`, `Arrives before ${v.win}.`) : ""]
      : v.st === "confirmed" && D === "listo" ? ["check", "var(--tl-open-text)", E2("LISTO PARA RECOGER", "READY FOR PICKUP"), E2(`En el mostrador de ${v.negocio.nombre}`, `At the ${v.negocio.nombre} counter`), v.negocio.dir || (v.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : "")]
      : v.st === "confirmed" && !v.local && (t.pendiente || !t.cobrado) ? ["clock", "var(--tl-pro-ink)", E2("COBRO PENDIENTE", "CHARGE PENDING"), E2("Dijiste que está bien", "You said it is OK"), sinCobro ? diceEligeOtra(E2) : quedo.e === "parte" ? dicePago(quedo, E2) : E2(`Tu banco todavía no confirma el cobro de ${money(t.real)}. Te avisamos cuando se cobre.`, `Your bank has not confirmed the ${money(t.real)} charge yet. We will tell you when it is charged.`)]
      : v.st === "confirmed" ? ["check", "var(--tl-open-text)", E2("COBRADO", "CHARGED"), dicePago(quedo, E2).replace(/\.$/, ""), E2("Te avisan cuando esté listo.", "They let you know when it is ready.")]
      // 9dd-10 · DoorDash no pudo entregarlo y lo devolvió a la tienda (culpa del cliente, plan §4.8): se dice tal cual, nunca «Entregado».
      : v.st === "done" && D === "devuelto" ? ["warning", "var(--tl-danger)", E2("DEVUELTO A LA TIENDA", "RETURNED TO THE STORE"), E2("DoorDash no pudo entregarlo", "DoorDash could not deliver it"), t.cobrado > 0 && !t.pendiente ? `${dicePago(quedo, E2, "cobraron")} ${E2("Si algo no estuvo bien, escríbenos en Ayuda.", "If something was wrong, write to us in Help.")}`
        : quedo.e === "parte" || quedo.e === "no_cobrado" ? dicePago(quedo, E2, "cobraron") : E2(`Se cobrará lo que se preparó para ti (${money(Math.min(t.real, t.ret || t.real))}). Si algo no estuvo bien, escríbenos en Ayuda.`, `What was prepared for you will be charged (${money(Math.min(t.real, t.ret || t.real))}). If something was wrong, write to us in Help.`)]
      : v.st === "done" ? ["check", "var(--tl-open-text)", del ? E2("ENTREGADO", "DELIVERED") : E2("RECOGIDO", "PICKED UP"), v.local || quedo.e !== "cobrado" ? `${E2("Total ", "Total ")}${money(t.real)}` : dicePago(quedo, E2).replace(/\.$/, ""), !v.local && t.noSale ? `${dicePago(quedo, E2)} ${E2("Si queda algo por pagar, el mercado se pone de acuerdo contigo.", "If anything is left to pay, the market will agree on it with you.")}`.trim() : !v.local && quedo.e !== "cobrado" ? dicePago(quedo, E2) : !v.local && t.liberado ? E2(`Se liberaron ${money(t.liberado)} · 3–5 días hábiles.`, `${money(t.liberado)} released · 3–5 business days.`) : ""]
      : v.st === "declined" ? ["close", "var(--tl-danger)", E2("NO ACEPTARON", "NOT ACCEPTED"), E2("El mercado no puede hoy", "The market cannot today"), noSeDio]
      : v.st === "expired" ? ["clock", "var(--tl-danger)", E2("SIN RESPUESTA", "NO ANSWER"), E2("El mercado no contestó a tiempo", "The market did not answer in time"), noSeDio]
      : ["close", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), E2("Cancelaste tu pedido", "You cancelled your order"), noSeDio];
  const pasos = [{ label: E2("Enviado", "Sent"), state: "done" }, { label: E2("Preparando", "Preparing"), state: v.st === "pending" ? "next" : D === "preparando" ? "current" : "done" },
    { label: conPeso ? E2("Pesado", "Weighed") : E2("Preparado", "Prepared"), state: v.st === "pending" || D === "preparando" ? "next" : D === "pesado" ? "current" : "done" },
    { label: del ? E2("En camino", "On the way") : E2("Listo", "Ready"), state: D === "listo" || D === "camino" ? "current" : v.st === "done" ? "done" : "next" },
    { label: D === "devuelto" ? E2("Devuelto", "Returned") : del ? E2("Entregado", "Delivered") : E2("Recogido", "Picked up"), state: v.st === "done" ? "done" : "next" }];
  const vivo = !["declined", "expired", "cancelled"].includes(v.st);
  // 9n · El repartidor del mercado: tu código para recibir (solo tú lo ves), lo que te escribió y la foto de la entrega.
  const reparto = del && R && (R.codigo || R.mensajes.length > 0 || R.foto) && (
    <div data-screen-label="Pedido del mercado · repartidor" className={caja}>
      <div className={K}>{rep ? `${E2("TE LO LLEVA", "DELIVERED BY")} ${rep.toUpperCase()}` : E2("ENTREGA", "DELIVERY")}</div>
      {R.codigo && <div data-codigo-cliente className="mt-3 rounded-[14px] bg-paper px-3.5 py-3">
        <div className={K}>{E2("TU CÓDIGO PARA RECIBIR", "YOUR CODE TO RECEIVE")}</div>
        <div className="mt-1.5 font-mono text-[24px] font-bold tracking-[0.3em]">{R.codigo}</div>
        <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Dáselo al repartidor solo cuando tengas tu pedido en la mano.", "Give it to the driver only once your order is in your hands.")}</div>
      </div>}
      {R.mensajes.length > 0 && <div className="mt-3 flex flex-col gap-1.5">
        <div className={K}>{E2("TU REPARTIDOR TE ESCRIBIÓ", "YOUR DRIVER WROTE")}</div>
        {R.mensajes.map((m, i) => <div key={i} className="text-[12.5px] font-semibold leading-[1.45]">{m.de ? `${m.de}: ` : ""}{nm(m.t)}</div>)}
      </div>}
      {R.foto && <div className="mt-3 flex"><Button variant="secondary" size="md" icon="image" onClick={() => window.open(`/api/entrega/foto/${R.foto}`, "_blank", "noopener")}>{E2("Ver la foto de la entrega", "See the delivery photo")}</Button></div>}
    </div>);
  // MER-0b (D1) · Si lo lleva DoorDash: quién, a qué hora llega y su mapa (lo mismo que en un pedido de comida).
  const conDD = DD && (
    <div data-drive-lleva className={caja}>
      <div className={K}>{E2("LO LLEVA DOORDASH", "DELIVERED BY DOORDASH")}</div>
      <div className="mt-1.5 text-[13.5px] font-bold">{DD.fase === "entregado" ? E2("Entregado", "Delivered") : DD.dasher ? E2(`${DD.dasher} lleva tu pedido`, `${DD.dasher} has your order`) : E2("Ya hay quien lo lleve", "Someone has it")}</div>
      {DD.fase !== "entregado" && DD.llega && <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2(`Llega a las ${DD.llega}`, `Arrives at ${DD.llega}`)}</div>}
      {DD.seguimiento && <div className="mt-3 flex"><Button variant="secondary" size="md" icon="truck" onClick={() => window.open(DD.seguimiento!, "_blank", "noopener,noreferrer")}>{E2("Seguir en el mapa", "Follow on the map")}</Button></div>}
      {DD.fase === "entregado" && DD.foto && <div className="mt-3 flex"><Button variant="secondary" size="md" icon="image" onClick={() => window.open(DD.foto!, "_blank", "noopener,noreferrer")}>{E2("Ver la foto de la entrega", "See the delivery photo")}</Button></div>}
    </div>);
  const pesado = v.st === "done" || (v.st === "confirmed" && D !== "preparando");
  const head = (
    <div data-screen-label="Pedido del mercado · estado" className="flex items-start gap-3.5 rounded-[20px] border border-ink/[.08] bg-white p-[18px]">
      <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-[15px] bg-paper"><Icon name={H[0]} size={22} color={H[1]} /></span>
      <div className="min-w-0 flex-1"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: H[1] }}>{H[2]}</div>
        <div className="mt-1.5 text-pretty font-display text-[19px] font-extrabold leading-[1.2] tracking-[-0.03em]">{H[3]}</div>
        {H[4] && <div className="mt-2 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/[.62]">{H[4]}</div>}</div>
    </div>);
  const props = v.props.length > 0 && (
    <div data-screen-label="Pedido del mercado · cambio propuesto" className="flex flex-col gap-2.5 rounded-[20px] border-[1.5px] border-ink bg-white p-4">
      <div className={K}>{E2("ALGO NO HAY · SIN TU OK NO SE COBRA", "SOMETHING IS OUT · NOT CHARGED WITHOUT YOUR OK")}</div>
      {v.props.map((p) => { const orig = v.lineas.find((l) => l.id === p.line); return (
        <div key={p.id} className="flex flex-col gap-2">
          <div className="text-pretty text-[13.5px] font-semibold">{`${E2("No hay ", "Out of ")}${orig ? nm(orig.name) : ""}. ${E2("Proponen: ", "Proposed: ")}${nm(p.name)} ${money(p.cents)}${p.lb != null ? E2(`/lb · ${p.lb} lb, se pesa con foto`, `/lb · ${p.lb} lb, weighed with a photo`) : ""}`}</div>
          <div className="grid grid-cols-2 gap-2"><Button size="md" disabled={ocupado} onClick={() => void hacer(() => mercSustituto(v.numero, p.id, true), E2("Listo: aceptaste el cambio.", "Done: you accepted the swap."))}>{E2("Sí, cámbialo", "Yes, swap it")}</Button>
            <Button size="md" variant="secondary" disabled={ocupado} onClick={() => void hacer(() => mercSustituto(v.numero, p.id, false), E2("Listo: se quita y no se cobra.", "Done: removed and not charged."))}>{E2("No, quítalo", "No, remove it")}</Button></div>
          <div className="text-[12px] font-medium text-ink/60">{E2(`Contesta antes de las ${horaDe(p.vence)}. Si no, se quita y no se cobra.`, `Answer before ${horaDe(p.vence)}. Otherwise it is removed and not charged.`)}</div>
        </div>); })}
    </div>);
  const mas = v.st === "confirmed" && !v.aprobado && !v.local && v.okMas != null && (
    <div data-screen-label="Pedido del mercado · OK por más" className="flex flex-col gap-2.5 rounded-[20px] border-[1.5px] border-ink bg-white p-4">
      <div className={K}>{`${E2("PIDEN TU OK POR ", "THEY ASK YOUR OK FOR ")}${money(v.okMas)}${E2(" MÁS", " MORE")}`}</div>
      <div className="text-pretty text-[13.5px] font-semibold leading-[1.45]">{E2(`Lo que va por peso pesó más de lo que retuvimos (${money(t.ret)}). Si está bien, se retienen ${money(v.okMas)} más en tu tarjeta y se cobra lo real: ${money(t.real)}. Si no, que corten menos.`, `By-weight items came out heavier than the hold (${money(t.ret)}). If it is OK, ${money(v.okMas)} more is held on your card and the real total is charged: ${money(t.real)}. If not, they cut less.`)}</div>
      <div className="grid gap-2"><Button size="md" disabled={ocupado} onClick={() => void aprobar()}>{`${E2("Está bien, cobrar ", "Looks good, charge ")}${money(t.real)}`}</Button>
        <Button size="md" variant="secondary" disabled={ocupado} onClick={() => void hacer(() => mercNoMas(v.numero), E2("Listo: le dijimos al mercado que corte menos.", "Done: we told the market to cut less."))}>{E2("No, que corten", "No, cut less")}</Button></div>
      {v.okMasVence && <div data-plazo-ok className="text-[12px] font-medium text-ink/60">{E2(`Contesta antes de las ${horaDe(v.okMasVence)}. Si no, no se cobra más de lo retenido: el mercado corta menos o lo quita.`, `Answer before ${horaDe(v.okMasVence)}. Otherwise nothing over the hold is charged: the market cuts less or removes it.`)}</div>}
    </div>);
  // La tarjeta se cayó con el OK pedido: no se pregunta nada hasta que haya otra (el servidor tampoco lo deja).
  const espera = v.okEspera && sinCobro ? v.okEspera : null, pideOtra = espera && (
    <div role="status" data-ok-espera className="rounded-[14px] bg-paper px-3.5 py-3 text-pretty text-[12.5px] font-semibold leading-[1.45] text-ink/70">{E2(`Lo que va por peso pesó más de lo que aceptaste (${money(t.ret)}): son ${money(espera.mas)} más. Primero elige otra tarjeta y después tú dices si está bien o que corten.`, `By-weight items came out heavier than what you agreed to (${money(t.ret)}): ${money(espera.mas)} more. First choose another card, then you say if it is OK or they cut less.`)}{espera.vence ? E2(` Si no la pones antes de las ${horaDe(espera.vence)}, no se cobra más y el mercado decide.`, ` If you do not add it before ${horaDe(espera.vence)}, nothing more is charged and the market decides.`) : ""}</div>);
  const noMas = v.st === "confirmed" && !v.aprobado && v.noMas && (
    <div role="status" className="rounded-[14px] bg-paper px-3.5 py-3 text-[12.5px] font-semibold text-ink/70">{t.caida ? E2("El mercado corta menos o quita algo y te manda el total otra vez. No se cobra más de lo que aceptaste.", "The market cuts less or removes something and sends you the total again. No more than what you agreed to is charged.") : v.noMasSolo ? E2("No contestaste a tiempo, así que no se cobra más de lo retenido: el mercado corta menos o lo quita y te manda el total otra vez.", "You did not answer in time, so nothing over the hold is charged: the market cuts less or removes it and sends you the total again.") : E2("Le dijiste al mercado que corte menos. Te mandan el peso otra vez; no se cobra más de lo retenido.", "You told the market to cut less. They send the weight again; no more than the hold is charged.")}</div>);
  const lineas = (
    <div data-screen-label="Pedido del mercado · tus productos" className={caja}>
      <div className={K}>{E2("TUS PRODUCTOS", "YOUR PRODUCTS")}</div>
      <div className="mt-1 flex flex-col">{v.lineas.map((l) => (
        <div key={l.id} className="border-b border-ink/[.06] py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><div className={`text-[13.5px] font-bold ${l.st === "out" ? "text-ink/60 line-through" : ""}`}>{nm(l.name)}{l.subOf ? E2(" · cambio con tu OK", " · swap with your OK") : ""}</div>
              <div className="mt-0.5 text-[12px] font-medium text-ink/60">{l.st === "out" ? E2("No había · no se cobra", "Out · not charged") : l.peso ? (l.lbReal != null ? E2(`Pediste ${l.lb} lb · pesó ${l.lbReal} lb`, `You asked ${l.lb} lb · weighed ${l.lbReal} lb`) : E2(`${l.lb} lb · estimado`, `${l.lb} lb · estimate`)) : `× ${l.q}`}</div>
              {l.opc.length > 0 && <div className="mt-1 break-words text-[12px] font-medium leading-[1.45] text-ink/70">{opcionesTexto(l.opc, es, l.peso)}</div>}
              {l.nota && <div className="mt-0.5 break-words text-[12px] font-medium leading-[1.45] text-ink/70">«{l.nota}»</div>}</div>
            <div className="text-right text-[13.5px] font-bold">{l.st === "out" ? "$0" : money(pesado ? l.final : l.est)}</div>
          </div>
          {l.foto && <button type="button" onClick={() => setFoto(foto === l.foto ? null : l.foto)} className="mt-2 flex min-h-11 items-center gap-2 text-[12px] font-bold text-action"><Icon name="image" size={14} color="var(--tl-action)" />{E2("Foto de la balanza", "Scale photo")}</button>}
          {foto && foto === l.foto && <span className="mt-2 block h-[200px] w-full rounded-[14px] bg-photo-bg" style={{ backgroundImage: fotoFondo(l.foto, 540), backgroundSize: "cover", backgroundPosition: "center" }} />}
        </div>))}</div>
    </div>);
  const filas: [string, string][] = [[E2("Estimado", "Estimate"), money(t.est)], ...(pesado ? [[conPeso ? E2("Peso real", "Real total") : E2("Total", "Total"), money(t.real)] as [string, string]] : []), ...(t.envio ? [[E2("Incluye envío", "Includes delivery"), money(t.envio)] as [string, string]] : []),
    // BO · El cargo de servicio y el de pedido pequeño (de To’Latino, no del mercado; sobre lo que recibe: bajan, nunca suben, DF).
    ...(t.servicio ? [[E2("Incluye cargo de servicio (de To’Latino)", "Includes service fee (To’Latino’s)"), money(t.servicio)] as [string, string]] : []),
    ...(t.pequeno ? [[E2("Incluye pedido pequeño (de To’Latino)", "Includes small order fee (To’Latino’s)"), money(t.pequeno)] as [string, string]] : []),
    ...(!v.local && !sinCobro ? [[E2("Retenido", "Held"), money(t.ret)] as [string, string]] : sinCobro && !t.cobrado ? [[E2("Cobro", "Charge"), rotuloPago("confirmed", "failed", E2)!] as [string, string]] : []), ...(t.cobrado ? [[E2("Cobrado", "Charged"), money(t.cobrado)] as [string, string]] : []), ...(t.liberado ? [[E2("Liberado · 3–5 días hábiles", "Released · 3–5 business days"), money(t.liberado)] as [string, string]] : []), ...(t.soltando ? [[E2("Se está soltando", "Being released"), money(t.soltando)] as [string, string]] : [])];
  const dinero = vivo && (
    <div data-screen-label="Pedido del mercado · dinero" className={caja}>
      <div className={K}>{v.local ? E2("PAGAS EN EL MERCADO", "YOU PAY AT THE MARKET") : `${E2("TARJETA", "CARD")}${t.tarjeta ? ` · ${t.tarjeta}` : ""}`}</div>
      <div className="mt-1 flex flex-col">{filas.map(([k, x]) => <div key={k} className="flex justify-between gap-3 border-b border-ink/[.06] py-2.5 text-[13px] font-semibold"><span className="text-ink/70">{k}</span><span>{x}</span></div>)}</div>
      {pesado && !v.local && !sinCobro && !t.cobrado && t.ret > t.real && <div className="mt-2.5 text-pretty text-[12.5px] font-semibold text-open-text">{t.real < t.est ? conPeso ? E2(`Lo que va por peso pesó menos que el estimado: pagas ${money(t.real)}. Se liberan ${money(t.ret - t.real)} de la retención.`, `By-weight items weighed less than the estimate: you pay ${money(t.real)}. ${money(t.ret - t.real)} of the hold is released.`) : E2(`Es menos que el estimado: pagas ${money(t.real)}. Se liberan ${money(t.ret - t.real)} de la retención.`, `It is less than the estimate: you pay ${money(t.real)}. ${money(t.ret - t.real)} of the hold is released.`) : E2(`Se liberan ${money(t.ret - t.real)} de la retención.`, `${money(t.ret - t.real)} of the hold is released.`)}</div>}
    </div>);
  const sinLlegar = !!ayuda?.sinLlegar && !ayuda.ya, nadie = cierre?.noEntregado === "enc_nadie" && !!ayuda?.puede, hrefAyuda = `/mercado/${v.numero}/ayuda`;
  const aviso = sinLlegar ? <AvisoAyuda href={`${hrefAyuda}?de=compa`} boton={E2("No me llegó", "It never arrived")} texto={E2("Tu pedido lleva más de lo esperado en camino. Si no te llegó, dilo en la ayuda.", "Your order has been on the way longer than expected. If it did not arrive, say so in help.")} />
    : nadie ? <AvisoAyuda href={`${hrefAyuda}?de=compa`} boton={E2("Pedir ayuda", "Ask for help")} texto={E2("¿No estás de acuerdo con que nadie lo recibió? Puedes pedir ayuda hasta 7 días después.", "Do you disagree that nobody received it? You can ask for help for up to 7 days.")} /> : null;
  const acts = (
    <div className="grid gap-2">
      {v.st === "confirmed" && !sinCobro && D !== "preparando" && !v.aprobado && !v.local && !v.props.length && v.okMas == null && t.mas === 0 && <Button block icon="check" disabled={ocupado} onClick={() => void aprobar()}>{`${E2("Está bien, cobrar ", "Looks good, charge ")}${money(t.real)}`}</Button>}
      {cancelaMercado(v) && (cx ? (
        <div data-merc-cancelar className="grid gap-2 rounded-[18px] border-[1.5px] border-ink bg-white p-3.5">
          <div className="text-[13px] font-semibold">{v.local ? E2("¿Cancelar este pedido?", "Cancel this order?") : sinCobro ? E2("¿Cancelar este pedido? No se cobró nada.", "Cancel this order? Nothing was charged.") : E2("¿Cancelar este pedido? Lo retenido se suelta: no se cobra nada.", "Cancel this order? The hold is released: nothing is charged.")}</div>
          <Button block size="md" disabled={ocupado} onClick={() => void hacer(() => mercCancelar(v.numero), E2("Cancelado. No se cobró nada.", "Cancelled. Nothing was charged."))}>{E2("Sí, cancelar el pedido", "Yes, cancel the order")}</Button>
          <Button block size="md" variant="secondary" disabled={ocupado} onClick={() => setCx(false)}>{E2("No, dejarlo", "No, keep it")}</Button>
        </div>) : <Button block variant="secondary" icon="close" disabled={ocupado} onClick={() => setCx(true)}>{E2("Cancelar pedido", "Cancel order")}</Button>)}
      {/* 9w-12p1 · Al repartidor con número oculto, solo mientras la entrega está activa (lo decide el servidor). */}
      {chatRep != null ? <ContactoRepartidor numero={v.numero} es={es} llamar={llamarRep} nombre={chatRep} /> : llamarRep && <LlamarRepartidor numero={v.numero} es={es} />}
      {v.negocio.tel && <Button block variant="secondary" icon="phone" onClick={() => { location.href = `tel:${v.negocio.tel}`; }}>{E2("Llamar al mercado", "Call the market")}</Button>}
      {v.st === "done" && <Button block icon="star" onClick={() => router.push(`/n/${v.negocio.id}/resena?pedido=${v.numero}`)}>{E2("¿Cómo te fue? · Reseña verificada", "How was it? · Verified review")}</Button>}
      {(v.st === "done" || (!aviso && !!ayuda && (ayuda.ya || ayuda.noEntregado))) && <Button block variant="secondary" icon="help" onClick={() => router.push(hrefAyuda)}>{E2("Ayuda con el pedido", "Order help")}</Button>}
      {!vivo && <Button block variant="secondary" icon="search" onClick={() => volverA(router, `/n/${v.negocio.id}`)}>{E2("Volver al mercado", "Back to the market")}</Button>}
    </div>);
  return (
    <div data-pantalla="APP-NEG-MERC-ESTADO" className="min-h-dvh bg-paper pb-[60px] lg:px-[30px] lg:pt-[22px]">
      {V.hoja}
      <div className="mx-auto lg:max-w-[1080px]">
        <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:static lg:border-0 lg:bg-transparent lg:px-0">
          <button type="button" aria-label={E2("Volver", "Back")} onClick={() => volverA(router, `/n/${v.negocio.id}`)} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-paper lg:bg-white"><Icon name="chevronLeft" size={16} strokeWidth={2} /></button>
          <div className="min-w-0 flex-1"><div className="truncate font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em] lg:text-[26px]">{`${E2("Pedido ", "Order ")}${v.numero}`}</div><div className="mt-[3px] truncate font-mono text-[9px] font-semibold tracking-[0.06em] text-ink/60">{`${v.negocio.nombre} · ${del ? E2("ENVÍO", "DELIVERY") : E2("PARA RECOGER", "PICKUP")} · ${cuando}`.toUpperCase()}</div></div>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-4 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-x-10 lg:px-0 lg:pt-0">
          <div className="flex min-w-0 flex-col gap-3">
            {franja}
            {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
            {flash && <div role="status" className="rounded-[14px] bg-signal/[.16] px-3.5 py-3 text-[12.5px] font-bold text-open-text">{flash}</div>}
            {head}
            {v.rechazo && <div data-rechazo className="rounded-[14px] bg-pro/[.16] px-3.5 py-3 text-pretty text-[12.5px] font-bold leading-[1.45] text-ink">{E2("Motivo: ", "Reason: ")}{nm(v.rechazo)}.</div>}
            {v.extra > 0 && v.st === "confirmed" && <div data-mas-min className="rounded-[14px] bg-pro/[.16] px-3.5 py-3 text-pretty text-[12.5px] font-bold leading-[1.45] text-ink">{E2(`El negocio pidió ${v.extra} minutos más. Ahora: ${cuando}${v.win ? `, llega antes de las ${v.win}` : ""}.`, `The business asked for ${v.extra} more minutes. Now: ${cuando}${v.win ? `, arrives before ${v.win}` : ""}.`)}</div>}
            {aviso}
            {alc && <AvisoEstadoAlcohol a={alc} es={es} />}
            {/* 9n · El repartidor en el mapa, desde «Recogí» hasta que entrega (el servidor decide si se ve). */}
            {ruta && del && v.st === "confirmed" ? <MapaVivo pedido={v.numero} es={es} repartidor={rep} /> : null}
            {conDD}{reparto}{props}{mas}{pideOtra}{noMas}{lineas}<div className="lg:hidden">{dinero}</div><div className="lg:hidden">{acts}</div>
          </div>
          <div className="flex flex-col gap-3 lg:sticky lg:top-6"><div className="grid">{noEnt && alc ? <PasosAlcoholNoEntregado a={alc} es={es} enviado="" /> : cierre || !vivo ? null : <OrderTracker steps={pasos} />}</div><div className="hidden lg:block">{dinero}</div><div className="hidden lg:block">{acts}</div></div>
        </div>
      </div>
    </div>
  );
}
