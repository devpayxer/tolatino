import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { rentaVista } from "@/lib/rentas";
import { RentaEstado } from "./RentaEstado";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { titulo } from "@/lib/titulo";
import { zonasDeOperacion } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu renta · To'Latino", "Your rental · To'Latino");

/* APP-NEG-RENTAR-ESTADO: una renta (T-…). Solo la ve quien la apartó. Al abrirla corre su barrido (vence, tarde, depósito). */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/renta/${num}`)}`);
  const r = await rentaVista(u.id, num);
  if (!r) notFound();
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  return <RentaEstado z={await zonasDeOperacion(num, u.id)} franja={<FranjaSeFue persona={u.id} numero={num} cancela={false} es={lang === "es"} />} r={r} es={lang === "es"} pago={pago} />;
}
