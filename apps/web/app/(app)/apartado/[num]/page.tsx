import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { apartadoVista } from "@/lib/apartados";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { ApartadoEstado } from "./ApartadoEstado";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaApartado } from "@/lib/puede-cancelar";
import { ayudaDeCita } from "@/lib/ayuda-cita";
import { cierreDelCliente } from "@/lib/cierre-cliente";
import { guardaDe } from "@/lib/sin-recoger";
import { OtraTarjeta } from "../../pago/OtraTarjeta";
import { faltaTarjeta } from "@/lib/otra-tarjeta";
import { titulo } from "@/lib/titulo";
import { zonasDeOperacion } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu apartado · To'Latino", "Your hold · To'Latino");

/* APP-NEG-TIENDA-ESTADO: un apartado (A-…). Solo lo ve quien lo hizo. Al abrirlo corre su barrido (vence). */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/apartado/${num}`)}`);
  const x = await apartadoVista(u.id, num);
  if (!x) notFound();
  // Layaway (4r): para «Pagar $X» hace falta la tarjeta (se paga con la persona presente).
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  const pago = x.plan && (x.plan.st === "active" || x.plan.st === "late") && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  // A-1 · Cómo quedó si se cerró solo, y la ayuda mientras va en camino o no se entregó.
  const [cierre, a] = await Promise.all([x.st === "cancelled" && !x.encargo ? cierreDelCliente(u.id, num) : null, x.ship ? ayudaDeCita(u.id, num) : null]);
  const guarda = await guardaDe({ usuario: u.id }, num); // TIE-0 · S8 · ya pagado: hasta cuándo se lo guardan
  const ayuda = a ? { ya: !!a.a, puede: a.puede, sinLlegar: !!a.soloNoLlego, noEntregado: !!a.noEntregado } : null;
  const falta = modo !== "apagado" ? await faltaTarjeta({ usuario: u.id }, num) : 0; // el banco ya soltó lo retenido y sigue en pie
  const otra = falta && modo !== "apagado" ? <OtraTarjeta numero={num} monto={falta} cobrado={x.cobro.cob} es={lang === "es"} modo={modo} pk={await llave("STRIPE_PUBLISHABLE_KEY")} tarjetas={await misTarjetas(u.id, modo)} /> : null;
  return <ApartadoEstado otraTarjeta={falta > 0} z={await zonasDeOperacion(num, u.id)} franja={<><FranjaSeFue persona={u.id} numero={num} cancela={cancelaApartado(x)} es={lang === "es"} />{otra}</>} cierre={cierre} guarda={guarda} ayuda={ayuda} x={x} es={lang === "es"} pago={pago} />;
}
