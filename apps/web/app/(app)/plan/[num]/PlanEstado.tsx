"use client";
/* APP-NEG-HOGAR-PLAN-ESTADO (diseño neg-hogar-plan.js › planStatus): plan activo · en pausa · cancelado; las próximas
   visitas, qué incluye, cómo se cobra (y lo cobrado), tu plan, y saltar la próxima · pausar un mes · cancelar · reanudar ·
   cambiar la tarjeta (si el banco la rechazó). */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type ComponentType, type ReactNode } from "react";
import type { PlanVista } from "@/lib/planes";
import { SE_COBRA, lineaCobro, proximoCobro } from "@/lib/plan-cobro-texto";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../pago/MetodoPago";
import { planAccion } from "./acciones";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { enFrase } from "@tolatino/ui/limpio-frase";

// La vista con el estilo nuevo (cliente.limpio): se pide solo con el interruptor encendido.
const PlanLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.PlanLimpio), { loading: () => null });
const TarjetasLimpias = dynamic(() => import("../../pago/limpio/Tarjetas").then((m) => m.TarjetasLimpias), { loading: () => null });
type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
import { usd as dinero } from "@/lib/dinero-comun";
import { conRed } from "@/lib/con-red";
const DL = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const MO = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const ORD = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("1.er", "1st"), E2("2.º", "2nd"), E2("3.er", "3rd"), E2("4.º", "4th")]; };
const hL = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});

export function PlanEstado({ p, es, pago, franja, bajo = false, dib = null }: { dib?: ReactNode /* cliente.limpio: el dibujo; sin él, la pantalla de siempre */; p: PlanVista; es: boolean; bajo?: boolean; franja?: ReactNode; pago: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [flash, setFlash] = useState<string | null>(bajo ? E2(`El precio bajó mientras lo elegías: tu plan quedó en ${dinero(p.precio)} al mes.`, `The price went down while you were choosing: your plan is ${dinero(p.precio)} a month.`) : null), [confirmar, setConfirmar] = useState(false), [pagado, setPagado] = useState<"saltar" | "pausar" | null>(null), [hoja, setHoja] = useState(false);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []);
  const fL = (f: string) => { const d = new Date(`${f}T12:00:00Z`); return es ? `${DL(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MO(es)[d.getUTCMonth()]}` : `${DL(es)[d.getUTCDay()]}, ${MO(es)[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const win = `${hL(p.win)}–${hL(p.win + 120)}`, nx = p.proximas[0]?.fecha ?? null, nxM = p.proximas[0]?.m ?? p.win, nxWin = `${hL(nxM)}–${hL(nxM + 120)}`; // la hora de ESA visita: pudo cambiarla
  const enPie = p.vuelve ? p.proximas.find((v) => v.cita)?.fecha ?? null : null; // HOG-6 · en pausa solo queda en pie la que ya se pagó
  const hacer = async (que: "saltar" | "pausar" | "reanudar" | "cancelar" | "tarjeta", ok: string, pm?: string) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await conRed(() => planAccion(p.numero, que, pm));
    setOcupado(false); setConfirmar(false); setPagado(null);
    if (r.ok) { const din = "dinero" in r ? r.dinero : undefined; const dicho = "dicho" in r ? r.dicho : undefined; setFlash(dicho ? (es ? dicho.es : dicho.en) : din ? `${ok}. ${es ? din.es : din.en}` : ok); setTimeout(() => setFlash(null), din || dicho ? 9000 : 3200); refrescar(router); } else setError(es ? r.msg.es : r.msg.en);
  };
  // KG + JP · Con la visita ya pagada (y a tiempo) primero se dice, con los dos caminos; el servidor decide lo demás.
  const B = p.botones, quita = (que: "saltar" | "pausar", ok: string) => (B?.pagada && B.cita && !B.tarde ? setPagado(que) : void hacer(que, ok));
  const banco = p.st === "paused" && !p.espera && p.fallos >= 3;
  // KG + JP, pieza 6 · Con visita cada mes: cuándo se cobra y el próximo cobro (el dato), o por qué hoy no hay. Meses fijos, como siempre.
  const mensual = !p.meses?.length, linea = mensual ? nm(lineaCobro(p.cobro)) : "", conDia = mensual && p.cobro.conFilas;
  const puesta = p.proximas.find((v) => v.cita)?.fecha ?? null; // HGR-32
  // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · El cobro del mes esperando que lo confirmes con tu banco: «Confirmar con mi banco»
  // lleva a la hoja (la del aviso). Y lo que no pasó lo dice como pasó: el banco lo rechazó, o no se confirmó con tu banco (sinVerificar).
  const H: Record<PlanVista["st"], [string, string, string, string, string, string]> = {
    active: p.banco ? ["card", "bg-action/10", "var(--tl-action)", E2("CONFIRMA CON TU BANCO", "CONFIRM WITH YOUR BANK"), E2("Tu banco pide confirmar el cobro de tu plan", "Your bank asks you to confirm your plan charge"),
      E2(`Para cobrar ${dinero(p.banco.monto)} de este mes, confírmalo con tu banco en las próximas ${Math.max(1, Math.round(p.banco.min / 60))} h; si no, no se cobra nada y te avisamos lo que sigue con tu plan.`, `To charge ${dinero(p.banco.monto)} for this month, confirm it with your bank within the next ${Math.max(1, Math.round(p.banco.min / 60))} h; otherwise nothing is charged and we let you know what happens next with your plan.`)]
      : ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("PLAN ACTIVO", "PLAN ACTIVE"), nx ? `${E2("Próxima visita: ", "Next visit: ")}${fL(nx)}` : "",
      `${nxWin} · ${conDia ? `${E2(`${dinero(p.precio)} al mes.`, `${dinero(p.precio)} a month.`)} ${linea}` : E2(`${dinero(p.precio)} al mes, el mismo día.`, `${dinero(p.precio)} a month, same day.`)} ${p.cobros.some((c) => c.devuelto < c.monto) ? "" : p.cobros.length ? E2("Lo cobrado se devolvió.", "What was charged was refunded.") : E2("Hoy no se cobró nada.", "Nothing charged today.")}${p.sinTarjeta ? E2(" Tu plan no tiene tarjeta: elige una para que siga.", " Your plan has no card: choose one so it continues.") : !p.fallos ? "" : p.sinVerificar ? E2(` El último cobro no se confirmó con tu banco: lo intentamos otra vez el ${p.reintento ? fL(p.reintento) : ""}.`, ` The last charge was not confirmed with your bank: we retry on ${p.reintento ? fL(p.reintento) : ""}.`)
        : E2(` Tu banco rechazó el último cobro: lo intentamos otra vez el ${p.reintento ? fL(p.reintento) : ""}.`, ` Your bank declined the last charge: we retry on ${p.reintento ? fL(p.reintento) : ""}.`)}`],
    // 29 nov (LAUNCH 9q, 0249) · En espera porque el negocio no tiene su cuenta de cobro: no es su banco ni su tarjeta, y no tiene que hacer nada.
    paused: p.espera ? ["clock", "bg-pro/20", "var(--tl-pro-ink)", E2("EN ESPERA", "ON HOLD"), E2("El negocio todavía no puede cobrar tu plan", "The business cannot charge your plan yet"),
      E2(`${p.negocio.nombre} no ha conectado su cuenta para recibir pagos en la app. No se cobró nada y no hay visitas mientras tanto. No tienes que hacer nada: el plan sigue solo cuando la conecte y te avisamos.`, `${p.negocio.nombre} has not connected its account to receive payments in the app. Nothing was charged and there are no visits meanwhile. You do not need to do anything: the plan continues by itself once they connect it and we will let you know.`)]
      : p.parado ? ["clock", "bg-pro/20", "var(--tl-pro-ink)", E2("EN PAUSA", "PAUSED"), nx ? `${E2("Visita ya pagada: ", "Visit already paid: ")}${fL(nx)}` : E2("Tu plan está en pausa", "Your plan is paused"), E2(p.parado.es, p.parado.en)]
      : ["clock", "bg-pro/20", "var(--tl-pro-ink)", E2("EN PAUSA", "PAUSED"), banco ? (p.sinTarjeta ? E2("Sin tarjeta: elige una", "No card: choose one") : p.sinVerificar ? E2("El cobro no se confirmó con tu banco", "The charge was not confirmed with your bank") : E2("Tu banco rechazó el cobro", "Your bank declined the charge")) : p.vuelve ?? nx ? `${E2("Vuelve el ", "Resumes ")}${fL((p.vuelve ?? nx)!)}` : "",
      banco ? (puesta ? E2(`Cambia la tarjeta y el plan sigue. Tu visita del ${fL(puesta)} sigue puesta.`, `Change the card and the plan continues. Your visit on ${fL(puesta)} is still booked.`) : E2("Cambia la tarjeta y el plan sigue. Mientras, no hay visitas ni cobros.", "Change the card and the plan continues. Meanwhile, no visits or charges.")) : enPie ? E2(`Tu visita del ${fL(enPie)} ya está pagada y sigue en pie. Después no hay visita ni cobro hasta que vuelva.`, `Your visit on ${fL(enPie)} is already paid for and still stands. After that, no visit or charge until it resumes.`) : E2("Este mes no se cobra ni hay visita.", "No charge and no visit this month.")],
    cancelled: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), E2("Ya no tienes este plan", "You no longer have this plan"), `${E2("No se cobra el mes siguiente.", "Next month is not charged.")}${p.cobros.length ? E2(` Cobrado en total: ${dinero(p.cobros.reduce((n, c) => n + c.monto - c.devuelto, 0))}.`, ` Total charged: ${dinero(p.cobros.reduce((n, c) => n + c.monto - c.devuelto, 0))}.`) : ""}`],
  };
  const h = H[p.st];
  const steps = [{ label: E2("Empezaste", "Started"), time: p.empezo, state: "done" }, { label: E2("Primera visita", "First visit"), time: "", state: p.visitas > 0 ? "done" : "current" }, { label: E2("Cada mes", "Every month"), time: "", state: p.visitas > 1 ? "done" : p.visitas > 0 ? "current" : "next" }];
  const dia = p.meses ? E2(`${ORD(es)[p.nth - 1]} ${DL(es)[p.dow]} de ${p.meses.map((m) => MO(es)[m - 1]).join(" y ")}`, `${ORD(es)[p.nth - 1]} ${DL(es)[p.dow]} of ${p.meses.map((m) => MO(es)[m - 1]).join(" and ")}`) : E2(`El ${ORD(es)[p.nth - 1]} ${DL(es)[p.dow]} de cada mes`, `The ${ORD(es)[p.nth - 1]} ${DL(es)[p.dow]} of each month`);
  // Meses fijos: ninguna visita se salta (el servidor tampoco lo acepta: planes.ts › planCliente); la que ya está puesta se cambia de día en su cita.
  const fija = p.meses?.length ? p.proximas.find((x) => x.cita)?.cita ?? null : null;
  const acts: [string, string, () => void][] = p.st === "active" ? [...(p.meses?.length ? (fija ? [["calendar", E2("Cambiar el día", "Change the day"), () => router.push(`/cita/${fija}`)] as [string, string, () => void]] : [])
      : [["calendar", E2("Saltar la próxima", "Skip the next one"), () => quita("saltar", E2("Listo: esa visita no va y ese mes no se cobra", "Done: that visit is skipped and not charged"))] as [string, string, () => void]]),
    // 23 dic · Con visitas en meses fijos no se ofrece (el servidor tampoco la acepta: planes.ts › planCliente).
    ...(p.meses?.length ? [] : [["clock", E2("Pausar un mes", "Pause one month"), () => quita("pausar", E2("Listo: plan en pausa un mes", "Done: plan paused one month"))] as [string, string, () => void]]), ["close", E2("Cancelar el plan", "Cancel the plan"), () => setConfirmar(true)]]
    : p.st === "paused" ? [...(p.razon === "negocio" || p.razon === "servicio" || banco || p.espera ? [] : [["check", E2("Reanudar", "Resume"), () => void hacer("reanudar", E2("Listo: plan activo otra vez", "Done: plan active again"))] as [string, string, () => void]]), ["close", E2("Cancelar el plan", "Cancel the plan"), () => setConfirmar(true)]]
      : [["calendar", E2("Empezar otra vez", "Start again"), () => router.push(`/n/${p.negocio.id}?tab=svc`)]];
  const volver = () => volverA(router, `/n/${p.negocio.id}?tab=svc`), confirmaBanco = () => router.push(`/pago/verificar?pi=${encodeURIComponent(p.banco!.pi)}`), cancelarYa = () => void hacer("cancelar", E2("Listo: plan cancelado", "Done: plan cancelled"));
  const pideTarjeta = (((banco || p.fallos > 0) && !p.razon) || p.sinTarjeta) && !p.banco && !p.espera && p.st !== "cancelled" && pago, tarjetaB = p.sinTarjeta ? E2("Elegir otra tarjeta", "Choose another card") : E2("Cambiar la tarjeta", "Change the card");
  // Lo que se dice, una sola vez para las dos vistas.
  const cancelaD = B ? E2(B.alCancelar.es, B.alCancelar.en) : p.alCancelar ? E2(p.alCancelar.es, p.alCancelar.en) : p.razon ? E2("No se te cobra más. Si el negocio ya no da servicio y pagaste una visita que no recibiste, te la devolvemos a tu tarjeta.", "You are not charged anymore. If the business no longer gives service and you paid for a visit you did not get, we refund it to your card.")
              : E2("No se cobra el mes siguiente y las visitas sin pagar se quitan. Lo ya cobrado no cambia: si tienes una visita pagada, sigue en pie.", "Next month is not charged and unpaid visits are removed. What was already charged does not change: a visit you already paid for still stands.");
  const cobroT = `${conDia && p.st !== "cancelled" ? `${nm(SE_COBRA)}. ` : ""}${nm(proximoCobro(p.cobro))}`, cobroD = p.sinTarjeta ? E2(`${dinero(p.precio)} cada mes. Sin tarjeta: elige una.`, `${dinero(p.precio)} monthly. No card: choose one.`) : E2(`${dinero(p.precio)} cada mes en tu ${p.tarjeta ?? "tarjeta"}${!mensual && p.proxCobro && p.st !== "cancelled" && !p.espera && !p.razon ? `; el próximo, el ${fL(p.proxCobro)}` : ""}.`, `${dinero(p.precio)} monthly on your ${p.tarjeta ?? "card"}${!mensual && p.proxCobro && p.st !== "cancelled" && !p.espera && !p.razon ? `; next on ${fL(p.proxCobro)}` : ""}.`);
  const pagadoD = B ? E2(`Tu visita del ${fL(B.dia!)} ya está pagada: ${dinero(B.monto)}. Cámbiala de día, o úsala el mes que viene: ese mes no se cobra.`, `Your visit on ${fL(B.dia!)} is already paid for: ${dinero(B.monto)}. Change its day, or use it next month: that month is not charged.`) : "", mesB = pagado === "pausar" ? E2("Pausar y usarla cuando vuelva", "Pause and use it when I am back") : E2("Usarla el mes que viene", "Use it next month");
  const fijoT = E2("En este plan no se salta la visita, porque la vas pagando cada mes: cámbiala de día, hasta 60 días después.", "On this plan a visit is not skipped, because you pay for it every month: change its day, up to 60 days later.");
  const datos = [[E2("CASA", "HOME"), p.casa ?? "—"], [E2("DÍA", "DAY"), `${dia} · ${win}`], ...(p.nota ? [[E2("QUÉ REVISAR", "WHAT TO CHECK"), `«${p.nota}»`]] : []), ...(p.acceso ? [[E2("CÓMO ENTRAR", "ACCESS"), p.acceso]] : [])] as [string, string][];
  const visitaT = (v: PlanVista["proximas"][number]) => `${cap(fL(v.fecha))} · ${v.m === undefined ? win : `${hL(v.m)}–${hL(v.m + 120)}`}`;
  const hojaTarjeta = hoja && pago ? (
    <MetodoPago es={es} tarjetas={tarjetas} sel={null} declinada={null} modo={pago.modo} pk={pago.pk} guardarSiempre nota={E2("El plan se cobra con esta tarjeta desde ahora.", "The plan is charged to this card from now on.")} {...(dib ? { Vista: TarjetasLimpias } : {})}
      onClose={() => setHoja(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setHoja(false); void hacer("tarjeta", E2(`Listo: el plan se cobra con ${tarjetaL(t)}`, `Done: the plan is charged to ${tarjetaL(t)}`), t.pm); }} />
  ) : null;
  if (dib) return <PlanLimpio es={es} numero={p.numero} negocio={p.negocio} servicio={nm(p.svc)} volver={volver} dibujo={dib} franja={p.razon !== "negocio" ? franja : null} flash={flash} error={error} estado={h[3]} color={h[2]} h1={cap(h[4])} d={h[5]} pasos={p.st === "cancelled" ? [] : steps}
    grande={p.banco && p.st === "active" ? { t: E2("Confirmar con mi banco", "Confirm with my bank"), al: confirmaBanco } : pideTarjeta ? { t: tarjetaB, al: () => setHoja(true) } : p.st === "cancelled" ? { t: acts[0]![1], al: acts[0]![2] } : null}
    visitas={p.proximas.map((v, i) => ({ id: v.cita ?? v.fecha, t: visitaT(v).replace(" · ", ", "), d: [i === 0 && p.st === "active" ? E2("Próxima", "Next") : null, v.repone ? E2("repone otra, sin costo", "makes up another, no cost") : `${dinero(p.precio)}${E2(" al mes", " a month")}`].filter(Boolean).join(", ").replace(/^./, (z) => z.toUpperCase()), ver: v.cita ? () => router.push(`/cita/${v.cita}`) : null }))}
    acciones={p.st === "cancelled" ? [] : acts.filter(([i]) => i !== "close").map(([i, t, al]) => ({ i: i === "calendar" ? "cal" as const : i === "clock" ? "hora" as const : "giro" as const, t, al }))}
    cancelar={p.st === "cancelled" ? null : { abre: E2("Cancelar el plan", "Cancel the plan"), d: cancelaD, abierto: confirmar, onAbre: setConfirmar, al: cancelarYa }}
    pagado={pagado && B ? { d: pagadoD, cita: () => router.push(`/cita/${B.cita}`), mes: mesB, alMes: () => void hacer(pagado, E2("Listo", "Done")), cerrar: () => setPagado(null) } : null} incluye={p.inc.map(nm)} cobro={mensual ? cobroT : null} cobroD={p.st === "cancelled" ? "" : cobroD}
    cobros={p.cobros.map((c) => ({ id: c.seq, k: E2(`Cobro ${c.seq}`, `Charge ${c.seq}`), v: dinero(c.monto), dev: c.devuelto ? E2(`devuelto ${dinero(c.devuelto)}`, `refunded ${dinero(c.devuelto)}`) : null }))}
    datos={datos.map(([k, v]) => [enFrase(k), v === "—" ? E2("Sin casa guardada", "No saved home") : v])} fijo={p.meses?.length && p.st === "active" ? fijoT : null} ocupado={ocupado} hojas={hojaTarjeta} />;
  return (
    <div data-screen-label="APP-NEG-HOGAR-PLAN-ESTADO" className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver al negocio", "Back to the business")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{nm(p.svc)}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${E2("PLAN #", "PLAN #")}${p.numero} · ${p.negocio.nombre}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {flash && <div role="status" className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{flash}</span></div>}
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <div data-screen-label="Plan · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${h[1]}`}><Icon name={h[0]} size={26} color={h[2]} strokeWidth={2.2} /></div>
          <div className="mt-[13px] font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <h1 className="m-0 mt-2 font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.04em]">{cap(h[4])}</h1>
          <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{h[5]}</p>
        </div>
        {p.razon !== "negocio" && franja}
        {p.banco && p.st === "active" && <div className="grid"><Button block icon="card" onClick={confirmaBanco}>{E2("Confirmar con mi banco", "Confirm with my bank")}</Button></div>}
        {pideTarjeta && <div className="grid"><Button block icon="card" onClick={() => setHoja(true)}>{tarjetaB}</Button></div>}
        <div className="grid"><OrderTracker steps={steps} /></div>
        {p.proximas.length > 0 && (
          <div className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("PRÓXIMAS VISITAS", "UPCOMING VISITS")}</div>
            <div className="mt-2.5 flex flex-col gap-2">{p.proximas.map((v, i) => (
              <button key={v.cita ?? v.fecha} type="button" disabled={!v.cita} onClick={() => v.cita && router.push(`/cita/${v.cita}`)} className="flex items-center gap-3 rounded-[14px] border border-ink/[.08] px-3 py-2.5 text-left">
                <span className="h-10 w-10 flex-none rounded-xl bg-photo-bg" style={fondo(p.negocio.foto, 40)} />
                <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{visitaT(v)}</span>
                  <span className="mt-0.5 block font-mono text-[9.5px] font-semibold text-ink/60">{`${i === 0 && p.st === "active" ? E2("PRÓXIMA · ", "NEXT · ") : ""}${v.repone ? E2("REPONE OTRA · SIN COSTO", "MAKES UP ANOTHER · NO COST") : `${dinero(p.precio)}${E2(" AL MES", " A MONTH")}`}`}</span></span>
                {v.cita && <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" />}</button>))}</div>
          </div>
        )}
        <div className="rounded-[18px] border border-ink/[.07] bg-white p-4">
          <div className="flex items-center gap-2.5"><span className="h-9 w-9 flex-none rounded-full bg-photo-bg" style={fondo(p.negocio.foto, 36)} />
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{`${E2("TU PLAN · ", "YOUR PLAN · ")}${p.negocio.nombre}`.toUpperCase()}</div></div>
          <p className="m-0 mt-3 text-pretty text-[13px] font-medium leading-[1.55]">{E2("Si algo necesita más tiempo o piezas, te piden tu OK antes.", "If something needs more time or parts, they ask your OK first.")}</p>
          {p.inc.length > 0 && <div className="mt-3.5"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("INCLUYE", "INCLUDES")}</div>
            <div className="mt-2 flex flex-col gap-1.5">{p.inc.map((t) => <div key={t.es} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/75"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" strokeWidth={2.2} /></span>{nm(t)}</div>)}</div></div>}
          <div className="mt-3.5"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("CÓMO SE COBRA", "HOW YOU ARE CHARGED")}</div>
            <div className="mt-2 flex flex-col gap-1.5 text-[12.5px] font-medium leading-[1.45] text-ink/70">
              {mensual && <div data-pieza="plan-cobro" className="font-bold text-ink">{cobroT}</div>}
              <div>{cobroD}</div>
              <div>{E2("Si llegan y no hay nadie, esa visita se repone una vez al mes sin costo. La siguiente cuenta como hecha.", "If they arrive and nobody is home, that visit is made up once a month at no cost. The next one counts as done.")}</div>
              <div>{E2("Lo que pase de lo incluido se cotiza aparte y solo se hace con tu OK.", "Anything beyond what is included is quoted separately and only done with your OK.")}</div>
              {p.cobros.map((c) => <div key={c.seq} className="flex justify-between gap-3 font-mono text-[10.5px] font-semibold text-ink/60"><span>{E2(`COBRO ${c.seq}`, `CHARGE ${c.seq}`)}</span><span>{c.devuelto ? `${dinero(c.monto)} · ${E2(`DEVUELTO ${dinero(c.devuelto)}`, `REFUNDED ${dinero(c.devuelto)}`)}` : dinero(c.monto)}</span></div>)}
            </div></div>
        </div>
        <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="border-b border-ink/[.07] px-[15px] py-3 font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU PLAN", "YOUR PLAN")}</div>
          <div className="px-[15px] py-0.5">
            {datos.map(([k, v], n) => (
              <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-pretty text-right text-[13px] font-semibold leading-[1.45]">{v}</span></div>))}
          </div>
        </div>
        {!!p.meses?.length && p.st === "active" && <p data-pieza="plan-fijo-dia" className="m-0 text-pretty text-[12.5px] leading-[1.55] text-ink/65">{fijoT}</p>}
        <div className="grid grid-cols-2 gap-2">{acts.map(([icon, l, on]) => <div key={l} className="grid"><Button variant="secondary" size="md" icon={icon} disabled={ocupado} onClick={on}>{l}</Button></div>)}
          <div className="grid"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${p.negocio.id}`)}>{E2("Mensaje", "Message")}</Button></div></div>
      </div>
      {confirmar && (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => setConfirmar(false)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={E2("¿Cancelar el plan?", "Cancel the plan?")} className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-5 pb-7 pt-6 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("¿Cancelar el plan?", "Cancel the plan?")}</div>
            <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{cancelaD}</p>
            <div className="mt-5 flex flex-col gap-2">
              <div className="grid"><Button variant="danger" disabled={ocupado} onClick={cancelarYa}>{E2("Sí, cancelar", "Yes, cancel")}</Button></div>
              <div className="grid"><Button variant="secondary" onClick={() => setConfirmar(false)}>{E2("No, mantenerlo", "No, keep it")}</Button></div>
            </div>
          </div>
        </div>
      )}
      {pagado && B && (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => setPagado(null)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" data-pieza="plan-dos-caminos" aria-label={E2("Ya pagaste este mes", "You already paid for this month")} className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-5 pb-7 pt-6 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("Ya pagaste este mes", "You already paid for this month")}</div>
            <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{pagadoD}</p>
            <div className="mt-5 flex flex-col gap-2">
              <div className="grid"><Button icon="calendar" onClick={() => router.push(`/cita/${B.cita}`)}>{E2("Cambiar de día", "Change the day")}</Button></div>
              <div className="grid"><Button variant="secondary" icon="clock" disabled={ocupado} onClick={() => void hacer(pagado, E2("Listo", "Done"))}>{mesB}</Button></div>
              <div className="grid"><Button variant="secondary" onClick={() => setPagado(null)}>{E2("No, mantenerla", "No, keep it")}</Button></div>
            </div>
          </div>
        </div>
      )}
      {hojaTarjeta}
    </div>
  );
}
