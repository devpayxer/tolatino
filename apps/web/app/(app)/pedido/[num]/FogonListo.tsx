"use client";
/* F-3 (dibujo fogon-listo) · El pedido confirmado de una venta con fecha, para recoger: cuándo, dónde, el código, lo pedido, cambiar la hora y cancelar. */
import { volverA } from "@/lib/volver-atras";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { conRed, esFallo } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo } from "@/lib/encargos-comun";
import { refrescar } from "@/lib/nativo/senal";
import type { FogonPedido } from "@/lib/fogon-cliente";
import type { PedidoVista } from "@/lib/pedir";
import { cancelaPedido } from "@/lib/puede-cancelar";
import { cambiarHoraPedido } from "../../venta/[enlace]/acciones";
import { Aviso, Button, caja, Cuando, Donde, Icon, K, Resumen, tx } from "../../venta/[enlace]/piezas";
import { CodigoRecoger } from "./CodigoRecoger";
import dynamic from "next/dynamic";
import { SiAlgoSaleMal } from "./SiAlgoSaleMal";

const PedidoConFecha = dynamic(() => import("./limpio/Fecha").then((m) => m.PedidoConFecha), { loading: () => null });

export function FogonListo({ p, f, es, sg, franja = null, hoy = false, guarda = null, limpio = null }: { limpio?: ReactNode | null /* 30 dic (MG) · su dibujo: con cliente.limpio, la vista nueva */;  p: PedidoVista; f: FogonPedido; es: boolean; franja?: ReactNode; sg: string /* OA · «PST», o nada */; hoy?: boolean /* es el día de recoger */; guarda?: { es: string; en: string } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), desk = useAncho() >= 1024;
  const [hoja, setHoja] = useState(false), [sel, setSel] = useState<string | null>(null), [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState<string | null>(null);
  const cuando = (p.encargo?.largo ?? "").replace(/^./, (x) => x.toUpperCase()), n = p.negocio;
  const sub = `${E2("PEDIDO #", "ORDER #")}${p.numero} · ${n.nombre.toUpperCase()}`;
  const titulo = E2("Tu pedido", "Your order");
  const guardar = async (id: string | null = sel) => {
    if (!id || ocupado) return;
    setOcupado(true);
    const r = await conRed(() => cambiarHoraPedido(p.numero, id), { repetible: true });
    setOcupado(false);
    if (esFallo(r) || !r.ok) { setAviso(tx(r.msg, es)); if (!esFallo(r)) { setSel(null); refrescar(router); } return; }
    setHoja(false); setSel(null); refrescar(router);
  };
  const llegar = n.lat != null && n.lng != null && n.direccion ? () => abrirComoLlegar({ lat: n.lat, lng: n.lng }) : null;
  /* El día de recoger (dibujo fogon-codigo): la hora grande, el código y a dónde. */
  const dia1 = !!(hoy && f.codigo), [fechaL = "", horaL = ""] = [cuando.slice(0, cuando.lastIndexOf(", ")), cuando.slice(cuando.lastIndexOf(", ") + 2)];
  const horas = f.horas.map((h) => (h.id === f.hora ? { ...h, llena: false } : h)), dia = horas[0]?.fecha ?? "";
  if (limpio) {
    const dirL = n.direccion ?? n.zona, dF = p.encargo?.fecha ? diaLargo(p.encargo.fecha) : null, cuandoL = dF ? E2(`Lo recoges el ${dF.es.split(" de ")[0]} a las ${horaL}.`, `You pick it up ${dF.en} at ${horaL}.`) : E2(`Lo recoges: ${cuando}.`, `You pick it up: ${cuando}.`);
    return <PedidoConFecha pantalla="FOGON-LISTO" p={p} es={es} dib={limpio} franja={franja} arriba={tx(f.titulo, es)} t={dia1 ? E2(`Hoy recoges a las ${horaL}`, `Pick up today at ${horaL}`) : E2("Pedido confirmado", "Order confirmed")} s={dia1 ? E2("Da tu código cuando te lo entreguen.", "Give your code when they hand it to you.") : cuandoL}
      codigo={f.codigo ? { v: f.codigo, nota: null } : null} pasos={null} ya={0} guarda={guarda ? tx(guarda, es) : null} lugar={{ t: dirL, d: n.nombre, punto: llegar ? [n.lat!, n.lng!] : null, llegar }}
      cambio={null} decide={false} cancela={cancelaPedido(p) ? { l: E2("Cancelar", "Cancel"), d: p.encargo?.cancela.hasta ? E2(`Gratis hasta el ${p.encargo.cancela.hasta}`, `Free until ${p.encargo.cancela.hasta}`) : null } : null}
      hora={f.cambia ? { sg, horas, sel: f.hora, ocupado, abierta: hoja, abrir: (x) => { setAviso(null); setHoja(x); }, guardar: (id) => void guardar(id) } : null} otras={null} fin={false} aviso={aviso} volver={() => volverA(router, "/cuenta/pedidos")} ve={(x) => router.push(x)} />;
  }
  const barra = dia1 && llegar ? <Button variant="action" icon="pin" block onClick={llegar}>{E2("Cómo llegar", "Directions")}</Button> : null;
  const izq = dia1 ? (
    <>
      {franja}
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className={K}>{E2("HOY RECOGES", "PICKUP TODAY")}</div>
        <div className="mt-[7px] font-display text-[30px] font-extrabold leading-[1.1] tracking-[-0.045em]">{horaL}</div>
        <div className="mt-1 text-[13.5px] font-medium text-ink/[.62]">{fechaL}</div>
        <div data-codigo-recoger className="mt-4 rounded-[14px] bg-paper px-3.5 py-4">
          <div className={K}>{E2("TU CÓDIGO PARA RECOGER", "YOUR PICKUP CODE")}</div>
          <div className="mt-2 font-mono text-[52px] font-bold leading-none tracking-[0.3em]">{f.codigo}</div>
          <div className="mt-2.5 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Dilo solo cuando te entreguen tu pedido.", "Say it only when they hand you your order.")}</div>
        </div>
      </div>
      <div className={`${caja} px-4 py-3.5`}>
        <div className={K}>{E2("RECOGES EN", "PICK UP AT")}</div>
        <div className="mt-2.5"><Donde t={n.direccion ?? E2(`Zona de ${n.zona}`, `${n.zona} area`)} s={n.nombre} /></div>
        {guarda ? <div className="mt-2.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">{tx(guarda, es)}</div> : null}
      </div>
    </>
  ) : (
    <>
      {franja}
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-[46px] flex-none place-items-center rounded-[15px] bg-open/10"><Icon name="check" size={22} color="var(--tl-open-text)" strokeWidth={2.4} /></span>
          <div className="min-w-0 flex-1">
            <div className={K}>{E2("CONFIRMADO", "CONFIRMED")}</div>
            <div className="mt-[7px] text-balance font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[28px]">{cuando}</div>
          </div>
        </div>
        <div className="mt-[18px] border-t border-ink/[.07] pt-4"><Donde t={n.direccion ?? E2(`Zona de ${n.zona}`, `${n.zona} area`)} s={E2("Recoges aquí.", "Pick up here.")} {...(llegar ? { boton: E2("Cómo llegar", "Directions"), onBoton: llegar } : {})} /></div>
      </div>
      {f.codigo ? <CodigoRecoger codigo={f.codigo} es={es} /> : null}
    </>);
  const der = (
    <>
      <Resumen es={es} lineas={p.lineas.map((l) => ({ q: l.q, n: l.name, sum: l.sum, p: l.price }))} total={p.total}
        cargos={[["Subtotal", p.sub], [p.taxL, p.tax], ...(p.servicio ? [[p.servicioL, p.servicio]] : []), ...(p.pequeno ? [[p.pequenoL, p.pequeno]] : [])] as [string, string][]} />
      <div className="flex"><Button variant="secondary" icon="chat" block onClick={() => router.push(`/cuenta/mensajes/${n.id}?op=${encodeURIComponent(p.numero)}`)}>{E2("Escribir al negocio", "Message the business")}</Button></div>
      {f.cambia ? <div className="flex"><Button variant="secondary" icon="clock" block onClick={() => { setSel(null); setHoja(true); }}>{E2("Cambiar la hora", "Change the time")}</Button></div> : null}
      {cancelaPedido(p) ? <div className="flex justify-center"><button type="button" onClick={() => router.push(`/pedido/${p.numero}/cancelar`)} className="min-h-11 text-[13px] font-bold text-danger">{E2("Cancelar", "Cancel")}</button></div> : null}
      <SiAlgoSaleMal es={es} />
    </>);
  return (
    <>
      {!desk ? (
        <div data-pantalla="FOGON-LISTO" className={`min-h-dvh bg-paper ${barra ? "pb-[120px]" : "pb-10"}`}>
          <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3">
            <button type="button" aria-label={E2("Volver", "Back")} onClick={() => volverA(router, "/cuenta/pedidos")} className="grid size-11 flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={18} strokeWidth={2} /></button>
            <div className="min-w-0 flex-1">
              <div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{titulo}</div>
              <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{sub}</div>
            </div>
          </div>
          <div className="flex flex-col gap-3 px-4 pt-4">{izq}{der}</div>
          {barra ? <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{barra}</div> : null}
        </div>
      ) : (
        <div data-pantalla="FOGON-LISTO" className="min-h-dvh bg-paper px-[30px] pb-[60px] pt-[22px]">
          <div className="mx-auto max-w-[1180px]">
            <button type="button" onClick={() => volverA(router, `/n/${n.id}`)} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} />{n.nombre}</button>
            <h1 className="m-0 mt-2 font-display text-[32px] font-extrabold leading-none tracking-[-0.045em]">{titulo}</h1>
            <div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{sub}</div>
            <div className="mt-6 grid grid-cols-[minmax(0,1fr)_372px] items-start gap-x-12">
              <div className="flex min-w-0 flex-col gap-3.5">{izq}</div>
              <aside className="flex flex-col gap-3">{der}{barra ? <div className="grid">{barra}</div> : null}</aside>
            </div>
          </div>
        </div>
      )}
      {hoja ? (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => setHoja(false)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={E2("Cambiar la hora", "Change the time")} className="absolute inset-x-0 bottom-0 flex max-h-full flex-col gap-3 overflow-y-auto rounded-t-[26px] bg-paper px-4 pb-[22px] pt-3 lg:bottom-auto lg:left-1/2 lg:right-auto lg:top-[140px] lg:w-[460px] lg:-translate-x-1/2 lg:rounded-[22px] lg:pt-4">
            <div className="flex items-center justify-between pl-1"><span className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{E2("Cambiar la hora", "Change the time")}</span><button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => setHoja(false)} className="grid size-11 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button></div>
            <div className={caja}><Cuando sg={sg} es={es} horas={horas} dia={dia} sel={sel ?? f.hora} onDia={() => undefined} onSel={setSel} /></div>
            <div className="flex"><Button variant="action" block disabled={!sel || sel === f.hora || ocupado} onClick={() => void guardar()}>{E2("Guardar la hora", "Save the time")}</Button></div>
          </div>
        </div>) : null}
      {aviso ? <Aviso msg={aviso} /> : null}
    </>
  );
}
