import { notFound, redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { enLugar } from "@/lib/encendido-pendiente";
import { viajeVista } from "@/lib/viajes";
import { ViajeEstado } from "./ViajeEstado";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaViaje } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";
import { zonasDeOperacion } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu viaje · To'Latino", "Your trip · To'Latino");

/* APP-NEG-TRANS-ESTADO: un viaje (V-…). Solo lo ve quien lo reservó. Al abrirlo corre su barrido (vence, otra salida). */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams?: Promise<{ bajo?: string }> }) {
  const [{ num }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/viaje/${num}`)}`);
  const x = await viajeVista(u.id, num);
  if (!x) notFound();
  // La mudanza con su precio cerrado: la tarjeta para aceptarlo.
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = x.k === "cotiza" && x.precio?.st === "sent" && modo !== "apagado" && !enLugar("viajes") ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  const limpio = await clienteLimpio();
  return <ViajeEstado z={await zonasDeOperacion(num, u.id)} dib={limpio ? <DibujoCliente k={x.k === "cotiza" && x.precio?.st === "sent" ? "k-recibo" : x.status === "done" && x.k === "caja" ? "z-llego" : "i-truck"} n={92} /> : null} bajo={sp?.bajo === "1"} franja={<FranjaSeFue persona={u.id} numero={num} limpio={limpio} cancela={cancelaViaje(x)} es={lang === "es"} />} x={x} es={lang === "es"} pago={pago} enLugar={enLugar("viajes")} />;
}
