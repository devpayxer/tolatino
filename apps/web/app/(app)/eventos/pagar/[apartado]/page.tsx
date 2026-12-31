import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { misTarjetas } from "@/lib/cobros";
import { pantallaPago } from "@/lib/boletos";
import { idioma } from "@/lib/idioma";
import { Pagar } from "./Pagar";
import { llave } from "@/lib/llaves-proveedores";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { PagarNuevo } from "../../limpio/PuertaBoletos";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Pagar boletos · To'Latino", "Pay for tickets · To'Latino", { robots: { index: false } });

/* APP-EVT-PAGO (prototipo pay L1337 · pyVals L1347): solo la persona que apartó lo ve (por su cuenta). Pagada → la orden. */
export default async function Page({ params }: { params: Promise<{ apartado: string }> }) {
  const [{ apartado }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/eventos/pagar/${apartado}`)}`);
  const p = await pantallaPago(u.id, apartado, lang === "es");
  if (!p) notFound();
  if (p.estado === "converted" && p.numero) redirect(`/eventos/orden/${p.numero}`);
  const modo = p.modo; // 9 dic (modo por cuenta) · el de la cuenta del organizador
  if (modo === "apagado") redirect(`/eventos/${p.evento.slug}?fecha=${p.fecha}`);
  if (await clienteLimpio()) return <PagarNuevo p={p} es={lang === "es"} pago={{ modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) }} />;
  return <Pagar p={p} es={lang === "es"} pago={{ modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) }} />;
}
