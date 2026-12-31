import { notFound, redirect } from "next/navigation";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { misTarjetas, tarjetaDe } from "@/lib/cobros";
import { idioma } from "@/lib/idioma";
import { sinAceptarVigente } from "@/lib/legal";
import { llave } from "@/lib/llaves-proveedores";
import { medidaVista, pagoMedida } from "@/lib/medida";
import { titulo } from "@/lib/titulo";
import { PagarPastel } from "./PagarPastel";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Finalizar pedido · To'Latino", "Checkout · To'Latino");

/* C-7c · Aprobar el precio y pagarlo completo. Sin precio que valga, o con el día lleno, al pedido de precio. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/pastel/p/${id}/pagar`)}`);
  const v = await medidaVista(u.id, id);
  if (!v) notFound();
  if (v.numero) redirect(`/pedido/${v.numero}`);
  if (!v.precio || v.lleno) redirect(`/pastel/p/${id}`);
  const pago = await pagoMedida(u.id, id), T = await tarjetaDe(v.negocio.id), modo = T.modo;
  const tarjeta = T.on && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  return <PagarPastel limpio={await clienteLimpio()} v={v} pago0={pago} es={lang === "es"} tarjeta={tarjeta} acepta={await sinAceptarVigente(u.id).catch(() => false)} />;
}
