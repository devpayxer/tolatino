import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misSalidas } from "@/lib/chofer";
import { NUM_REPARTO } from "@/lib/reparto-comun";
import { pedidosParaLlamar } from "@/lib/llamada";
import { misCanceladosSinPago, misEntregas, misEquipos, misGanancias, sancionVigente } from "@/lib/repartidor";
import { fijoSinAlta, miSaldo, soloFijo } from "@/lib/repartidor-dinero";
import { miPerfilRep, misGananciasLibro, misMovimientos, viajesPagina, vistaCobrarAhora } from "@/lib/repartidor-ganancias";
import { miCalificacion } from "@/lib/repartidor-tramo";
import { altaEncendida, avisoAntecedentes, miSimulador, misPapeles } from "@/lib/repartidor-papeles";
import { ubicacion } from "@/lib/ubicacion";
import { misTerminos } from "@/lib/repartidor-terminos";
import { misOfertas, misOfertasTramo } from "@/lib/repartidor-ofertas";
import { misPases } from "@/lib/repartidor-pase";
import { misRutas } from "@/lib/ruta";
import { miRampVista } from "@/lib/alcohol-ramp-estado";
import { Repartidor } from "./Repartidor";
import { miTurno, miViaje } from "./turno";
import { zonaDePersona } from "@/lib/zona-servidor";
// Seguridad · S-07 · Las vistas del independiente (documentos, cobros, cobrar ahora y movimientos): un fijo sin alta no las abre.
const VISTAS_INDEP = new Set(["docs", "cobros", "cobrar", "movs"]);

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "To'Latino Repartidor" };

/* /repartidor (DLV · decisión B, una de las 4 apps): Inicio · Pedidos · Ganancias · Perfil y el detalle (?p=número).
   Solo con cuenta; sin equipo, entra con el código que le dio el negocio. Compuesta con el sistema de diseño (REVISION). */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; p?: string; s?: string; v?: string; c?: string; vuelta?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/repartidor")}`);
  // 9w-8 · «pagos» y «cuenta» son las direcciones que ya usan la cuenta de pagos (al volver de Stripe) y los avisos de los papeles: abren Cuenta.
  const t = ["inicio", "pedidos", "ganancias", "perfil"].includes(sp.t ?? "") ? (sp.t as "inicio" | "pedidos" | "ganancias" | "perfil") : sp.t === "pagos" || sp.t === "cuenta" ? "perfil" : "inicio";
  const cPedida = (sp.t === "pagos" && !sp.c ? "cobros" : typeof sp.c === "string" && /^(cobrar|movs|viajes|trabajo|docs|cobros)$/.test(sp.c) ? sp.c : null) as "cobrar" | "movs" | "viajes" | "trabajo" | "docs" | "cobros" | null;
  const p = typeof sp.p === "string" && NUM_REPARTO.test(sp.p) ? sp.p : null; // 9n · también el envío del mercado (M-6101)
  // 8e · Las entregas con la ruta abierta (la banda «Compartiendo tu ubicación» y el teléfono que vuelve a compartir si la app se cerró).
  // 9n · Las ofertas abiertas (con los segundos que quedan, del servidor) y si tiene una sanción vigente.
  // 9w-7 · Y el turno (de dónde recibe y si está conectado), las ofertas de viajes (Envío y Mandao; lo acordado con cada negocio ya viene en la oferta) y el viaje en curso (o el de ?v=, suyo).
  const [equipos, entregas, salidas, rutas, ofertas, sancion, turno, ofertasViaje, viaje, pases, sinPago] = await Promise.all([misEquipos(u.id), misEntregas(u.id), misSalidas(u.id), misRutas(u.id), misOfertas(u.id), sancionVigente(u.id),
    miTurno(u.id), misOfertasTramo(u.id), miViaje(u.id, typeof sp.v === "string" ? sp.v : null), misPases(u.id), misCanceladosSinPago(u.id)]);
  // Seguridad · S-07 · Un fijo sin alta de independiente (lo decide el servidor: soloFijo) no abre Documentos, Cobros, Cobrar ahora ni Movimientos, tampoco
  // escribiendo la dirección: ve su Cuenta o sus Ganancias (lo mismo que su menú). Sin perfil (fijoSinAlta), sus papeles y su cuenta de pagos ni se piden.
  const [fijoSolo, sinAlta] = equipos.length > 0 ? await Promise.all([soloFijo(u.id), fijoSinAlta(u.id)]) : [false, false];
  const c = fijoSolo && cPedida != null && VISTAS_INDEP.has(cPedida) ? null : cPedida;
  const dentro = c != null && ((t === "ganancias" && (c === "cobrar" || c === "movs" || c === "viajes")) || (t === "perfil" && (c === "trabajo" || c === "docs" || c === "cobros")));
  // 9w-12p1 · En qué pedidos activos hay «Llamar al cliente» (con número oculto; la base decide).
  const llamarPedidos = await pedidosParaLlamar(u.id, entregas.filter((x) => x.status === "confirmed").map((x) => x.numero));
  const s = typeof sp.s === "string" && /^\d{1,18}$/.test(sp.s) ? sp.s : null;
  const ganancias = t === "inicio" ? await misGanancias(u.id) : [];
  // 9w-8 · Ganancias y Cuenta: todo del servidor (el libro). Cobrar ahora lo dice la base; solo se pregunta con saldo o sin cuenta.
  const gan = t === "ganancias" ? await misGananciasLibro(u.id) : null;
  const cobroAhora = !fijoSolo && gan?.conLibro && gan.saldo && (c === "cobrar" || gan.saldo.disponible >= 1 || !gan.saldo.cuenta) ? await vistaCobrarAhora(u.id) : null;
  const movs = !fijoSolo && t === "ganancias" && c === "movs" ? await misMovimientos(u.id, null) : null;
  const viajesL = t === "ganancias" && c === "viajes" ? await viajesPagina(u.id, null, 30) : null;
  const terminos = t === "perfil" || t === "inicio" ? await misTerminos(u.id) : [];
  // 9w-con · El alta del independiente: si el interruptor de su ciudad está encendido (o ya tiene perfil), también en Inicio (quien aún no reparte ve «Reparte como independiente»).
  const altaOn = await altaEncendida((await ubicacion(u)).c.id);
  const perfil0 = t === "perfil" || altaOn || t === "inicio" ? await miPerfilRep(u.id) : null;
  const conAlta = altaOn || (perfil0 != null && perfil0.estado !== "none");
  const [perfil, papeles, aviso, simInv] = t === "perfil" || conAlta ? await Promise.all([Promise.resolve(perfil0), sinAlta ? Promise.resolve(null) : misPapeles(u.id), conAlta ? avisoAntecedentes() : Promise.resolve(null), conAlta ? miSimulador(u.id) : Promise.resolve(null)]) : [null, null, null, null];
  const pagos = (t === "perfil" || conAlta) && perfil && !sinAlta ? await miSaldo(u.id) : null;
  // 9w-12m2 (A-2) · Su calificación del Mandao (estrellas; nunca la nota escrita ni quién), en la cuenta.
  const calif = t === "perfil" && !dentro ? await miCalificacion(u.id) : null;
  // 9al-13 · Su constancia RAMP por negocio (misRamp: estado, vencimiento, motivo; nunca el archivo). Solo los negocios donde ya hay una o donde la entrega de
  // alcohol está encendida en la ciudad (apagada de fábrica).
  const ramp = t === "perfil" && !dentro ? await miRampVista(u.id, equipos) : [];
  return <Repartidor tz={await zonaDePersona(u.id)} yo={u.id} es={lang === "es"} t={t} c={dentro ? c : null} vuelta={sp.vuelta === "1"} gan={gan} cobroAhora={cobroAhora} movs={movs} viajesL={viajesL} terminos={terminos} perfil={perfil} papeles={papeles} altaOn={conAlta} aviso={aviso} simInv={simInv} pagos={pagos} calif={calif} ramp={ramp} p={p} nombre={u.first_name} tel={u.phone} equipos={equipos} entregas={entregas} llamarPedidos={llamarPedidos} ganancias={ganancias} salidas={salidas} s={s} rutas={rutas} ofertas={ofertas} sancion={sancion} turno={turno} viaje={viaje} ofertasViaje={ofertasViaje} pases={pases} sinPago={sinPago} />;

}
