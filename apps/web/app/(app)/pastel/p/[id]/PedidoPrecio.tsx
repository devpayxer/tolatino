"use client";
/* C-7c (dibujos pastel-espera, pastel-precio, pastel-vencido y pastel-no) · Lo que ve quien pidió precio, según cómo va. El botón principal lo decide el servidor con el motivo: solo «ese día» y «muy pronto»
   se arreglan con otra fecha (lib/medida-comun.ts › MOTIVOS). */
import { volverA } from "@/lib/volver-atras";
import { dosIdiomas } from "@/lib/dos-idiomas";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { conRed, esFallo } from "@/lib/con-red";
import { usd } from "@/lib/dinero-comun";
import type { CuentaMedida, MedidaVista } from "@/lib/medida";
import { MOTIVOS } from "@/lib/medida-comun";
import { refrescar } from "@/lib/nativo/senal";
import { Marco } from "../../../venta/[enlace]/Marco";
import { Aviso, Resumen } from "../../../venta/[enlace]/piezas";
import { pedirIgual, yaNo } from "../../acciones";
import { cargosDe } from "../../cargos";
import { AvisoAlergia, Button, corto, Dice, Encabezado, largo, LoPedido, sub, tx } from "../../piezas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { OrderTracker } = UI as unknown as Record<"OrderTracker", ComponentType<any>>;

const PedidoLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.PedidoLimpio));

export function PedidoPrecio({ v, otras, cuenta, es, limpio, dib, cara = null }: { cara?: string | null; v: MedidaVista; otras: boolean; cuenta: CuentaMedida | null; es: boolean; limpio?: boolean; dib?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), desk = useAncho() >= 1024, n = v.negocio.nombre, viva = v.estado === "pidiendo" || v.estado === "precio";
  const [aviso, setAviso] = useState<string | null>(null), [ocupado, setOcupado] = useState(false), [seguro, setSeguro] = useState(false), enCurso = useRef(false);
  useEffect(() => { window.scrollTo(0, 0); }, [v.estado]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 5000); return () => clearTimeout(t); }, [aviso]);
  // Mientras espera, la pantalla se actualiza sola.
  useEffect(() => { if (!viva) return; const t = setInterval(() => refrescar(router), 30000); return () => clearInterval(t); }, [viva, router]);
  const hacer = async (fn: () => Promise<{ ok: boolean; msg?: { es: string; en: string }; cambio?: true; entrar?: true; perfil?: true }>) => {
    if (enCurso.current) return;
    enCurso.current = true; setOcupado(true);
    const r = await conRed(fn, { repetible: true });
    enCurso.current = false; setOcupado(false); setSeguro(false);
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (!r.ok) { setAviso(tx(r.msg, es)); if (r.cambio) setTimeout(() => editar(), 1800); }
    refrescar(router);
  };
  const editar = () => router.push(`/pastel/${v.pastel}?de=${v.id}`);
  const boton = (l: string, on: () => void, variant = "action", icon?: string) => <Button variant={variant} block icon={icon} disabled={ocupado} onClick={on}>{l}</Button>;
  const quitar = (l: string, rojo: boolean) => seguro
    ? <div className="flex items-center justify-center gap-5"><button type="button" disabled={ocupado} onClick={() => void hacer(() => yaNo(v.id))} className="min-h-11 text-[13.5px] font-bold text-danger">{E2("Sí, quitarlo", "Yes, remove it")}</button><button type="button" onClick={() => setSeguro(false)} className="min-h-11 text-[13.5px] font-bold text-ink/70">{E2("Dejarlo", "Keep it")}</button></div>
    : <button type="button" onClick={() => setSeguro(true)} className={`min-h-11 text-[13.5px] font-bold ${rojo ? "text-danger" : "text-ink/70"}`}>{l}</button>;
  const escribir = <div className="flex">{boton(E2("Escribir al negocio", "Message the business"), () => router.push(`/cuenta/mensajes/${v.negocio.id}`), "secondary", "chat")}</div>;
  const verOtras = otras ? boton(E2("Ver otras reposterías", "See other bakeries"), () => router.push(`/pastel/otras?menos=${v.negocio.id}`), "secondary") : null;
  const pinta = (izq: ReactNode, der: ReactNode, principal: ReactNode, pantalla: string) => (
    <>
      <Marco es={es} pantalla={pantalla} titulo={tx(v.nombre, es)} sub={sub(v, E2, es)} volver={() => volverA(router, "/cuenta/pedidos")} atras={E2("Mis pedidos", "My orders")} izq={izq} der={<>{der}</>} barra={desk ? undefined : principal || undefined} />
      {aviso ? <Aviso msg={aviso} /> : null}
    </>);

  if (limpio) return <PedidoLimpio cara={cara} v={v} es={es} cuenta={cuenta} otras={otras} ocupado={ocupado} aviso={aviso} dib={dib} yaNo={() => void hacer(() => yaNo(v.id))} otraVez={() => (v.estado === "retirada" ? router.push(`/pastel/${v.pastel}`) : editar())} editar={editar}
    pagar={() => router.push(`/pastel/p/${v.id}/pagar`)} escribir={() => router.push(`/cuenta/mensajes/${v.negocio.id}`)} verOtras={() => router.push(`/pastel/otras?menos=${v.negocio.id}`)} verNegocio={() => router.push(`/n/${v.negocio.id}`)} volver={() => volverA(router, "/cuenta/pedidos")} />;
  if (v.estado === "pidiendo") {
    const steps = [{ label: E2("Pediste precio", "You asked for a price"), time: corto(v.pidio, es), state: "done" }, { label: E2("El negocio responde", "The business replies"), time: `${E2("Hasta", "By")} ${corto(v.responde, es)}`, state: "current" }, { label: E2("Apruebas y pagas", "You approve and pay"), time: "", state: "next" }];
    return pinta(
      <><Encabezado k={E2("ESPERANDO EL PRECIO", "WAITING FOR THE PRICE")} t={E2(`${n} ya tiene tu idea`, `${n} has your idea`)} s={E2(`Te avisamos cuando ponga el precio. Si no responde antes del ${largo(v.responde, true)}, se cierra solo y no pagas nada.`, `We’ll let you know when the price is in. If there’s no reply by ${largo(v.responde, false)}, it closes on its own and you pay nothing.`)} />
        <div className="grid"><OrderTracker steps={steps} horizontal={desk} /></div>{desk ? <LoPedido v={v} es={es} /> : null}</>,
      <>{desk ? null : <LoPedido v={v} es={es} />}{escribir}{quitar(E2("Ya no lo quiero", "I no longer want it"), true)}</>, null, "PASTEL-ESPERA");
  }
  if (v.estado === "precio" && v.precio) {
    const p = v.precio, principal = v.lleno ? boton(E2("Escoger otra fecha", "Pick another date"), editar) : boton(E2("Aprobar y pagar", "Approve and pay"), () => router.push(`/pastel/p/${v.id}/pagar`));
    return pinta(
      <><Encabezado k={v.lleno ? E2("ESE DÍA SE LLENÓ", "THAT DAY FILLED UP") : E2("TE PUSIERON PRECIO", "YOUR PRICE IS IN")} t={usd(p.cents)} s={v.lleno ? E2(`Escoge otra fecha y el precio sigue igual. Vale hasta el ${largo(p.vence, true)}.`, `Pick another date and the price stays the same. Good until ${largo(p.vence, false)}.`) : E2(`Vale hasta el ${largo(p.vence, true)}.`, `Good until ${largo(p.vence, false)}.`)}>
          {v.incluye ? <Dice quien={n}>{v.incluye}</Dice> : null}</Encabezado>
        <AvisoAlergia v={v} es={es} /><LoPedido v={v} es={es} /></>,
      <>{desk && cuenta ? <Resumen es={es} lineas={[{ q: 1, n: tx(v.nombre, es), p: usd(p.cents) }]} cargos={cargosDe(cuenta, E2, v.modo === "delivery")} total={usd(cuenta.total)} /> : null}
        <div className="grid gap-2">{desk ? principal : null}{v.lleno ? null : boton(E2("Pedir un cambio", "Ask for a change"), editar, "secondary")}{quitar(E2("No, gracias", "No, thanks"), false)}</div></>, principal, "PASTEL-PRECIO");
  }
  if (v.estado === "vencida" || v.estado === "sin_respuesta") {
    const u = v.ultimo, principal = boton(E2("Pedir precio otra vez", "Ask for a price again"), () => void hacer(() => pedirIgual(v.id)));
    return pinta(
      <>{v.estado === "vencida"
        ? <Encabezado k={E2("PRECIO VENCIDO", "PRICE EXPIRED")} t={E2("Este precio ya no vale", "This price is no longer good")} s={`${u ? E2(`Eran ${usd(u.cents)}, hasta el ${largo(u.vence, true)}. `, `It was ${usd(u.cents)}, good until ${largo(u.vence, false)}. `) : ""}${E2("No se te cobró nada.", "You weren’t charged.")}${v.idea ? E2(" Tu idea sigue guardada.", " Your idea is still saved.") : ""}`} />
        : <Encabezado k={E2("SE CERRÓ SOLO", "IT CLOSED ON ITS OWN")} t={E2(`${n} no respondió a tiempo`, `${n} didn’t reply in time`)} s={`${E2("No se te cobró nada.", "You weren’t charged.")}${v.idea ? E2(" Tu idea sigue guardada.", " Your idea is still saved.") : ""}`} />}
        <LoPedido v={v} es={es} /></>,
      <div className="grid gap-2">{desk ? principal : null}{boton(E2("Cambiar algo primero", "Change something first"), editar, "secondary")}{verOtras}</div>, principal, "PASTEL-VENCIDO");
  }
  if (v.estado === "no_puede") {
    const m = MOTIVOS.find((x) => x.k === v.motivo) ?? MOTIVOS[0]!;
    const cambiar = (variant: string) => boton(E2("Cambiar algo y pedir otra vez", "Change something and ask again"), editar, variant), otraF = boton(E2("Escoger otra fecha", "Pick another date"), editar);
    // Otra fecha no arregla un diseño que no hacen ni una alergia: ahí lo principal es buscar a otro (si hay) o cambiar lo pedido.
    const principal = m.otraFecha ? otraF : otras ? boton(E2("Ver otras reposterías", "See other bakeries"), () => router.push(`/pastel/otras?menos=${v.negocio.id}`)) : cambiar("action");
    return pinta(
      <><Encabezado k={E2("NO SE PUDO", "NOT THIS TIME")} t={tx(m.t(n), es)} s={E2("No se te cobró nada.", "You weren’t charged.")}>{v.mensaje ? <Dice quien={n}>{v.mensaje}</Dice> : null}</Encabezado><LoPedido v={v} es={es} /></>,
      <div className="grid gap-2">{desk ? principal : null}{m.otraFecha ? verOtras : otras ? cambiar("secondary") : null}</div>, principal, "PASTEL-NO");
  }
  // Retirado por la persona, o cerrado por To'Latino (con su motivo).
  const negocio = boton(E2("Ver el negocio", "See the business"), () => router.push(`/n/${v.negocio.id}`), desk ? "secondary" : "action");
  return pinta(
    <><Encabezado k={v.estado === "cerrada" ? E2("CERRADO", "CLOSED") : E2("RETIRADO", "REMOVED")} t={v.estado === "cerrada" ? E2("To’Latino cerró este pedido de precio", "To’Latino closed this price request") : E2("Ya no lo pediste", "You removed this request")} s={E2("No se te cobró nada.", "You weren’t charged.")}>{v.estado === "cerrada" && v.cerrada ? <Dice quien={E2("Motivo", "Reason")}>{v.cerrada}</Dice> : null}</Encabezado><LoPedido v={v} es={es} /></>,
    desk ? <div className="grid gap-2">{negocio}{verOtras}</div> : verOtras ? <div className="grid">{verOtras}</div> : null, desk ? null : negocio, "PASTEL-CERRADO");
}
