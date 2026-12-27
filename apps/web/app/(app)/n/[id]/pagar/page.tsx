import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { menuPublico } from "@/lib/pedir";
import { conUnidades } from "@/lib/unidades-menu";
import { misTarjetas, tarjetaDe } from "@/lib/cobros";
import { sinAceptarVigente } from "@/lib/legal";
import { Pagar } from "./Pagar";
import { llave } from "@/lib/llaves-proveedores";
import { alergiasDe } from "@/lib/alergia-pedido";
import { db } from "@/lib/db";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Finalizar pedido · To'Latino", "Checkout · To'Latino");

/* APP-NEG-CHECKOUT (prototipo ckVals, master 1f · pantalla 3): pickup o delivery, con tarjeta (si el negocio cobra con
   tarjeta) o en el local. Sin sesión → Entra y vuelve. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/n/${id}/pagar`)}`);
  const m = await conUnidades(await menuPublico(id, lang, u.id));
  // Con un carrito de antes y sin nada que vender ahora (platos ocultos, menú apagado): a su página, que lo dice; no a un «no existe».
  if (!m || m.vacio) redirect(`/n/${encodeURIComponent(id)}?tab=menu`);
  // Tarjeta en la app: si el negocio cobra con tarjeta, el modo de la pasarela, la llave pública y tus tarjetas guardadas.
  const T = await tarjetaDe(id), modo = T.modo; // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = T.on && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  // 9e · Si todavía no aceptó la versión vigente de Términos y Privacidad (su primer pedido), la pantalla lo dice y al enviar queda anotado.
  // P-2 · El reloj del negocio: los plazos de un encargo se dicen en su hora.
  const { tz, zona } = (await db().query<{ tz: string; zona: string }>(`select c.timezone as tz, c.name as zona from businesses b join cities c on c.id = b.city_id where b.id = $1`, [id])).rows[0]!;
  const al = await alergiasDe(id); // C-6 · la petición de alergia (interruptor «menu_completo» de la ciudad y lo que eligió el negocio)
  return <Pagar alergias={al.on ? { atiende: al.atiende } : null} tz={tz} zona={zona} m={m} es={lang === "es"} pago={pago} acepta={await sinAceptarVigente(u.id).catch(() => false)} />;
}
