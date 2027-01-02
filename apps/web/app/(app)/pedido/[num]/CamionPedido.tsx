"use client";
/* C-9 (dibujos camion-pedido, camion-llego, camion-tarda, camion-nunca, camion-cambio, camion-cancelada y camion-sefue) · El pedido para una parada de un camión: a dónde va, si ya llegó, el cambio de lugar que
   la persona contesta y lo que se le devolvió. Lo que se puede hacer lo decide el servidor (lib/camion.ts). */
import { volverA } from "@/lib/volver-atras";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import type { PedidoCamion } from "@/lib/camion-comun";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { conRed, esFallo } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { pegaSigla } from "@/lib/zona";
import { refrescar } from "@/lib/nativo/senal";
import type { PedidoVista } from "@/lib/pedir";
import { cancelaPedido } from "@/lib/puede-cancelar";
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { Encabezado } from "../../pastel/piezas";
import { Aviso, Button, caja, Donde, K, Resumen, tx } from "../../venta/[enlace]/piezas";
import { Marco } from "../../venta/[enlace]/Marco";
import { aceptarLugarNuevo } from "./acciones";
import dynamic from "next/dynamic";
import { SiAlgoSaleMal } from "./SiAlgoSaleMal";

const PedidoConFecha = dynamic(() => import("./limpio/Fecha").then((m) => m.PedidoConFecha), { loading: () => null });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { OrderTracker } = UI as unknown as Record<"OrderTracker", ComponentType<any>>;
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function CamionPedido({ p, c, es, codigo, sg, franja = null, guarda = null, limpio = null }: { sg: string /* OA · «PST», o nada */; limpio?: ReactNode | null /* 30 dic (MG) · su dibujo: con cliente.limpio, la vista nueva */;  p: PedidoVista; c: PedidoCamion; es: boolean; codigo: string | null; franja?: ReactNode; guarda?: { es: string; en: string } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), desk = useAncho() >= 1024;
  const hp = (x: string) => pegaSigla(horaPared(x), sg); // OA · la hora es la del lugar
  const [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState<string | null>(null), fin = p.status === "cancelled", N = p.negocio.nombre, H = hp(c.hora);
  useEffect(() => { if (fin) return; const t = setInterval(() => refrescar(router), 20000); return () => clearInterval(t); }, [fin, router]);
  const si = async () => {
    if (ocupado) return;
    setOcupado(true); const r = await conRed(() => aceptarLugarNuevo(p.numero), { repetible: true }); setOcupado(false);
    if (esFallo(r) || !r.ok) setAviso(tx(r.msg, es));
    refrescar(router);
  };
  const dia = c.hoy ? E2("hoy", "today") : E2(`el ${tx(diaLargo(c.dia), true)}`, tx(diaLargo(c.dia), false)), aqui = c.estado === "aqui", ido = c.estado === "terminada" /* y su pedido sigue sin cerrar */;
  const llegar = () => abrirComoLlegar({ lat: c.lat, lng: c.lng });
  const [k, t, s] = fin ? [c.devuelto === "se_fue" ? E2("EL CAMIÓN SE FUE ANTES", "THE TRUCK LEFT EARLY") : c.devuelto === "no_llego" ? E2("NO LLEGÓ", "IT DIDN’T SHOW UP") : c.devuelto === "cancelada" ? E2("PARADA CANCELADA", "STOP CANCELED") : E2("CANCELADO", "CANCELED"),
      p.pago?.devuelto ? E2(`Te devolvimos ${p.pago.devuelto}`, `We refunded ${p.pago.devuelto}`) : E2("Pedido cancelado", "Order canceled"),
      `${c.devuelto === "se_fue" ? E2(`Se fue a las ${hp(c.seFue ?? c.hasta)} y tu pedido era para las ${H}. No tienes que hacer nada. `, `It left at ${hp(c.seFue ?? c.hasta)} and your order was for ${H}. You don’t have to do anything. `) : c.devuelto === "no_llego" ? E2(`La parada terminó a las ${hp(c.hasta)} y el camión no llegó. No tienes que hacer nada. `, `The stop ended at ${hp(c.hasta)} and the truck never came. You don’t have to do anything. `)
        : c.devuelto === "cancelada" ? E2(`${N} canceló esa parada${c.motivo ? `: «${c.motivo}»` : ""}. `, `${N} canceled that stop${c.motivo ? `: “${c.motivo}”` : ""}. `) : E2("La parada cambió de lugar y no contestaste a tiempo. ", "The stop moved and you didn’t reply in time. ")}${p.pago?.devuelto ? E2("El dinero llega a tu tarjeta en 5 a 10 días.", "The money reaches your card in 5 to 10 days.") : E2("Estamos devolviendo tu dinero.", "Your refund is on its way.")}`]
    : c.cambio ? [E2("CAMBIÓ DE LUGAR", "NEW LOCATION"), E2("¿Te sirve el lugar nuevo?", "Does the new place work for you?"), E2(`Responde antes de las ${hp(c.cambio.hasta)}. Mientras tanto tu pedido sigue guardado. Si no respondes, te devolvemos todo.`, `Reply before ${hp(c.cambio.hasta)}. Your order is held in the meantime. If you don’t, we refund everything.`)]
      : c.tarde ? [E2("TODAVÍA NO LLEGA", "NOT THERE YET"), E2("El camión va tarde", "The truck is running late"), E2(`Tenía que estar desde las ${hp(c.desde)}. Puedes esperar o cancelar gratis. Si no llega antes de las ${hp(c.hasta)}, te devolvemos todo sin que hagas nada.`, `It was due from ${hp(c.desde)}. You can wait or cancel for free. If it doesn’t arrive by ${hp(c.hasta)}, we refund you automatically.`)]
        : ido ? [E2("LA PARADA TERMINÓ", "THE STOP ENDED"), E2("El camión ya se fue", "The truck has left"), E2(`Se fue a las ${hp(c.seFue ?? c.hasta)} y tu pedido era para las ${H}. Si algo no fue así, escríbele al negocio.`, `It left at ${hp(c.seFue ?? c.hasta)} and your order was for ${H}. If something isn’t right, message the business.`)]
        : aqui ? [E2("YA LLEGÓ", "IT’S HERE"), E2("El camión está aquí", "The truck is here"), E2(`Tu comida es para las ${H}. Da tu código al recoger.`, `Your food is for ${H}. Give your code at pickup.`)]
          : [p.status === "pending" ? E2("ESPERANDO RESPUESTA", "WAITING FOR A REPLY") : E2("PAGADO", "PAID"), E2(`Recoges ${dia} a las ${H}`, `Pick up ${dia} at ${H}`), p.status === "pending" ? E2(`${N} contesta primero tu petición de alergia. Todavía no se cobra.`, `${N} answers your allergy request first. You are not charged yet.`) : E2("Te avisamos cuando el camión llegue a la parada.", "We’ll tell you when the truck reaches the stop.")];
  const donde = ido ? (guarda ? <div className={`${caja} text-pretty text-[13px] font-medium leading-[1.5]`}>{tx(guarda, es)}</div> : null) : <div className={caja}><Donde t={c.lugar} s={E2(`${c.hoy ? "Hoy" : mayus(tx(diaLargo(c.dia), true))}, ${H}. Con tu código.`, `${c.hoy ? "Today" : tx(diaLargo(c.dia), false)}, ${H}. With your code.`)} boton={E2("Cómo llegar", "Directions")} onBoton={llegar} />{guarda ? <div className="mt-2.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">{tx(guarda, es)}</div> : null}</div>;
  const pasos = [{ label: E2("Pagado", "Paid"), time: "", state: "done" }, { label: aqui ? E2("El camión llegó", "The truck arrived") : E2("Llega el camión", "The truck arrives"), time: c.llego ? hp(c.llego) : E2(`Desde las ${hp(c.desde)}`, `From ${hp(c.desde)}`), state: aqui ? "done" : "current" }, { label: E2("Listo para recoger", "Ready for pickup"), time: H, state: aqui ? "current" : "next" }];
  const cancela = !fin && cancelaPedido(p), pregunta = !fin && (!!c.cambio || c.tarde);
  if (limpio) return <PedidoConFecha pantalla="CAMION-PEDIDO" p={p} es={es} dib={limpio} franja={franja} arriba={N} t={t!} s={s!} codigo={!fin && codigo && p.status === "confirmed" ? { v: codigo, nota: null } : null}
    pasos={!fin && !ido && !pregunta && p.status === "confirmed" ? pasos.map((x) => ({ t: x.label, hora: x.time })) : null} ya={aqui ? 2 : 1} guarda={!fin && !c.cambio && guarda ? tx(guarda, es) : null}
    lugar={fin || ido ? null : { t: c.cambio?.lugar ?? c.lugar, d: E2(`${c.hoy ? "Hoy" : mayus(tx(diaLargo(c.dia), true))}, ${H}`, `${c.hoy ? "Today" : tx(diaLargo(c.dia), false)}, ${H}`), punto: [c.lat, c.lng], llegar }} cambio={c.cambio && !fin ? { antes: c.cambio.antes, ahora: c.cambio.lugar, ocupado, si: () => void si() } : null}
    decide={pregunta} cancela={cancela ? { l: pregunta ? E2("Cancelar gratis", "Cancel for free") : E2("Cancelar", "Cancel"), d: null } : null} hora={null} otras={fin ? () => router.push(`/n/${p.negocio.id}`) : null} fin={fin} aviso={aviso} volver={() => volverA(router, "/cuenta/pedidos")} ve={(x) => router.push(x)} />;
  const noVa = cancela ? <div className="flex justify-center"><button type="button" onClick={() => router.push(`/pedido/${p.numero}/cancelar`)} className={`min-h-11 text-[13.5px] font-bold ${pregunta ? "text-ink/70" : "text-danger"}`}>{pregunta ? E2("Cancelar gratis", "Cancel for free") : E2("Cancelar", "Cancel")}</button></div> : null;
  const barra = fin ? <Button variant="action" block onClick={() => router.push(`/n/${p.negocio.id}`)}>{E2("Ver sus otras paradas", "See its other stops")}</Button> : c.cambio ? <Button variant="action" block disabled={ocupado} onClick={si}>{E2("Sí, recojo ahí", "Yes, I’ll pick up there")}</Button>
    : aqui || c.tarde ? <Button variant="action" icon="pin" block onClick={llegar}>{E2("Cómo llegar", "Directions")}</Button> : undefined;
  const cambio = c.cambio && !fin ? <div className={caja}>{([[E2("ANTES", "BEFORE"), c.cambio.antes, false], [E2("AHORA", "NOW"), c.cambio.lugar, true]] as const).map(([a, b, on], i) => (
    <div key={a} className={i ? "mt-3 border-t border-ink/[.07] pt-3" : ""}><div className={K}>{a}</div><div className={`mt-1.5 break-words text-[14px] font-bold ${on ? "" : "text-ink/60 line-through"}`}>{b}</div></div>))}</div> : null;
  const mapa = <div className={caja}><MiniMapa centro={[c.lat, c.lng]} etiqueta={aqui ? E2("ESTÁ AQUÍ", "IT’S HERE") : E2("LA PARADA", "THE STOP")} lugar={c.cambio?.lugar ?? c.lugar} desk={desk} al={llegar} /></div>;
  const cuenta = <Resumen es={es} lineas={p.lineas.map((l) => ({ q: l.q, n: l.name, sum: l.sum, p: l.price }))} total={p.total}
    cargos={[["Subtotal", p.sub], [p.taxL, p.tax], ...(p.servicio ? [[p.servicioL, p.servicio]] : []), ...(p.pequeno ? [[p.pequenoL, p.pequeno]] : [])] as [string, string][]} />;
  const escribir = <div className="flex"><Button variant="secondary" icon="chat" block onClick={() => router.push(`/cuenta/mensajes/${p.negocio.id}?op=${encodeURIComponent(p.numero)}`)}>{E2("Escribir al negocio", "Message the business")}</Button></div>;
  return (<>
    <Marco es={es} pantalla="CAMION-PEDIDO" titulo={E2("Tu pedido", "Your order")} sub={`${E2("Pedido #", "Order #")}${p.numero} · ${N}`} volver={() => volverA(router, desk ? `/n/${p.negocio.id}` : "/cuenta/pedidos")} atras={N} {...(barra ? { barra } : {})}
      izq={<>{franja}<Encabezado k={k} t={t} s={s}>{!fin && codigo && p.status === "confirmed" ? <div data-codigo-recoger className="mt-4 flex items-center justify-between rounded-[14px] bg-ink/5 px-4 py-3"><span className="text-[13.5px] font-bold">{E2("Tu código", "Your code")}</span><span className="font-display text-[24px] font-extrabold leading-none tracking-[0.06em]">{codigo}</span></div> : null}</Encabezado>
        {cambio}{!fin && !ido && !pregunta && p.status === "confirmed" ? <div className="grid"><OrderTracker steps={pasos} horizontal={desk} /></div> : null}{!fin && !c.cambio ? donde : null}{pregunta ? noVa : null}</>}
      der={<>{!fin && (aqui || c.cambio) ? mapa : null}{cuenta}{fin ? null : escribir}{pregunta ? null : noVa}{fin ? null : <SiAlgoSaleMal es={es} />}</>} />
    {aviso ? <Aviso msg={aviso} /> : null}
  </>);
}
