import { clienteLimpio } from "@/lib/cliente-limpio";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { opcionesRenta } from "@/lib/rentas";
import { Rentar } from "./Rentar";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Rentar · To'Latino", "Rent · To'Latino");

/* APP-NEG-RENTAR: llega desde la pestaña Tienda de la ficha (?a=artículo). Los días para recoger salen del horario del
   negocio (el servidor decide). Ver no pide cuenta; apartar sí. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  const o = typeof sp.a === "string" ? await opcionesRenta(id, sp.a) : null;
  if (!o) redirect(`/n/${id}?tab=shop`);
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  return <Rentar limpio={await clienteLimpio()} o={o} es={lang === "es"} yo={!!u} pago={pago} />;
}
