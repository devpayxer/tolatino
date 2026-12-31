import { redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { misTarjetas, tarjetaDe } from "@/lib/cobros";
import { pagoFogon, vencidoFogon, ventaVista } from "@/lib/fogon-cliente";
import { idioma } from "@/lib/idioma";
import { sinAceptarVigente } from "@/lib/legal";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";
import { PagarVacio } from "../limpio/Vacio";
import { PagarFogon } from "./PagarFogon";
import { Vencido } from "./Vencido";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Finalizar pedido · To'Latino", "Checkout · To'Latino");

/* F-3 · Pago de una venta con fecha: paso 1 (hora) y paso 2 (?paso=2). Sin sesión, entra y vuelve; sin carrito vivo, a la venta. */
export default async function Page({ params, searchParams }: { params: Promise<{ enlace: string }>; searchParams?: Promise<{ paso?: string; v?: string }> }) {
  const [{ enlace }, lang, u, sp, limpio] = await Promise.all([params, idioma(), yo(), searchParams, clienteLimpio()]);
  const ruta = `/venta/${encodeURIComponent(enlace)}`;
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`${ruta}/pagar${sp?.paso === "2" ? "?paso=2" : ""}`)}`);
  const pago = await pagoFogon(u.id, enlace);
  if (!pago) {
    // Se acabó el reloj: lo que tenía y lo que todavía alcanza. Sin eso, a la venta.
    const x = await vencidoFogon(u.id, enlace), v = x ? await ventaVista(enlace, u.id) : null;
    if (limpio && !x && !sp?.v) { const w = await ventaVista(enlace, u.id); if (w?.estado === "abierta" && w.vende) return <PagarVacio es={lang === "es"} enlace={enlace} dib={<DibujoCliente k="k-pedidos" n={130} />} />; }
    if (!x || !v) redirect(sp?.v ? `${ruta}?vencido=1` : ruta);
    const { id: _id, ...venta } = v;
    return <Vencido x={x} v={venta} es={lang === "es"} limpio={limpio ? <DibujoCliente k="k-citas" n={84} /> : undefined} />;
  }
  const vista = limpio ? await ventaVista(enlace, u.id) : null, fotos = Object.fromEntries(vista?.productos.map((p) => [p.id, p.foto]) ?? []);
  const T = await tarjetaDe(pago.negocio.id), modo = T.modo;
  const tarjeta = T.on && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  return <PagarFogon limpio={limpio ? { fotos, relojMin: vista?.relojMin ?? 0 } : null} pago0={pago} paso={sp?.paso === "2" && pago.elegida ? 2 : 1} es={lang === "es"} tarjeta={tarjeta} acepta={await sinAceptarVigente(u.id).catch(() => false)} />;
}
