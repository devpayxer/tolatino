import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { evpVista } from "@/lib/evento-privado";
import { EstadoEvp } from "./EstadoEvp";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaPrivado } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu evento privado · To'Latino", "Your private event · To'Latino");

/* APP-NEG-EVENTO-PRIVADO · estado (EP-…): PENDIENTE · TE MANDARON SU PROPUESTA · TE PROPONEN UN CAMBIO · CONFIRMADO · NO PUDO · SIN RESPUESTA ·
   CANCELADO. Solo la ve quien la pidió (otra cuenta → 404). Al abrirla corre su barrido. Con una propuesta abierta, la tarjeta para el depósito. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/privado/${num}`)}`);
  const x = await evpVista(u.id, num);
  if (!x) notFound();
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = x.quote && x.quote.st === "sent" && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  return <EstadoEvp franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaPrivado(x)} es={lang === "es"} />} x={x} es={lang === "es"} pago={pago} />;
}
