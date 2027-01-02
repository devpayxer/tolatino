import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { idioma } from "@/lib/idioma";
import { ayudaDePedido } from "@/lib/ayuda";
import { peticionDePedido } from "@/lib/alergia-pedido";
import { pedidoDe } from "@/lib/pedir";
import { pedidoConUnidades } from "@/lib/unidades-menu";
import { clienteVeRuta } from "@/lib/ruta";
import { llamadaDisponiblePedido } from "@/lib/llamada";
import { hiloDelCliente } from "@/lib/chat-cliente";
import { driveDelPedido } from "@/lib/drive-cliente";
import { alcoholDelPedido } from "@/lib/alcohol-pedido";
import { Pedido } from "./Pedido";
import { zonasDeOperacion } from "@/lib/zona-servidor";
import { conSiglas, pegaSigla, sigla } from "@/lib/zona";
import { fogonDePedido } from "@/lib/fogon-cliente";
import { codigoMedida } from "@/lib/medida";
import { FogonListo } from "./FogonListo";
import { CodigoRecoger } from "./CodigoRecoger";
import { camionDelPedido } from "@/lib/camion";
import { CamionPedido } from "./CamionPedido";
import { db } from "@/lib/db";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaPedido } from "@/lib/puede-cancelar";
import { cierreDelCliente } from "@/lib/cierre-cliente";
import { guardaDelCliente, tardeDelCliente } from "@/lib/pedido-tarde";
import { titulo } from "@/lib/titulo";
import { misTarjetas, modoDeOperacion } from "@/lib/cobros";
import { faltaTarjeta } from "@/lib/otra-tarjeta";
import { llave } from "@/lib/llaves-proveedores";
import { OtraTarjeta } from "../../pago/OtraTarjeta";
import { OtraTarjetaLimpia } from "../../pago/limpio/PuertaOtra";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu pedido · To'Latino", "Your order · To'Latino");

/* APP-NEG-PEDIDO (prototipo ordVals): el pedido que hizo la persona. Solo lo ve quien lo hizo. */
export default async function Page({ params, searchParams }: { params: Promise<{ num: string }>; searchParams?: Promise<{ alergia?: string }> }) {
  const [{ num }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/pedido/${num}`)}`);
  const [p0, a, alc, al] = await Promise.all([pedidoDe(u.id, num, lang), ayudaDePedido(u.id, num), alcoholDelPedido(u.id, num).catch(() => null), peticionDePedido(num, { usuario: u.id })]);
  if (!p0) notFound();
  const p1 = await pedidoConUnidades(p0, u.id, lang === "es");
  // OA · Toda hora ya escrita de este pedido sale con la sigla del negocio cuando la persona vive con otro reloj.
  const z = await zonasDeOperacion(num, u.id), sg = sigla(p1.encargo?.fecha ? new Date(`${p1.encargo.fecha}T12:00:00Z`) : new Date(), z.tz, z.yo), S = <T extends string | null | undefined>(h: T) => pegaSigla(h, sg);
  const B = <T extends { es: string; en: string } | null | undefined>(x: T) => (x ? ({ ...x, es: S(x.es), en: S(x.en) } as T) : x);
  const p = { ...p1, plazo: conSiglas(p1.plazo, z.tz, z.yo), enviado: S(p1.enviado), listo: S(p1.listo), programado: S(p1.programado), respondeHasta: S(p1.respondeHasta),
    tiempos: Object.fromEntries(Object.entries(p1.tiempos).map(([k, v]) => [k, S(v)])), entrega: p1.entrega && { ...p1.entrega, llega: S(p1.entrega.llega) },
    encargo: p1.encargo && { ...p1.encargo, largo: S(p1.encargo.largo), para: S(p1.encargo.para), franja: S(p1.encargo.franja), responde: S(p1.encargo.responde) } };
  // 8e · El mapa en vivo del repartidor: solo el cliente de ESTE pedido, desde «Recogí» (el SSE lo vuelve a revisar en cada cambio).
  const ruta = p.delivery && p.status === "confirmed" ? await clienteVeRuta(u.id, num) : false;
  // 9w-12p1 · «Llamar al repartidor» (número oculto): solo si el servidor deja llamar en este pedido (entrega activa, interruptor, tope).
  const llamarRep = p.delivery && p.status === "confirmed" && !!p.repartidor ? (await llamadaDisponiblePedido(u.id, num)).includes("driver") : false;
  // 9w-con · «Chat» con el repartidor (pantallas 46-47): solo con «reparto.chat_cliente» encendido y la entrega activa con repartidor; sin él, como estaba.
  const chatRep = p.delivery && p.status === "confirmed" && !!p.repartidor && (await hiloDelCliente(u.id, num)) ? (p.repartidor.nombre ?? "") : null;
  // 9dd-7 · Si lo lleva DoorDash Drive (la entrega de SU pedido; sin entregas de Drive, null y la pantalla es la de siempre).
  const d0 = p.delivery ? await driveDelPedido(u.id, num).catch(() => null) : null, drive = d0 && { ...d0, llega: S(d0.llega) };
  const cierre = p.status === "cancelled" ? await cierreDelCliente(u.id, num) : null; // A-1 · qué pasó y qué fue del dinero
  const t0 = p.status === "confirmed" ? await tardeDelCliente(u.id, num) : null, tarde = t0 && { ...t0, era: B(t0.era), nueva: B(t0.nueva), hora: B(t0.hora), desde: B(t0.desde), sola: B(t0.sola) }; // S-89 · pasó su hora, o el negocio propuso otra
  const guarda = p.status === "confirmed" && !p.delivery && p.stage === "ready" ? B(await guardaDelCliente(u.id, num)) : null; // listo: hasta cuándo se lo guardan
  // 25 dic (dinero) · Aceptado y la tarjeta ya no se deja cobrar: se paga con otra desde aquí (lib/otra-tarjeta.ts decide).
  const falta = p.pago?.estado === "failed" && p.status === "confirmed" ? await faltaTarjeta({ usuario: u.id }, num) : 0, modo = falta ? await modoDeOperacion(num) : "apagado";
  const Otra = limpio ? OtraTarjetaLimpia : OtraTarjeta;
  const otra = falta && modo !== "apagado" ? <Otra numero={num} monto={falta} es={lang === "es"} modo={modo} pk={await llave("STRIPE_PUBLISHABLE_KEY")} tarjetas={await misTarjetas(u.id, modo)} /> : null;
  // F-3 · Un pedido de una venta con fecha: confirmado y para recoger, su pantalla; en cualquier otro caso la de siempre, con su código encima si lo tiene.
  const fog = await fogonDePedido(u.id, num);
  const codigo = fog?.codigo ?? ((p.encargo?.clase === "encargo" || p.encargo?.clase === "semana" || p.encargo?.clase === "parada") && !p.delivery ? await codigoMedida(u.id, num) : null); // C-7c · un pastel a la medida y la comida de una semana también se recogen con su código
  // C-9 · Para una parada de un camión: su pantalla mientras sigue, y cuando se le devolvió porque el camión canceló, no llegó o cambió de lugar. Lo demás, la de siempre.
  const cam = p.encargo?.clase === "parada" ? await camionDelPedido(u.id, num) : null;
  if (cam && (cam.devuelto || (!otra && !tarde && !a?.a && !a?.puede && !al && ((p.status === "pending" && !p.sinRespuesta) || (p.status === "confirmed" && p.stage !== "picked_up")))))
    return <><CamionPedido sg={sg} p={p} c={cam} es={lang === "es"} codigo={codigo} guarda={guarda} limpio={limpio ? <DibujoCliente k="i-truck" n={84} /> : null} franja={<FranjaSeFue persona={u.id} numero={num} cancela={cancelaPedido(p)} es={lang === "es"} limpio={limpio} />} /><MomentoAvisos es={lang === "es"} /></>;
  // El día de recoger, en la zona de la ciudad del negocio.
  const tz = fog ? (await db().query<{ tz: string }>(`select c.timezone as tz from businesses b join cities c on c.id = b.city_id where b.id = $1`, [p.negocio.id])).rows[0]?.tz : undefined;
  const hoy = !!tz && p.encargo?.fecha === new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  if (fog && !p.delivery && p.status === "confirmed" && (p.stage === "accepted" || p.stage === "preparing" || (hoy && p.stage === "ready")) && !tarde && !a?.a && !a?.puede)
    return <><FogonListo sg={sg} p={p} f={fog} es={lang === "es"} limpio={limpio ? <DibujoCliente k="z-chef" n={84} /> : null} franja={<><FranjaSeFue persona={u.id} numero={num} cancela={cancelaPedido(p)} es={lang === "es"} limpio={limpio} />{otra}</>} hoy={hoy} guarda={guarda} /><MomentoAvisos es={lang === "es"} /></>;
  // 8c · El momento útil para ofrecer los avisos en este teléfono (una vez; nunca al abrir la app por primera vez).
  // 30 dic (LV, MG) · La ilustración del estado, del dibujo aprobado; con el interruptor apagado no se pide.
  const viene = p.delivery && p.stage === "on_the_way", dibujo = p.status === "done" || p.stage === "ready" && !p.delivery || p.stage === "picked_up" || p.stage === "delivered" || viene && p.repartidor?.llego ? "z-llego" as const : p.status !== "confirmed" || tarde || drive?.fase === "fallo" ? "z-hora" as const : viene ? "z-moto" as const : "z-chef" as const;
  // Uno de hace más de 7 días dice su día, no solo la hora: «21 de diciembre, 5:05 PM».
  const antes = limpio && p.status === "done" && a && !a.puede && !a.a ? (await db().query<{ ymd: string; h: string }>(`select to_char(coalesce(o.done_at, o.updated_at) at time zone c.timezone, 'YYYY-MM-DD') as ymd, to_char(coalesce(o.done_at, o.updated_at) at time zone c.timezone, 'FMHH12:MI AM') as h from operations o join cities c on c.id = o.city_id where o.number = $1 and o.user_id = $2::uuid`, [num, u.id])).rows[0] ?? null : null;
  // Una venta con fecha dice su nombre; un pastel a la medida (se recoge con su código, o trae «Su idea»), el pastel y para cuántos.
  const L0 = p.lineas[0], pastel = p.encargo?.clase === "encargo" && !fog && (!!codigo || p.encargo.personal.some((x) => x.etiqueta.es === "Su idea"));
  const esp = !limpio ? null : fog ? fog.titulo[lang === "es" ? "es" : "en"] : pastel && L0 ? [L0.name, L0.sum.split(" · ")[0]].filter(Boolean).join(", ") : null;
  return <><Pedido z={z} limpio={limpio ? { dib: <DibujoCliente k={dibujo} />, codigo, fecha: antes, esp, venta: !!fog } : null} franja={<><FranjaSeFue persona={u.id} numero={num} cancela={cancelaPedido(p)} es={lang === "es"} limpio={limpio} />{otra}{codigo && !limpio ? <CodigoRecoger codigo={codigo} es={lang === "es"} /> : null}</>} p={p} es={lang === "es"} ayuda={a ? { a: a.a, puede: a.puede, soloNoLlego: a.soloNoLlego, soloNoListo: a.soloNoListo } : null} luego={!!fog} tarde={tarde} guarda={guarda} cierre={cierre} ruta={ruta} llamarRep={llamarRep} chatRep={chatRep} drive={drive} alc={alc} alergia={al} sinAlergia={(await searchParams)?.alergia === "no"} /><MomentoAvisos es={lang === "es"} /></>;
}
