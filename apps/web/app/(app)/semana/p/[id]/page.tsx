import { notFound, redirect } from "next/navigation";
import { misTarjetas, tarjetaDe } from "@/lib/cobros";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { llave } from "@/lib/llaves-proveedores";
import { miPlan } from "@/lib/semana";
import { titulo } from "@/lib/titulo";
import { MiPlan } from "./MiPlan";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu comida por semana · To'Latino", "Your weekly meals · To'Latino");

/* La hora de pared de la ciudad de esa cocina. */
const pared = (tz: string, ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(new Date(ms));

/* C-10 · Mi plan (id = semana_clientes.id): solo de quien lo tiene. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/semana/p/${id}`)}`);
  const p = await miPlan(u.id, id);
  if (!p) notFound();
  const T = await tarjetaDe(p.negocio.id), modo = T.modo;
  const pago = T.on && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  const ahora = Date.now();
  return <MiPlan p={p} pago={pago} es={lang === "es"} hoy={pared(p.tz, ahora).slice(0, 10)} manana={pared(p.tz, ahora + 86_400_000)} />;
}
