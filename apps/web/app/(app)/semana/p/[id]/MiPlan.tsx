"use client";
/* C-10 (dibujos semana-mia, aviso, cobrada, tarjeta, dos, pausar, sigue, precio, devuelta y terminado) · El plan de quien se apuntó. Comparado (BU): CookUnity (saltar o cambiar hasta el corte, pausa de
   hasta 8 semanas) y HelloFresh (la semana saltada queda marcada). Qué se puede hacer lo decide el servidor; aquí solo se enseña. */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { conRed } from "@/lib/con-red";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { NOMBRES, type Clave } from "@/lib/dieta";
import { diaTexto, horaPared } from "@/lib/encargos-comun";
import type { MiPlan as Plan, SemanaMia } from "@/lib/semana";
import { PAUSA_MAX, PORQUE, textoAcepto } from "@/lib/semana-comun";
import { Encabezado } from "../../../pastel/piezas";
import { Marco } from "../../../venta/[enlace]/Marco";
import { Aviso, Button, caja, Foto, K, QtyStepper, tx } from "../../../venta/[enlace]/piezas";
import { aceptarNuevo, otraTarjeta, pagarSemana, pausarPlan, ponerSemana, saltarSemana, seguirPlan, terminar } from "../../acciones";
import { conCentavos, plata, sinPuntos } from "../../../limpio/dinero";
import { tarjetaL, type Tarjeta } from "../../../pago/MetodoPago";
import type { DatosPlan } from "../../limpio/Plan";
import { fecha, fechaL, momentoL, momentoLas, FilaTarjeta, FOTO_SEMANA, HojaTarjeta, Lleva, momento, nombreSemana, platosSemana, Suelto, useHacer, type Pago } from "../../piezas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Tag } = UI as unknown as Record<"Tag", ComponentType<any>>;

const PlanLimpio = dynamic(() => import("../../limpio/Plan").then((m) => m.PlanLimpio), { loading: () => null });
const CabPlan = dynamic(() => import("../../limpio/Plan").then((m) => m.CabPlan), { loading: () => null });
const Confirmar = dynamic(() => import("../../limpio/Plan").then((m) => m.Confirmar), { loading: () => null });

export function MiPlan({ p, pago, es, hoy, manana, limpio }: { p: Plan; pago: Pago; es: boolean; hoy: string; manana: string; limpio: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), desk = useAncho() >= 1024, n = p.negocio.nombre;
  const { ocupado, aviso, setAviso, hacer, router } = useHacer(es, `/semana/p/${p.id}`);
  const [pausando, setPausando] = useState(false), [cuantas, setCuantas] = useState(limpio ? 2 : 3), [seguro, setSeguro] = useState(false);
  const [hoja, setHoja] = useState<"cambiar" | "seguir" | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [pausando, p.estado]);

  const vivas = p.semanas.filter((s) => s.dia >= hoy), activo = p.estado === "activo";
  const abierta = (s: SemanaMia) => s.estado === "abierta" && !s.cerrada && !!s.caja;
  const esta = activo ? vivas.find((s) => s.estado === "por_cobrar") ?? vivas.find((s) => (s.estado === "cobrada" && !s.devuelta) || abierta(s)) ?? null : null;
  const pagadas = vivas.filter((s) => s.estado === "cobrada" && !s.devuelta);
  const devuelta = vivas.find((s) => s.devuelta) ?? null;
  const siguiente = vivas.find(abierta) ?? null;
  const mi = () => router.push(`/semana/p/${p.id}/menu/${esta?.caja}`);
  const menuDe = (s: SemanaMia) => router.push(`/semana/p/${p.id}/menu/${s.caja}`);
  const boton = (l: string, on: () => void, variant = "action", icon?: string) => limpio ? <button type="button" className={variant === "action" ? "lc-gde" : "lc-b2"} disabled={ocupado} onClick={on}>{l}</button> : <Button variant={variant} block icon={icon} disabled={ocupado} onClick={on}>{l}</Button>;
  // Con la vista nueva la cabecera es otra, con los mismos textos y botones; la foto solo se ve en la primera (semana.css). Se escoge el componente, no se crea uno en cada pintada.
  const Cab = (limpio ? CabPlan : Encabezado) as typeof CabPlan, deQuien = limpio ? { de: E2(`${n}, ${p.dias} platos`, `${n}, ${p.dias} meals`), foto: FOTO_SEMANA } : {};
  const total = esta?.total || p.paga?.total || p.tope;
  // Comida y «Servicio e impuesto» salen de la misma cuenta que el total: lo máximo que aceptó (tope) no es lo que se cobra.
  const cuenta = (x: { cents: number; total: number } | null | undefined) => (x?.total ? { kv: [[E2("Comida", "Food"), plata(x.cents)], [E2("Servicio e impuesto", "Service and tax"), plata(x.total - x.cents)]] as [string, string][], total: ["Total", plata(x.total)] as [string, string] } : { kv: [[E2("Comida", "Food"), plata(p.cents)]] as [string, string][], total: null });

  const escribir = <div className="flex">{boton(E2("Escribir al negocio", "Message the business"), () => router.push(`/cuenta/mensajes/${p.negocio.id}`), "secondary", "chat")}</div>;
  const filaTarjeta = pago ? <FilaTarjeta es={es} t={p.tarjeta ? { marca: p.tarjeta.marca, ultimos4: p.tarjeta.l4 } : null} off={ocupado} on={() => setHoja("cambiar")} /> : null;
  const tuPlan = (
    <div className={caja}><div className="flex items-center gap-3"><Foto src={FOTO_SEMANA} w={160} className="size-[60px] flex-none rounded-[14px]" /><div className="min-w-0 flex-1"><div className="text-[14px] font-bold">{platosSemana(p.dias, es)}</div>
      <div className="mt-0.5 text-[12.5px] font-medium text-ink/60">{E2(`${usd(p.cents)} a la semana`, `${usd(p.cents)} a week`)}</div></div></div></div>);
  const pagoCaja = filaTarjeta ? <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div><div className="mt-[11px]">{filaTarjeta}</div></div> : null;
  const hojaT = hoja && pago ? <HojaTarjeta es={es} pago={pago} sel={p.pm} total={total} onClose={() => setHoja(null)}
    onUsar={(t) => { const q = hoja; setHoja(null); void hacer(() => conRed(() => (q === "seguir" ? seguirPlan(p.id, t.pm) : otraTarjeta(p.id, t.pm)), { repetible: true })); }} /> : null;
  const yaPagadas = pagadas.length ? E2(` ${pagadas.map((s) => `La semana del ${fecha(s.dia, true)}`).join(" y ")} ya ${pagadas.length > 1 ? "están pagadas" : "está pagada"}: la recoges igual.`,
    ` ${pagadas.map((s) => `The week of ${fecha(s.dia, false)}`).join(" and ")} ${pagadas.length > 1 ? "are" : "is"} already paid: you still pick it up.`) : "";
  const fin = () => void hacer(() => conRed(() => terminar(p.id), { repetible: true })).then((r) => { if (r) setSeguro(false); });
  const DIA = (es ? ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]), corteL = (esta ?? p.semanas[0])?.corte ?? p.sigue?.corte ?? null;
  const dowL = corteL ? DIA[new Date(`${corteL.slice(0, 10)}T12:00:00Z`).getUTCDay()]! : null, cadaL = dowL ? E2(`Se cobra ahí cada ${dowL}`, `It’s charged there every ${dowL}`) : E2("Se cobra ahí cada semana", "It’s charged there every week");
  const tarjetaLc: DatosPlan["tarjeta"] = pago ? { t: p.tarjeta ? sinPuntos(tarjetaL({ marca: p.tarjeta.marca, ultimos4: p.tarjeta.l4 } as Tarjeta)) : E2("Sin tarjeta", "No card"), d: cadaL, accion: p.tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add"), on: () => setHoja("cambiar") } : null;
  const base = (pantalla: string) => ({ es, pantalla, titulo: nombreSemana(es), volver: () => volverA(router, "/cuenta/pedidos"), atras: E2("Mis pedidos", "My orders"), aviso, ocupado, escribir: () => router.push(`/cuenta/mensajes/${p.negocio.id}`), cobrando: null, listas: [], semanas: [], pausar: null, terminar: null, deci: null, pausa: null, lado: null,
    tarjeta: null, confirmar: seguro ? <Confirmar es={es} extra={yaPagadas} ocupado={ocupado} si={fin} no={() => setSeguro(false)} /> : null,
    hoja: hoja && pago ? { pago, sel: p.pm, nota: E2(`Se cobra cada semana: ${usd(total)}.`, `Charged every week: ${usd(total)}.`), cerrar: () => setHoja(null), usar: (t: Tarjeta) => { const q = hoja; setHoja(null); void hacer(() => conRed(() => (q === "seguir" ? seguirPlan(p.id, t.pm) : otraTarjeta(p.id, t.pm)), { repetible: true })); } } : null });
  const confirmar = seguro ? (
    <div role="alertdialog" aria-label={E2("Terminar mi plan", "End my plan")} className={caja}>
      <div className="text-[14px] font-bold">{E2("¿Terminar tu plan?", "End your plan?")}</div>
      <p className="m-0 mt-1.5 text-[12.5px] font-medium leading-[1.5] text-ink/75">{E2("No se te cobra más.", "You won’t be charged again.")}{yaPagadas}</p>
      <div className="mt-1 flex items-center justify-center gap-5"><Suelto rojo off={ocupado} on={fin}>{E2("Sí, terminar", "Yes, end it")}</Suelto><Suelto on={() => setSeguro(false)}>{E2("Dejarlo", "Keep it")}</Suelto></div>
    </div>) : null;
  const pintar = (izq: ReactNode, der: ReactNode, principal: ReactNode, pantalla: string) => (
    <>
      <Marco es={es} pantalla={pantalla} titulo={nombreSemana(es)} sub={n} volver={() => volverA(router, "/cuenta/pedidos")} atras={E2("Mis pedidos", "My orders")} izq={izq} der={<>{der}</>} barra={desk ? undefined : principal || undefined} />
      {hojaT}{aviso ? <Aviso msg={aviso} /> : null}
    </>);

  // La hoja de pausar de la vista nueva va encima del plan; la de hoy es su propia pantalla.
  if (pausando && activo && !limpio) {
    const ini = siguiente?.dia ?? null, fin = ini ? new Date(Date.parse(`${ini}T12:00:00Z`) + 7 * 86_400_000 * (cuantas - 1)).toISOString().slice(0, 10) : null;
    const b = boton(E2(cuantas === 1 ? "Pausar 1 semana" : `Pausar ${cuantas} semanas`, cuantas === 1 ? "Pause for 1 week" : `Pause for ${cuantas} weeks`), () => void hacer(() => conRed(() => pausarPlan(p.id, cuantas), { repetible: true })).then((r) => { if (r) setPausando(false); }));
    return (
      <>
        <Marco es={es} pantalla="SEMANA-PAUSAR" titulo={E2("Pausar", "Pause")} sub={n} volver={() => setPausando(false)} atras={nombreSemana(es)}
          izq={<><div className={`${caja} flex items-center justify-between gap-4`}><div><div className="text-[14px] font-bold">{E2("¿Cuántas semanas?", "How many weeks?")}</div><div className="mt-0.5 text-[12px] font-medium text-ink/60">{E2(`Hasta ${PAUSA_MAX}`, `Up to ${PAUSA_MAX}`)}</div></div>
              <QtyStepper value={cuantas} onDec={() => setCuantas((x) => Math.max(1, x - 1))} onInc={() => setCuantas((x) => Math.min(PAUSA_MAX, x + 1))} decLabel={E2("Menos semanas", "Fewer weeks")} incLabel={E2("Más semanas", "More weeks")} /></div>
            <Cab {...deQuien} k={E2("SIN COMIDA NI COBROS", "NO MEALS, NO CHARGES")} t={!ini || !fin ? E2("Desde la próxima semana", "Starting next week") : cuantas === 1 ? E2(`La semana del ${fecha(ini, true)}`, `The week of ${fecha(ini, false)}`) : E2(`Del ${fecha(ini, true)} al ${fecha(fin, true)}`, `${fecha(ini, false)} to ${fecha(fin, false)}`)}
              s={E2("Al terminar te preguntamos si sigues. Si no respondes, no se cobra nada.", "When it ends, we ask if you want to continue. If you don’t reply, nothing is charged.")} /></>}
          der={null} barra={b} />
        {aviso ? <Aviso msg={aviso} /> : null}
      </>);
  }

  if (p.estado === "terminado") {
    const b = p.ofrece ? boton(E2("Volver a apuntarme", "Sign up again"), () => router.push(`/semana/${p.negocio.id}`)) : null;
    if (limpio) return <PlanLimpio {...base("SEMANA-TERMINADO")} confirmar={null} deci={b} cabs={<Cab {...deQuien} k={E2("TERMINADO", "ENDED")} t={E2("Tu plan terminó", "Your plan ended")} s={E2("Ya no se te cobra más.", "You won’t be charged again.") + yaPagadas} />}
      listas={pagadas.map((s) => ({ key: s.semana, t: E2("Lo que llevas", "What you’re getting"), platos: s.platos, ver: s.numero ? () => router.push(`/pedido/${s.numero}`) : null }))} />;
    return pintar(<><Cab {...deQuien} k={E2("TERMINADO", "ENDED")} t={E2("Ya no se te cobra más", "You won’t be charged again")} s={yaPagadas.trim() || E2("Tu plan terminó.", "Your plan ended.")} />{tuPlan}
      {pagadas.map((s) => <div key={s.semana} className="flex flex-col gap-3"><Lleva es={es} t={E2("Lo que llevas", "What you’re getting")} platos={s.platos} />{s.numero ? <div className="grid">{boton(E2("Ver el pedido", "See the order"), () => router.push(`/pedido/${s.numero}`), "secondary")}</div> : null}</div>)}</>,
    <>{desk && b ? <div className="grid">{b}</div> : null}{escribir}</>, b, "SEMANA-TERMINADO");
  }

  const terminarS = seguro ? null : <Suelto rojo on={() => setSeguro(true)}>{E2("Terminar mi plan", "End my plan")}</Suelto>;
  if (p.estado === "detenido" || p.estado === "pausa") {
    const det = p.estado === "detenido", s = p.sigue;
    const primera = s ? E2(`La primera es para el ${fecha(s.dia, true)} y se cobra el ${momento(s.corte, true)}. `, `The first one is for ${fecha(s.dia, false)}, charged ${momento(s.corte, false)}. `) : "";
    const b = det ? (pago ? boton(E2("Seguir con otra tarjeta", "Continue with another card"), () => setHoja("seguir")) : null) : boton(p.pregunta ? E2("Sí, seguir", "Yes, continue") : E2("Seguir ahora", "Continue now"), () => void hacer(() => conRed(() => seguirPlan(p.id, null), { repetible: true })), p.pregunta ? "action" : "secondary");
    const cab = det
      ? <Cab {...deQuien} k={E2("EN PAUSA", "ON HOLD")} t={E2("Pausamos tu plan", "We put your plan on hold")} s={E2("Tu tarjeta no pasó dos semanas seguidas. No debes nada y no se cobra más hasta que pongas una que funcione.", "Your card was declined two weeks in a row. You owe nothing, and nothing else is charged until you add one that works.")} />
      : p.pregunta
        ? <Cab {...deQuien} k={E2("TERMINÓ TU PAUSA", "YOUR PAUSE ENDED")} t={E2("¿Sigues con tu comida?", "Want your meals back?")} s={`${primera ? E2("Si sigues: ", "If you continue: ") : ""}${primera}${E2("Si no respondes, no se cobra nada.", "If you don’t reply, nothing is charged.")}`} />
        : <Cab {...deQuien} k={E2("EN PAUSA", "PAUSED")} t={p.pausa ? E2(`En pausa hasta el ${fecha(p.pausa, true)}`, `Paused until ${fecha(p.pausa, false)}`) : E2("Sin comida ni cobros", "No meals, no charges")} s={E2("Al terminar te preguntamos si sigues. Si no respondes, no se cobra nada.", "When it ends, we ask if you want to continue. If you don’t reply, nothing is charged.")} />;
    const primeraL = s ? E2(` Si sigues, la primera es para el ${fechaL(s.dia, true)} y se cobra el ${momentoLas(s.corte, true)}.`, ` If you continue, the first one is for ${fechaL(s.dia, false)}, charged ${momentoLas(s.corte, false)}.`) : "";
    const cabL = det ? cab : p.pregunta ? <Cab {...deQuien} k="" t={E2("¿Sigues con tu comida?", "Want your meals back?")} s={`${E2("Terminó tu pausa. Si no respondes, no se cobra nada.", "Your pause ended. If you don’t reply, nothing is charged.")}${primeraL}`} />
      : <Cab {...deQuien} k="" t={p.pausa ? E2(`En pausa hasta el ${fechaL(p.pausa, true)}`, `Paused until ${fechaL(p.pausa, false)}`) : E2("En pausa", "Paused")} s={E2("Sin comida ni cobros. Al terminar te preguntamos si sigues.", "No meals, no charges. When it ends, we ask if you want to continue.")} />;
    const siL = det ? b : <button type="button" className="lc-gde" disabled={ocupado} onClick={() => void hacer(() => conRed(() => seguirPlan(p.id, null), { repetible: true }))}>{p.pregunta ? E2("Sí, seguir", "Yes, continue") : E2("Seguir ahora", "Continue now")}</button>;
    if (limpio) return <PlanLimpio {...base(det ? "SEMANA-DOS" : "SEMANA-PAUSA")} cabs={cabL} deci={<>{siL}{p.pregunta ? <button type="button" className="lc-b2" disabled={ocupado} onClick={() => setSeguro(true)}>{E2("No, terminar", "No, end it")}</button> : null}</>} tarjeta={det ? null : tarjetaLc} terminar={{ etiqueta: E2("Terminar mi plan", "End my plan"), on: () => setSeguro(true) }}
      listas={pagadas.map((x) => ({ key: x.semana, t: E2(`Ya pagada: ${fecha(x.dia, true)}`, `Already paid: ${fecha(x.dia, false)}`), platos: x.platos, ver: null }))}
      lado={{ t: E2(`${p.dias} platos`, `${p.dias} meals`), ...cuenta(p.paga), notas: [] }} />;
    return pintar(<>{cab}{tuPlan}{pagoCaja}{pagadas.map((x) => <Lleva key={x.semana} es={es} t={E2(`Ya pagada: ${fecha(x.dia, true)}`, `Already paid: ${fecha(x.dia, false)}`)} platos={x.platos} />)}</>,
      <div className="grid gap-2">{desk && b ? b : null}{escribir}{confirmar}{terminarS}</div>, b, det ? "SEMANA-DOS" : "SEMANA-PAUSA");
  }

  // Activo. Primero lo que pide una respuesta (precio, total, tarjeta, platos) y después la semana que viene.
  const sem = esta, rechazada = sem?.estado === "por_cobrar" && !!sem.otra, puede = !!sem && abierta(sem), falta = puede ? sem.falta : null;
  const pronto = puede && sem.corte <= manana;
  const precio = p.precio ? (
    <Cab {...deQuien} k={E2("CAMBIO DE PRECIO", "PRICE CHANGE")} t={E2(`De ${usd(p.precio.antes)} a ${usd(p.precio.ahora)} desde el ${fecha(p.precio.dia, true)}`, `From ${usd(p.precio.antes)} to ${usd(p.precio.ahora)} starting ${fecha(p.precio.dia, false)}`)}
      s={`${p.precio.termina ? E2("Solo cambia si lo aceptas. Si no, tu plan termina antes de esa fecha y no pagas más.", "It only changes if you accept. If not, your plan ends before that date and you pay nothing more.") : E2("Solo cambia si lo aceptas. Si no, sigues con el precio de antes.", "It only changes if you accept. If not, you keep the old price.")} ${tx(textoAcepto(p.precio.total), es)}`}>
      <div className={limpio ? "sm-deci" : "mt-4 grid"}>{boton(E2(`Aceptar ${usd(p.precio.ahora)}`, `Accept ${usd(p.precio.ahora)}`), () => void hacer(() => conRed(() => aceptarNuevo(p.id, "precio", p.precio!.total), { repetible: true })))}</div></Cab>) : null;
  const sube = p.sube ? (
    <Cab {...deQuien} k={E2("EL TOTAL SUBIÓ", "THE TOTAL WENT UP")} t={E2(`Ahora son ${usd(p.sube.total)} a la semana`, `It’s now ${usd(p.sube.total)} a week`)}
      s={`${E2(`Aceptaste hasta ${usd(p.sube.tope)}. No se cobra más si no lo aceptas.`, `You agreed to up to ${usd(p.sube.tope)}. We won’t charge more unless you accept.`)} ${tx(textoAcepto(p.sube.total), es)}`}>
      <div className={limpio ? "sm-deci" : "mt-4 grid"}>{boton(E2(`Aceptar ${usd(p.sube.total)}`, `Accept ${usd(p.sube.total)}`), () => void hacer(() => conRed(() => aceptarNuevo(p.id, "total", p.sube!.total), { repetible: true })))}</div></Cab>) : null;
  const devolvio = devuelta ? <Cab {...deQuien} k={devuelta.porCocina ? E2("SEMANA CANCELADA", "WEEK CANCELED") : E2("SEMANA DEVUELTA", "WEEK REFUNDED")} t={E2(`Te devolvimos ${usd(devuelta.total)}`, `We refunded ${usd(devuelta.total)}`)}
    s={`${devuelta.porCocina ? E2(`${n} no puede cocinar la semana del ${fecha(devuelta.dia, true)}.`, `${n} can’t cook the week of ${fecha(devuelta.dia, false)}.`) : E2(`Es la semana del ${fecha(devuelta.dia, true)}: ese pedido quedó cancelado.`, `It’s the week of ${fecha(devuelta.dia, false)}: that order was canceled.`)} ${E2("El dinero llega a tu tarjeta en 5 a 10 días.", "The money reaches your card in 5 to 10 days.")}`} /> : null;

  const saltar = puede ? boton(E2("Saltar esta semana", "Skip this week"), () => void hacer(() => conRed(() => saltarSemana(sem.caja!), { repetible: true })), "secondary") : null;
  const cambiar = puede && sem.menu ? boton(falta ? E2("Escoger mis platos", "Choose my meals") : E2("Cambiar mis platos", "Change my meals"), mi, pronto && !falta && !limpio ? "secondary" : "action") : null;
  const dos = puede ? limpio ? <div className="sm-deci">{cambiar}{saltar}</div> : <div className={`mt-4 grid gap-2 ${cambiar ? "grid-cols-2" : ""}`}>{saltar}{cambiar}</div> : null;
  // Su alergia: la cocina dice si puede. Mientras no diga que sí, no se cobra.
  const rec = p.peticion === "rechazada", esp = p.peticion === "pendiente";
  const siContesta = esp ? E2(" Solo si la cocina dice antes que puede prepararlo con tu alergia.", " Only if the kitchen first says it can make it with your allergy.") : "";
  let cab: ReactNode;
  if (!sem) cab = <Cab {...deQuien} k={E2("TU PLAN", "YOUR PLAN")} t={E2("No hay una semana por cobrar", "No week is coming up to be charged")} s={E2("Cuando la cocina abra la próxima, la ves aquí.", "When the kitchen opens the next one, you’ll see it here.")} />;
  else if (rec && (puede || rechazada)) cab = (
    <Cab {...deQuien} k={E2("NO SE COBRA", "NO CHARGE")} t={E2("La cocina no puede con tu alergia", "The kitchen can’t work with your allergy")} s={E2(`${n} dijo que no puede preparar tu comida con la alergia que anotaste. No pagas nada. Si no vas a seguir, termina tu plan.`, `${n} said it can’t make your meals with the allergy you noted. You pay nothing. If you won’t continue, end your plan.`)} />);
  else if (rechazada) cab = (
    <Cab {...deQuien} k={E2("NO SE PUDO COBRAR", "PAYMENT DIDN’T GO THROUGH")} t={E2("Tu tarjeta no pasó", "Your card was declined")} s={E2(`Probamos otra vez el ${momento(sem.otra!, true)}. Si no pasa, la semana del ${fecha(sem.dia, true)} se salta sola y no pagas nada.`, `We’ll try again ${momento(sem.otra!, false)}. If it doesn’t go through, the week of ${fecha(sem.dia, false)} is skipped and you pay nothing.`)}>
      <div className={limpio ? "sm-deci" : "mt-4 grid gap-2"}>{boton(E2(`Pagar ${usd(total)}`, `Pay ${usd(total)}`), () => void hacer(() => conRed(() => pagarSemana(sem.caja!), { repetible: true })))}{limpio ? boton(E2("Saltar esta semana", "Skip this week"), () => void hacer(() => conRed(() => saltarSemana(sem.caja!), { repetible: true })), "secondary") : <Suelto off={ocupado} on={() => void hacer(() => conRed(() => saltarSemana(sem.caja!), { repetible: true }))}>{E2("Saltar esta semana", "Skip this week")}</Suelto>}</div></Cab>);
  else if (sem.estado === "por_cobrar") cab = <Cab {...deQuien} k={E2("COBRANDO", "CHARGING")} t={E2("Estamos cobrando tu semana", "We’re charging your week")} s={E2("En un momento sabrás en qué quedó.", "You’ll know the result in a moment.")} />;
  else if (sem.estado === "cobrada") cab = (
    <Cab {...deQuien} k={E2("PAGADA", "PAID")} t={E2(`Recoges el ${fecha(sem.dia, true)}`, `Pick up on ${fecha(sem.dia, false)}`)} s={E2("Te avisamos cuando esté listo.", "We’ll let you know when it’s ready.")}>
      {sem.numero ? <div className={limpio ? "sm-deci" : "mt-4 grid"}>{boton(E2("Ver el pedido", "See the order"), () => router.push(`/pedido/${sem.numero}`))}</div> : null}</Cab>);
  else if (falta) cab = (
    <Cab {...deQuien} k={E2("FALTAN TUS PLATOS", "YOUR MEALS ARE MISSING")} t={E2(`Escoge antes del ${momento(sem.corte, true)}`, `Choose before ${momento(sem.corte, false)}`)}
      s={falta === "alergia" ? E2("El menú de la cocina lleva algo que marcaste como alergia, así que no lo ponemos por ti. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen’s menu has something you marked as an allergy, so we won’t choose it for you. If you don’t choose, this week is skipped and you pay nothing.")
        : E2("La cocina no dejó platos puestos para tu plan. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen didn’t set meals for your plan. If you don’t choose, this week is skipped and you pay nothing.")}>{dos}</Cab>);
  else if (pronto) cab = (
    <Cab {...deQuien} k={sem.corte.slice(0, 10) === hoy ? E2("HOY SE COBRA", "CHARGED TODAY") : E2("MAÑANA SE COBRA", "CHARGED TOMORROW")} t={E2(`${usd(total)}, el ${momento(sem.corte, true)}`, `${usd(total)}, ${momento(sem.corte, false)}`)}
      s={E2(`Es tu comida del ${fecha(sem.dia, true)}. Si no la quieres, sáltala antes de esa hora y no pagas nada.`, `It’s your meals for ${fecha(sem.dia, false)}. If you don’t want them, skip before then and you pay nothing.`) + siContesta}>{dos}</Cab>);
  else cab = (
    <Cab {...deQuien} k={E2("ESTA SEMANA", "THIS WEEK")} t={E2(`Tu comida es para el ${fecha(sem.dia, true)}`, `Your meals are set for ${fecha(sem.dia, false)}`)}
      s={E2(`Se cobran ${usd(total)} el ${momento(sem.corte, true)}. Hasta ahí cambias o saltas gratis.`, `${usd(total)} is charged ${momento(sem.corte, false)}. Until then, change or skip for free.`) + siContesta}>{dos}</Cab>);

  // Las demás semanas, una fila cada una con lo único que se puede hacer.
  const resto = p.semanas.filter((s) => s.dia >= hoy && s.semana !== sem?.semana);
  const fila = (s: SemanaMia) => {
    const hasta = E2(`Cambias hasta el ${momento(s.corte, true)}`, `Change until ${momento(s.corte, false)}`), nada = E2("No se cobra", "No charge");
    type X = { t: string; s: string; tag?: [string, string]; der?: [string, () => void] };
    const x: X = s.estado === "cocina" ? { t: E2("La cocina descansa", "The kitchen is off"), s: E2("No se cobra a nadie", "No one is charged"), tag: [E2("SIN COMIDA", "NO MEALS"), "neutral"] }
      : s.devuelta ? { t: E2("Te devolvimos el dinero", "You were refunded"), s: usd(s.total), tag: [E2("DEVUELTA", "REFUNDED"), "neutral"] }
      : s.estado === "cobrada" ? { t: E2("Pagada", "Paid"), s: usd(s.total), ...(s.numero ? { der: [E2("Ver pedido", "See order"), () => router.push(`/pedido/${s.numero}`)] } : { tag: [E2("PAGADA", "PAID"), "signal"] }) }
      : s.estado === "saltada" && s.motivo === "persona" ? { t: E2("La saltaste", "You skipped it"), s: nada, ...(!s.cerrada && s.caja ? { der: [E2("Volver a ponerla", "Put it back"), () => void hacer(() => conRed(() => ponerSemana(s.caja!), { repetible: true }))] } : { tag: [E2("SALTADA", "SKIPPED"), "neutral"] }) }
      : s.estado === "saltada" || s.estado === "no_paso" ? { t: tx(PORQUE[s.motivo ?? "tarjeta"], es), s: nada, tag: [E2("SALTADA", "SKIPPED"), "neutral"] }
      : s.estado === "por_cobrar" ? { t: E2("Se está cobrando", "Being charged"), s: usd(s.total) }
      : s.cerrada ? { t: E2("Ya cerró", "Closed"), s: nada }
      : !s.menu ? { t: E2("El menú todavía no sale", "The menu isn’t out yet"), s: hasta, ...(s.caja ? { der: [E2("Saltar", "Skip"), () => void hacer(() => conRed(() => saltarSemana(s.caja!), { repetible: true }))] } : {}) }
      : rec ? { t: E2("La cocina no puede con tu alergia", "The kitchen can’t work with your allergy"), s: nada }
      : { t: s.falta ? E2("Faltan tus platos", "Your meals are missing") : s.escogio ? E2("Tus platos", "Your meals") : E2("Menú de la cocina", "Kitchen’s menu"), s: hasta, ...(s.caja ? { der: [s.escogio ? E2("Cambiar", "Change") : E2("Escoger", "Choose"), () => menuDe(s)] } : {}) };
    return x;
  };
  const semanas = resto.length ? (
    <div className={caja}><div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{E2("Las que siguen", "Coming up")}</div>
      <div className="mt-1.5">{resto.map((s, i) => { const x = fila(s), d = diaTexto(s.dia), mes = new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", month: "short" }).format(new Date(`${s.dia}T12:00:00Z`)).replace(".", "").toUpperCase(); return (
        <div key={s.semana} aria-label={es ? d.es : d.en} className={`flex items-center gap-3 py-3 ${i ? "border-t border-ink/[.07]" : ""}`}>
          <span className="grid w-11 flex-none place-items-center rounded-[12px] bg-ink/5 py-1.5"><span className="font-mono text-[9px] font-bold tracking-[0.08em] text-ink/60">{mes}</span><span className="font-display text-[17px] font-extrabold leading-[1.1]">{Number(s.dia.slice(8))}</span></span>
          <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.35]">{x.t}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.4] text-ink/60">{x.s}</div></div>
          {x.der ? <button type="button" disabled={ocupado} onClick={x.der[1]} className="min-h-11 max-w-[104px] flex-none text-right text-[12.5px] font-bold leading-[1.3] text-action disabled:opacity-50">{x.der[0]}</button> : x.tag ? <Tag tone={x.tag[1]}>{x.tag[0]}</Tag> : null}
        </div>); })}</div>
    </div>) : null;

  if (limpio) {
    const dia = (ymd: string) => fechaL(ymd, es).replace(/^./, (x) => x.toUpperCase()), hr = (x: string) => horaPared(x.slice(11));
    const salta = (s: SemanaMia) => () => void hacer(() => conRed(() => saltarSemana(s.caja!), { repetible: true }));
    const escL = puede && sem.menu ? boton(falta ? E2("Escoger mis platos", "Choose my meals") : E2("Cambiar mis platos", "Change my meals"), mi) : null, dosL = <div className="sm-deci">{escL}{saltar}</div>;
    const C = (t: string, s: string, hijos?: ReactNode, key?: string) => <CabPlan key={key} {...deQuien} k="" t={t} s={s}>{hijos}</CabPlan>;
    const cabL = !sem ? cab : rec && (puede || rechazada) ? C(E2("La cocina no puede con tu alergia", "The kitchen can’t work with your allergy"), E2("No pagas nada. Si no vas a seguir, termina tu plan.", "You pay nothing. If you won’t continue, end your plan."))
      : rechazada ? C(E2("Tu tarjeta no pasó", "Your card was declined"), E2(`Probamos otra vez el ${momentoLas(sem.otra!, true)}. Si no pasa, esta semana se salta y no debes nada.`, `We’ll try again ${momentoLas(sem.otra!, false)}. If it doesn’t go through, this week is skipped and you owe nothing.`),
        <div className="sm-deci">{boton(E2(`Pagar ${usd(total)}`, `Pay ${usd(total)}`), () => void hacer(() => conRed(() => pagarSemana(sem.caja!), { repetible: true })))}{boton(E2("Saltar esta semana", "Skip this week"), salta(sem), "secondary")}</div>)
      : sem.estado === "por_cobrar" ? C(E2("Estamos cobrando tu semana", "We’re charging your week"), E2("En un momento sabrás en qué quedó.", "You’ll know the result in a moment."))
      : sem.estado === "cobrada" ? C(E2(`Pagada. Recoges el ${fechaL(sem.dia, true)}`, `Paid. Pick up on ${fechaL(sem.dia, false)}`), E2("Te avisamos cuando esté lista.", "We’ll let you know when it’s ready."), sem.numero ? <div className="sm-deci">{boton(E2("Ver el pedido", "See the order"), () => router.push(`/pedido/${sem.numero}`))}</div> : null)
      : falta ? C(E2(`Escoge antes del ${fechaL(sem.corte.slice(0, 10), true)}`, `Choose before ${fechaL(sem.corte.slice(0, 10), false)}`), falta === "alergia" ? E2("El menú de la cocina lleva algo que marcaste como alergia, así que no lo ponemos por ti. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen’s menu has something you marked as an allergy, so we won’t choose it for you. If you don’t choose, this week is skipped and you pay nothing.") : E2("La cocina no dejó platos puestos para tu plan. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen didn’t set meals for your plan. If you don’t choose, this week is skipped and you pay nothing."), dosL)
      : !sem.menu ? C(E2("El menú todavía no sale", "The menu isn’t out yet"), E2("Si la cocina no lo pone a tiempo, la semana se salta y no se cobra.", "If the kitchen doesn’t post it in time, the week is skipped and you aren’t charged."), dosL)
      : esp ? C(E2("La cocina está viendo tu alergia", "The kitchen is looking at your allergy"), E2("Te avisamos cuando conteste. Sin su sí, no se cobra.", "We’ll let you know when they answer. Without their yes, you aren’t charged."), dosL)
      : sem.pasa ? C(E2(`Tu comida es para el ${fechaL(sem.dia, true)}`, `Your meals are set for ${fechaL(sem.dia, false)}`), E2(`Sin tu sí a los ${usd(total)}, no se cobra nada y la semana se salta. Hasta el ${momentoL(sem.corte, true)} cambias o saltas gratis.`, `Without your yes to ${usd(total)}, nothing is charged and the week is skipped. Until ${momentoL(sem.corte, false)}, change or skip for free.`), dosL) // el cobro cierra la semana si el total pasa de lo aceptado
      : pronto ? C(sem.corte.slice(0, 10) === hoy ? E2(`Hoy se cobran ${usd(total)}`, `${usd(total)} is charged today`) : E2(`Mañana se cobran ${usd(total)}`, `${usd(total)} is charged tomorrow`), E2(`Si no la quieres, sáltala antes de las ${hr(sem.corte)} y no pagas nada.`, `If you don’t want it, skip before ${hr(sem.corte)} and you pay nothing.`), dosL)
      : C(E2(`Tu comida es para el ${fechaL(sem.dia, true)}`, `Your meals are set for ${fechaL(sem.dia, false)}`), (sem.escogio ? "" : E2("Va el menú de la cocina. ", "You get the kitchen’s menu. ")) + E2(`Se cobran ${usd(total)} el ${momentoLas(sem.corte, true)}. Hasta ahí cambias o saltas gratis.`, `${usd(total)} is charged ${momentoLas(sem.corte, false)}. Until then, change or skip for free.`), dosL);
    const acepta = (k: "precio" | "total", total2: number, l: string) => <div className="sm-deci">{boton(l, () => void hacer(() => conRed(() => aceptarNuevo(p.id, k, total2), { repetible: true })))}</div>;
    const precioL = p.precio ? C(p.precio.ahora > p.precio.antes ? E2(`Sube de ${usd(p.precio.antes)} a ${usd(p.precio.ahora)} desde el ${fechaL(p.precio.dia, true)}`, `Going from ${usd(p.precio.antes)} to ${usd(p.precio.ahora)} starting ${fechaL(p.precio.dia, false)}`) : E2(`De ${usd(p.precio.antes)} a ${usd(p.precio.ahora)} desde el ${fechaL(p.precio.dia, true)}`, `From ${usd(p.precio.antes)} to ${usd(p.precio.ahora)} starting ${fechaL(p.precio.dia, false)}`),
      `${p.precio.termina ? E2("Solo si lo aceptas. Si no, tu plan termina antes de esa fecha y no pagas más.", "Only if you accept. If not, your plan ends before that date and you pay nothing more.") : E2("Solo si lo aceptas. Si no, sigues con el precio de antes.", "Only if you accept. If not, you keep the old price.")} ${tx(textoAcepto(p.precio.total), es)}`, acepta("precio", p.precio.total, E2(`Aceptar ${usd(p.precio.ahora)}`, `Accept ${usd(p.precio.ahora)}`)), "precio") : null;
    const subeL = p.sube ? C(E2(`Ahora son ${usd(p.sube.total)} a la semana`, `It’s now ${usd(p.sube.total)} a week`), `${E2(`Aceptaste hasta ${usd(p.sube.tope)}. No se cobra más si no lo aceptas.`, `You agreed to up to ${usd(p.sube.tope)}. We won’t charge more unless you accept.`)} ${tx(textoAcepto(p.sube.total), es)}`, acepta("total", p.sube.total, E2(`Aceptar ${usd(p.sube.total)}`, `Accept ${usd(p.sube.total)}`)), "sube") : null;
    const devolvioL = devuelta ? C(E2(`Te devolvimos ${usd(devuelta.total)}`, `We refunded ${usd(devuelta.total)}`), `${devuelta.porCocina ? E2(`La cocina no puede el ${fechaL(devuelta.dia, true)}.`, `The kitchen can’t make it on ${fechaL(devuelta.dia, false)}.`) : E2(`Ese pedido del ${fechaL(devuelta.dia, true)} quedó cancelado.`, `That order for ${fechaL(devuelta.dia, false)} was canceled.`)} ${E2("Llega a tu tarjeta en 5 a 10 días.", "It reaches your card in 5 to 10 days.")}`, undefined, "devuelta") : null;
    const notaAl = p.alergenos.length || p.nota ? `${E2("Alergia", "Allergy")}: ${[...p.alergenos.flatMap((k) => { const x = NOMBRES[k as Clave]?.n; return x ? [tx(x, es)] : []; }), ...(p.nota ? [p.nota.replace(/\.$/, "")] : [])].join(", ")}. ${rec ? E2("La cocina dijo que no puede.", "The kitchen said it can’t.") : esp ? E2("Esperando a la cocina.", "Waiting for the kitchen.") : E2("La cocina dijo que puede.", "The kitchen said it can.")}` : null;
    const finP = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 7 * 86_400_000 * (cuantas - 1)).toISOString().slice(0, 10); // la última semana de la pausa, como en la vista de hoy
    const filaL = (s: SemanaMia) => { const x = fila(s), con = s.estado === "abierta" && !s.cerrada && !s.devuelta && s.menu && !rec && !!s.caja, cuales = s.platos.map((q) => `${q.n} ${tx(q.nombre, es).split(" ")[0]!.toLowerCase()}`).join(", ");
      return { id: s.semana, etiqueta: es ? diaTexto(s.dia).es : diaTexto(s.dia).en, dia: dia(s.dia), tag: con ? undefined : x.tag, texto: con ? `${(s.falta ? E2("Faltan tus platos", "Your meals are missing") : s.escogio && cuales ? `${cuales}, ${plata(s.total || total)}` : E2(`Va el menú de la cocina, ${plata(s.total || total)}`, `You get the kitchen’s menu, ${plata(s.total || total)}`)).replace(/\.$/, "")}. ${E2(`Cambias hasta el ${momentoL(s.corte, true)}.`, `Change until ${momentoL(s.corte, false)}.`)}` : `${x.t.replace(/\.$/, "")}. ${x.s}`,
        liga: con ? { t: s.escogio ? E2("Cambiar platos", "Change meals") : E2("Escoger platos", "Choose meals"), on: () => menuDe(s) } : null, bot: con ? { t: E2("Saltar", "Skip"), on: salta(s) } : x.der ? { t: x.der[0], on: x.der[1] } : null }; };
    return <PlanLimpio {...base("SEMANA-MIA")} cabs={<>{precioL}{subeL}{devolvioL}{cabL}</>}
      cobrando={sem?.estado === "por_cobrar" && !sem.otra ? { foto: FOTO_SEMANA, m: plata(total), d: p.tarjeta ? sinPuntos(tarjetaL({ marca: p.tarjeta.marca, ultimos4: p.tarjeta.l4 } as Tarjeta)) : "" } : null}
      listas={sem ? [{ key: sem.semana, t: E2("Tus platos", "Your meals"), platos: sem.platos, ver: null, nota: notaAl }] : []}
      semanas={resto.map(filaL)}
      pausar={() => { setAviso(null); setPausando(true); }} tarjeta={tarjetaLc} terminar={{ etiqueta: E2("Terminar", "End plan"), on: () => setSeguro(true) }}
      lado={{ t: E2(`${p.dias} platos`, `${p.dias} meals`), ...cuenta(esta ?? p.paga), notas: sem ? [E2(`Recoges el ${fechaL(sem.dia, true)}. ${p.negocio.zona}.`, `Pick up on ${fechaL(sem.dia, false)}. ${p.negocio.zona}.`), E2(`Después del ${dowL} a las ${hr(sem.corte)} no se devuelve: la cocina ya compró.`, `After ${dowL} at ${hr(sem.corte)} it isn’t refunded: the kitchen already bought the food.`)] : [] }}
      pausa={pausando ? { n: cuantas, max: PAUSA_MAX, rango: !siguiente ? E2("Desde la próxima semana", "Starting next week") : cuantas === 1 ? E2(`La semana del ${fechaL(siguiente.dia, true)}`, `The week of ${fechaL(siguiente.dia, false)}`) : E2(`Del ${fechaL(siguiente.dia, true)} al ${fechaL(finP(siguiente.dia), true)}`, `${fechaL(siguiente.dia, false)} to ${fechaL(finP(siguiente.dia), false)}`), onN: (d) => setCuantas((x) => Math.max(1, Math.min(PAUSA_MAX, x + d))), cerrar: () => setPausando(false),
        boton: boton(E2(cuantas === 1 ? "Pausar 1 semana" : `Pausar ${cuantas} semanas`, cuantas === 1 ? "Pause for 1 week" : `Pause for ${cuantas} weeks`), () => void hacer(() => conRed(() => pausarPlan(p.id, cuantas), { repetible: true })).then((r) => { if (r) setPausando(false); })) } : null} />;
  }
  const lleva = sem ? <Lleva es={es} t={sem.estado === "cobrada" ? E2("Lo que llevas", "What you’re getting") : E2("Tus platos", "Your meals")} platos={sem.platos} /> : null;
  return pintar(
    <>{precio}{sube}{devolvio}{cab}{desk ? null : lleva}{semanas}</>,
    <>
      {desk ? lleva : null}
      <div className={caja}><div className={K}>{E2("TU PLAN", "YOUR PLAN")}</div><div className="mt-2.5 flex items-baseline justify-between gap-3"><span className="text-[14px] font-bold">{platosSemana(p.dias, es)}</span><span className="text-[14px] font-bold">{usd(esta?.cents ?? p.cents)}</span></div>
        <div className="mt-1 text-[12px] font-medium text-ink/60">{E2(`Con impuesto y cargos: ${usd(total)}`, `With tax and fees: ${usd(total)}`)}{sem && sem.estado === "abierta" ? E2(` · cierra a las ${horaPared(sem.corte.slice(11))}`, ` · closes at ${horaPared(sem.corte.slice(11))}`) : ""}</div>
        {p.alergenos.length || p.nota ? <div className="mt-1 break-words text-[12px] font-medium text-ink/60">{rec ? E2("La cocina no puede con tu alergia", "The kitchen can’t work with your allergy") : esp ? E2("Tu alergia espera la respuesta de la cocina", "Your allergy is waiting for the kitchen’s answer") : E2("La cocina puede prepararlo con tu alergia", "The kitchen can make it with your allergy")}</div> : null}
        {filaTarjeta ? <div className="mt-3">{filaTarjeta}</div> : null}</div>
      {escribir}
      {confirmar ?? <div className="grid grid-cols-2 gap-2"><Suelto on={() => { setAviso(null); setPausando(true); }}>{E2("Pausar", "Pause")}</Suelto><Suelto rojo on={() => setSeguro(true)}>{E2("Terminar", "End plan")}</Suelto></div>}
    </>, null, "SEMANA-MIA");
}
