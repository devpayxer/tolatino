import { notFound, redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { planVista } from "@/lib/planes";
import { PlanEstado } from "./PlanEstado";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "../../FranjaSeFue";
import { titulo } from "@/lib/titulo";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu plan · To'Latino", "Your plan · To'Latino");

/* Estado de un plan (PL-…). Solo lo ve quien lo empezó. Al abrirlo corre su barrido (cobro del período y próxima visita). */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams: Promise<{ bajo?: string }> }) {
  const [{ num }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/plan/${num}`)}`);
  const p = await planVista(u.id, num);
  if (!p) notFound();
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  const limpio = await clienteLimpio();
  // H-1b (P2) · El plan que ya está en pausa porque el negocio no da servicio lo dice arriba (PLAN_PARADO): no se repite.
  return <PlanEstado dib={limpio ? <DibujoCliente k="k-citas" n={92} /> : null} bajo={sp.bajo === "1" && p.cobros.length === 0} p={p} es={lang === "es"} pago={pago} franja={<FranjaSeFue persona={u.id} numero={num} limpio={limpio} cancela={p.st !== "cancelled"} ayuda={false} es={lang === "es"} />} />;
}
