import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { rsvDelIntento, rsvHold } from "@/lib/reservas";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { llave } from "@/lib/llaves-proveedores";
import { Detalles } from "./Detalles";
import { conSiglasDe } from "@/lib/zona-servidor";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Solicitud de mesa · To'Latino", "Table request · To'Latino");

/* APP-NEG-RESERVA (prototipo rsvDetVals): la mesa retenida 5 minutos, a nombre de quién, ocasión, necesidades, nota y SMS.
   Sin sesión → Entra y vuelve a la pestaña. Sin retención (ya se envió o se eligió otra hora) → vuelve a la pestaña. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ hold?: string }> }) {
  const [{ id }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/n/${id}?tab=rsv`)}`);
  const h = sp.hold ? await rsvHold(u.id, sp.hold) : null;
  const ya = !h && sp.hold ? await rsvDelIntento(u.id, sp.hold) : null;
  if (ya) redirect(`/reserva/${ya}`); // Seguridad · S-65
  if (!h || h.negocio.id !== id) redirect(`/n/${id}?tab=rsv`);
  // C-11a · Si esta mesa pide tarjeta en garantía: sus tarjetas guardadas (o poner una). Hoy no se cobra ni se retiene nada.
  const modo = h.garantia ? await modoDeNegocio(id) : "apagado";
  const pago = h.garantia && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  return <Detalles limpio={await clienteLimpio()} h={await conSiglasDe(h, id, u.id)} es={lang === "es"} pago={pago} />;
}
