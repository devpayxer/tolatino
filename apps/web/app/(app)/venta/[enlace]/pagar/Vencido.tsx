"use client";
/* F-3 (dibujo fogon-vencido) · Se acabó el reloj: qué tenía, qué queda ahora y volver a apartar lo que alcanza. El servidor dice las cantidades y la cuenta. */
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { conRed, esFallo } from "@/lib/con-red";
import { usd } from "@/lib/dinero-comun";
import { diceSinCobro } from "@/lib/como-se-pago";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import type { VencidoV, VentaV } from "@/lib/fogon-cliente";
import { dejarDeEsperar, esperarProducto, guardarCesta } from "../acciones";
import { Marco } from "../Marco";
import { Aviso, Button, caja, Foto, Icon, K, Resumen, Tag, tx } from "../piezas";

const VencidoNuevo = dynamic(() => import("../../../pago/limpio/Fecha").then((m) => m.VencidoLimpio), { loading: () => null }); // 30 dic (MG) · detrás de cliente.limpio

export function Vencido({ x, v, es, limpio }: { x: VencidoV; v: VentaV; es: boolean; limpio?: ReactNode /* la ilustración: con ella, el dibujo nuevo */ }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ruta = `/venta/${v.enlace}`;
  const [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const [espera, setEspera] = useState<string[]>(() => v.esperas.map((e) => e.producto));
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(`${ruta}/pagar`)}`);
  const apartar = async () => {
    if (ocupado) return;
    setOcupado(true);
    const r = await conRed(() => guardarCesta(v.enlace, x.entra), { repetible: true });
    if (!esFallo(r) && r.ok) return void refrescar(router); // con carrito vivo, la misma ruta ya es el paso 1
    setOcupado(false);
    if (!esFallo(r) && (r.entrar || r.perfil)) return entrar();
    setMsg(tx(r.msg, es));
    if (!esFallo(r)) refrescar(router);
  };
  const anotar = async (id: string, q: number) => {
    const p = v.productos.find((y) => y.id === id);
    // Con opciones o caja surtida hay que elegir otra vez: eso se hace en la venta.
    if (!p || p.opciones.length || p.piezas) return router.push(ruta);
    const quitar = espera.includes(id);
    const r = await conRed(() => (quitar ? dejarDeEsperar(v.enlace, id) : esperarProducto(v.enlace, { p: id, q })), { repetible: true });
    if (esFallo(r)) return setMsg(tx(r.msg, es));
    if (!r.ok) { if (r.entrar || r.perfil) return entrar(); return setMsg(tx(r.msg, es)); }
    setEspera((l) => (quitar ? l.filter((y) => y !== id) : [...l, id]));
  };
  const sub = (l: VencidoV["caben"][number]) => [...l.ops.map((o) => tx(o, es)), ...l.sabores.map((s) => `${s.q}× ${tx(s.n, es)}`), l.nota ? `“${l.nota}”` : ""].filter(Boolean).join(" · ");
  const foto = (p: string) => v.productos.find((y) => y.id === p)?.foto ?? null;
  const hay = (l: VencidoV["lineas"][number]) => (l.caben >= l.q ? E2("Todavía hay", "Still available") : E2(`${l.caben === 1 ? "Queda" : "Quedan"} ${l.caben}`, `${l.caben} left`));
  const c = x.cuenta, subtotal = x.caben.reduce((a, l) => a + l.cents, 0);
  const cargos: [string, string][] = c ? [["Subtotal", usd(c.sub)], [E2("Impuesto", "Tax"), usd(c.tax)], ...(c.servicio ? [[E2("Cargo de servicio", "Service fee"), usd(c.servicio)] as [string, string]] : [])] : [["Subtotal", usd(subtotal)]];
  if (limpio) return <VencidoNuevo es={es} dib={limpio} venta={tx(v.titulo, es)} dice={diceSinCobro(E2)} volver={() => router.push(ruta)} ocupado={ocupado} apartar={x.entra.length ? () => void apartar() : null} aviso={msg}
    lineas={x.lineas.map((l) => ({ p: l.p, q: l.q, n: tx(l.n, es), foto: foto(l.p), hay: l.caben > 0 ? hay(l) : null, anotada: espera.includes(l.p), anotar: () => void anotar(l.p, l.q) }))}
    caben={x.caben.map((l) => ({ q: l.q, n: tx(l.n, es), sum: sub(l).replaceAll(" · ", ", "), p: usd(l.cents), foto: foto(l.p) }))} cargos={cargos} total={c ? usd(c.total) : null} />;
  const izq = (
    <>
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-[46px] flex-none place-items-center rounded-[15px] bg-ink/5"><Icon name="clock" size={22} strokeWidth={2.2} /></span>
          <div className="min-w-0 flex-1">
            <div className={K}>{E2("SE ACABÓ EL TIEMPO", "TIME RAN OUT")}</div>
            <div className="mt-[7px] text-balance font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[28px]">{E2("Soltamos lo que tenías", "We released your items")}</div>
            <div className="mt-[7px] text-[13.5px] font-medium leading-[1.5] text-ink/[.62]">{diceSinCobro(E2)}</div>
          </div>
        </div>
      </div>
      <div className={caja}>
        <div className={K}>{E2("LO QUE TENÍAS", "WHAT YOU HAD")}</div>
        <div className="mt-1">
          {x.lineas.map((l, i) => (
            <div key={i} data-tenia={l.p} className={`flex items-start gap-3 py-3 ${i ? "border-t border-ink/[.07]" : ""}`}>
              <Foto src={v.productos.find((p) => p.id === l.p)?.foto ?? null} w={96} className="size-14 flex-none rounded-[12px]" />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-bold leading-[1.35]">{l.q} × {tx(l.n, es)}</div>
                {l.caben > 0 ? <div className="mt-1.5 font-mono text-[11px] font-bold tracking-[0.08em] text-open-text">{l.caben >= l.q ? E2("TODAVÍA HAY", "STILL AVAILABLE") : E2(`${l.caben === 1 ? "QUEDA" : "QUEDAN"} ${l.caben}`, `${l.caben} LEFT`)}</div> : (
                  <>
                    <div className="mt-1.5"><Tag tone="ink">{E2("AGOTADO", "SOLD OUT")}</Tag></div>
                    <div className="mt-2.5 flex"><Button variant="secondary" size="md" aria-pressed={espera.includes(l.p)} onClick={() => anotar(l.p, l.q)}>{espera.includes(l.p) ? E2("Te avisamos", "We’ll tell you") : E2("Anotarme en la lista de espera", "Join the waitlist")}</Button></div>
                  </>)}
              </div>
            </div>))}
        </div>
      </div>
    </>);
  const der = x.caben.length ? <Resumen es={es} lineas={x.caben.map((l) => ({ q: l.q, n: tx(l.n, es), sum: sub(l), p: usd(l.cents) }))} total={c ? usd(c.total) : null}
    cargos={cargos} /> : null;
  return (
    <>
      <Marco es={es} pantalla="FOGON-VENCIDO" titulo={E2("Tu pedido", "Your order")} sub={`${tx(v.titulo, es)} · ${v.negocio.nombre}`} atras={v.negocio.nombre} volver={() => router.push(ruta)} izq={izq} der={der}
        barra={x.entra.length ? <Button variant="action" block disabled={ocupado} onClick={apartar}>{E2("Volver a apartar lo que queda", "Hold what’s left again")}</Button> : <Button variant="secondary" block onClick={() => router.push(ruta)}>{E2("Ir a la venta", "Go to the sale")}</Button>} />
      {msg ? <Aviso msg={msg} /> : null}
    </>
  );
}
