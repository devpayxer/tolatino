import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { bookingViaje } from "@/lib/viajes";
import { ViajeBooking } from "./ViajeBooking";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Reservar · To'Latino", "Book · To'Latino");

/* APP-NEG-TRANS-RESERVA (neg-trans-flow.js bookVals): llega desde la hoja del servicio con ?s=servicio. 1 Tu viaje → 2 Día y hora →
   3 Revisa y envía. Asiento, vehículo completo, caja (4y-2) y mudanza con fotos (4y-2). Sin licencia válida → la ficha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ id }, sp, lang, u] = await Promise.all([params, searchParams, idioma(), yo()]);
  if (!sp.s || !/^\d{1,18}$/.test(sp.s)) redirect(`/n/${id}?tab=svc`);
  const b = await bookingViaje(id, sp.s, u?.id ?? null);
  if (!b) notFound();
  if (!b.booking) redirect(`/n/${id}?tab=svc`);
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  return <ViajeBooking limpio={await clienteLimpio()} b={b} es={lang === "es"} pago={pago} yo={!!u} />;
}
