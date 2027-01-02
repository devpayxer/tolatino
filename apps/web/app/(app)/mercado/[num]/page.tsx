import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { vistaMercado } from "@/lib/mercado";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { OtraTarjeta } from "../../pago/OtraTarjeta";
import { faltaTarjeta } from "@/lib/otra-tarjeta";
import { clienteVeRuta } from "@/lib/ruta";
import { llamadaDisponiblePedido } from "@/lib/llamada";
import { hiloDelCliente } from "@/lib/chat-cliente";
import { MercadoEstado } from "./MercadoEstado";
import { vistaMayoreo } from "@/lib/mayoreo";
import { MayoreoEstado } from "./MayoreoEstado";
import { db } from "@/lib/db";
import { cierreTarde, guardaDelCliente, tardeDelCliente } from "@/lib/pedido-tarde";
import { alcoholDelPedido } from "@/lib/alcohol-pedido";
import { llave } from "@/lib/llaves-proveedores";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaMercado } from "@/lib/puede-cancelar";
import { ayudaDeCita } from "@/lib/ayuda-cita";
import { cierreDelCliente } from "@/lib/cierre-cliente";
import { titulo } from "@/lib/titulo";
import { zonaDePersona, zonasDeOperacion } from "@/lib/zona-servidor";
import { conSiglas, pegaSigla, sigla } from "@/lib/zona";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu pedido del mercado · To'Latino", "Your market order · To'Latino");

/* APP-NEG-MERC-ESTADO: el pedido del mercado de la persona (solo el suyo). */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams?: Promise<{ bajo?: string }> }) {
  const [{ num }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/mercado/${num}`)}`);
  // P-3 · Un pedido al por mayor tiene su propia pantalla: se pregunta primero.
  const may = await vistaMayoreo(num, { userId: u.id });
  if (may) {
    const tz = (await db().query<{ tz: string }>(`select c.timezone as tz from businesses b join cities c on c.id = b.city_id where b.id = $1`, [may.negocio.id])).rows[0]!.tz;
    // S-89 · Pasó su hora (o el mayorista propuso otra), y cómo quedó si se cerró por eso.
    const vivo = ["aceptado", "armando", "listo"].includes(may.estado), [tarde, cierre] = await Promise.all([vivo ? tardeDelCliente(u.id, num) : null, may.estado === "cancelado" ? cierreTarde({ usuario: u.id }, num) : null]);
    const guarda = may.estado === "listo" && may.modo !== "delivery" ? await guardaDelCliente(u.id, num) : null;
    return <MayoreoEstado guarda={guarda} v={may} es={lang === "es"} tz={tz} yo={await zonaDePersona(u.id)} tarde={tarde} cierre={cierre?.cliente ?? null} />;
  }
  const v = await vistaMercado(num, { userId: u.id });
  if (!v) notFound();
  // 9n-4 · La hoja del banco (3-D Secure) del OK por más necesita el modo de la pasarela y la llave pública.
  const modo = await modoDeOperacion(num); // 9 dic (modo por cuenta) · el de la cuenta del negocio
  // 9n · El mapa en vivo del repartidor del mercado: solo el cliente de ESTE pedido, desde «Recogí» (el SSE lo vuelve a revisar en cada cambio).
  const ruta = v.modo === "delivery" && v.st === "confirmed" && !!v.reparto?.rep ? await clienteVeRuta(u.id, num) : false;
  // 9w-12p1 · «Llamar al repartidor» (número oculto): solo si el servidor deja llamar en este pedido (entrega activa, interruptor, tope).
  const llamarRep = v.modo === "delivery" && v.st === "confirmed" && !!v.reparto?.rep ? (await llamadaDisponiblePedido(u.id, num)).includes("driver") : false;
  const chatRep = v.modo === "delivery" && v.st === "confirmed" && !!v.reparto?.rep && (await hiloDelCliente(u.id, num)) ? (v.reparto.rep.nombre ?? "") : null; // 9w-con · chat (reparto.chat_cliente)
  const alc = await alcoholDelPedido(u.id, num).catch(() => null);
  // A-1 · Cómo quedó si se cerró solo, y la ayuda mientras va en camino o no se entregó.
  const [cierre, a] = await Promise.all([v.st === "cancelled" ? cierreDelCliente(u.id, num) : null, v.modo === "delivery" ? ayudaDeCita(u.id, num) : null]);
  const ayuda = a ? { ya: !!a.a, puede: a.puede, sinLlegar: !!a.soloNoLlego, noEntregado: !!a.noEntregado } : null;
  const drive = v.modo === "delivery" ? await (await import("@/lib/drive-cliente")).driveDelPedido(u.id, num).catch(() => null) : null; // su hora de llegada, con sigla abajo
  const falta = !v.local && modo !== "apagado" ? await faltaTarjeta({ usuario: u.id }, num) : 0; // el banco ya soltó lo retenido y sigue en pie
  const otra = falta && modo !== "apagado" ? <OtraTarjeta numero={num} monto={falta} cobrado={v.t.cobrado} es={lang === "es"} modo={modo} pk={await llave("STRIPE_PUBLISHABLE_KEY")} tarjetas={await misTarjetas(u.id, modo)} /> : null;
  const z = await zonasDeOperacion(num, u.id); // OA · el plazo para contestar, con su sigla
  return <MercadoEstado z={z} sinCobro={falta > 0} drive={drive && { ...drive, llega: pegaSigla(drive.llega, sigla(new Date(), z.tz, z.yo)) }} bajo={sp?.bajo === "1" && v.st === "pending"} franja={<><FranjaSeFue persona={u.id} numero={num} cancela={cancelaMercado(v)} es={lang === "es"} />{otra}</>} cierre={cierre} ayuda={ayuda} alc={alc} v={conSiglas({ ...v, win: pegaSigla(v.win, sigla(new Date(v.cuando), z.tz, z.yo)) }, z.tz, z.yo)} es={lang === "es"} ruta={ruta} llamarRep={llamarRep} chatRep={chatRep} pago={!v.local && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY") } : null} />;
}
