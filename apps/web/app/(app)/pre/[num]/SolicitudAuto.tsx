"use client";
/* C-2b · Traslado (tr) y flota: la misma comparación; el traslado suma los dos lugares (los ve solo su dueña), la fecha, si enciende y rueda, y las millas del
   recorrido «en línea recta» (como uShip y Montway: dos lugares, fecha, si rueda, precio y, solo al confirmar, la dirección exacta al transportista).
   C-2a · Auto: lo que ve la persona de una cotización a hasta 3 talleres (Q-) y de una pregunta por una pieza (Z-). Comparación con lo más
   claro arriba: precio (o «hay que verlo»), qué incluye, cuánto tarda, millas y «el más bajo»; con «Reservar con este» al Booking de Auto
   (?pre=) o «Apartar con este» a la pantalla de recoger la pieza. Todo lo decide el servidor (el precio, si todavía se puede apartar); aquí solo
   se muestra. Se actualiza solo mientras espera. */
import { refrescar } from "@/lib/nativo/senal";
import { usd } from "@/lib/dinero-comun";
import { rangoCot } from "@/lib/oficios-texto";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import type { Destino, SolicitudVista } from "@/lib/solicitudes";
import { FLOTA_CADA_ETIQ, FLOTA_TIPO_ETIQ, LL_PREF_ETIQ, PZ_LADO_ETIQ, type LlPref, type PzLado } from "@/lib/solicitudes-comun";
import { MOTIVOS_CIERRE } from "@/lib/admin-cotizaciones-comun";
import { solicitudAccion } from "./acciones";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { verAviso } from "@/lib/ver-aviso";

import type { Dibujos, DibujoEstado, RespuestaL } from "./limpio/Vista";

// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const EstadoLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.EstadoLimpio), { loading: () => null });
type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
const exacto = (c: number) => usd(c); // la regla única del dinero: «$99», «$99.50»
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
type Fila = [string, string];

export function SolicitudAuto({ s, es, dibs = null }: { s: SolicitudVista; es: boolean; dibs?: Dibujos | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const pz = s.mode === "pz", tr = s.mode === "tr", fl = !!s.form.flota, n = s.destinos.length;
  const U = tr ? { s: "transportista", p: "transportistas", se: "carrier", pe: "carriers" } : fl ? { s: "negocio", p: "negocios", se: "business", pe: "businesses" } : { s: "taller", p: "talleres", se: "shop", pe: "shops" };
  // Las millas del recorrido: de la recogida a la entrega, en línea recta (el servidor no usa servicio de rutas); las dos puntas son de la persona dueña.
  const recorrido = tr && s.lugar?.dest ? millasRecta(s.lugar, s.lugar.dest) : null;
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  // Mientras espera, se mira solo (cada 15 s).
  useEffect(() => { if (s.st !== "sent" && s.st !== "answered") return; const t = setInterval(() => refrescar(router), 15000); return () => clearInterval(t); }, [s.st, router]);
  const [seguro, setSeguro] = useState(false); // AUT-26 y AUT-81 · cancelar cierra las respuestas y no se deshace: se pregunta antes
  const hacer = async (que: "cancelar" | "reenviar") => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await solicitudAccion(s.numero, que).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false); if (r.ok) refrescar(router); else setError(es ? r.msg.es : r.msg.en);
  };
  // Quién respondió con algo útil: cotización = rango o «hay que verlo»; pieza = «la tengo» o «la consigo».
  const util = (x: Destino) => !x.fue && (pz ? x.st === "ten" || x.st === "con" : x.st === "rng" || x.st === "see");
  const got = s.destinos.filter(util), cerrada = s.st === "cancelled" ? "cx" : s.st === "used" ? "used" : !got.length && s.destinos.some((x) => x.fue) && s.destinos.every((x) => x.fue || x.st === "no") ? "fue" : s.st === "expired" ? "exp" : s.vencida ? "ven" : s.destinos.every((x) => x.st !== "sent" || x.fue) ? "all" : got.length ? "part" : "sent";
  const precioDe = (x: Destino) => (pz ? x.pz?.precio ?? 0 : x.reply?.lo ?? 0);
  const conPrecio = got.filter((x) => precioDe(x) > 0), best = conPrecio.length > 1 ? conPrecio.sort((a, b) => precioDe(a) - precioDe(b))[0] : undefined, elegido = s.destinos.find((x) => x.st === "used");
  // El titular dice el precio más bajo; quien contestó «hay que verlo» no trae precio y no cuenta. De una pieza que consigue uno solo dice «1 la consigue» (su precio va en su tarjeta).
  const bajo = pz && got.length < 2 ? undefined : got.map(precioDe).filter((x) => x > 0).sort((a, b) => a - b)[0];
  const consigue = s.form.llanta ? E2(got.length === 1 ? "1 las consigue" : `${got.length} las consiguen`, got.length === 1 ? "1 can get them" : `${got.length} can get them`) : E2(got.length === 1 ? "1 la consigue" : `${got.length} la consiguen`, `${got.length} can get it`);
  // Venció sin ningún precio: si alguno contestó que no, no se dice que nadie respondió.
  const sinPrecio: [string, string] = s.destinos.some((x) => x.st === "no") ? [E2("SIN PRECIO", "NO PRICE"), E2(`Nadie te dio un precio en ${s.plazo} h`, `Nobody gave you a price in ${s.plazo} h`)] : [E2("SIN RESPUESTA", "NO REPLY"), E2(`Nadie respondió en ${s.plazo} h`, `Nobody replied in ${s.plazo} h`)];
  const H: Record<string, [string, string, string, string, string, string]> = pz ? {
    sent: ["clock", "bg-action/10", "var(--tl-action)", E2("ENVIADA", "SENT"), E2(`A ${n} ${n === 1 ? "negocio" : "negocios"} de piezas`, `To ${n} parts ${n === 1 ? "business" : "businesses"}`), E2(`Tienen hasta el ${s.vence?.es ?? ""} para responder. Te avisamos con cada respuesta.`, `They have until ${s.vence?.en ?? ""} to reply. We notify you with each reply.`)],
    part: ["dollar", "bg-pro/20", "var(--tl-pro-ink)", E2(`RESPONDIERON ${got.length} DE ${n}`, `REPLIED ${got.length} OF ${n}`), bajo ? E2(`Desde ${exacto(bajo)}`, `From ${exacto(bajo)}`) : consigue, E2("Aparta ya con uno o espera a los demás.", "Hold one now or wait for the others.")],
    all: ["dollar", "bg-signal/[.18]", "var(--tl-open-text)", E2("YA RESPONDIERON TODOS", "EVERYONE REPLIED"), got.length ? (bajo ? E2(`Desde ${exacto(bajo)}`, `From ${exacto(bajo)}`) : consigue) : E2("Nadie la tiene", "Nobody has it"), got.length ? E2("Compara y aparta con uno. Los otros se cierran solos.", "Compare and hold with one. The others close on their own.") : E2("Prueba con otra pieza o llama a un negocio.", "Try another part or call a business.")],
    used: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("LA APARTASTE", "YOU HELD IT"), elegido?.negocio.nombre ?? "", E2("Los otros se cerraron. La recoges en el negocio y pagas en caja.", "The others closed. You pick it up at the business and pay at the counter.")],
    exp: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", ...sinPrecio, E2("Mándala otra vez o pregunta a otros negocios.", "Send it again or ask other businesses.")],
    cx: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADA", "CANCELLED"), E2("Ya no la necesitas", "No longer needed"), E2("No se cobró nada.", "Nothing was charged.")],
  } : {
    sent: ["clock", "bg-action/10", "var(--tl-action)", E2("ENVIADA", "SENT"), E2(`A ${n} ${n === 1 ? U.s : U.p}`, `To ${n} ${n === 1 ? U.se : U.pe}`), E2(`Tienen hasta el ${s.vence?.es ?? ""} para responder. Te avisamos con cada respuesta.`, `They have until ${s.vence?.en ?? ""} to reply. We notify you with each reply.`)],
    part: ["dollar", "bg-pro/20", "var(--tl-pro-ink)", E2(`RESPONDIERON ${got.length} DE ${n}`, `REPLIED ${got.length} OF ${n}`), bajo ? E2(`Desde ${exacto(bajo)}`, `From ${exacto(bajo)}`) : E2("Hay que verlo", "Needs a look"), E2("Puedes reservar ya o esperar a los demás.", "Book now or wait for the others.")],
    all: ["dollar", "bg-signal/[.18]", "var(--tl-open-text)", E2("YA RESPONDIERON TODOS", "EVERYONE REPLIED"), got.length ? (bajo ? E2(`Desde ${exacto(bajo)}`, `From ${exacto(bajo)}`) : E2("Hay que verlo", "Needs a look")) : E2("Nadie lo hace", "Nobody does it"), got.length ? E2("Compara y reserva con uno. Los otros se cierran solos.", "Compare and book with one. The others close on their own.") : E2(`Prueba con otros ${U.p}.`, `Try other ${U.pe}.`)],
    used: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("RESERVASTE", "YOU BOOKED"), elegido?.negocio.nombre ?? "", E2("Las otras cotizaciones se cerraron. No se cobró nada.", "The other quotes closed. Nothing was charged.")],
    exp: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", ...sinPrecio, E2(`Mándala otra vez o pide a otros ${U.p}.`, `Send it again or ask other ${U.pe}.`)],
    cx: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADA", "CANCELLED"), E2("Ya no la necesitas", "No longer needed"), E2("No se cobró nada.", "Nothing was charged.")],
  };
  // H-1b (P3) · Contestaron y pasaron los 7 días: ya no se reserva con esos precios; se pide otra vez.
  H.ven = ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("VENCIÓ", "EXPIRED"), E2("Estos precios ya no valen", "These prices are no longer valid"), E2(`Valían 7 días, hasta el ${s.valida?.es ?? ""}. Pídela otra vez y te contestan con el precio de hoy. No se cobró nada.`, `They were good for 7 days, until ${s.valida?.en ?? ""}. Ask again and they reply with today’s prices. Nothing was charged.`)];
  // H-1b (P2) · Los que la tenían dejaron de dar servicio: no se dice por qué, y se ofrece mandarla a otro.
  H.fue = ["info", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("YA NO ESTÁ DISPONIBLE", "NO LONGER AVAILABLE"), n === 1 ? E2(`${s.destinos[0]!.negocio.nombre} ya no está disponible`, `${s.destinos[0]!.negocio.nombre} is no longer available`) : E2("Nadie más te va a contestar", "Nobody else will reply"), E2("No se cobró nada. Puedes mandarla a otro negocio.", "Nothing was charged. You can send it to another business.")];
  // La cerró el equipo de To'Latino (no la persona): lo dice, con el motivo de la lista cerrada.
  const mc = s.cierre?.motivo && Object.hasOwn(MOTIVOS_CIERRE, s.cierre.motivo) ? MOTIVOS_CIERRE[s.cierre.motivo]! : null;
  if (s.cierre) H.cx = ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CERRADA", "CLOSED"), E2("La cerró el equipo de To'Latino", "Closed by the To'Latino team"), mc ? E2(`Motivo: ${mc.es}. No se cobró nada.`, `Reason: ${mc.en}. Nothing was charged.`) : E2("No se cobró nada.", "Nothing was charged.")];
  // HGR-20 · El elegido dijo que no podía: se dice quién, y se elige a otro si su precio vale o se manda otra vez.
  const solto = s.destinos.filter((x) => x.solto).map((x) => x.negocio.nombre), nadie = solto.length ? (solto.length === 1 ? E2(`${solto[0]} no puede`, `${solto[0]} can’t do it`) : E2(`${solto.join(" y ")} no pueden`, `${solto.join(" and ")} can’t do it`)) : null;
  const hayAQuien = s.destinos.some((x) => x.st === "expired" && !x.fue);
  if (nadie && !pz) {
    H.all![3] = E2("ELIGE OTRO", "PICK ANOTHER"); H.all![5] = E2(`${nadie}. Reserva con otro mientras su precio vale.`, `${nadie}. Book with another while their price is good.`);
    H.exp = ["info", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("SIN OTRO PRECIO", "NO OTHER PRICE"), nadie, hayAQuien ? E2("Nadie más te dio un precio. Mándala otra vez a los demás.", "Nobody else gave you a price. Send it again to the others.") : E2("Nadie más te dio un precio. Pídela a otro negocio.", "Nobody else gave you a price. Ask another business.")];
    H.ven![5] = E2(`${nadie} y los demás precios valían hasta el ${s.valida?.es ?? ""}. Pídela otra vez y te contestan con el precio de hoy.`, `${nadie} and the other prices were good until ${s.valida?.en ?? ""}. Ask again and they reply with today’s prices.`);
  }
  const h = H[cerrada]!;
  const steps = [{ label: E2(`Enviada a ${n}`, `Sent to ${n}`), time: s.enviada, state: "done" }, { label: `${E2("Respuestas", "Replies")} · ${s.destinos.filter((x) => x.at && x.st !== "sent").length}/${n}`, time: got.at(-1)?.at ?? "", state: cerrada === "fue" ? "next" : ["all", "used", "ven"].includes(cerrada) ? "done" : "current" },
    { label: pz ? E2("Apartas la pieza", "You hold the part") : E2("Reservas", "You book"), time: "", state: cerrada === "used" ? "done" : ["all", "part"].includes(cerrada) ? "current" : "next" }];
  const abierta = !["used", "cx", "exp", "fue", "ven"].includes(cerrada);
  const reservar = (x: Destino) => router.push(`/n/${x.negocio.id}?tab=svc&of=${x.st === "see" && x.diag ? x.diag.id : (x.item ?? "")}&pre=${s.numero}`);
  const apartar = (x: Destino) => router.push(`/pre/${s.numero}/apartar?n=${encodeURIComponent(x.negocio.id)}`);
  const lado = s.form.lado && (s.form.lado in PZ_LADO_ETIQ) ? nm(PZ_LADO_ETIQ[s.form.lado as PzLado]) : null;
  const diaTxt = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const filas: Fila[] = [
    ...(tr && s.lugar ? [[E2("RECOGER", "PICK UP"), `${s.lugar.texto}${s.lugar.ref ? ` · ${s.lugar.ref}` : ""}`] as Fila] : []),
    ...(tr && s.lugar?.dest ? [[E2("ENTREGAR", "DELIVER"), s.lugar.dest.texto] as Fila] : []),
    ...(recorrido != null ? [[E2("RECORRIDO", "DISTANCE"), E2(`${recorrido} mi en línea recta`, `${recorrido} mi in a straight line`)] as Fila] : []),
    ...(s.form.tr ? [[E2("FECHA DESEADA", "WANTED DATE"), diaTxt(s.form.tr.fecha)] as Fila, [E2("¿ENCIENDE?", "DOES IT START?"), s.form.tr.enc ? E2("Sí", "Yes") : E2("No", "No")] as Fila, [E2("¿RUEDA?", "DOES IT ROLL?"), s.form.tr.rueda ? E2("Sí", "Yes") : E2("No", "No")] as Fila] : []),
    ...(s.form.flota ? [[E2("VEHÍCULOS", "VEHICLES"), String(s.form.flota.n)] as Fila, [E2("TIPOS", "TYPES"), s.form.flota.tipos.map((t) => nm(FLOTA_TIPO_ETIQ[t])).join(", ")] as Fila, [E2("CADA CUÁNTO", "HOW OFTEN"), nm(FLOTA_CADA_ETIQ[s.form.flota.cada])] as Fila] : []),
    ...(s.form.veh ? [[E2("VEHÍCULO", "VEHICLE"), `${s.form.veh.t}${s.form.veh.mi ? ` · ${s.form.veh.mi.toLocaleString("en-US")} mi` : ""}`] as Fila] : []),
    ...(pz && s.form.pieza ? [[E2("PIEZA", "PART"), s.form.pieza] as Fila] : [[E2("SERVICIO", "SERVICE"), nm(s.svc)] as Fila]),
    ...(pz && s.form.llanta ? [[E2("MEDIDA", "SIZE"), s.form.llanta.medida] as Fila, [E2("CANTIDAD", "QUANTITY"), E2(`${s.form.llanta.n} ${s.form.llanta.n === 1 ? "llanta" : "llantas"}`, `${s.form.llanta.n} ${s.form.llanta.n === 1 ? "tire" : "tires"}`)] as Fila,
      [E2("PREFERENCIA", "PREFERENCE"), nm(LL_PREF_ETIQ[s.form.llanta.pref as LlPref] ?? LL_PREF_ETIQ.cualquiera)] as Fila] : []),
    ...(pz && s.form.parte ? [[E2("NÚMERO DE PARTE", "PART NUMBER"), s.form.parte] as Fila] : []),
    ...(pz && lado ? [[E2("LADO", "SIDE"), lado] as Fila] : []),
    ...(s.form.vin ? [["VIN", s.form.vin] as Fila] : []),
    ...(s.form.placa ? [[E2("PLACA", "PLATE"), s.form.placa] as Fila] : []),
    ...(s.form.nota ? [[E2("LES CONTASTE", "YOU SAID"), `«${s.form.nota}»`] as Fila] : []),
    ...((s.form.resp ?? []).filter((r) => r.a).map((r) => [nm(r.q), r.a] as Fila)),
    ...(s.form.seguro != null ? [[E2("SEGURO", "INSURANCE"), s.form.seguro ? E2("Sí, va por seguro", "Yes, insurance is involved") : E2("No", "No")] as Fila] : []),
  ];
  const otro: [string, string, () => void] = ["search", E2("Buscar otro negocio", "Find another business"), () => router.push(`/c/${s.categoria}`)];
  const acts: [string, string, () => void][] = cerrada === "fue" ? (s.st === "expired" ? [otro] : [otro, ["close", E2("Ya no la necesito", "No longer needed"), () => setSeguro(true)]]) : abierta ? [["close", pz ? E2("Ya no la necesito", "No longer needed") : E2("Ya no las necesito", "No longer needed"), () => setSeguro(true)]]
    : cerrada === "exp" && nadie && !hayAQuien ? [otro]
    : cerrada === "exp" ? [["image", E2("Mandarla otra vez", "Send again"), () => void hacer("reenviar")]]
    : cerrada === "ven" ? [["image", E2("Pedirla otra vez", "Ask again"), () => void hacer("reenviar")], ["close", E2("Ya no la necesito", "No longer needed"), () => setSeguro(true)]]
      : cerrada === "used" && s.cita ? [[pz ? "bag" : "calendar", pz ? E2("Ver tu apartado", "See your hold") : E2("Ver tu cita", "See your booking"), () => router.push(pz ? `/apartado/${s.cita}` : `/cita/${s.cita}`)]] : [];
  const meta = (x: Destino) => x.millas != null ? (tr ? E2(`${x.millas} mi hasta donde recoge`, `${x.millas} mi to the pickup`) : `${x.millas} mi`) : E2("Misma ciudad", "Same city");
  const porQueNo = (x: Destino) => x.fue ? E2("Ya no está disponible", "No longer available") : x.st === "sent" ? E2("Esperando respuesta", "Waiting for a reply") : x.st === "no" ? (pz ? E2("No la tiene", "Does not have it") : tr ? E2("No hace este traslado", "Does not do this transport") : E2("No hace este trabajo", "Does not do this job")) : x.st === "expired" ? (x.reply ? E2("Venció", "Expired") : E2("No respondió a tiempo", "Did not reply in time")) : x.st === "used" ? E2("Elegido", "Chosen") : x.st === "cancelled" && !x.at ? E2("Cancelado sin respuesta", "Cancelled, no reply") : x.solto ? E2("No puede tomarlo", "Can’t take it") : E2("Cerrado", "Closed");
  const calculan = (r: NonNullable<Destino["reply"]>, rng: string) => (r.hi ?? r.lo) === r.lo ? E2(`Calculan ${rng}. Se confirma con el diagnóstico en el taller.`, `They expect ${rng}. The diagnosis at the shop confirms it.`) : E2(`Rango amplio: ${rng}. Se cierra con el diagnóstico en el taller.`, `Wide range: ${rng}. The diagnosis at the shop narrows it.`);
  const totalLl = (precio: number) => (s.form.llanta ? E2(`${s.form.llanta.n} ${s.form.llanta.n === 1 ? "llanta" : "llantas"} = ${exacto(precio * s.form.llanta.n)} instaladas`, `${s.form.llanta.n} ${s.form.llanta.n === 1 ? "tire" : "tires"} = ${exacto(precio * s.form.llanta.n)} installed`) : "");
  const tarjeta = (x: Destino) => {
    const r = x.reply ?? {}, p = x.pz, esBajo = !!best && x === best && cerrada !== "ven", ok = util(x), elegida = x.st === "used";
    const quien = (<div className="flex items-center gap-3"><span className="h-10 w-10 flex-none rounded-xl bg-photo-bg" style={fondo(x.negocio.foto, 40)} />
      <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-extrabold">{x.negocio.nombre}</div><div className="mt-0.5 font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{meta(x).toUpperCase()}{x.at ? ` · ${x.at}` : ""}</div></div>
      {esBajo && <span className="flex-none rounded-[9px] bg-signal/20 px-2 py-1 font-mono text-[9px] font-bold tracking-[0.1em] text-open-text">{E2("EL MÁS BAJO", "LOWEST")}</span>}
      {elegida && <span className="flex-none rounded-[9px] bg-ink px-2 py-1 font-mono text-[9px] font-bold tracking-[0.1em] text-white">{E2("ELEGIDO", "CHOSEN")}</span>}</div>);
    if (!ok) {
      const t = porQueNo(x);
      return <div key={x.negocio.id} className={`${caja} flex flex-col gap-2 p-3.5 ${x.fue || ["no", "expired", "closed", "cancelled"].includes(x.st) ? "opacity-70" : ""}`}>{quien}<div className="text-[12.5px] font-semibold text-ink/60">{t}</div>{r.nota && <p className="m-0 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{r.nota}</p>}</div>;
    }
    if (pz && p) return (
      <div key={x.negocio.id} className={`${caja} flex flex-col gap-3 p-3.5 ${elegida ? "border-[1.5px] border-ink" : ""}`}>{quien}
        <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-display text-[26px] font-extrabold leading-none tracking-[-0.04em]">{exacto(p.precio)}{s.form.llanta && <span data-por-llanta className="ml-1.5 text-[13px] font-bold tracking-normal text-ink/60">{E2("por llanta", "per tire")}</span>}</span>
          <span className="font-mono text-[10px] font-bold tracking-[0.1em] text-open-text">{p.que === "ten" ? E2("LA TIENE", "HAS IT") : E2(`LA CONSIGUE EN ${p.dias} DÍAS`, `CAN GET IT IN ${p.dias} DAYS`)}</span></div>
        {s.form.llanta && <div data-total-llantas className="text-[12.5px] font-bold text-ink/80">{totalLl(p.precio)}</div>}
        <div className="grid grid-cols-2 gap-2.5 text-[12.5px]"><div><div className={K}>{E2("CONDICIÓN", "CONDITION")}</div><div className="mt-1 font-bold">{nm(p.condTxt)}</div></div>
          <div><div className={K}>{E2("GARANTÍA", "WARRANTY")}</div><div className="mt-1 font-bold">{p.gar ? E2(`${p.gar} días`, `${p.gar} days`) : E2("Sin garantía", "No warranty")}</div></div></div>
        {p.nota && <p className="m-0 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{p.nota}</p>}
        {p.hasta && <div className="text-[11.5px] font-semibold text-ink/60">{E2(`El precio vale hasta el ${p.hasta.es}.`, `The price is good until ${p.hasta.en}.`)}</div>}
        {p.apartar && <div className="grid"><Button block icon="bag" onClick={() => apartar(x)}>{E2("Apartar con este", "Hold with this one")}</Button></div>}
      </div>);
    const rng = r.lo ? rangoCot(r.lo, r.hi ?? r.lo) : "";
    return (
      <div key={x.negocio.id} className={`${caja} flex flex-col gap-3 p-3.5 ${elegida ? "border-[1.5px] border-ink" : ""}`}>{quien}
        <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-display text-[26px] font-extrabold leading-none tracking-[-0.04em]">{x.st === "see" ? E2("Hay que verlo", "Needs a look") : rng}</span>
          {r.dias && <span className="font-mono text-[10px] font-bold tracking-[0.1em] text-ink/60">{E2(`TARDA ${String(r.dias).toUpperCase()}`, `TAKES ${String(r.dias).toUpperCase()}`)}</span>}</div>
        {x.st === "see" && rng && <div className="text-[12.5px] font-semibold text-ink/60">{calculan(r, rng)}</div>}
        {(r.inc ?? []).length > 0 && <div><div className={K}>{E2("QUÉ INCLUYE", "WHAT IS INCLUDED")}</div><div className="mt-2 flex flex-col gap-1.5">{r.inc!.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/75"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" strokeWidth={2.2} /></span>{t}</div>)}</div></div>}
        {(r.chg ?? []).length > 0 && <div><div className={K}>{E2("QUÉ PUEDE CAMBIARLO", "WHAT CAN CHANGE IT")}</div><div className="mt-2 flex flex-col gap-1.5">{r.chg!.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/65"><span className="grid flex-none pt-0.5"><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></span>{t}</div>)}</div></div>}
        {r.nota && <p className="m-0 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{r.nota}</p>}
        {abierta && x.vale && <div className="text-[11.5px] font-semibold text-ink/60">{E2(`El precio vale hasta el ${x.vale.es}.`, `The price is good until ${x.vale.en}.`)}</div>}
        {abierta && <div className="grid"><Button block onClick={() => reservar(x)}>{E2("Reservar con este", "Book with this one")}</Button></div>}
      </div>);
  };
  const vuelta = s.destinos[0]?.negocio.id;
  const notaFin = pz ? E2("Apartar no cobra nada: la recoges en el negocio y pagas en caja.", "Holding charges nothing: you pick it up at the business and pay at the counter.") : fl ? E2("Son precios con lo que contaste de tu flota. El precio final se confirma por escrito antes de empezar y nada se hace sin tu OK.", "These prices are based on what you told them about your fleet. The final price is confirmed in writing before starting and nothing is done without your OK.") : E2("Son precios con tu descripción. El estimado final sale al ver el vehículo y nada se hace sin tu OK.", "These are prices from your description. The final estimate comes once they see the vehicle and nothing is done without your OK.");
  const volver = () => router.push(vuelta ? `/n/${vuelta}?tab=svc` : "/"), cancelarYa = () => { setSeguro(false); void hacer("cancelar"); };
  if (dibs) {
    const dib: DibujoEstado = cerrada === "part" || (cerrada === "all" && got.length) ? "recibo" : cerrada === "all" ? "oficio" : cerrada === "used" || cerrada === "ven" ? "citas" : cerrada === "fue" ? "tienda" : "msj";
    const respuestas: RespuestaL[] = s.destinos.map((x) => {
      const r = x.reply ?? {}, p = x.pz, base = { id: x.negocio.id, nombre: x.negocio.nombre, foto: x.negocio.foto, d: [meta(x), x.at].filter(Boolean).join(", "), nota: (pz ? p?.nota : r.nota) ?? undefined, elegido: x.st === "used", bajo: !!best && x === best && cerrada !== "ven" }, preguntar = () => router.push(`/cuenta/mensajes/${x.negocio.id}`);
      if (!util(x)) return { ...base, estado: x.st === "sent" && !x.fue ? "espera" as const : "no" as const, dice: porQueNo(x), nota: r.nota };
      if (pz && p) return { ...base, estado: "si" as const, precio: exacto(p.precio), por: s.form.llanta ? E2("por llanta", "per tire") : undefined, total: totalLl(p.precio) || undefined,
        datos: [[E2("Condición", "Condition"), nm(p.condTxt)], [E2("Garantía", "Warranty"), p.gar ? E2(`${p.gar} días`, `${p.gar} days`) : E2("Sin garantía", "No warranty")], p.que === "ten" ? [E2("La tiene", "Has it"), E2("Ahora", "Now")] : [E2("La consigue", "Can get it"), E2(`En ${p.dias} días`, `In ${p.dias} days`)], ...(p.hasta ? [[E2("Vale hasta", "Good until"), es ? p.hasta.es : p.hasta.en] as [string, string]] : [])],
        boton: p.apartar ? { t: E2("Apartar", "Hold"), al: () => apartar(x) } : undefined, preguntar };
      const rng = r.lo ? rangoCot(r.lo, r.hi ?? r.lo) : "";
      return { ...base, estado: "si" as const, precio: x.st === "see" ? E2("Hay que verlo", "Needs a look") : rng, aclara: x.st === "see" && rng ? calculan(r, rng) : undefined, inc: r.inc, chg: r.chg,
        datos: [...(r.dias ? [[E2("Tarda", "Takes"), String(r.dias)] as [string, string]] : []), ...(abierta && x.vale ? [[E2("Vale hasta", "Good until"), es ? x.vale.es : x.vale.en] as [string, string]] : [])], boton: abierta ? { t: E2("Escoger", "Choose"), al: () => reservar(x) } : undefined, preguntar };
    });
    return <EstadoLimpio es={es} pantalla={pz ? "APP-NEG-AUTO-PIEZA-ESTADO" : "APP-NEG-AUTO-COTIZAR-ESTADO"} etqEstado="Cotización · estado" etqLista="Cotización · comparar" t={`${pz ? (s.form.llanta ? E2("Gomas", "Tires") : E2("Pieza", "Part")) : tr ? E2("Traslado", "Transport") : fl ? E2("Flota", "Fleet") : E2("Cotización", "Quote")} ${s.numero}`} volver={volver}
      dibujo={dibs[dib]} sup={pz ? (s.form.pieza ?? nm(s.svc)) : nm(s.svc)} estado={h[3]} color={h[2]} h1={h[4]} d={h[5]} error={error} pasos={steps} nota={notaFin} filas={filas} fotos={s.fotos} acts={acts}
      tituloLista={cerrada === "used" ? (pz ? E2("Respuestas", "Replies") : E2("Cotizaciones", "Quotes")) : abierta && got.length ? E2("Compara y escoge uno", "Compare and choose one") : E2("A quién se lo mandaste", "Who you sent it to")} respuestas={respuestas}
      extra={recorrido != null ? <p data-recorrido="" className="lc-gris">{E2(`Recorrido: ${recorrido} mi en línea recta, de recoger a entregar.`, `Distance: ${recorrido} mi in a straight line, pickup to delivery.`)}</p> : null}
      seguro={seguro && acts.length > 0} onSeguro={setSeguro} cancelar={cancelarYa} ocupado={ocupado} />;
  }
  return (
    <div data-screen-label={pz ? "APP-NEG-AUTO-PIEZA-ESTADO" : "APP-NEG-AUTO-COTIZAR-ESTADO"} className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver al negocio", "Back to the business")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{pz ? (s.form.pieza ?? nm(s.svc)) : nm(s.svc)}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${pz ? E2("PIEZA #", "PART #") : tr ? E2("TRASLADO #", "TRANSPORT #") : fl ? E2("FLOTA #", "FLEET #") : E2("COTIZACIONES #", "QUOTES #")}${s.numero}${s.form.veh ? ` · ${s.form.veh.t}` : ""}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <div data-screen-label="Cotización · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${h[1]}`}><Icon name={h[0]} size={26} color={h[2]} strokeWidth={2.2} /></div>
          <div className="mt-[13px] font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <h1 className={`m-0 mt-2 font-display font-extrabold leading-[1.12] tracking-[-0.04em] ${["part", "all"].includes(cerrada) && got.length > 0 ? "text-[32px]" : "text-[22px]"}`}>{h[4]}</h1>
          <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{h[5]}</p>
        </div>
        <div data-screen-label="Cotización · comparar" className="flex flex-col gap-2.5">
          <div className={K}>{cerrada === "used" ? (pz ? E2("RESPUESTAS", "REPLIES") : E2("COTIZACIONES", "QUOTES")) : abierta && got.length ? E2("COMPARA Y ELIGE UNO", "COMPARE AND PICK ONE") : E2("A QUIÉN SE LO MANDASTE", "WHO YOU SENT IT TO")}</div>
          {recorrido != null && <div data-recorrido className="flex items-center gap-2.5 rounded-[14px] bg-white px-3.5 py-3 border border-ink/[.07]"><Icon name="truck" size={16} color="var(--tl-ink)" /><span className="text-[12.5px] font-bold">{E2(`Recorrido: ${recorrido} mi en línea recta`, `Distance: ${recorrido} mi in a straight line`)}</span><span className="text-[11.5px] font-medium text-ink/60">{E2("de recoger a entregar", "pickup to delivery")}</span></div>}
          {s.destinos.map(tarjeta)}
        </div>
        <div className="grid"><OrderTracker steps={steps} /></div>
        <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="border-b border-ink/[.07] px-[15px] py-3 font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("LO QUE MANDASTE", "WHAT YOU SENT")}</div>
          <div className="px-[15px] py-0.5">
            {filas.map(([k, v], i) => <div key={k + i} className={`flex justify-between gap-3.5 py-[11px] ${i ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k.toUpperCase()}</span><span className="text-pretty text-right text-[13px] font-semibold leading-[1.45]">{v}</span></div>)}
            {s.fotos.length > 0 && <div className="flex flex-wrap gap-2 border-t border-ink/[.06] py-[11px]">{s.fotos.map((u) => <span key={u} className="h-14 w-14 rounded-xl bg-photo-bg" style={fondo(u, 56)} />)}</div>}
          </div>
        </div>
        {seguro && acts.length > 0 ? <div data-pieza="cancelar-solicitud" role="group" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
          <div className="font-display text-[16px] font-extrabold tracking-[-0.02em]">{E2("¿Cancelar esta solicitud?", "Cancel this request?")}</div>
          <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Los negocios dejan de verla y lo que contestaron ya no se puede usar.", "Businesses stop seeing it and their replies can no longer be used.")}</div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><Button variant="primary" size="md" disabled={ocupado} onClick={() => setSeguro(false)}>{E2("No, dejarla abierta", "No, keep it open")}</Button><Button variant="secondary" size="md" icon="close" disabled={ocupado} onClick={cancelarYa}>{E2("Sí, cancelarla", "Yes, cancel it")}</Button></div>
        </div> : acts.length > 0 && <div className="grid grid-cols-1 gap-2">{acts.map(([icon, l, on]) => <div key={l} className="grid"><Button variant="secondary" size="md" icon={icon} disabled={ocupado} onClick={on}>{l}</Button></div>)}</div>}
        <div className="flex items-center gap-2.5 rounded-[14px] bg-signal/[.12] px-3.5 py-3"><Icon name="shield" size={16} color="var(--tl-open-text)" /><span className="text-pretty text-[12.5px] font-extrabold leading-[1.4] text-open-text">{notaFin}</span></div>
      </div>
    </div>
  );
}

/* Millas en línea recta entre dos puntos (haversine). El servidor mide lo mismo con PostGIS para lo que ve el transportista; aquí es lo que ve la dueña de los dos lugares. */
function millasRecta(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8, rad = (g: number) => (g * Math.PI) / 180, dl = rad(b.lat - a.lat), dg = rad(b.lng - a.lng);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dg / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}
