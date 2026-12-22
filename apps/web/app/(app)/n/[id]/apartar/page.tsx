import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { dirEnvio, opcionesApartar } from "@/lib/apartados";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { Apartar } from "./Apartar";
import { llave } from "@/lib/llaves-proveedores";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu apartado · To'Latino" };

/* APP-NEG-TIENDA-APARTADO: lo que apartaste en la Tienda de la ficha (el carrito vive en el teléfono), cuándo pasas y
   revisar y enviar. Los días y horas salen del horario de la tienda (el servidor decide). Enviar pide cuenta. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  const o = await opcionesApartar(id, u?.id ?? null);
  if (!o) redirect(`/n/${id}`);
  // Envío de la tienda (4q-2): la tarjeta y la dirección de la persona (solo si la tienda envía, tiene plan o cobra en línea lo que se recoge, P-1).
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = (o.envio || o.plan || o.pagoLinea) && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  const dir = o.envio && u ? await dirEnvio(u.id, id) : null;
  return <Apartar o={o} es={lang === "es"} yo={!!u} pago={pago} dir={dir} />;
}
