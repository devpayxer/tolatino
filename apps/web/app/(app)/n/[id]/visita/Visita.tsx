"use client";
/* APP-NEG-AUTO-BOOKING y APP-NEG-HOGAR-BOOKING · móvil y desktop (diseño neg-auto-flow.js / neg-hogar-flow.js, vistas
   «ab» del prototipo). Auto: 1 Tu carro (vehículo, luces encendidas, qué le pasa, fotos) → 2 Día y hora → 3 Revisa y envía
   (cómo se cobra, «Guárdame las piezas viejas», depósito). Hogar: 1 Tu casa (¿dónde es?, qué pasa, fotos) → 2 Franja de
   llegada de 2 h + ¿vas a estar en casa? → 3 Revisa y envía (permiso del landlord si alquilas). En el teléfono un paso a la
   vez; en escritorio, todo en una página con la columna de pago. Las horas y el precio los decide el servidor. */
import { useTit } from "@/lib/sigla-hora";
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import { esGratis, totalSinRecorte } from "@/lib/total-servicio";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { refrescar } from "@/lib/nativo/senal";
import { useEffect, useId, useMemo, useRef, useState, type ComponentType } from "react";
import type { OficiosPublico } from "@/lib/oficios-publico";
import type { HorasVisita } from "@/lib/visitas";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { MetodoPago, marcaB, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../pago/MetodoPago";
import { ResumenPago, SalidasDeposito } from "../../../pago/ResumenPago";
import { useVerificacion } from "../../../pago/Verificacion";
import { AvisoServicio, HojaCasa, HojaVehiculo, PreguntasServicio, SZ, casaMeta, compatCasa, compatVeh, depositoVer, useOficio, vehMeta, vehName, zipMalo } from "../Oficios";
import { horasDeVisita, pedirVisita, zonaCarro } from "./acciones";
import { PlazoAntes } from "../../../pago/PlazoAntes";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conVisitaCot, CASA_COT_FUERA } from "@/lib/solicitudes-comun";
import { TOPE_UNIDAD, TOTAL_MAX, cantidadInicial, cantidadPregunta, cantidadTexto, cobroMinimo, minimoUnidad, normalizarMedida, porMedida, paraDeposito, precioCitaL, precioL as tarifaL, puedeNoSaber, rangoCot, gratisSiL, sinContar, siNoDe, visitaCero, unidadDe, unidadNota, valeCita, type Cotizado, type Unidad } from "@/lib/oficios-texto";
import { nombresElegidos } from "@/lib/opciones-svc";
import type { AskServicio } from "@/lib/catalogo-sub";
import type { DirGuardada, EntradaLugar } from "@/lib/lugar-auto";
import { LugarCarro, claveLugar, textoLugar, type ZonaLugar } from "../../../../_dir/LugarCarro";
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button" | "Chip" | "StepHeader" | "DateStrip" | "TimeSlots" | "QtyStepper";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, StepHeader, DateStrip, TimeSlots, QtyStepper } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
import { usd as dinero, leerEntero, numeroDe, tecleo } from "@/lib/dinero-comun";
export const horaL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const hL = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };
const DOW = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
const DL = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const LIGHTS = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["ce", E2("Check engine", "Check engine")], ["bat", E2("Batería", "Battery")], ["temp", E2("Temperatura", "Temperature")], ["abs", E2("Frenos o ABS", "Brakes or ABS")], ["oil", E2("Aceite", "Oil")], ["tpms", E2("Presión de gomas", "Tire pressure")]]; };
export const AREAS = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["cocina", E2("Cocina", "Kitchen")], ["bano", E2("Baño", "Bathroom")], ["sotano", E2("Sótano", "Basement")], ["cuarto", E2("Cuarto", "Bedroom")], ["sala", E2("Sala", "Living room")], ["afuera", E2("Afuera", "Outside")], ["toda", E2("Toda la casa", "Whole house")]]; };

/* Un ejemplo de cantidad por unidad, para el campo de «¿cuánto mide?». */
export const EJ: Partial<Record<Unidad, number>> = { pie2: 500, pie: 100, cuarto: 2, cuadro: 20, yarda: 5, punto: 6 };

/* 30 dic (MG) · La vista del diseño nuevo solo se baja con cliente.limpio encendido; la lógica es la misma (useVisita). */
const VisitaL = dynamic(() => import("./VisitaL").then((m) => m.VisitaL), { loading: () => null });
export type PropsVisita = Parameters<typeof useVisita>[0];
export function useVisita({ op, svcId, inicial, es, pago, yo, pre = null, pide = null, dom = false, dirs = [], trLugares = null }: {
  op: OficiosPublico; svcId: string; inicial: { opts: Record<string, number>; adds: number[]; w: string | null; z: number | null; n?: number | null }; es: boolean;
  pago: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null; yo: boolean; pre?: { num: string; lo: number; hi: number; nota: string; mode: string; lugar?: boolean; visita?: number | null; cot?: Cotizado | null; veh?: string | null; casa?: string | null } | null;
  dom?: boolean; dirs?: DirGuardada[]; // Auto C1 · servicio a domicilio y las direcciones guardadas (sin punto) para «dónde está tu carro»
  trLugares?: { origen: string; destino: string; millas: number | null } | null; // C-2b · con un traslado (pre tr): los dos lugares de la solicitud, sin editar; no se manda lugar
  pide?: AskServicio | null; // B3 · lo que pide el perfil de la subcategoría del servicio (null = sin perfil: todo como siempre)
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const v = useOficio(op, es, yo)!;
  const visitaCot = pre?.visita ?? null; // H-2 · con un presupuesto de Hogar se reserva la visita, a lo que se comparó
  const s = conVisitaCot(op.servicios.find((x) => x.id === svcId)!, visitaCot), a = s.a ?? {}, auto = op.rubro === "auto", nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const tamId = useId(), [paso, setPaso] = useState(0), [i, setI] = useState(0), [hSel, setH] = useState<number | null>(null), [H, setHoras] = useState<HorasVisita | null>(null), [cargando, setCargando] = useState(true);
  const [luces, setLuces] = useState<string[]>([]), [area, setArea] = useState<string | null>(null), [nota, setNota] = useState(pre?.nota ?? ""), [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false);
  const [resp, setResp] = useState<string[]>([]), [seguro, setSeguro] = useState<boolean | null>(null), [zSel, setZSel] = useState<number | null>(inicial.z);
  const [acceso, setAcceso] = useState<"casa" | "llave">("casa"), [accNota, setAccNota] = useState(""), [landlord, setLandlord] = useState(false), [piezas, setPiezas] = useState(false), [sms, setSms] = useState(true);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? pago?.tarjetas[0] ?? null);
  const [hoja, setHoja] = useState(false), [declinada, setDeclinada] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const [lugar, setLugar] = useState<EntradaLugar | null>(null), [zona, setZona] = useState<ZonaLugar | null>(null);
  const llave = useLlave("cita", op.negocio.id, es, yo), clave = llave.clave; // Seguridad · S-65
  const fileRef = useRef<HTMLInputElement>(null);
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  // B3 · Con perfil de subcategoría (solo Auto) el paso pide lo que el perfil dice; sin perfil, como siempre. Con el vehículo «no se pide», el vehículo guardado no cuenta para el precio:
  // si el precio va por tamaño, se elige aquí y se manda z (el servidor calcula con lo mismo que ve la persona).
  const P = auto ? pide : null, vehM = P ? P.ask.veh ?? "req" : "req";
  const vehU = auto && vehM === "no" ? null : v.veh;
  // AUT-16 · Con una cotización, la cita es del carro cotizado (el servidor usa siempre ese): aquí no se cambia.
  const vehFijo = auto && !!vehU && pre?.veh === vehU.id, casaPre = auto ? null : pre?.casa ?? null, casaFija = !!casaPre && v.casa?.id === casaPre /* HGR-60 · lo mismo con la casa */, fijo = vehFijo || !!casaPre, FilaDato = (fijo ? "div" : "button") as "button";
  // Cierre de Auto (CT) · Un servicio por goma, sensor o eje pide cuántas (4 en llantas y sensores, 1 en ejes; con garantía, 1 y sin selector). El servidor valida y cobra.
  // Hogar H-1a · Por medida (pie², cuartos, salidas) y por hora también se pide; con garantía, pre-estimado o presupuesto no: esa cantidad la pone el negocio.
  // S-107 · Con lo cotizado por el trabajo tampoco se pregunta cuántas llantas o ejes (sinContar).
  const uni0 = sinContar(unidadDe(s), valeCita(s, 0, 0, pre?.cot).cot), libre = puedeNoSaber(uni0), uni = pre && libre ? null : uni0, tope = uni ? TOPE_UNIDAD[uni] : 1, minU = minimoUnidad(s), mide = porMedida(uni), notaU = unidadNota(uni, es);
  const [cantE, setCant] = useState(() => (uni && !mide ? Math.max(minU, Math.min(tope, inicial.n ?? cantidadInicial(uni))) : 1));
  // La medida se escribe; «No la sé» la deja sin decir y el total es el mínimo del servicio.
  const [midT, setMidT] = useState(mide && inicial.n ? String(inicial.n) : ""), [sinMid, setSinMid] = useState(false), midId = useId();
  const midN = numeroDe(midT, leerEntero, 0) || 0, okMide = !mide || sinMid || (midN >= 1 && midN <= tope), cant = mide ? (sinMid || !okMide ? 1 : midN) : cantE;
  // H-2 · Si al revisar el precio el negocio ya cobra por otra unidad, lo escrito se borra: 500 pie² no son 500 yardas.
  const uniAntes = useRef(uni0);
  useEffect(() => { if (uniAntes.current === uni0) return; uniAntes.current = uni0; setMidT(""); setSinMid(false); }, [uni0]);
  // C-2b · La medida de las llantas (solo en un servicio por llanta): precargada con la del vehículo; «No la sé» la deja vacía y el precio no cambia. El servidor la normaliza y decide si vale.
  const [medidaT, setMedidaT] = useState<string | null>(null), [noSe, setNoSe] = useState(false), medidaId = useId();
  const pideMedida = uni === "goma", medida = medidaT ?? (vehM === "no" ? null : v.veh?.tire) ?? "";
  const q = useMemo(() => ({ svc: svcId, opts: inicial.opts, adds: inicial.adds, z: zSel, w: inicial.w, n: mide || (!uni && libre) ? null : cant }), [svcId, inicial, zSel, cant, mide, uni, libre]); // por medida, las horas no dependen de cuánto mide: el total se cuenta aquí y el servidor lo compara al enviar
  const tam = vehU?.size ?? null;
  useEffect(() => { let vivo = true; setCargando(true); void horasDeVisita(op.negocio.id, q, i, tam, pre?.num ?? null).then((x) => { if (!vivo) return; setHoras(x); setCargando(false); if (x && i === 0 && !x.sl.some((h) => h.free) && x.sig) setI(x.sig.i); }); return () => { vivo = false; }; }, [op.negocio.id, q, i, tam, pre?.num]);

  // Precio y tiempo de lo elegido (la vista; el servidor recalcula al enviar).
  const szI = a.sz ? (tam ? (tam === "c" ? 0 : tam === "v" ? 2 : 1) : zSel) : null;
  let dur = s.dur ?? 60;
  const cambios: number[] = [];
  const ol = s.opts.map((g, gi) => ({ g, o: g.o[inicial.opts[String(gi)] ?? -1] })).filter((x) => x.o);
  ol.forEach((x) => { cambios.push(x.o!.p); dur += x.o!.m; });
  // La misma regla que el servidor (lib/total-servicio.ts): sin un total válido no se puede enviar.
  const conOp = totalSinRecorte(a.sz && szI != null ? a.sz[szI]! : s.cents, cambios), sinTotal = conOp === null;
  let total = conOp ?? 0;
  const unitC = total; // lo que cuesta una unidad con sus opciones
  // Por medida o por hora: cantidad × precio, nunca menos que el mínimo del servicio (la misma cuenta del servidor, calcularVisita).
  if (libre) total = Math.max(unitC * (uni ? cant : minU), cobroMinimo(s));
  const baseC = total, conMin = mide && baseC > unitC * cant;
  const al = inicial.adds.map((k) => a.x?.[k]).filter(Boolean) as NonNullable<typeof a.x>;
  al.forEach((x) => { total += x.p; dur += x.m; });
  // Con unidad, el total es el que devuelve el servidor para esa cantidad (la cuenta de aquí solo cubre el instante antes de que llegue).
  if (uni && !mide) total = H && !cargando && H.cents != null ? H.cents : (total - al.reduce((m, x) => m + x.p, 0)) * (libre ? 1 : cant) + al.reduce((m, x) => m + x.p, 0);
  const muyGrande = total > TOTAL_MAX;
  // S-107 · Lo que vale la cita sale de valeCita, la misma cuenta del servidor: con una cotización de este servicio manda lo cotizado (y los extras); «desde» y «se cotiza» quedan abiertos.
  const extrasC = al.reduce((m, x) => m + x.p, 0), vale = valeCita(s, total, extrasC, pre?.cot, cambios), sDep = paraDeposito(s, vale);
  total = vale.total;
  const dep = depositoVer(op, sDep, total, auto ? null : v.casa);
  const zipM = !auto ? zipMalo(op, sDep, total, v.casa, es) : null, cp = auto ? (vehM === "no" ? null : compatVeh(op, v.veh, es)) : zipM || compatCasa(op, v.casa, es), dato = auto ? vehU : v.casa;
  // Lo mismo que decide el servidor (lib/visitas.ts): sin la ubicación del negocio o de la casa no se sabe si llega a la casa, y la cita la confirma él.
  const alInstante = op.pol.auto && !(cp && "confirma" in cp);
  const inq = !auto && v.casa?.tenure === "inq", desdeK = ["desde", "cotiza", "pres", "diag", "visita", "hora", "area"].includes(s.k);
  // B3 · Con perfil de subcategoría (solo Auto) el paso pide lo que el perfil dice; sin perfil, como siempre. El servidor vuelve a validar.
  // H-1a (S6) · En Hogar, la foto obligatoria del perfil también se pide aquí: el servidor no reserva sin ella.
  const fotosP = P ? P.ask.fotos ?? (desdeK ? "opt" : "no") : !auto && pide?.ask.fotos === "req" ? "req" : desdeK ? "opt" : "no", fotosM = pre && fotosP === "req" ? "opt" : fotosP /* con su cotización, las fotos ya van en la cita */, sinto = P ? !!P.ask.sintomas : true;
  const okVeh = vehM === "no" || (vehM === "opt" && !dato) || (!!dato && !!cp?.ok), okTam = !a.sz || szI != null, okFoto = fotosM !== "req" || fotos.length > 0, zonaOk = !!lugar && zona?.k === claveLugar(lugar) && zona.e === "ok", okLugar = !dom || !!pre?.lugar || zonaOk, ok0 = !sinTotal && !muyGrande && okMide && okVeh && okTam && okFoto && okLugar;
  const pideVin = !!P && !!P.ask.vin && P.ask.vin !== "no", verPlaca = !!P && P.ask.vin !== "no" && !!(vehU?.placa || vehU?.vin);
  // 23 dic · Con una cotización de este servicio, el precio que se dice es el cotizado, no el «desde» del catálogo. Una visita o un diagnóstico para verlo cuesta lo suyo.
  // `abre`: falta un precio que aprobar; con un solo precio cotizado, ese es el total.
  const lcot = { desde: vale.abierto, hasta: vale.hasta }, cot = vale.cot ? precioCitaL(total, lcot, es) : null, abre = cot ? vale.abierto : desdeK;
  const siNo = sinTotal ? 0 : siNoDe(s, baseC); // 24 dic · «gratis si lo arreglan»: lo que paga si no aprueba nada
  // CZ · Lo que sale gratis se dice «Gratis»: nunca «$0», ni «Desde $0» (22 dic, revisión de Hogar).
  // HGR-40 (24 dic) · Y «Gratis» es solo lo que el negocio marcó, sin depósito: a $0 sin la marca es «Sin cargo de visita», con su depósito (visitaCero). conVisitaCot da por gratis
  // toda visita cotizada en $0, así que la marca se mira en el servicio.
  const cero = visitaCero({ gratis: op.servicios.some((x) => x.id === svcId && x.gratis), dep, siNo }, es);
  const gratis = !cot && s.k !== "cotiza" && !sinTotal && total === 0, totalV = sinTotal ? E2("No disponible", "Not available") : cot ? cot : s.k === "cotiza" ? (vale.hasta == null ? E2("Se cotiza", "Quoted") : precioCitaL(total, lcot, es)) : gratis ? cero.corto : dinero(total);
  const precioL = sinTotal ? E2("No disponible", "Not available") : cot && pre ? precioCitaL(total - extrasC, { desde: vale.abierto, hasta: vale.hasta == null ? null : vale.hasta - extrasC }, es) : s.k === "cotiza" ? E2("Se cotiza", "Quoted") : `${["desde", "pres"].includes(s.k) && !gratis && visitaCot == null ? E2("Desde ", "From ") : ""}${total ? dinero(total) : cero.corto}`;
  const ymd = H?.dias[i]?.ymd ?? op.hoy, dowN = new Date(`${ymd}T12:00:00Z`).getUTCDay(), diaL = `${DL(es)[dowN]} ${Number(ymd.slice(8))}`;
  const dias = (H?.dias ?? []).map((d) => ({ id: `d${d.i}`, dow: d.i === 0 ? E2("HOY", "TODAY") : DOW(es)[d.dow], num: d.num, off: d.off }));
  const hora = auto && !dom; // a domicilio la cita es una franja de 2 h (como Hogar), no una hora
  const slotL = (m: number) => (hora ? horaL(m) : `${hL(m)}–${hL(m + 120)}`);
  const slots = (H?.sl ?? []).map((h) => ({ t: slotL(h.m), taken: !h.free, m: h.m }));
  const hayLibres = slots.some((x) => !x.taken);
  const cuandoL = hSel != null ? hora ? `${cap(diaL)} · ${horaL(hSel)}` : `${cap(diaL)} · ${E2("llega entre ", "arrives between ")}${hL(hSel)} ${E2("y", "and")} ${hL(hSel + 120)}` : hora ? E2("Elige día y hora", "Choose day and time") : E2("Elige la franja", "Choose the window");
  const wL = auto ? (inicial.w ?? a.w) === "deja" ? E2("Lo dejas y te avisan", "You drop it off and they text you") : (inicial.w ?? a.w) === "dom" ? E2("Van donde está tu carro", "They come to your car") : E2("Esperas en el taller", "You wait at the shop") : "";

  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= 6) return;
    if (!yo) { router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`); return; }
    setSubiendo(true); const r = await subirFoto(fotoDe("appointment", file), "privado"); setSubiendo(false);
    if (r.ok && r.id && r.url) setFotos((L) => [...L, { id: r.id!, url: r.url! }]); else setError(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const extraT = al.reduce((m, x) => m + x.p, 0), unitL = uni && cant > 0 ? dinero(Math.round((total - extraT) / cant)) : "";
  const necesitaTarjeta = dep > 0;
  const listo = ok0 && hSel != null && (!inq || landlord) && (!necesitaTarjeta || !!tarjeta);
  const falta = !okVeh ? (!dato ? (auto ? E2("Agrega tu vehículo", "Add your vehicle") : casaPre ? E2("Pide otra cotización", "Request a new quote") : E2("Agrega tu casa", "Add your home")) : cp?.t ?? "") : !okMide ? (midT && midN > tope ? E2(`Hasta ${tope.toLocaleString("en-US")}: para más, pide un presupuesto`, `Up to ${tope.toLocaleString("en-US")}: for more, request a quote`) : E2("Dinos cuánto mide", "Tell us the size")) : muyGrande ? E2("Para ese tamaño, pide un presupuesto", "For that size, request a quote") : !okTam ? E2("Elige el tamaño de tu vehículo", "Choose your vehicle size") : !okLugar ? faltaLugar() : !okFoto ? E2("Agrega al menos una foto", "Add at least one photo") : hSel == null ? (hora ? E2("Elige día y hora", "Choose day and time") : E2("Elige la franja", "Choose the window"))
    : inq && !landlord ? E2("Confirma el permiso de tu landlord", "Confirm your landlord’s permission") : necesitaTarjeta && !tarjeta ? E2("Elige la tarjeta para el depósito", "Choose the card for the deposit") : "";
  // Solo falta la tarjeta (con sesión): el botón no se apaga, abre la hoja para agregarla o elegirla.
  const soloTarjeta = !!yo && !!pago && necesitaTarjeta && !tarjeta && ok0 && hSel != null && (!inq || landlord);
  const sinGuardadas = tarjetas.length === 0;
  const okPaso = paso === 0 ? ok0 : paso === 1 ? hSel != null : listo;
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const volver = () => volverA(router, `/n/${op.negocio.id}?tab=svc`);
  const enviar = async () => {
    if (!listo || ocupado || hSel == null) return;
    if (!yo) return entrar();
    setOcupado(true); setError(null);
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    const r = await pedirVisita(op.negocio.id, { ...q, n: mide ? (sinMid ? null : cant) : q.n, vistoGratis: esGratis(s), vistoSiNo: siNo, visto: { total, dep, u: uni0, o: nombresElegidos(ol.map((x) => ({ g: x.g.t, o: x.o!.n })), al), hasta: vale.hasta }, ...(pideMedida ? { medida: noSe ? null : medida.trim() || null } : {}), i, m: hSel, nota, sms, pm: necesitaTarjeta ? tarjeta?.pm ?? null : null, clave: clave.current, fotos: fotos.map((f) => f.id), pre: pre?.num ?? null, luces, area, acceso: auto ? null : acceso, accesoNota: accNota, landlord, piezas, ...(dom && pre?.mode !== "tr" ? { lugar } : {}),
      ...(P ? { resp: resp.slice(0, P.preguntas.length), seguro: P.ask.seguro ? seguro : null } : {}) })
      .catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    if (!(await llave.contesto(r, r.ok ? `/cita/${r.numero}` : null))) { setOcupado(false); return; }
    if (r.ok) { router.push(`/cita/${r.numero}`); return; }
    if ("entrar" in r && r.entrar) return entrar();
    // 9n-4 · 3-D Secure: el banco pide confirmar → la hoja, y al confirmar se vuelve a enviar lo MISMO (la misma clave: nada se cobra dos veces).
    if (V.pide(r, () => { void enviar(); })) { setOcupado(false); return; }
    setError(es ? r.msg.es : r.msg.en); setOcupado(false);
    if ("precio" in r && r.precio) refrescar(router);
    if ("precio" in r && r.precio) void horasDeVisita(op.negocio.id, q, i, tam, pre?.num ?? null).then(setHoras); // y el total de ahora, que cuenta el servidor
    if ("tarjeta" in r && r.tarjeta && tarjeta) setDeclinada(tarjeta.pm); // la clave es la misma: el servidor lleva la cuenta de los intentos (ADM-50)
    if ("hora" in r && r.hora) { setH(null); setPaso(1); void horasDeVisita(op.negocio.id, q, i, tam, pre?.num ?? null).then(setHoras); }
  };
  const sigue = () => { if (!okPaso) return; if (paso === 2) return void enviar(); setPaso(paso + 1); window.scrollTo({ top: 0 }); };
  const T = auto ? [E2("Tu carro", "Your car"), E2("Día y hora", "Day and time"), E2("Revisa y envía", "Review and send")] : [E2("Tu casa", "Your home"), E2("Franja de llegada", "Arrival window"), E2("Revisa y envía", "Review and send")];

  // Por qué el lugar no deja seguir: sin lugar, comprobando, fuera de la zona (lo dice así) o lo que contestó el servidor.
  function faltaLugar() {
    if (!lugar) return E2("Dinos dónde está tu carro", "Tell us where your car is");
    if (!zona || zona.k !== claveLugar(lugar) || zona.e === "comprobando") return E2("Comprobando la zona…", "Checking the area…");
    if (zona.e === "no") return zona.fuera ? E2(`Esa dirección queda fuera de la zona de ${op.negocio.nombre}`, `That address is outside ${op.negocio.nombre}'s area`) : zona.msg;
    return "";
  }
  const rangoPre = pre ? rangoCot(pre.lo, pre.hi) : "";
  const resR: [string, string][] = P ? [...(P.ask.seguro && seguro != null ? [[E2("SEGURO", "INSURANCE"), seguro ? E2("Sí, va por seguro", "Yes, insurance") : E2("No", "No")] as [string, string]] : []),
    ...P.preguntas.slice(0, 3).flatMap((q, i) => (resp[i]?.trim() ? [[nm(q), resp[i]!.trim()] as [string, string]] : []))] : [];
  const filas: [string, string][] = [[E2("SERVICIO", "SERVICE"), nm(s.name)], ...(uni ? [[E2("CANTIDAD", "QUANTITY"), mide && !sinMid && !midN ? "—" : cantidadTexto({ n: cant, u: uni, nose: mide && sinMid, m: pideMedida && !noSe ? (normalizarMedida(medida) || null) : null }, es)] as [string, string]] : []), ...(vehM === "no" || (vehM === "opt" && !v.veh) ? [] : [[auto ? E2("VEHÍCULO", "VEHICLE") : E2("CASA", "HOME"), auto && vehU ? vehName(vehU, es) : v.casa?.dir ?? "—"] as [string, string]]),
    ...(verPlaca && vehU ? [[E2("PLACA O VIN", "PLATE OR VIN"), [vehU.placa, vehU.vin].filter(Boolean).join(" · ")] as [string, string]] : []), ...resR,
    [E2("CUÁNDO", "WHEN"), cuandoL], ...(auto && pre?.mode === "tr" ? [] /* AUT-77 · un traslado dice RECOGER y ENTREGAR, no el taller */ : auto ? [[E2("TU CARRO", "YOUR CAR"), a.days ? E2(`En el taller ${a.days[0]}–${a.days[1]} días`, `At the shop ${a.days[0]}–${a.days[1]} days`) : dom ? E2("Van a donde está tu carro", "They come to where your car is") : wL] as [string, string]] : [[E2("DÓNDE", "WHERE"), area ? (AREAS(es).find((z) => z[0] === area)?.[1] ?? "") : E2("Tu casa", "Your home")] as [string, string]]),
    ...(pre?.mode === "tr" && trLugares ? [[E2("RECOGER", "PICK UP"), trLugares.origen] as [string, string], [E2("ENTREGAR", "DELIVER"), trLugares.destino] as [string, string]] : []),
    ...(dom && lugar && pre?.mode !== "tr" ? [[E2("DÓNDE ESTÁ", "WHERE IT IS"), textoLugar(lugar, dirs)] as [string, string]] : dom && pre?.lugar && pre.mode !== "tr" ? [[E2("DÓNDE ESTÁ", "WHERE IT IS"), E2("El lugar de tu pre-estimado", "The place from your pre-estimate")] as [string, string]] : []),
    [E2("NEGOCIO", "BUSINESS"), op.negocio.nombre]];
  const mueve = auto && (pre?.mode === "tr" || s.k === "grua"); // AUT-77 · solo lo llevan de un lugar a otro
  // Cómo se cobra (diseño payNote): hoy · al llegar o al dejarlo · al terminar.
  const como: [string, string][] = auto ? [[E2("Hoy", "Today"), dep ? E2(`Depósito de ${dinero(dep)}; se descuenta del total.`, `${dinero(dep)} deposit; taken off the total.`) : E2("No se cobra nada.", "Nothing is charged.")],
    [mueve ? E2("Antes de moverlo", "Before moving it") : E2("Antes de tocar el carro", "Before touching the car"), abre ? E2("Te llega el estimado línea por línea; apruebas solo lo que quieras.", "The estimate reaches you line by line; you approve only what you want.") : cot ? E2("El precio es el que te cotizaron. Si hace falta algo más, te lo piden antes.", "The price is what you were quoted. If more is needed, they ask you first.") : E2("El precio es el publicado.", "The price is the posted one.")],
    [mueve ? E2("Al entregarlo", "On delivery") : dom ? E2("Al terminar", "When done") : E2("Al recogerlo", "At pickup"), E2("Se cobra lo final (nunca más de lo aprobado).", "The final amount is charged (never more than approved).")]]
    : [[E2("Hoy", "Today"), dep ? E2(`Depósito de ${dinero(dep)}; se descuenta del total.`, `${dinero(dep)} deposit; taken off the total.`) : gratis ? E2("No se cobra nada.", "Nothing is charged.") : zipM ? zipM.t : E2("$0. No se cobra nada.", "$0. Nothing is charged.")],
      [E2("Al llegar", "On arrival"), abre ? E2("Revisa o mide y te manda el precio completo; tú decides.", "They check or measure and send the full price; you decide.") : cot ? E2("El precio es el que te cotizaron. Si hace falta algo más, te lo piden antes.", "The price is what you were quoted. If more is needed, they ask you first.") : E2("El precio cerrado, el publicado.", "The fixed price, as posted.")],
      [E2("Al terminar", "When done"), E2("Revisas el trabajo y se cobra lo final.", "You check the work and the final amount is charged.")]];
  if (siNo) como[como.length - 1]![1] = `${gratisSiL(auto, siNo, E2)} ${como[como.length - 1]![1]}`;
  else if (gratis && dep) como[0]![1] = `${cero.largo}.`;
  const rest = Math.max(0, total - dep);
  const pay = {
    screenLabel: "Booking · pago", priceLabel: E2("PRECIO", "PRICE"), lines: [{ label: nm(s.name), sub: ol.map((x) => `${nm(x.g.t)}: ${nm(x.o!.n).toLowerCase()}`).join(" · ") || undefined, value: total > extraT && extraT > 0 && !cot && s.k !== "cotiza" ? precioL.replace(dinero(total), dinero(total - extraT)) /* AUT-76 · sin los extras: cada uno sale abajo con lo suyo */ : precioL }, ...al.map((x) => ({ label: nm(x.n), value: dinero(x.p) }))],
    totalLabel: cot ? E2("Según tu cotización", "Per your quote") : visitaCot != null ? E2("Costo de la visita", "Visit cost") : uni && libre && !(mide && (sinMid || !midN)) ? E2("Total estimado", "Estimated total") : desdeK && !gratis ? E2("Desde", "From") : E2("Total del servicio", "Service total"), total: totalV, howLabel: E2("CÓMO SE COBRA", "HOW YOU PAY"),
    bar: dep > 0 && rest > 0 ? { a: dep, b: rest } : null,
    rows: como.map(([label, sub], k) => ({ label, sub, value: gratis && cero.gratis && k !== 1 ? cero.corto : k === 0 ? dinero(dep) : k === 2 && !abre ? dinero(rest) : "—", dot: k === 0 && dep ? "var(--tl-ink)" : "rgba(11,14,18,.18)", color: "var(--tl-ink)" })),
    card: necesitaTarjeta ? { screenLabel: "Booking · método de pago", kind: (yo && tarjeta ? "brand" : "none") as "brand" | "none", brand: tarjeta ? marcaB(tarjeta.marca) : "", label: yo && tarjeta ? tarjetaL(tarjeta) : !yo ? E2("Tu tarjeta", "Your card") : sinGuardadas ? E2("Agregar tarjeta", "Add a card") : E2("Elegir tarjeta", "Choose a card"),
      sub: !yo ? E2("Entra para elegir tu tarjeta", "Sign in to choose your card") : declinada && tarjeta?.pm === declinada ? E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change card.") : alInstante ? (tarjeta ? E2("El depósito se cobra al confirmar", "Deposit charged on confirmation") : E2("Crédito o débito. El depósito se cobra al confirmar.", "Credit or debit. Deposit charged on confirmation.")) : (tarjeta ? E2("El depósito se retiene al enviar", "Deposit held when you send") : E2("Crédito o débito. El depósito se retiene al enviar.", "Credit or debit. Deposit held when you send.")),
      change: yo && tarjeta ? E2("Cambiar", "Change") : yo && sinGuardadas ? E2("Agregar", "Add") : E2("Elegir", "Choose"), onClick: () => (yo ? setHoja(true) : entrar()) } : null,
  };
  const dev = `${E2("Te devolvemos ", "We refund ")}${dinero(dep)}`, GR = "var(--tl-open-text)";
  const salidas = dep > 0 ? { screenLabel: "Booking · tu depósito", title: `${E2("Tu depósito de ", "Your deposit of ")}${dinero(dep)}`.toUpperCase(),
    rows: [...(alInstante ? [] : [[E2(`${op.negocio.nombre} no puede`, `${op.negocio.nombre} cannot`), E2("Te propone otra hora", "Proposes another time"), "var(--tl-action)"], [E2("No contesta a tiempo", "No reply in time"), dev, GR]]),
      [E2(`Cancelas hasta ${op.pol.cxh} h antes`, `You cancel up to ${op.pol.cxh} h before`), dev, GR], [auto ? E2("Cancelas después o no llegas", "You cancel later or do not show") : E2("Cancelas después o no estás", "You cancel later or are not home"), `${E2("Se queda con ", "Kept by ")}${op.negocio.nombre}`, "var(--tl-danger)"], ...(gratis && !siNo ? [[E2("No apruebas nada", "You approve nothing"), dev, GR]] : [])]
      .map(([label, value, color], k) => ({ label, value, color, top: k ? "1px solid rgba(11,14,18,.07)" : "none" })),
    foot: E2("Los reembolsos vuelven a tu tarjeta en 3 a 5 días hábiles.", "Refunds go back to your card in 3 to 5 business days.") } : null;
  const tarjetaL2 = sinGuardadas ? E2("Agregar tarjeta", "Add card") : E2("Elegir tarjeta", "Choose card");
  const enviarL = alInstante ? E2("Confirmar cita", "Confirm booking") : E2("Enviar solicitud", "Send request");
  const payK = dep ? (alInstante ? E2("HOY PAGAS", "TODAY YOU PAY") : E2("HOY SE RETIENE", "HELD TODAY")) : E2("HOY", "TODAY"), payV = gratis && cero.gratis ? cero.corto : dinero(dep);
  const label = auto ? "APP-NEG-AUTO-BOOKING" : "APP-NEG-HOGAR-BOOKING";
  const tarifa = libre ? tarifaL({ ...s, cents: unitC }, es) : precioL;
  const preL = !pre ? "" : pre.mode === "tr" ? E2(`Con tu traslado ${pre.num}: ${rangoPre}. Recoger y entregar ya van en la cita.`, `With your transport ${pre.num}: ${rangoPre}. Pickup and drop-off go with the booking.`) : pre.mode === "pq" ? E2(`Con tu presupuesto ${pre.num}: ${rangoPre}. Tus fotos ya van en la cita.`, `With your quote ${pre.num}: ${rangoPre}. Your photos go with the booking.`)
    : E2(`Con tu pre-estimado ${pre.num}: ${rangoPre}. Tus fotos ya van en la cita.`, `With your pre-estimate ${pre.num}: ${rangoPre}. Your photos go with the booking.`);
  const tams = auto && a.sz && !vehU ? (["c", "s", "v"] as const).map((k, n) => ({ k, n, t: SZ(es)[k]!, p: dinero(a.sz![n]!) })) : [];
  const midL = muyGrande ? E2("Para un trabajo de ese tamaño, pide un presupuesto.", "For a job that size, request a quote.") : sinMid ? E2(`Desde ${dinero(baseC)}. El negocio mide cuando llega.`, `From ${dinero(baseC)}. The business measures when they arrive.`) : midN && okMide ? `${midN.toLocaleString("en-US")} × ${dinero(unitC)}${conMin ? ` = ${dinero(unitC * midN)} · ${E2("mínimo del negocio", "business minimum")}: ${dinero(baseC)}` : ` = ${dinero(baseC)}`}` : midN > tope ? falta : cobroMinimo(s) ? E2(`Mínimo del negocio: ${dinero(cobroMinimo(s))}`, `Business minimum: ${dinero(cobroMinimo(s))}`) : E2("Un aproximado basta.", "An estimate is enough.");
  const cantL = unitL ? `${cant}${uni === "hora" ? " h" : ""} × ${unitL} = ${dinero(total - extraT)}` : E2(`Hasta ${tope}`, `Up to ${tope}`);
  const menos = () => { setCant(Math.max(minU, cant - 1)); setH(null); setHoras(null); }, mas = () => { if (cant < tope) { setCant(cant + 1); setH(null); setHoras(null); } };
  const pideLuces = auto && sinto && ["diag", "desde", "cotiza"].includes(s.k), pideArea = !auto && ["visita", "hora", "area", "pres"].includes(s.k), pidePiezas = !mueve && !(auto && ["lav", "insp"].includes(s.k));
  const barraK = cot ? E2("COTIZADO", "QUOTED") : uni && libre && !(mide && (sinMid || !midN)) ? E2("ESTIMADO", "ESTIMATE") : desdeK && !gratis ? E2("DESDE", "FROM") : "TOTAL";
  const casaL = !casaPre ? "" : casaFija ? E2("El precio es de esta casa. Para otra, pide otra cotización.", "This price is for this home. For another one, request a new quote.") : E2(CASA_COT_FUERA.es, CASA_COT_FUERA.en);
  const notaTarj = `${E2("Para tu depósito de ", "For your ")}${dinero(dep)}${E2(". ", " deposit. ")}${alInstante ? E2("Se cobra al confirmar.", "Charged on confirmation.") : E2("Se retiene al enviar y se cobra cuando el negocio confirma.", "Held when you send and charged when the business confirms.")}`;
  const usarTarj = (t: Tarjeta, nueva?: Tarjeta) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); if (t.pm !== tarjeta?.pm) setError(null); };
  return { casaL, notaTarj, usarTarj, totalV, op, s, a, es, pago, yo, pre, pide, dom, dirs, trLugares, E2, nm, v, auto, tamId, paso, setPaso, i, setI, hSel, setH, H, cargando, luces, setLuces, area, setArea, nota, setNota, fotos, setFotos, subiendo, resp, setResp, seguro, setSeguro, zSel, setZSel, acceso, setAcceso, accNota, setAccNota, landlord, setLandlord, piezas, setPiezas, sms, setSms, tarjetas, setTarjetas, tarjeta, setTarjeta, hoja, setHoja, declinada, error, setError, ocupado, lugar, setLugar, setZona, llave, fileRef, V, P, vehM, vehU, fijo, vehFijo, casaPre, casaFija, FilaDato, uni, mide, notaU, midT, setMidT, sinMid, setSinMid, midId, cant, noSe, setNoSe, setMedidaT, medida, medidaId, pideMedida, ol, al, dep, cp, dato, alInstante, inq, fotosM, sinto, pideVin, cot, dias, hora, slotL, slots, hayLibres, cuandoL, diaL, wL, subir, listo, falta, soloTarjeta, okPaso, entrar, volver, enviar, sigue, T, minU, tope, filas, pay, salidas, tarjetaL2, enviarL, payK, payV, label, tarifa, preL, tams, midL, cantL, menos, mas, pideLuces, pideArea, pidePiezas, barraK };
}

export function Visita({ limpio, ...p }: PropsVisita & { limpio?: boolean }) {
  return limpio ? <VisitaL {...p} /> : <VisitaDeSiempre {...p} />;
}
function VisitaDeSiempre(p: PropsVisita) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const { casaL, notaTarj, usarTarj, totalV, op, s, a, es, pago, yo, pre, pide, dom, dirs, trLugares, E2, nm, v, auto, tamId, paso, setPaso, i, setI, hSel, setH, H, cargando, luces, setLuces, area, setArea, nota, setNota, fotos, setFotos, subiendo, resp, setResp, seguro, setSeguro, zSel, setZSel, acceso, setAcceso, accNota, setAccNota, landlord, setLandlord, piezas, setPiezas, sms, setSms, tarjetas, setTarjetas, tarjeta, setTarjeta, hoja, setHoja, declinada, error, setError, ocupado, lugar, setLugar, setZona, llave, fileRef, V, P, vehM, vehU, fijo, vehFijo, casaPre, casaFija, FilaDato, uni, mide, notaU, midT, setMidT, sinMid, setSinMid, midId, cant, noSe, setNoSe, setMedidaT, medida, medidaId, pideMedida, ol, al, dep, cp, dato, alInstante, inq, fotosM, sinto, pideVin, cot, dias, hora, slotL, slots, hayLibres, cuandoL, diaL, wL, subir, listo, falta, soloTarjeta, okPaso, entrar, volver, enviar, sigue, T, minU, tope, filas, pay, salidas, tarjetaL2, enviarL, payK, payV, label, tarifa, preL, tams, midL, cantL, menos, mas, pideLuces, pideArea, pidePiezas, barraK } = useVisita(p);
  // ── Bloques ──
  const tarjetaSvc = (
    <div className={`flex items-center gap-[13px] px-[15px] py-3.5 ${caja}`}>
      <span className="h-[54px] w-[54px] flex-none rounded-[15px] bg-photo-bg" style={s.foto ? { backgroundImage: fotoFondo(s.foto, 54), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
      <div className="min-w-0 flex-1">
        <div className="font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{nm(s.name)}</div>
        {(ol.length > 0 || al.length > 0) && <div className="mt-[3px] text-[12px] font-medium leading-[1.4] text-ink/60">{[...ol.map((x) => nm(x.o!.n)), ...al.map((x) => nm(x.n))].join(" · ")}</div>}
        <div className="mt-[5px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${tarifa}${dep ? ` · ${E2("DEPÓSITO ", "DEPOSIT ")}${dinero(dep)}` : ""}`.toUpperCase()}</div>
      </div>
      <button type="button" onClick={volver} className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{E2("Cambiar", "Change")}</button>
    </div>
  );
  const bloqueDato = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      {pre && <div data-screen-label="Booking · con tu pre-estimado" className="flex items-start gap-2.5 rounded-[14px] bg-signal/[.14] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="dollar" size={16} color="var(--tl-open-text)" /></span>
        <span className="text-pretty text-[12.5px] font-bold leading-[1.45] text-open-text">{preL}</span></div>}
      {vehM !== "no" && <FilaDato {...(fijo ? {} : { type: "button" as const, onClick: () => v.setSheet(auto ? "veh" : "casa") })} className="flex w-full items-center gap-3 rounded-[15px] bg-paper px-3.5 py-[13px] text-left">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name={auto ? "car" : "home"} size={20} color="var(--tl-white)" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{auto ? (vehM === "opt" ? E2("TU VEHÍCULO · OPCIONAL", "YOUR VEHICLE · OPTIONAL") : E2("TU VEHÍCULO", "YOUR VEHICLE")) : E2("VA A TU CASA", "COMING TO YOUR HOME")}</span>
          <span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{auto ? (vehU ? vehName(vehU, es) : E2("Agrega tu vehículo", "Add your vehicle")) : v.casa ? v.casa.dir : casaPre ? E2("Ya no está guardada", "No longer saved") : E2("Agrega tu casa", "Add your home")}</span>
          {dato && <span className="mt-[3px] block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{auto && vehU ? vehMeta(vehU, es) : v.casa ? casaMeta(v.casa, es) : ""}</span>}
          {cp && <span className="mt-1.5 flex items-center gap-[5px] text-[11.5px] font-bold" style={{ color: cp.ok ? ("warn" in cp && cp.warn ? "var(--tl-pro-ink)" : "var(--tl-open-text)") : "var(--tl-danger)" }}><Icon name={cp.ok && !("warn" in cp && cp.warn) ? "check" : "warning"} size={13} color="currentColor" />{cp.t}</span>}
        </span>
        {!fijo && <span className="flex-none text-[12.5px] font-bold text-action">{dato ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>}
      </FilaDato>}
      {casaPre && <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{casaL}</div>}
      {vehFijo && <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("El precio es de este carro. Para otro, pide otra cotización.", "This price is for this car. For another one, request a new quote.")}</div>}
      {auto && a.sz && !vehU && (
        <div role="group" aria-labelledby={tamId}><div id={tamId} className={K}>{E2("TAMAÑO DE TU CARRO · CAMBIA EL PRECIO", "YOUR CAR SIZE · CHANGES THE PRICE")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{tams.map(({ k, n, t, p }) => <Chip key={k} variant={zSel === n ? "selected" : "filter"} onClick={() => { setZSel(n); setH(null); }}>{`${t} · ${p}`}</Chip>)}</div></div>
      )}
      {mide && (
        <div>
          <div className="flex items-center justify-between gap-2.5"><label htmlFor={midId} className={K}>{cantidadPregunta(uni!, es)}</label>
            <Chip variant={sinMid ? "selected" : "filter"} onClick={() => setSinMid(!sinMid)}>{E2("No sé la medida", "I don't know")}</Chip></div>
          <input id={midId} data-mide value={sinMid ? "" : midT} disabled={sinMid} onChange={(e) => setMidT(tecleo(e.target.value).slice(0, 8))} placeholder={`${E2("Ej.: ", "E.g. ")}${EJ[uni!] ?? 10}`} inputMode="numeric" autoComplete="off"
            className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] text-[14px] font-semibold tabular-nums outline-none disabled:bg-ink/[.04]" />
          <div data-cant-total className="mt-1.5 text-pretty text-[12px] font-semibold leading-[1.45] text-ink/60">{midL}</div>
          {notaU && <div data-nota-unidad className="mt-1 text-pretty text-[11.5px] font-medium leading-[1.45] text-ink/60">{notaU.larga}</div>}
          <div className="mt-1 text-pretty text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2("Es un estimado: lo final se aprueba en tu casa.", "This is an estimate: you approve the final price at your home.")}</div>
        </div>
      )}
      {uni && !mide && (
        <div className="flex items-center justify-between gap-3"><div className="min-w-0"><div className={K}>{cantidadPregunta(uni, es)}</div>
          <div data-cant-total className="mt-1 text-[11.5px] font-medium text-ink/60">{cantL}</div>
          {uni === "hora" && <div className="mt-1 text-pretty text-[11.5px] font-medium leading-[1.45] text-ink/60">{E2(`Mínimo ${minU} h. Es un estimado: lo final se aprueba en tu casa.`, `${minU} h minimum. This is an estimate: you approve the final price at your home.`)}</div>}</div>
          <div data-cant className="flex-none"><QtyStepper decLabel={E2("Uno menos", "One less")} incLabel={E2("Uno más", "One more")} value={cant} onDec={menos} onInc={mas} /></div></div>
      )}
      {pideMedida && (
        <div>
          <div className="flex items-center justify-between gap-2.5"><label htmlFor={medidaId} className={K}>{E2("MEDIDA DE TUS LLANTAS", "YOUR TIRE SIZE")}</label>
            <Chip variant={noSe ? "selected" : "filter"} onClick={() => setNoSe(!noSe)}>{E2("No la sé", "I don't know")}</Chip></div>
          <input id={medidaId} data-medida value={noSe ? "" : medida} disabled={noSe} onChange={(e) => setMedidaT(e.target.value.slice(0, 20))} placeholder="225/65R17" inputMode="text" autoCapitalize="characters" autoComplete="off"
            className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] font-mono text-[13px] font-medium outline-none disabled:bg-ink/[.04]" />
          <div className="mt-1.5 text-pretty text-[11.5px] font-medium leading-[1.45] text-ink/60">{noSe ? E2("Está bien: el negocio la revisa cuando llegues.", "That is fine: the business checks it when you arrive.") : E2("Está en el costado de la llanta, por ejemplo 225/65R17. Se guarda en tu vehículo.", "It is on the sidewall of the tire, for example 225/65R17. It is saved to your vehicle.")}</div>
        </div>
      )}
      {pideLuces && (
        <div><div className={K}>{E2("¿QUÉ LUCES ESTÁN ENCENDIDAS? · OPCIONAL", "WHICH LIGHTS ARE ON? · OPTIONAL")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{LIGHTS(es).map(([k, l1]) => <Chip key={k} variant={luces.includes(k) ? "selected" : "filter"} onClick={() => setLuces(luces.includes(k) ? luces.filter((z) => z !== k) : [...luces, k])}>{l1}</Chip>)}</div></div>
      )}
      {pideArea && (
        <div><div className={K}>{E2("¿DÓNDE ES?", "WHERE IS IT?")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{AREAS(es).map(([k, l1]) => <Chip key={k} variant={area === k ? "selected" : "filter"} onClick={() => setArea(area === k ? null : k)}>{l1}</Chip>)}</div></div>
      )}
      {sinto && <div>
        <div className="flex justify-between gap-2.5"><span className={K}>{auto ? E2("¿QUÉ LE PASA? · OPCIONAL", "WHAT IS WRONG? · OPTIONAL") : E2("¿QUÉ PASA? · OPCIONAL", "WHAT IS HAPPENING? · OPTIONAL")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length}/400</span></div>
        <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 400))} rows={3} aria-label={auto ? E2("Qué le pasa", "What is wrong") : E2("Qué pasa", "What is happening")}
          placeholder={auto ? E2("Ej.: chilla al frenar y el timón tiembla", "E.g. squeals when braking and the wheel shakes") : E2("Ej.: gotea debajo del fregadero desde ayer", "E.g. leaking under the sink since yesterday")}
          className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
      </div>}
      {fotosM !== "no" && (
        <div><div className={K}>{fotosM === "req" ? E2("FOTOS · AL MENOS UNA", "PHOTOS · AT LEAST ONE") : E2("FOTOS · OPCIONAL", "PHOTOS · OPTIONAL")}</div>
          <div className="mt-[9px] flex flex-wrap gap-2.5">
            {fotos.map((f) => <span key={f.id} className="relative h-[68px] w-[68px] rounded-[13px] bg-photo-bg" style={{ backgroundImage: fotoFondo(f.url, 68), backgroundSize: "cover" }}><button type="button" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => setFotos((L) => L.filter((z) => z.id !== f.id))} className="absolute -right-1.5 -top-1.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-ink"><Icon name="close" size={10} color="var(--tl-white)" strokeWidth={2.6} /></button></span>)}
            {fotos.length < 6 && <button type="button" disabled={subiendo} onClick={() => fileRef.current?.click()} className="box-border flex h-[68px] w-[68px] flex-col items-center justify-center gap-1 rounded-[13px] border-[1.5px] border-dashed border-ink/[.22] text-ink/60"><Icon name="image" size={18} color="rgba(11,14,18,.6)" /><span className="text-[10.5px] font-bold">{subiendo ? "…" : E2("Agregar", "Add")}</span></button>}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
          </div></div>
      )}
      {P && <PreguntasServicio es={es} pide={P} resp={resp} setResp={setResp} seguro={seguro} setSeguro={setSeguro} />}
      {/* H-2 · Hogar: el aviso del trabajo (Auto lo lleva dentro de sus preguntas). */}
      {!auto && pide?.aviso && <AvisoServicio es={es} aviso={pide.aviso} />}
    </div>
  );
  // Auto C1 · A domicilio: dónde está el carro (guardadas primero, luego buscar una nueva); sin cuenta se mira y al elegir se manda a entrar.
  const bloqueLugar = pre?.mode === "tr" && trLugares ? (
    <div data-pieza="lugares-traslado" className={`flex flex-col gap-3 p-4 ${caja}`}>
      <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Recoger y entregar", "Pick up and deliver")}</div>
        <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Son los lugares de tu solicitud. Para cambiarlos, pide otra.", "These are the places from your request. To change them, make another request.")}</div></div>
      {([[E2("RECOGER", "PICK UP"), trLugares.origen], [E2("ENTREGAR", "DELIVER"), trLugares.destino]] as [string, string][]).map(([k, t]) => (
        <div key={k} className="flex items-center gap-3 rounded-[14px] bg-paper px-3.5 py-3"><span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-white"><Icon name="pin" size={16} color="var(--tl-ink)" /></span>
          <span className="min-w-0 flex-1"><span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="mt-0.5 block text-pretty text-[13.5px] font-bold leading-[1.35]">{t}</span></span></div>))}
      {trLugares.millas != null && <div className="text-[12px] font-semibold text-ink/60">{E2(`Recorrido: ${trLugares.millas} mi en línea recta`, `Distance: ${trLugares.millas} mi in a straight line`)}</div>}
    </div>) : dom ? <LugarCarro es={es} dirs={dirs} valor={lugar} onValor={setLugar} onEntrar={yo ? undefined : entrar}
    zona={{ negocio: op.negocio.nombre, comprobar: (x) => zonaCarro(op.negocio.id, x), onZona: setZona }} /> : null;
  const bloqueHora = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div><div className={K}>{E2("DÍA", "DAY")}</div><div className="mt-[11px] grid min-w-0">{dias.length ? <DateStrip days={dias} selected={`d${i}`} onSelect={(id: string) => { setI(Number(id.slice(1))); setH(null); }} /> : <div className="h-[66px]" />}</div></div>
      {cargando && !H ? <div className="h-24 animate-pulse rounded-[15px] bg-paper" /> : hayLibres ? (
        <div aria-busy={cargando}><div className={K}>{tit(hora ? E2("HORA", "TIME") : E2("LLEGA ENTRE", "ARRIVES BETWEEN"))}</div><div className="mt-[9px] grid"><TimeSlots slots={slots.map(({ t, taken }) => ({ t, taken }))} selected={hSel != null ? slotL(hSel) : ""} onSelect={(t: string) => { const x = slots.find((z) => z.t === t && !z.taken); if (x) setH(x.m); }} /></div></div>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-[15px] bg-paper px-[15px] py-3.5">
          <div className="text-[13.5px] font-bold leading-[1.4]">{hora ? E2(`No quedan horas el ${diaL}`, `No times left on ${diaL}`) : E2(`No quedan franjas el ${diaL}`, `No windows left on ${diaL}`)}</div>
          {uni === "hora" && !H?.sig && <div className="text-pretty text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Baja las horas o pregúntale al negocio.", "Lower the hours or ask the business.")}</div>}
          {H?.sig && <button type="button" onClick={() => { setI(H.sig!.i); setH(null); }} className="inline-flex min-h-11 items-center text-left text-[12.5px] font-bold text-action">{E2(`Ver el siguiente día libre · desde las ${horaL(H.sig.m)}`, `See the next open day · from ${horaL(H.sig.m)}`)}</button>}
        </div>
      )}
      {hSel != null && <div className="flex items-center gap-[9px] rounded-[13px] bg-action/[.07] px-[13px] py-[11px]"><Icon name="clock" size={15} color="var(--tl-action)" /><span className="text-[12.5px] font-bold leading-[1.4] text-action-hover">{cuandoL}</span></div>}
      {auto && pre?.mode !== "tr" /* AUT-77 · en un traslado nadie espera en el taller */ && <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{a.days ? E2(`Lo tienen ${a.days[0]}–${a.days[1]} días en el taller. Te avisan cuando esté listo.`, `They keep it ${a.days[0]}–${a.days[1]} days at the shop. They let you know when it is ready.`) : `${wL}.`}</div>}
      {!auto && s.k !== "pres" && (
        <div className="border-t border-ink/[.07] pt-3.5"><div className={K}>{E2("¿VAS A ESTAR EN CASA?", "WILL YOU BE HOME?")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{([["casa", E2("Sí, estaré en casa", "Yes, I will be home")], ["llave", E2("No: dejo cómo entrar", "No: I leave access instructions")]] as const).map(([k, l]) => <Chip key={k} variant={acceso === k ? "selected" : "filter"} onClick={() => setAcceso(k)}>{l}</Chip>)}</div>
          {acceso === "llave" && <input aria-label={E2("Cómo entrar", "Access")} value={accNota} onChange={(e) => setAccNota(e.target.value.slice(0, 120))} placeholder={E2("Ej.: la llave está con la vecina del 114", "E.g. the key is with the neighbor at 114")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 text-[13px] font-semibold outline-none" />}
        </div>
      )}
    </div>
  );
  const resumen = (
    <div className={`overflow-hidden ${caja}`}>
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{auto ? E2("TU CITA", "YOUR BOOKING") : E2("TU VISITA", "YOUR VISIT")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{op.negocio.nombre}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v2], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v2}</span></div>)}</div>
    </div>
  );
  const toggle = (on: boolean, set: (x: boolean) => void, t: string, s2: string) => (
    <div role="switch" aria-checked={on} aria-label={t} tabIndex={0} onClick={() => set(!on)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(!on); } }} className="flex cursor-pointer items-center gap-3 border-t border-ink/[.07] pt-3.5 first:border-0 first:pt-0">
      <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{t}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.45] text-ink/60">{s2}</div></div>
      <span className={`relative h-6 w-[42px] flex-none rounded-full transition-colors ${on ? "bg-ink" : "bg-ink/20"}`}><span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-transform ${on ? "translate-x-[21px]" : "translate-x-[3px]"}`} /></span>
    </div>
  );
  const extras = (
    <div className={`flex flex-col gap-3.5 p-4 ${caja}`}>
      {inq && toggle(landlord, setLandlord, E2("Tengo el permiso de mi landlord", "I have my landlord’s permission"), E2("Obligatorio si alquilas: el negocio lo puede pedir al llegar.", "Required if you rent: the business may ask for it on arrival."))}
      {pidePiezas && toggle(piezas, setPiezas, auto ? E2("Guárdame las piezas viejas", "Keep my old parts") : E2("Déjame las piezas que cambien", "Leave me the parts they replace"), E2("Te las entregan al terminar.", "They hand them to you when done."))}
      {toggle(sms, setSms, E2("Recordatorio", "Reminder"), E2("Te recordamos la cita en Avisos.", "We remind you of the booking in Alerts."))}
    </div>
  );
  const errorBox = error ? <div role="alert" ref={verAviso} data-pieza="error-envio" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null;
  const antes = alInstante ? null : <PlazoAntes negocio={op.negocio.id} i={i} m={hSel} quien={op.negocio.nombre} resp={op.pol.resp} es={es} />;

  return (
    <div className="min-h-[100dvh] bg-paper">
      <div data-screen-label={`${label} · móvil`} className="pb-[150px] lg:hidden">
        <div className="sticky top-[57px] z-20 grid lg:top-0"><StepHeader title={T[paso]} step={paso + 1} total={3} backLabel={E2("Volver", "Back")} onBack={paso > 0 ? () => { setPaso(paso - 1); window.scrollTo({ top: 0 }); } : volver} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">
          {paso === 0 && <>{tarjetaSvc}{bloqueDato}{bloqueLugar}</>}
          {paso === 1 && bloqueHora}
          {paso === 2 && <>{resumen}{antes}<ResumenPago {...pay} />{salidas && <SalidasDeposito {...salidas} />}{extras}</>}
          {errorBox}
        </div>
        <div data-screen-label="Booking · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">
          <div className="flex items-center gap-3.5">
            <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{paso === 2 ? payK : barraK}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{paso === 2 ? payV : totalV}</div></div>
            <div className="flex min-w-0 flex-1"><Button block disabled={(!okPaso && !(paso === 2 && soloTarjeta)) || ocupado} onClick={paso === 2 && soloTarjeta ? () => setHoja(true) : sigue}>{paso === 2 ? (ocupado ? E2("Enviando…", "Sending…") : soloTarjeta ? tarjetaL2 : enviarL) : E2("Continuar", "Continue")}</Button></div>
          </div>
          {!okPaso && falta && !(paso === 2 && soloTarjeta) && <div className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{falta.toUpperCase()}</div>}
        </div>
      </div>
      <div data-screen-label={`${label} · desktop`} className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{op.negocio.nombre}</button>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">Booking</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{`${op.negocio.nombre} · ${nm(s.name)}`.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-[26px]">
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{T[0]}</div><div className="flex flex-col gap-3">{tarjetaSvc}{bloqueDato}{bloqueLugar}</div></div>
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{T[1]}</div>{bloqueHora}</div>
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{E2("Antes de enviar", "Before you send")}</div><div className="flex flex-col gap-3">{salidas && <SalidasDeposito {...salidas} />}{extras}</div></div>
          </div>
          <aside className="sticky top-[96px] flex flex-col gap-3">
            {resumen}{antes}<ResumenPago {...pay} />
            <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">
              {!listo && !soloTarjeta && <div className="text-center text-[12px] font-bold text-pro-ink">{falta}</div>}
              <div className="flex items-center gap-3.5">
                <div className="flex-none pl-0.5"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{payK}</div><div className="mt-1 font-display text-[21px] font-extrabold leading-none tracking-[-0.02em]">{payV}</div></div>
                <div className="flex min-w-0 flex-1"><Button variant="primary" block disabled={(!listo && !soloTarjeta) || ocupado} onClick={() => (soloTarjeta ? setHoja(true) : void enviar())}>{ocupado ? E2("Enviando…", "Sending…") : soloTarjeta ? tarjetaL2 : enviarL}</Button></div>
              </div>
              {errorBox}
            </div>
          </aside>
        </div>
      </div>
      <HojaVehiculo v={v} vin={pideVin} />
      <HojaCasa v={v} />
      {V.hoja}
      {llave.hoja}
      {hoja && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={pago.modo} pk={pago.pk}
          nota={notaTarj}
          onClose={() => setHoja(false)}
          onUsar={usarTarj} />
      )}
    </div>
  );
}
