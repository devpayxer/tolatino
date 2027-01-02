import { clienteLimpio } from "@/lib/cliente-limpio";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { opcionesMercado } from "@/lib/mercado";
import { PedidoMercado } from "./PedidoMercado";
import { llave } from "@/lib/llaves-proveedores";
import { catalogoMayoreo, compradorDe } from "@/lib/mayoreo";
import { PedidoMayoreo } from "./PedidoMayoreo";
import { conSiglasDe, zonaDePersona } from "@/lib/zona-servidor";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu pedido del mercado · To'Latino", "Your market order · To'Latino");

/* APP-NEG-MERC-PEDIDO (neg-merc-flow.js): lo que agregaste en la ficha (el carrito vive en el teléfono), cómo lo recibes, si
   algo no hay, cuándo, y revisar y enviar. Las horas con cupo, el mínimo, el envío y lo que se retiene los decide el servidor.
   Ver no pide cuenta; enviar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ may?: string }> }) {
  const [{ id }, lang, u, q] = await Promise.all([params, idioma(), yo(), searchParams]);
  // P-3 · El pedido al por mayor: su carrito y sus reglas son aparte.
  if (q.may) {
    const cat = await catalogoMayoreo(id, u?.id ?? null);
    if (!cat || cat.lleno) redirect(`/n/${id}`); // con el mes lleno la ficha lo dice: no se arma un pedido que el servidor va a rechazar
    const m = await modoDeNegocio(id);
    const p = m !== "apagado" && cat.formas.tarjeta ? { modo: m, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, m) : [] } : null;
    return <PedidoMayoreo limpio={await clienteLimpio()} cat={cat} es={lang === "es"} yo={!!u} miZona={u ? await zonaDePersona(u.id) : cat.tz} pago={p} comprador={u ? await compradorDe(u.id) : null} />;
  }
  const o = await opcionesMercado(id, u?.id ?? null);
  if (!o) redirect(`/n/${id}`);
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" && o.tarjeta ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  return <PedidoMercado limpio={await clienteLimpio()} o={await conSiglasDe(o, id, u?.id)} es={lang === "es"} yo={!!u} pago={pago} />;
}
