"use client";
import { volverA } from "@/lib/volver-atras";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { conRed, esFallo } from "@/lib/con-red";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import type { verEnlace } from "@/lib/fogon-enlace";
import { tomarPedidoAMano } from "../../[enlace]/acciones";
import { Marco } from "../../[enlace]/Marco";
import { Aviso, Button, caja, Donde, Icon, K, Reloj, Resumen, tx } from "../../[enlace]/piezas";
import { useReloj } from "../../[enlace]/reloj";

const PedidoManoLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.PedidoManoLimpio));

export function PedidoMano({ t, x, es, limpio, dib }: { dib?: ReactNode; t: string; x: NonNullable<Awaited<ReturnType<typeof verEnlace>>>; es: boolean; limpio?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const vivo = x.estado === "vivo";
  const txt = useReloj(vivo ? x : null, () => refrescar(router));
  const pagar = async () => {
    if (ocupado) return;
    setOcupado(true);
    const r = await conRed(() => tomarPedidoAMano(t), { repetible: true });
    if (!esFallo(r) && r.ok) return void router.push(r.pagado ? "/cuenta/pedidos" : `/venta/${r.enlace}/pagar`);
    setOcupado(false);
    if (!esFallo(r) && (r.entrar || r.perfil)) return void router.push(`/entrar?volver=${encodeURIComponent(`/venta/p/${t}`)}`);
    setMsg(tx(r.msg, es));
  };
  const fecha = tx(diaLargo(x.fecha), es).replace(/^./, (a) => a.toUpperCase()), sub = x.lineas.reduce((a, l) => a + l.unit * l.q, 0);
  if (limpio) return <PedidoManoLimpio negocioId={x.negocioId} dib={dib} es={es} estado={x.estado} entrega={x.modo === "delivery"} cuando={`${fecha}, ${horaPared(x.hora)}`} negocio={x.negocio} titulo={tx(x.titulo, es)} reloj={txt} lineas={x.lineas.map((l) => ({ q: l.q, n: tx(l.n, es), cents: l.unit * l.q }))} sub={sub} total={x.total} extra={x.total != null && x.total > sub ? x.total - sub : null}
    msg={msg} ocupado={ocupado} onPagar={pagar} onVer={() => router.push("/cuenta/pedidos")} onVolver={() => volverA(router, `/n/${x.negocioId}`)} />;
  const izq = x.estado === "vencido" ? (
    <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
      <div className="flex items-start gap-3.5">
        <span className="grid size-[46px] flex-none place-items-center rounded-[15px] bg-ink/5"><Icon name="clock" size={22} strokeWidth={2.2} /></span>
        <div className="min-w-0 flex-1">
          <div className={K}>{E2("SE ACABÓ EL TIEMPO", "TIME RAN OUT")}</div>
          <div className="mt-[7px] text-[13.5px] font-medium leading-[1.5] text-ink/[.62]">{E2("Pídele otro al negocio.", "Ask the business for a new one.")}</div>
        </div>
      </div>
    </div>
  ) : (
    <>
      {vivo ? <Reloj es={es} txt={txt} className="rounded-[14px]" /> : null}
      <div className={caja}>
        <div className={K}>{x.modo === "delivery" ? E2("ENTREGA", "DELIVERY") : E2("RECOGES", "PICKUP")}</div>
        <div className="mt-[11px]"><Donde t={`${fecha}, ${horaPared(x.hora)}`} s={x.negocio} /></div>
      </div>
      {x.estado === "pagado" ? <div className={`${caja} text-[13.5px] font-bold`}>{E2("Ya está pagado.", "Already paid.")}</div> : null}
    </>);
  const der = x.estado === "vencido" ? null : <Resumen es={es} lineas={x.lineas.map((l) => ({ q: l.q, n: tx(l.n, es), p: usd(l.unit * l.q) }))} total={x.total == null ? E2("Según la dirección", "Based on address") : usd(x.total)}
    cargos={[["Subtotal", usd(sub)], ...(x.total != null && x.total > sub ? [[E2("Impuesto y cargos", "Tax and fees"), usd(x.total - sub)] as [string, string]] : [])]} />;
  return (
    <>
      <Marco es={es} pantalla="FOGON-MANO" titulo={E2("Tu pedido", "Your order")} sub={`${tx(x.titulo, es)} · ${x.negocio}`} atras={x.negocio} volver={() => volverA(router, `/n/${x.negocioId}`)} izq={izq} der={der}
        barra={vivo ? <Button variant="action" block disabled={ocupado} onClick={pagar}>{E2("Pagar", "Pay")}</Button> : x.estado === "pagado" ? <Button variant="secondary" block onClick={() => router.push("/cuenta/pedidos")}>{E2("Ver mis pedidos", "See my orders")}</Button> : undefined} />
      {msg ? <Aviso msg={msg} /> : null}
    </>
  );
}
