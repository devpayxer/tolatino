import { clienteLimpio } from "@/lib/cliente-limpio";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { dirEnvio, opcionesApartar } from "@/lib/apartados";
import { misTarjetas, modoDeNegocio } from "@/lib/cobros";
import { Apartar } from "./Apartar";
import { llave } from "@/lib/llaves-proveedores";
import { db } from "@/lib/db";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu apartado · To'Latino", "Your hold · To'Latino");

/* APP-NEG-TIENDA-APARTADO: lo que apartaste en la Tienda de la ficha (el carrito vive en el teléfono), cuándo pasas y
   revisar y enviar. Los días y horas salen del horario de la tienda (el servidor decide). Enviar pide cuenta. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  const o = await opcionesApartar(id, u?.id ?? null);
  if (!o) redirect(`/n/${id}`);
  // Envío de la tienda (4q-2): la tarjeta y la dirección de la persona (solo si la tienda envía, tiene plan o cobra en línea lo que se recoge, P-1).
  const modo = await modoDeNegocio(id); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = (o.envio || o.plan || o.pagoLinea || o.encargos) && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: u ? await misTarjetas(u.id, modo) : [] } : null;
  const dir = o.envio && u ? await dirEnvio(u.id, id) : null;
  // P-2 · Los plazos de un encargo se dicen con el reloj de la tienda.
  const tz = (await db().query<{ tz: string }>(`select c.timezone as tz from businesses b join cities c on c.id = b.city_id where b.id = $1`, [id])).rows[0]!.tz;
  return <Apartar limpio={await clienteLimpio()} o={o} es={lang === "es"} yo={!!u} pago={pago} dir={dir} tz={tz} />;
}
