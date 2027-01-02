"use client";
/* APP-NEG-CHECKOUT · móvil y desktop (prototipo ckVals). Delivery o Pickup: a dónde (tu dirección, o el local), cuándo
   (lo antes posible o una hora de hoy), cómo te lo entregamos y la propina (delivery), cómo pagas (efectivo al recibir o
   en el local) y el resumen. El servidor vuelve a calcular todo al enviar: precios, zona, mínimo, envío y propina. */
import { volverA } from "@/lib/volver-atras";
import { decideAceptarSolo } from "@/lib/aceptar-solo";
import { alergiaValida } from "@/lib/alergia-comun";
import { ALERGIA_VACIA, AlergiaPedido, type AlergiaEscrita } from "./AlergiaPedido";
import { flechas } from "@/lib/tec";
import { vibrar } from "@/lib/nativo/haptica";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { CampoDinero } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { DropPref, PedidoIn } from "@/lib/pedir";
import type { MenuFicha } from "@/lib/unidades-menu";
import { nombreUnidad } from "@/lib/unidad-venta";
import { calc, carritoGuardado, entrega, EnvioGratis, guardarCarrito, guardarModo, lbDe, limpiar, masMenos, modoDe, modoGuardado, Modos, precioLinea, resumenCampos, SoloRecoger, unidades, type Linea, type Modo } from "../MenuCliente";
import { pedirAbrir, unidad } from "../encargo";
import { franjaTexto, horaPared, leerCampos, masDias, momentoTexto } from "@/lib/encargos-comun";
import type { FechasEncargo, FechasOtroDia } from "@/lib/pedir";
import { cuponPago, edadAlcohol, enviarPedido, fechasDelEncargo, fechasParaOtroDia, horasDeParada, plazoDelPedido } from "../acciones-pedido";
import { diaTexto } from "@/lib/encargos-comun";
import type { HorasParada } from "@/lib/camion";
import { ParaParada, paradaElegida, guardarParadaElegida } from "../Paradas";
import { plazoPedidoFrase, antesDe } from "@/lib/plazo-txt";
import type { PlazoPedido } from "@/lib/plazo-negocio";
import { ofertaDrive } from "./acciones-drive";
import type { OfertaDrive } from "@/lib/drive-cliente";
import { MetodoPago, marcaB, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../pago/MetodoPago";
import { useVerificacion } from "../../../pago/Verificacion";
import { AvisoAlcohol, EdadAlcohol, RechazoAlcohol } from "../../../pago/EdadAlcohol";
import { estadoFecha, fechaParaEnviar, salidaDeMotivo, TEXTO_MENOR, TEXTO_MOTIVO, textoAlcohol, type Bi as BiA } from "@/lib/alcohol-pantallas";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { guardarIntento, huellaEnvio, leerIntento, olvidarIntento } from "@/lib/intento-guardado";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import dynamic from "next/dynamic";
import { dirPredeterminada } from "../../../cuenta/acciones";
import type { DatosPagar, DirPagar } from "./limpio/tipos";
import { conCentavos } from "../../../limpio/dinero";
import type { Cartera } from "@/lib/pagos/carteras";
import { enLibras } from "@/lib/unidad-venta";
import type { VerificarT } from "../../../pago/Verificacion";
import type { OtraEscrita } from "./limpio/Otra";

const CarteraHoja = dynamic(() => import("./limpio/Cartera").then((m) => m.CarteraHoja), { loading: () => null });
const PagarNuevo = dynamic(() => import("./limpio/Vista").then((m) => m.PagarNuevo), { loading: () => null }); // 30 dic (LV) · solo se baja con cliente.limpio encendido
type N = "Icon" | "Button" | "Chip" | "DateStrip" | "TimeSlots";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, DateStrip, TimeSlots } = UI as unknown as Record<N, ComponentType<any>>;
import { impuestoConDescuento, usd as money, cajaDinero, leerDinero, LIM_NUM, malEscrito, numeroDe } from "@/lib/dinero-comun";
import { cargosDe } from "@/lib/margenes-calculo";
import { verAviso, verCampo } from "@/lib/ver-aviso";
const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const hm2m = (v: string) => { const [h = 0, m = 0] = v.split(":").map(Number); return h * 60 + m; };
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";
/* «AAAA-MM-DD HH:MM» de un instante con el reloj del negocio (para comparar con las fechas del encargo y decirlo). */
const pared = (ms: number, tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};
const AT = [["timbre", "Toca el timbre", "Ring the bell"], ["noTimbre", "No toques el timbre", "Don't ring the bell"], ["llamar", "Llámame al llegar", "Call me on arrival"], ["texto", "Escríbeme al llegar", "Text me on arrival"]] as const;
const LB = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { casa: E2("Casa", "Home"), trabajo: E2("Trabajo", "Work"), otra: E2("Otra", "Other") }; };

export type PagoCheckout = { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null;
export function Pagar({ alergias = null, m, es, pago, tz, zona = "", acepta = false, limpio = null }: { alergias?: { atiende: boolean } | null; m: MenuFicha; es: boolean; pago: PagoCheckout; tz: string; zona?: string /* la ciudad del negocio: lo que se ve de una cocina en casa antes de que acepte */; acepta?: boolean; limpio?: { dirs: DirPagar[]; borraRecibe: number; carteras: { k: Cartera; n: string }[] } | null /* 30 dic (LV) · con cliente.limpio: la vista nueva y las direcciones de la persona */ }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const biz = m.negocio.id, est = m.estado, D = est.dlv, dir = m.dir;
  const [cart, setCart] = useState<Linea[] | null>(null);
  const [modoG, setModoG] = useState<Modo | null>(null);
  // P-2 · Con algo por encargo, el pedido entero sale para el día que se elija: para recoger o (P-2b) con entrega si el negocio y todo el pedido lo permiten.
  const hayEnc = !!cart?.some((l) => !!m.items[l.id]?.encargo), mezcla = hayEnc && !!cart?.some((l) => !m.items[l.id]?.encargo);
  const encPick = hayEnc && !!cart?.every((l) => m.items[l.id]?.pick), encDlv = hayEnc && est.encargos.entrega && !!cart?.every((l) => m.items[l.id]?.dlv);
  const [sinRecogerDe, setSinRecogerDe] = useState<string | null>(null); // el carrito para el que el servidor contestó que el negocio no tiene recoger; al cambiarlo se pregunta otra vez
  const kCarro = `${biz}|${(cart ?? []).map((l) => `${l.id}x${l.q}`).join(",")}`, sinRecoger = sinRecogerDe === kCarro;
  // F-1 · Para otro día: lo único que hay con el local cerrado, o lo que se elige si el negocio da más días. Con algo por encargo manda el encargo.
  const [otroP, setOtroP] = useState(false), [miraDias, setMiraDias] = useState(false) /* la hoja «¿Para cuándo?» nueva enseña los días antes de escoger uno */, [fo, setFo] = useState<FechasOtroDia | null>(null);
  // C-9 · Un camión: para cuál de sus paradas. Es lo único que hay si todo lo vende en ellas, o lo que se eligió en su página.
  const paradas = est.camion?.paradas ?? [], [parG, setParG] = useState<string | null>(null), [hp, setHp] = useState<HorasParada | null>(null);
  const par = hayEnc ? null : paradas.find((x) => x.id === parG) ?? (est.camion?.solo ? paradas[0] ?? null : null), enP = !!par;
  const paraOtro = !hayEnc && !enP && !!est.otroDia && (!est.canOrd || otroP), conF = hayEnc || paraOtro || enP, modosO = est.otroDia?.modos ?? [];
  const modo: Modo = hayEnc ? (encDlv && (!encPick || sinRecoger || modoG === "delivery") ? "delivery" : "pickup") : paraOtro ? (modoG && modosO.includes(modoG) ? modoG : modosO[0] ?? "pickup") : enP ? "pickup" : modoDe(m, modoG), dl = modo === "delivery";
  const [feE, setFe] = useState<FechasEncargo | null>(null), [diaE, setDiaE] = useState<string | null>(null), [horaE, setHoraE] = useState<string | null>(null);
  const [vueltaF, setVueltaF] = useState(0), [errF, setErrF] = useState<string | null>(null);
  const [arreglar, setArreglar] = useState<{ i: number; campo?: string; msg: { es: string; en: string } } | null>(null);
  const kEnc = hayEnc ? `${modo}|${(cart ?? []).map((l) => `${l.id}x${l.q}`).join(",")}` : "";
  useEffect(() => {
    if (!kEnc) { setFe(null); return; }
    let vivo = true;
    fechasDelEncargo(biz, (cart ?? []).map((l) => ({ item: l.id, q: l.q })), { modo: modo === "delivery" ? "delivery" : "pickup" }).then((r) => {
      if (!vivo) return;
      if (modo === "pickup" && encDlv && (r.ok ? !r.recoge : r.sinRecoger)) { setSinRecogerDe(kCarro); return; }
      setFe(r);
      // Lo elegido se conserva si todavía se puede.
      setDiaE((d) => (r.ok && r.dias.some((x) => x.fecha === d && !x.lleno) ? d : null));
    }).catch(() => { if (vivo) setFe({ ok: false, msg: { es: "No se pudieron cargar los días. Recarga la página.", en: "Could not load the days. Reload the page." } }); });
    return () => { vivo = false; };
  }, [kEnc, vueltaF]); // eslint-disable-line react-hooks/exhaustive-deps
  const kOtro = paraOtro || (miraDias && !conF && !!est.otroDia) ? `${modo}|${(cart ?? []).map((l) => `${l.id}x${l.lb ?? l.q}`).join(",")}` : "";
  useEffect(() => {
    if (!kOtro) { setFo(null); return; }
    let vivo = true;
    fechasParaOtroDia(biz, (cart ?? []).map((l) => ({ item: l.id, q: l.q, ...(l.lb ? { lb: l.lb } : {}) })), modo === "delivery" ? "delivery" : "pickup").then((r) => {
      if (!vivo) return;
      if (r.ok && r.modo !== modo && paraOtro) setModoG(r.modo);
      setFo(r);
      // Lo elegido se conserva si todavía se puede; si no, el primer día con sitio.
      if (r.ok) setDiaE((d) => (r.dias.some((x) => x.fecha === d && !x.lleno) ? d : r.dias.find((x) => !x.lleno)?.fecha ?? null));
    }).catch(() => { if (vivo) setFo({ ok: false, msg: { es: "No se pudieron cargar los días. Recarga la página.", en: "Could not load the days. Reload the page." } }); });
    return () => { vivo = false; };
  }, [kOtro, vueltaF]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setParG(paradaElegida(biz)); }, [biz]);
  const kPar = par ? `${par.id}|${(cart ?? []).map((l) => l.id).join(",")}` : "";
  useEffect(() => {
    if (!par) { setHp(null); return; }
    let vivo = true;
    horasDeParada(biz, par.id, (cart ?? []).map((l) => l.id)).then((r) => { if (vivo) { setHp(r); setDiaE(r.ok ? r.parada.dia : null); } })
      .catch(() => { if (vivo) setHp({ ok: false, msg: { es: "No se pudieron cargar las horas. Recarga la página.", en: "Could not load the times. Reload the page." }, sigue: null }); });
    return () => { vivo = false; };
  }, [kPar, vueltaF]); // eslint-disable-line react-hooks/exhaustive-deps
  // Las mismas piezas del día y la hora: lo de otro día entra con la forma del encargo, sin días de anticipación.
  const feO: FechasEncargo | null = fo?.ok ? { ok: true, lead: 0, diasMax: 0, responderH: 24, efectivo: fo.efectivo, tarjeta: fo.tarjeta, modo: fo.modo, recoge: fo.modos.includes("pickup"), entrega: null,
    dias: fo.dias.map((d) => ({ fecha: d.fecha, dia: d.dia, lleno: d.lleno, quedan: null, horas: d.horas.filter((h) => !h.llena).map((h) => h.h) })) } : fo;
  const fe: FechasEncargo | null = enP ? (hp?.ok ? { ok: true, lead: 0, diasMax: 0, responderH: 24, efectivo: false, tarjeta: true, modo: "pickup", recoge: true, entrega: null, dias: [{ fecha: hp.parada.dia, dia: diaTexto(hp.parada.dia), lleno: false, quedan: null, horas: hp.horas.filter((h) => !h.llena).map((h) => h.h) }] } : hp) : !paraOtro ? feE : feO;
  const slotsAll = dl ? est.slotsD : est.slots;
  const [cuando, setCuando] = useState<string>("asap");
  const [verHoras, setVerHoras] = useState(false);
  const [error, setError] = useState<{ msg: string; menu: boolean; aqui?: true; precio?: true } | null>(null); // aqui: su porqué está junto al campo, y es ahí donde se lleva a la persona; los demás los trae verAviso
  const [enviando, setEnviando] = useState(false);
  const [horaMal, setHoraMal] = useState<string | null>(null); // C-4b · lo que el servidor dijo de la hora, junto a la hora (vista nueva)
  const listoVisto = useRef<{ k: string; m: number }>({ k: "", m: 0 }); // C-4b · la hora que el servidor dijo y la persona vio, para este pedido
  const dp0: DropPref = dir?.drop ?? { drop: "mano", at: ["timbre"], note: "" };
  const [dropG, setDrop] = useState<DropPref["drop"]>(dp0.drop);
  const drop: DropPref["drop"] = conF ? "mano" : dropG; // P-2b · un encargo, o un pedido para otro día, se entrega en la mano
  const [at, setAt] = useState<string[]>(dp0.at);
  const [nota, setNota] = useState(dp0.note);
  const [guardar, setGuardar] = useState(true);
  const [alergia, setAlergia] = useState<AlergiaEscrita>(ALERGIA_VACIA); // C-6 · solo en la memoria de esta pantalla
  const [tipE, setTipE] = useState("p18"), [tipR, setTipR] = useState(""); // a domicilio, 18 % de entrada; al recoger nada viene marcado (P1)
  const tip = dl ? tipE : tipR, setTip = dl ? setTipE : setTipR;
  const [otra, setOtra] = useState<OtraEscrita | null>(null), [errOtra, setErrOtra] = useState<string | null>(null); // «Es para otra persona»: solo en la memoria de esta pantalla
  const [verCargos, setVerCargos] = useState(false); // BO · la explicación del cargo de servicio (ⓘ)
  const [driveR, setDriveR] = useState<{ k: string; o: OfertaDrive | null } | null>(null); // 9dd-7 · lo que el servidor dice de DoorDash para ESTE pedido (9dd-4: o «solo pickup»)
  const [avisosDD, setAvisosDD] = useState(false), [errDD, setErrDD] = useState(false);              // 9dd-7 · aceptó los avisos de DoorDash (TCPA)
  const [vueltaDD, setVueltaDD] = useState(0);                  // 9dd-7 · el servidor dijo que el cargo cambió: se vuelve a preguntar (si no, la clave vieja se reenvía sin fin)
  const [tipAmtE, setTipAmtE] = useState(""), [tipAmtR, setTipAmtR] = useState(""), tipAmt = dl ? tipAmtE : tipAmtR, setTipAmt = dl ? setTipAmtE : setTipAmtR;
  // 9al-8 · Alcohol (plan alcohol §4.2): la edad se pide aquí (la fecha vive solo mientras se escribe y se manda una vez), el rechazo de la base se dice con su
  // motivo y lo que se puede hacer. Todo detrás de las banderas del servidor: sin alcohol vendible no hay artículos 21+ en el menú y esta parte no sale.
  const [fechaN, setFechaN] = useState(""), [confirmaE, setConfirmaE] = useState(false), [vigenteE, setVigenteE] = useState<boolean | null>(null), [errEdad, setErrEdad] = useState<string | null>(null);
  const [alcErr, setAlcErr] = useState<{ motivo: string; dato: unknown; msg: BiA | null; items: string[] } | null>(null);
  // Cómo pagas: tarjeta (si el negocio cobra con tarjeta) o efectivo / en el local. La tarjeta se retiene al enviar.
  const [payK, setPayK] = useState<"card" | "cash">(pago ? "card" : "cash");
  const alConf = !m.negocio.direccion && m.negocio.alConfirmar; // cocina en casa: su dirección se ve al confirmar, y el punto del mapa es aproximado
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []);
  const [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? null);
  const [hoja, setHoja] = useState(false), [declinada, setDeclinada] = useState<string | null>(null);
  // 9n-21 · Cupón para seguidores (diseño del pago: «Código de cupón», «Aplicar», «Quitar», línea «Cupón CODE −$X»). El servidor decide.
  const [cupIn, setCupIn] = useState(""), [cup, setCup] = useState<{ code: string; off: number } | null>(null), [cupErr, setCupErr] = useState(""), [cupBusy, setCupBusy] = useState(false);
  // 9k · 3-D Secure: si el banco pide confirmar, la hoja lo completa y el pedido se vuelve a enviar con la misma clave.
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  // P-2 · Cómo se puede pagar un encargo lo dice el servidor: tarjeta (si el negocio cobra con ella) y efectivo solo si lo acepta para encargos.
  const conPm = !!pago && (!conF || !fe?.ok || fe.tarjeta), conEf = conF ? !!fe?.ok && fe.efectivo : !pago || m.efectivo === "siempre" || m.efectivo === (modo === "delivery" ? "entrega" : "recoger"); // COM-25 · el efectivo que el negocio tiene apagado en esta forma de entrega no se ofrece
  const conTarjeta = conPm && (payK === "card" || !conEf);
  // Apple Pay, Google Pay y Cash App (solo la vista nueva): cuáles hay las dice el servidor; cuáles tiene este teléfono, el navegador. El pm vale para ese pago: se pide al pagar y se olvida cuando el servidor contesta.
  const ofrece = limpio?.carteras ?? [], [mias, setMias] = useState<Cartera[]>([]), [carE, setCarE] = useState<Cartera | null>(null), [hojaC, setHojaC] = useState(false), [verC, setVerC] = useState<VerificarT | null>(null), [errPago, setErrPago] = useState<string | null>(null);
  const pmC = useRef<{ k: Cartera; pm: string } | null>(null), cartera = conTarjeta && carE ? ofrece.find((x) => x.k === carE) ?? null : null;
  const kOfrece = ofrece.map((x) => x.k).join(",");
  useEffect(() => { if (!hoja || !kOfrece || !pago) return; let vivo = true; void import("./limpio/Cartera").then((c) => c.lasDelTelefono(kOfrece.split(",") as Cartera[], pago.modo, pago.pk, es)).then((x) => { if (vivo) setMias(x); }).catch(() => undefined); return () => { vivo = false; }; }, [hoja, kOfrece]); // eslint-disable-line react-hooks/exhaustive-deps
  // 9dd-10 · La clave del intento va con el monto que se mandó: el reintento de la hoja del banco (V.pide) manda la MISMA clave y el mismo monto; si el
  // total cambió (el servidor dijo que el precio cambió y la persona ve el nuevo), sale una clave NUEVA y se manda la anterior para que el servidor suelte
  // la verificación que quedó retenida con el monto viejo (pedir.ts › soltarVerificacionVieja). Con la misma clave y otro monto, Stripe contesta
  // idempotency_error y lo retenido queda hasta caducar. Guardián claveNuevaConOtroMonto.
  const intento = useRef<{ clave: string; total: number | null }>({ clave: "", total: null });
  const sinRespuesta = useRef<string[]>([]); // las claves enviadas que nadie contestó (sin señal): el servidor mira si alguna ya es un pedido
  const enviados = useRef<string[]>([]); // lo que llevaba cada envío que nadie contestó: si el servidor dice que el pedido ya existía, se compara con lo de ahora (guardián unPedidoPorEnvio)
  const contestado = useRef(false); // Seguridad · S-65 · el último envío tuvo un «no»: va la llave que diga el servidor
  const llave = useLlave("comida", biz, es, true, (ver) => { olvidarIntento("comida", biz); intento.current = { clave: "", total: null }; sinRespuesta.current.length = 0; enviados.current = []; if (ver) guardarCarrito(biz, []); });
  // 9dd-7 · ¿Este pedido iría por la regla de DoorDash Drive? Lo dice el servidor (apagado de fábrica: null y la pantalla queda como siempre). Solo con delivery
  // y tarjeta; el cargo de entrega que se muestra es el que el servidor cobraría, venga quien venga a llevarlo.
  const kDrive = `${modo}|${conTarjeta}|${dir?.id ?? ""}|${m.negocio.id}|${modo === "delivery" ? calc(m, cart ?? []).sub : 0}|${(cart ?? []).map((l) => l.id).join(",")}|${vueltaDD}`;
  useEffect(() => {
    if (conF || modo !== "delivery" || !conTarjeta || !dir || !cart?.length) { setDriveR(null); return; } // un encargo lo lleva el equipo del negocio: nunca DoorDash
    let vivo = true;
    ofertaDrive(biz, dir.id, calc(m, cart).sub, true, cart.map((l) => l.id)).then((o) => { if (vivo) setDriveR({ k: kDrive, o }); }).catch(() => { if (vivo) setDriveR({ k: kDrive, o: null }); });
    return () => { vivo = false; };
  }, [kDrive]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setCart(limpiar(m, carritoGuardado(biz))); setModoG(modoGuardado(biz)); window.scrollTo(0, 0); }, [m, biz]);
  useEffect(() => { setCuando(est.later ? slotsAll[0]?.v ?? "asap" : "asap"); setVerHoras(false); }, [dl]); // eslint-disable-line react-hooks/exhaustive-deps

  // 30 dic (LV) · En la vista nueva la dirección se cambia sin salir: lo de cómo entregar es de cada dirección, y lo que depende de ella se vuelve a preguntar.
  const dirDe = useRef(dir?.id);
  useEffect(() => { if (!limpio || dirDe.current === dir?.id) return; dirDe.current = dir?.id; setDrop(dp0.drop); setAt(dp0.at); setNota(dp0.note); setVueltaF((v) => v + 1); setError(null); setHoraMal(null); }, [dir?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const lines = cart ?? [];
  const alcIds = lines.filter((l) => (m.items[l.id]?.edad ?? 0) > 0).map((l) => l.id), conAlcohol = alcIds.length > 0;
  useEffect(() => { if (!conAlcohol) return; let vivo = true; void edadAlcohol().then((v) => { if (vivo) setVigenteE(v); }).catch(() => undefined); return () => { vivo = false; }; }, [conAlcohol]);
  // Con alcohol: se entrega en la mano (nunca en la puerta) y se paga con tarjeta; la edad pide la fecha (o ya está confirmada) y la casilla.
  const dropE: DropPref["drop"] = conAlcohol ? "mano" : drop;
  const quitarAlcohol = (ids: string[]) => { const fuera = ids.length ? ids : alcIds, n = lines.filter((l) => !fuera.includes(l.id)); setCart(n); guardarCarrito(biz, n); setAlcErr(null); setError(null); setConfirmaE(false); setFechaN(""); };
  const C = calc(m, lines), ENT = entrega(m, lines, modo, es);
  // P-2b · Con encargo y entrega mandan la dirección y el «no se llega» que dice el servidor.
  const entE = hayEnc && fe?.ok ? fe.entrega : null, dirV = hayEnc && dl ? entE?.dir ?? dir : dir;
  const dirNoE = dl && entE?.dirNo ? (es ? entE.dirNo.es : entE.dirNo.en) : "";
  const tipOn = dl ? !!D?.tip : !!limpio && est.propinaRecoger && conTarjeta; // al recoger: con tarjeta y su interruptor, y es del negocio
  // La propina escrita: lo mal escrito o de más de $100 se dice al lado y no se envía (nunca se recorta); el servidor la lee igual (lib/pedir.ts).
  const leePropina = (t: unknown) => leerDinero(t, LIM_NUM.propina), malPropina = tipOn && tip === "otro" ? malEscrito(E2, tipAmt, leePropina) : undefined;
  const tipC = !tipOn ? 0 : tip === "otro" ? numeroDe(tipAmt, leePropina, 0) || 0 : tip === "p0" || !tip ? 0 : Math.round((C.sub * Number(tip.slice(1))) / 100);
  // Con cupón: el descuento sale del subtotal y el impuesto va sobre lo que queda (como en el servidor: lib/cupon-seguidores.ts).
  // El cupón y su descuento son solo de lo que no es alcohol (C.subCupon); el impuesto del alcohol va entero.
  const cupOff = cup ? Math.min(cup.off, C.subCupon) : 0, taxCup = impuestoConDescuento(C.taxBase, C.subCupon, cupOff) + C.taxAlc;
  // BO · Cargo de servicio y pedido pequeño: solo con tarjeta, con la regla que el servidor dio (m.cargos). Aquí solo se MUESTRA lo que el servidor va a
  // cobrar (la misma cuenta: lib/margenes-calculo.ts); al enviar, el servidor lo calcula y congela, y si la regla cambió no envía y pide revisar.
  const KC = cargosDe(m.cargos, C.sub - cupOff, conTarjeta);
  // 9dd-7 · Con la regla de DoorDash (la dice el servidor para ESTE pedido), el cargo de entrega es el suyo, el mismo venga quien venga a llevarlo.
  const OR = dl && conTarjeta && driveR && driveR.k === kDrive ? driveR.o : null;
  const OD = OR && "clave" in OR ? OR : null;
  if (errDD && !OD) setErrDD(false); // sin su recuadro (efectivo, recoger, otra cotización) el error se olvida: al volver no sale solo
  // 9dd-4 · DoorDash no lleva lo que trae este pedido y el negocio no tiene equipo: solo pickup, con el motivo que da el servidor (pedir.ts lo vuelve a exigir).
  const soloP = OR && "soloPickup" in OR ? (es ? OR.soloPickup.es : OR.soloPickup.en) : "";
  // «Es para otra persona»: con alcohol o con DoorDash no se puede, y se dice antes de pagar (el servidor lo vuelve a decidir).
  const otraOn = !!limpio && est.otraPersona, otraNo = !otraOn ? "" : conAlcohol ? E2("Un pedido con alcohol se entrega a quien lo pidió, con su identificación. Quita el alcohol o recíbelo tú.", "An order with alcohol is handed to the person who placed it, with their ID. Remove the alcohol or receive it yourself.")
    : OD ? E2("Este pedido lo entrega DoorDash a tu nombre: por ahora no puede ser para otra persona.", "DoorDash delivers this order in your name: for now it can't be for someone else.") : "", recibe = otraOn ? otra : null;
  const valeCartera = (k: Cartera) => k !== "cashapp" || (!conF && !conAlcohol); // Cash App: solo para hoy y sin alcohol (lib/pagos/carteras.ts)
  const buscaDrive = !conF && dl && conTarjeta && !!dir && !!cart?.length && (!driveR || driveR.k !== kDrive); // todavía no se sabe: no se envía con un cargo que puede cambiar
  // C-7a · Con el envío según la distancia, la vista nueva dice cuánto cuesta, cuánto falta para el mínimo de esa distancia y si hasta ahí no llegan (entonces no hay envío que sumar).
  const conTramos = !!limpio && dl && !!D?.tramos?.length && dirV?.mi != null && !soloP, lejos = conTramos && dirV!.mi! > D!.zone;
  const envioC = lejos ? 0 : OD ? OD.cargo : ENT.fee;
  const total = ENT.total - ENT.fee + envioC - cupOff - (C.tax - taxCup) + tipC + KC.servicio + KC.pequeno;
  const volver = () => volverA(router, `/n/${biz}?tab=menu`);
  const aqui = encodeURIComponent(`/n/${biz}/pagar`);
  // Platos con horario propio (p. ej. almuerzo hasta las 4): se programa hasta media hora antes.
  const hasta = Math.min(99999, ...lines.map((l) => m.items[l.id]?.hasta ?? 99999));
  const slots = slotsAll.filter((s) => hm2m(s.v) <= hasta - 30);
  const listo = est.now + est.readyMin + C.extra;
  const llega = D ? [est.now + D.d1 + C.extra, est.now + D.d2 + C.extra] : [listo, listo];
  const etaNow = dl ? `${hora(llega[0]!)}–${hora(llega[1]!)}` : hora(listo);
  const whenL = cuando === "asap" ? `${E2("Lo antes posible · ", "As soon as possible · ")}${etaNow}` : `${E2("Programado · ", "Scheduled · ")}${hora(hm2m(cuando))}${dl ? `–${hora(hm2m(cuando) + 10)}` : ""}`;
  const dia = est.dia.charAt(0).toUpperCase() + est.dia.slice(1);
  const whenSub = est.later && est.openAt != null ? E2(`${m.negocio.nombre} abre a las ${hora(est.openAt)} · hoy, ${est.dia}`, `${m.negocio.nombre} opens at ${hora(est.openAt)} · today, ${est.dia}`)
    : cuando === "asap" ? (!est.sched ? E2(`${m.negocio.nombre} no toma pedidos programados`, `${m.negocio.nombre} does not take scheduled orders`) : E2("O programa una hora de hoy", "Or schedule a time today"))
    : E2(`Hoy, ${est.dia}`, `Today, ${dia}`);
  const chips = (est.later ? [] : [{ l: E2("Lo antes posible", "ASAP"), v: "asap" }]).concat(slots.map((s) => ({ l: s.l, v: s.v })));
  const items = (n: number) => `${n} ${es ? (n === 1 ? "artículo" : "artículos") : n === 1 ? "item" : "items"}`;
  const countCaps = `${m.negocio.nombre.toUpperCase()} · ${items(C.count).toUpperCase()}`;
  const taxL = C.taxPct != null ? E2(`Impuestos (${C.taxPct}%)`, `Taxes (${C.taxPct}%)`) : E2("Impuestos", "Taxes");
  // No se puede enviar: zona, plato de un solo modo o mínimo (se dice por qué); delivery sin dirección o sin ubicar.
  const sinDir = dl && !dirV, sinMapa = dl && !!dirV && dirV.mi == null;
  useEffect(() => { if (conAlcohol && pago && payK === "cash") setPayK("card"); }, [conAlcohol, pago, payK]); // 9al-8 · con alcohol, tarjeta
  const faltaEdad = conAlcohol && (!confirmaE || (vigenteE !== true && estadoFecha(fechaN) !== "ok")), pagoAlc = conAlcohol && !conTarjeta;
  const diaOk = fe?.ok ? fe.dias.find((x) => x.fecha === diaE && !x.lleno) ?? null : null;
  const horaOk = diaOk && horaE && diaOk.horas.includes(horaE) ? horaE : null;
  const cuandoT = (x: string) => momentoTexto(x)[es ? "es" : "en"];
  // Los tres momentos de un encargo, con el reloj del negocio: para cuándo, hasta cuándo se cancela gratis y hasta cuándo contesta (24 h como mucho).
  const paraT = diaOk && horaOk ? cuandoT(`${diaOk.fecha} ${horaOk}`) : null;
  const paraE = paraT && dl ? (() => { const [a = "", b = ""] = franjaTexto(horaOk!).split("–"); return `${diaOk!.dia[es ? "es" : "en"]}, ${E2(`entre ${a.replace(/ (AM|PM)$/, a.slice(-2) === b.slice(-2) ? "" : " $1")} y ${b}`, `between ${a} and ${b}`)}`; })() : paraT;
  const cancela = paraOtro ? (fo?.ok && horaOk ? fo.dias.find((x) => x.fecha === diaE)?.horas.find((h) => h.h === horaOk)?.cancela ?? null : null) : fe?.ok && diaOk && horaOk ? `${masDias(diaOk.fecha, -fe.lead)} ${horaOk}` : null;
  const contesta = fe?.ok && cancela ? (() => { const a = fe.contesta ?? pared(Date.now() + Math.min(24, fe.responderH) * 3600e3, tz); return a < cancela ? a : cancela; })() : null;
  const faltaFecha = conF && !paraT;
  const sinTarjetaE = hayEnc && dl && !conTarjeta ? E2("La entrega de un encargo se paga con tarjeta. Este negocio no la tiene ahora: elige recoger.", "Special order delivery is paid by card. This business is not taking cards now: choose pickup.") : "";
  const sinTarjetaO = paraOtro && dl && !conTarjeta ? E2("A domicilio para otro día se paga con tarjeta. Este negocio no la tiene ahora: elige recoger.", "Delivery for another day is paid by card. This business is not taking cards now: choose pickup.") : "";
  const bloqueo = dirNoE || sinTarjetaE || sinTarjetaO || ENT.blk || soloP || (sinMapa ? E2("No encontramos tu dirección en el mapa. Revisa la calle y el número, o pide para recoger.", "We couldn't find your address on the map. Check the street and number, or order pickup.") : "");
  const cta = enP && !faltaFecha ? `${E2("Pagar · ", "Pay · ")}${money(total)}` : enP ? E2("Elige la hora", "Pick the time") : sinDir ? E2("Agrega tu dirección", "Add your address") : dirNoE ? E2("No llega a tu dirección", "Does not reach your address") : ENT.blk ? ENT.blkS : soloP ? E2("Solo para recoger", "Pickup only") : faltaFecha ? E2("Elige el día y la hora", "Pick the day and time") : hayEnc ? `${E2("Enviar encargo · ", "Send special order · ")}${money(total)}` : `${E2("Enviar pedido · ", "Place order · ")}${money(total)}`;
  const conAlergia = !!alergias?.atiende && (alergia.alergenos.length > 0 || !!alergia.nota.trim()); // C-6 · la contesta una persona: no se acepta solo
  const auto = decideAceptarSolo({ enciende: !!m.estado.auto && !conAlergia, encargo: conF, programado: cuando !== "asap", cantidades: [...(cart ?? []).reduce((a, l) => a.set(l.id, (a.get(l.id) ?? 0) + unidades(m.items[l.id], l)), new Map<string, number>()).values()], sub: calc(m, cart ?? []).sub, tope: m.estado.autoTope }).auto; // C-4a · programado o grande: lo acepta el negocio
  // Hasta cuándo contesta el negocio si se envía ahora: lo calcula la base (con el local abierto) y se vuelve a preguntar cada minuto.
  const extraMin = Math.max(0, ...(cart ?? []).map((l) => m.items[l.id]?.extra ?? 0));
  const [plazo, setPlazo] = useState<PlazoPedido | null>(null);
  useEffect(() => {
    if (conF || auto) { setPlazo(null); return; }
    let vivo = true;
    const pide = () => void plazoDelPedido(biz, cuando, dl ? "delivery" : "pickup", extraMin).then((x) => { if (vivo) setPlazo(x); }).catch(() => undefined);
    pide(); const t = setInterval(pide, 60000);
    return () => { vivo = false; clearInterval(t); };
  }, [biz, cuando, dl, extraMin, conF, auto]);
  const plazoT = plazo && !conF && !auto ? ` ${plazoPedidoFrase(plazo, m.negocio.nombre, es)}` : "";
  const hold = hayEnc ? (conTarjeta ? E2(`Retenemos ${money(total)} en tu tarjeta${dl ? ", con el envío y la propina" : ""}. Se cobra ${dl ? "todo " : ""}cuando ${m.negocio.nombre} acepta tu encargo; si no contesta ${contesta ? `antes del ${cuandoT(contesta)}` : "a tiempo"}, se libera completo.`, `We hold ${money(total)} on your card${dl ? ", delivery fee and tip included" : ""}. ${dl ? "It is all charged" : "It is charged"} when ${m.negocio.nombre} accepts your special order; if they don’t answer ${contesta ? `before ${cuandoT(contesta)}` : "in time"}, it is fully released.`)
      : E2(`Pagas ${money(total)} en efectivo al recoger. No se cobra nada en la app.`, `You pay ${money(total)} in cash at pickup. Nothing is charged in the app.`))
    : enP ? (conAlergia ? E2(`Retenemos ${money(total)} en tu tarjeta. Se cobra cuando ${m.negocio.nombre} conteste tu petición de alergia; si no contesta a tiempo, se libera completo.`, `We hold ${money(total)} on your card. It is charged when ${m.negocio.nombre} answers your allergy request; if they don’t answer in time, it is fully released.`)
      : E2(`Se cobran ${money(total)} al pagar. Si el camión no llega o cambia de lugar, te avisamos y cancelas gratis.`, `We charge ${money(total)} when you pay. If the truck doesn’t show up or moves, we’ll tell you and you can cancel for free.`))
    : paraOtro && conTarjeta ? E2(`Retenemos ${money(total)} en tu tarjeta. Se cobra cuando ${m.negocio.nombre} acepta tu pedido; si no contesta a tiempo, se libera completo.`, `We hold ${money(total)} on your card. It is charged when ${m.negocio.nombre} accepts your order; if they don’t answer in time, it is fully released.`)
    : conTarjeta ? (auto ? E2(`Se cobran ${money(total)} al enviar: ${m.negocio.nombre} acepta pedidos al instante. Si algo falla, te lo devolvemos completo.`, `We charge ${money(total)} when you place it: ${m.negocio.nombre} accepts orders instantly. If anything goes wrong, you get it all back.`)
      : E2(`Retenemos ${money(total)} en tu tarjeta. Se cobra cuando ${m.negocio.nombre} acepta el pedido.${plazoT} Si no contesta, se libera completo.`, `We hold ${money(total)} on your card. It is charged when ${m.negocio.nombre} accepts the order.${plazoT} If there is no answer, it is fully released.`))
    : dl ? E2(`Pagas ${money(total)} en efectivo al recibir. No se cobra nada en la app.${plazoT}`, `You pay ${money(total)} in cash on delivery. Nothing is charged in the app.${plazoT}`)
    : E2(`Pagas ${money(total)} en el local al recoger. No se cobra nada en la app.${plazoT}`, `You pay ${money(total)} at the store when you pick up. Nothing is charged in the app.${plazoT}`);
  const sinPedidos = hayEnc ? !est.encargos.on : !paraOtro && !enP && !est.canOrd;
  const dropL = dropE === "mano" ? E2("En la mano", "Hand it to me") : E2("Dejar en la puerta", "Leave at door");
  const atL = AT.filter((a) => at.includes(a[0])).map((a) => (es ? a[1] : a[2]));
  const dirT = dirV ? `${LB(es)[dirV.label] ?? ""} · ${dirV.street}` : "";
  const togAt = (k: string) => {
    let a = at.includes(k) ? at.filter((x) => x !== k) : [...at, k];
    if (k === "timbre" && a.includes("timbre")) a = a.filter((x) => x !== "noTimbre");
    if (k === "noTimbre" && a.includes("noTimbre")) a = a.filter((x) => x !== "timbre");
    setAt(a);
  };

  /* 21 nov · codigoEscritoManda: un cupón ESCRITO y sin «Aplicar» no se ignora callado (antes el pedido salía a precio completo sin decir nada).
     «Aplicar» y el botón de enviar pasan por aquí: el servidor dice si vale. */
  const aplicarCupon = async (desdeEnviar = false): Promise<boolean> => {
    if (!cupIn || cupBusy) return false;
    setCupBusy(true); setCupErr("");
    let bien = false;
    try { const r = await cuponPago(biz, cupIn, C.subCupon); if (r.ok) { setCup({ code: r.code, off: r.off }); setCupIn(""); bien = true; } else if (r.entrar) router.push(`/entrar?volver=${aqui}`);
      // Cuando lo revisó «Enviar pedido», se dice también la salida: sin eso la persona no sabe que borrándolo el pedido sale sin cupón.
      else setCupErr((es ? r.msg.es : r.msg.en) + (desdeEnviar ? E2(" Bórralo para enviar sin cupón.", " Clear it to send without a coupon.") : "")); }
    catch { setCupErr(E2("No se pudo revisar el cupón. Prueba de nuevo.", "Could not check the coupon. Try again.")); }
    setCupBusy(false);
    return bien;
  };
  const enviar = async () => {
    if (!lines.length || enviando || sinPedidos) return;
    // Hay un cupón escrito sin aplicar: se revisa AHORA y este toque no envía. Si vale, el total cambia a la vista y el siguiente toque envía con
    // el precio que la persona ya vio; si no vale, se dice junto al campo. Nunca se cobra un total que no estuvo en pantalla.
    if (cupIn && !cup) { await aplicarCupon(true); verCampo("[data-cupon]"); return; }
    if (hayEnc) {
      // Lo que falte de personalizar se corrige en su línea antes de enviar (el servidor lo vuelve a mirar).
      for (const [i, l] of lines.entries()) {
        const enc = m.items[l.id]?.encargo; if (!enc) continue;
        const v = leerCampos(enc.campos, l.c);
        if (!v.ok) { setArreglar({ i, campo: v.campo, msg: v.msg }); setError({ msg: es ? v.msg.es : v.msg.en, menu: false }); return; }
      }
    }
    if (conF) {
      if (faltaFecha) { setErrF(enP ? E2("Elige la hora en que recoges.", "Pick your pickup time.") : dl ? E2("Elige el día y la franja en que te lo llevan.", "Pick the day and time window for delivery.") : E2("Elige el día y la hora en que lo recoges.", "Pick the day and time you’ll pick it up.")); verCampo("[data-para-cuando]"); return; }
    }
    if (alergias?.atiende) { const v = alergiaValida(alergia); if (!v.ok) { setError({ msg: es ? v.msg.es : v.msg.en, menu: false, aqui: true }); verCampo("[data-alergia]"); return; } }
    if (sinDir) { router.push(`/cuenta/direcciones/nueva?volver=${aqui}`); return; }
    if (bloqueo) { setError({ msg: bloqueo, menu: !!ENT.blk && !ENT.blk.includes(" mi ") }); return; }
    if (malPropina) { setError({ msg: `${E2("Propina", "Tip")}: ${malPropina}`, menu: false, aqui: true }); verCampo("[data-propina-otra]"); return; }
    if (buscaDrive) return;
    // 9al-8 · Alcohol: la tarjeta y la edad primero, con su motivo a la vista (el servidor lo vuelve a decidir con la base al enviar).
    if (pagoAlc) { setAlcErr({ motivo: "pago", dato: null, msg: null, items: [] }); return; }
    if (faltaEdad) { setError(null); setErrEdad(!confirmaE && (vigenteE === true || estadoFecha(fechaN) === "ok") ? E2("Marca la casilla para confirmar tu edad.", "Check the box to confirm your age.") : E2("Escribe tu fecha de nacimiento para confirmar tu edad.", "Enter your date of birth to confirm your age.")); return; }
    if (OD && !avisosDD) { setError(null); setErrDD(true); return; }
    if (recibe && otraNo) { verCampo("[data-otra]"); return; }
    if (recibe && dl && !recibe.telefono) { setErrOtra(E2("Escribe el teléfono de quien lo recibe, para poder encontrarlo en la puerta.", "Enter the recipient's phone number, so they can be reached at the door.")); verCampo("[data-otra]"); return; }
    setErrPago(null); setErrOtra(null);
    if (cartera) {
      if (!valeCartera(cartera.k)) { setErrPago(E2(`${cartera.n} no está disponible para este pedido. Elige otra forma de pago.`, `${cartera.n} is not available for this order. Choose another way to pay.`)); verCampo("[data-pago-err]"); return; }
      if (pmC.current?.k !== cartera.k) {
        if (cartera.k !== "cashapp") { setError(null); setHojaC(true); return; }
        setEnviando(true); const pm = await import("./limpio/Cartera").then((c) => c.pmDeCashApp(pago!.modo, pago!.pk, es)).catch(() => null);
        if (!pm) { setErrPago(E2("No se pudo cargar el pago seguro. Revisa tu conexión y vuelve a intentarlo.", "Could not load secure payment. Check your connection and try again.")); setEnviando(false); verCampo("[data-pago-err]"); return; }
        pmC.current = { k: cartera.k, pm };
      }
    } else if (conTarjeta && !tarjeta) { setHoja(true); return; }
    setHoraMal(null);
    setEnviando(true); setError(null); setAlcErr(null); setErrEdad(null); setArreglar(null); setErrF(null);
    // Seguridad · S-65
    const sinLlave = await llave.lista(); if (sinLlave) { setError({ msg: llave.dice(sinLlave), menu: false }); setEnviando(false); return; }
    const contenido = lines.map((l) => [l.id, l.ch, l.k, l.q, l.nt, l.c ?? null, ...(l.lb ? [l.lb] : [])]), previo = intento.current.total === null ? leerIntento("comida", biz, contenido) : null;
    if (previo) { intento.current = { clave: previo.clave, total: previo.total }; sinRespuesta.current = previo.sin; }
    let anterior: string | undefined;
    if (contestado.current && !previo && intento.current.clave !== llave.clave.current) { anterior = intento.current.clave; intento.current.clave = llave.clave.current; }
    contestado.current = false;
    if (!intento.current.clave) intento.current.clave = llave.clave.current;
    if (intento.current.total !== null && intento.current.total !== total) { anterior = intento.current.clave; const sinOtra = await llave.otra(); if (sinOtra) { setError({ msg: llave.dice(sinOtra), menu: false }); setEnviando(false); return; } intento.current = { clave: llave.clave.current, total }; }
    else intento.current.total = total;
    const clave = intento.current.clave;
    // C-4b · La cocina llena: se manda la hora que la persona tiene delante (la que ya trae la demora, o la que el servidor acaba de decir).
    const listo0 = Math.max(listoVisto.current.k === kCarro + modo ? listoVisto.current.m : 0, est.demora ? est.now + est.readyMin + C.extra : 0);
    const anteriores = sinRespuesta.current.filter((x) => x !== clave).slice(-5);
    sinRespuesta.current = [...anteriores, clave];
    guardarIntento("comida", biz, contenido, { clave, total, sin: sinRespuesta.current });
    try {
      const envio: PedidoIn = {
        negocio: biz, cuando: conF ? "asap" : cuando, ...(hayEnc && diaOk && horaOk ? { encargo: { fecha: diaOk.fecha, hora: horaOk } } : {}), ...(paraOtro && diaOk && horaOk ? { apertura: { fecha: diaOk.fecha, hora: horaOk } } : {}), ...(par && horaOk ? { parada: { id: par.id, hora: horaOk, lugar: par.lugar } } : {}), clave, modo, ...(anterior ? { anterior } : {}), ...(anteriores.length ? { anteriores } : {}), visto: { envio: dl ? envioC : 0, propina: tipC, total }, lineas: lines.map((l) => ({ item: l.id, ch: l.ch, k: l.k, q: l.q, ...(l.lb ? { lb: l.lb } : {}), nota: l.nt, ...(l.c ? { campos: l.c } : {}) })),
        pago: cartera && pmC.current ? { tipo: "tarjeta", pm: pmC.current.pm, cartera: cartera.k } : conTarjeta && tarjeta ? { tipo: "tarjeta", pm: tarjeta.pm } : { tipo: "efectivo" }, ...(cup ? { cupon: cup.code } : {}), regla: m.cargos.regla,
        ...(cuando === "asap" && !conF && listo0 ? { listo: listo0 } : {}),
        ...(dl ? { reglaEntrega: OD?.clave ?? null, ...(OD ? { avisosDrive: avisosDD } : {}) } : {}),
        ...(dl ? { direccion: dirV?.id, propina: tipOn ? { k: tip, ...(tip === "otro" ? { texto: tipAmt } : {}) } : undefined, entrega: { drop: dropE, at, note: nota.trim(), guardar } } : {}),
        ...(!dl && tipOn && tip ? { propina: { k: tip, ...(tip === "otro" ? { texto: tipAmt } : {}) } } : {}),
        ...(recibe ? { recibe: { nombre: recibe.nombre, telefono: recibe.telefono, nota: recibe.nota } } : {}),
        ...(conAlergia ? { alergia } : {}),
        ...(conAlcohol && vigenteE !== true && fechaParaEnviar(fechaN) ? { edad: fechaParaEnviar(fechaN)! } : {}),
      };
      const lleva = huellaEnvio(envio, dl && dirV ? [dirV.street, dirV.apt, dirV.zip] : null), antes = enviados.current;
      enviados.current = [...antes, lleva];
      const r = await enviarPedido(envio);
      enviados.current = [];
      if (r.ok || !r.verificar) pmC.current = null;
      sinRespuesta.current = []; if (r.ok || !r.verificar) olvidarIntento("comida", biz);
      // El pedido ya existía y no lleva lo que se ve ahora (o lo mandó otra pantalla): se enseña «Ya lo pediste», con el carrito como está. El mismo envío otra vez sigue a su pedido.
      if (r.ok && r.ya && !(antes.length && antes.every((x) => x === lleva))) { llave.yaEstaba({ numero: r.numero, cuando: r.ya, ver: `/pedido/${r.numero}${r.sinAlergia ? "?alergia=no" : ""}` }); setEnviando(false); return; }
      if (!(await llave.contesto(r, r.ok ? `/pedido/${r.numero}` : null))) { setEnviando(false); return; }
      contestado.current = !r.ok && !r.verificar;
      if (r.ok) { vibrar("hecho"); guardarCarrito(biz, []); guardarParadaElegida(biz, null); router.replace(`/pedido/${r.numero}${r.sinAlergia ? "?alergia=no" : ""}`); return; }
      if (r.entrar || r.perfil) { router.push(`/entrar?volver=${aqui}`); return; }
      if (cartera?.k === "cashapp" && r.verificar) { setVerC(r.verificar); setEnviando(false); return; }
      if (V.pide(r, () => { void enviar(); })) { setEnviando(false); return; }
      if (r.tarjeta && cartera) { setErrPago(es ? r.msg.es : r.msg.en); setEnviando(false); verCampo("[data-pago-err]"); return; }
      if (r.recibe) { setErrOtra(es ? r.msg.es : r.msg.en); setEnviando(false); verCampo("[data-otra]"); return; }
      if (r.tarjeta && tarjeta) setDeclinada(tarjeta.pm);
      if (r.cupon) { setCup(null); setCupErr(es ? r.msg.es : r.msg.en); }
      if (r.cargos) { refrescar(router); setVueltaDD((x) => x + 1); } // la regla de cargos cambió: la pantalla trae la nueva y la persona ve el total antes de enviar otra vez
      if (r.listo != null) listoVisto.current = { k: kCarro + modo, m: r.listo };
      // C-4b · En la vista nueva, lo de la hora se dice junto a la hora y se trae cómo está la cocina ahora.
      if (limpio && !conF && (r.hora || r.listo != null)) { refrescar(router); setHoraMal(es ? r.msg.es : r.msg.en); setEnviando(false); return; }
      if (conTramos && r.precio) { setError({ msg: es ? r.msg.es : r.msg.en, menu: false, aqui: true, precio: true }); setEnviando(false); return; }
      // 9al-8 · Alcohol: «menor» saca el alcohol del carrito y deja pedir lo demás; la fecha que no se pudo leer o la espera se dicen junto a la edad; el resto de los
      // motivos de la base, con su texto y lo que se puede hacer. La fecha se olvida: nunca vuelve a la pantalla.
      if (r.alcohol) {
        const a = r.alcohol as { motivo: string; items: string[]; dato?: unknown };
        setFechaN("");
        if (a.motivo === "edad" && !r.edad) { quitarAlcohol(a.items); setError({ msg: es ? TEXTO_MENOR.es : TEXTO_MENOR.en, menu: false }); setEnviando(false); return; }
        // Con pausa, el motivo va arriba con lo que se puede hacer; si no, junto a la edad, que se trae a la vista sola (EdadAlcohol).
        if (a.motivo === "edad" && a.dato && typeof a.dato === "object" && (a.dato as { pausa?: string }).pausa) { setAlcErr({ motivo: "edad", dato: a.dato, msg: r.msg, items: a.items }); setEnviando(false); return; }
        if (a.motivo === "edad") { const t = textoAlcohol("edad", a.dato, r.msg); setErrEdad(es ? t.es : t.en); setAlcErr(null); setEnviando(false); return; }
        setAlcErr({ motivo: a.motivo, dato: a.dato ?? null, msg: r.msg, items: a.items }); setError(null); setEnviando(false); return;
      }
      if (r.encargo) {
        const x = r.encargo;
        if (x.fecha) { setHoraE(null); setVueltaF((v) => v + 1); setErrF(es ? r.msg.es : r.msg.en); setEnviando(false); verCampo("[data-para-cuando]"); return; }
        const i = x.item ? lines.findIndex((l) => l.id === x.item) : -1;
        if (i >= 0) setArreglar({ i, ...(x.campo ? { campo: x.campo } : {}), msg: r.msg });
      }
      if (r.apertura?.fecha) { setHoraE(null); setVueltaF((v) => v + 1); setErrF(es ? r.msg.es : r.msg.en); setEnviando(false); verCampo("[data-para-cuando]"); return; }
      // C-9 · La hora se llenó, la parada cerró o cambió de lugar: se trae lo de ahora y se elige otra vez.
      if (r.parada) { setHoraE(null); refrescar(router); setVueltaF((v) => v + 1); setErrF(es ? r.msg.es : r.msg.en); setEnviando(false); verCampo("[data-para-cuando]"); return; }
      if (r.edad) { setFechaN(""); setErrEdad(es ? r.msg.es : r.msg.en); setEnviando(false); return; }
      setError({ msg: es ? r.msg.es : r.msg.en, menu: !!r.menu });
    } catch {
      setError({ msg: E2("No se pudo enviar. Revisa tu conexión y prueba de nuevo.", "Could not send. Check your connection and try again."), menu: false });
    }
    setEnviando(false);
  };
  const cambiaModo = (k: Modo) => { setModoG(k); guardarModo(biz, k); setError(null); setHoraMal(null); setErrPago(null); setErrOtra(null); };

  /* P-2 · El día y la hora: solo los que el servidor da. Un día sin cupo sale apagado y dicho. */
  const DOW = es ? ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"] : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const llenasO = paraOtro && fo?.ok ? fo.dias.find((d) => d.fecha === diaE)?.horas ?? [] : [];
  const dias = fe?.ok ? fe.dias : [], llenos = dias.filter((d) => d.lleno);
  const franjaE = (h: string) => (dl ? franjaTexto(h).replace(/ (AM|PM)–(.*) \1$/, "–$2 $1") : horaPared(h)); // «2:00–3:00 PM»: cabe en una línea
  const paraCuando = (
    <div data-para-cuando className={`${caja} ${errF ? "!border-danger" : ""}`}>
      <div className={K}>{E2("¿PARA CUÁNDO?", "FOR WHEN?")}</div>
      {mezcla && <div data-mezcla className="mt-2.5 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{E2("Todo tu pedido sale completo para el día que elijas, también lo que no es por encargo.", "Your whole order comes together on the day you pick, including what isn’t made to order.")}</div>}
      {!fe && <div className="mt-2.5 text-[12.5px] font-medium text-ink/60">{E2("Buscando los días…", "Loading days…")}</div>}
      {fe && !fe.ok && <div role="alert" className="mt-2.5 text-[12.5px] font-semibold leading-[1.5] text-danger">{es ? fe.msg.es : fe.msg.en}</div>}
      {fe?.ok && !dias.length && <div role="alert" className="mt-2.5 text-[12.5px] font-semibold text-danger">{hayEnc ? E2("No quedan días disponibles para este encargo.", "There are no days left for this special order.") : E2("No quedan días disponibles para este pedido.", "There are no days left for this order.")}</div>}
      {dias.length > 0 && (
        <>
          <div className="mt-[11px] grid min-w-0"><DateStrip days={dias.map((d) => ({ id: d.fecha, dow: d.lleno ? E2("LLENO", "FULL") : DOW[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()], num: String(new Date(`${d.fecha}T12:00:00Z`).getUTCDate()), off: d.lleno }))}
            selected={diaE ?? ""} onSelect={(x: string) => { setDiaE(x); setHoraE(null); setErrF(null); setError(null); }} /></div>
          {llenos.length > 0 && <div data-llenos className="mt-2 text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("Sin cupo: ", "Fully booked: ")}{llenos.map((d) => (es ? d.dia.es : d.dia.en)).join(" · ")}</div>}
          {diaOk ? (
            <>
              <div data-dia-elegido className="mt-3 text-[13.5px] font-bold">{es ? diaOk.dia.es : diaOk.dia.en}{diaOk.quedan != null && diaOk.quedan <= 3 ? E2(` · ${diaOk.quedan === 1 ? "queda 1 lugar" : `quedan ${diaOk.quedan} lugares`}`, ` · ${diaOk.quedan} ${diaOk.quedan === 1 ? "spot" : "spots"} left`) : ""}</div>
              {dl && <div className="mt-1 text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Elige la franja de una hora en que llega.", "Pick the one-hour window it arrives in.")}</div>}
              <div className="mt-2 grid"><TimeSlots slots={paraOtro ? llenasO.map((h) => (h.llena ? { t: `${franjaE(h.h).replace(/ (AM|PM)$/, "")} · ${E2("Lleno", "Full")}`, taken: true } : { t: franjaE(h.h), taken: false })) : diaOk.horas.map((h) => ({ t: franjaE(h), taken: false }))} selected={horaOk ? franjaE(horaOk) : ""} onSelect={(t: string) => { const h = diaOk.horas.find((x) => franjaE(x) === t); if (h) { setHoraE(h); setErrF(null); setError(null); } }} /></div>
            </>
          ) : <div className="mt-2.5 text-[12px] font-medium text-ink/60">{E2("Elige un día para ver las horas.", "Pick a day to see the times.")}</div>}
        </>
      )}
      {paraOtro && cancela && <div data-cancela-hasta className="mt-3 border-t border-ink/[.07] pt-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">{E2(`Cancelas gratis hasta el ${cuandoT(cancela)}.`, `Free cancellation until ${cuandoT(cancela)}.`)}</div>}
      {paraOtro && est.canOrd && <button type="button" onClick={() => { setOtroP(false); setHoraE(null); setErrF(null); setError(null); }} className="mt-2 inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Pedir para hoy", "Order for today")}</button>}
      {errF && <div role="alert" className="mt-2.5 text-[12.5px] font-semibold leading-[1.45] text-danger">{errF}</div>}
    </div>
  );
  /* P-2 · Antes de pagar: cuánto, cuándo se cobra, hasta cuándo contestan y hasta cuándo se cancela gratis. */
  const condiciones = (
    <div data-encargo-condiciones className={caja}>
      <div className={K}>{E2("ANTES DE ENVIAR", "BEFORE YOU SEND")}</div>
      <div className="mt-1.5 flex flex-col">
        {([[dl ? E2("Te lo entregan", "Delivered") : E2("Lo recoges", "Pickup"), paraE ?? E2("Elige el día y la hora", "Pick the day and time")],
          [E2("Total", "Total"), money(total)],
          [E2("Se cobra", "You’re charged"), conTarjeta ? (dl ? E2("Todo, cuando el negocio acepta", "All of it, when the business accepts") : E2("Cuando el negocio acepta", "When the business accepts")) : E2("En efectivo, al recoger", "In cash, at pickup")],
          [E2("El negocio contesta antes del", "The business answers before"), contesta ? cuandoT(contesta) : "—"],
          [E2("Cancelas gratis hasta el", "Free cancellation until"), cancela ? cuandoT(cancela) : "—"]] as const).map(([k, v], i) => (
          <div key={k} className={`flex items-baseline justify-between gap-3.5 py-2.5 ${i ? "border-t border-ink/[.07]" : ""}`}><span className="min-w-0 text-[12.5px] font-medium text-ink/60">{k}</span><span className="max-w-[58%] text-right text-[12.5px] font-bold leading-[1.4]">{v}</span></div>
        ))}
      </div>
      <div className="mt-1 text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("Después de esa hora solo lo puede cancelar el negocio, y te devuelve lo cobrado.", "After that only the business can cancel it, and you get back what was charged.")}</div>
      {dl && <div data-nadie-abre className="mt-2 text-pretty text-[12px] font-bold leading-[1.5]">{E2("Se entrega en la mano. Si nadie abre, el envío y la propina no se devuelven.", "It is handed to you. If nobody answers the door, the delivery fee and tip are not refunded.")}</div>}
    </div>
  );
  const resumenDe = (l: Linea) => { const it = m.items[l.id]!; return [nombreUnidad(E2, m.mas?.[l.id]?.u), it.grp.flatMap((gk) => (l.ch[gk] || []).map((x) => m.grps[gk]?.o[x]?.l ?? "")).join(" · "), it.encargo && it.encargo.pack > 1 ? `${l.q} ${unidad(E2, it.encargo.pack, l.q)}` : "", it.encargo ? resumenCampos(es, it.encargo.campos, l.c) : "", l.nt ? `“${l.nt}”` : ""].filter(Boolean).join(" · "); };
  const explicaCargos = E2(`El cargo de servicio es de To’Latino (no del negocio): paga el cobro seguro con tarjeta, la app y la ayuda. Es ${m.cargos.bp / 100} % del pedido, entre ${money(m.cargos.min)} y ${money(m.cargos.max)}, y solo se cobra con tarjeta.${KC.pequeno ? ` Los pedidos de menos de ${money(m.cargos.bajo)} llevan ${money(m.cargos.pequeno)} de pedido pequeño.` : ""} Si te devolvemos todo el pedido, también se devuelve.`,
            `The service fee is To’Latino’s (not the business’s): it pays for secure card payments, the app and support. It is ${m.cargos.bp / 100}% of the order, between ${money(m.cargos.min)} and ${money(m.cargos.max)}, and is only charged when you pay by card.${KC.pequeno ? ` Orders under ${money(m.cargos.bajo)} carry a ${money(m.cargos.pequeno)} small order fee.` : ""} If we refund the whole order, it is refunded too.`);
  const noRecogido = `${hayEnc ? E2("Se te guarda hasta el cierre del día siguiente.", "It is held until closing time the next day.") : enP ? E2("Te espera al menos 30 minutos desde tu hora, y hasta que el camión se va.", "It waits at least 30 minutes from your time, and until the truck leaves.") : E2("Se te guarda hasta que cierre el local.", "It is held until the business closes.")} ${E2("Si nadie lo recoge, no se devuelve, porque ya se preparó", "If nobody picks it up, it is not refunded, because it was already prepared")}${conAlcohol ? E2("; solo vuelve lo del alcohol.", "; only the alcohol is refunded.") : "."}`;
  const corregir = () => { if (!arreglar) return; pedirAbrir({ negocio: biz, id: lines[arreglar.i]!.id, i: arreglar.i, ...(arreglar.campo ? { campo: arreglar.campo } : {}), msg: arreglar.msg }); volver(); };
  const escribeCupon = (t: string) => { setCupIn(t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12)); setCupErr(""); };
  const usarTarjeta = (t: Tarjeta, nueva?: Tarjeta) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); if (t.pm !== tarjeta?.pm) setError(null); };
  const resumen = (
    <>
      <div className={K}>{E2("RESUMEN", "SUMMARY")}</div>
      <div className="mt-1.5">
        {lines.map((l, i) => {
          const it = m.items[l.id]!;
          const sum = resumenDe(l);
          return (
            <div key={i} className={`flex gap-2.5 py-2.5 ${i ? "border-t border-ink/[.07]" : ""}`}>
              <span className="min-w-5 flex-none font-display text-[12px] font-extrabold leading-[1.4]">{lbDe(it, l) ? enLibras(E2, lbDe(it, l)!) : `${l.q}×`}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold leading-[1.35]">{it.name}</div>
                {sum && <div className="mt-0.5 text-[11.5px] font-medium leading-[1.4] text-ink/60">{sum}</div>}
              </div>
              <span className="flex-none font-mono text-[12.5px] font-bold">{money(precioLinea(m, l))}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex flex-col gap-[9px] border-t border-line pt-3 text-[12.5px] font-medium text-ink/60">
        <div className="flex justify-between"><span>Subtotal</span><span className="font-mono text-ink">{money(C.sub)}</span></div>
        {dl && <div className="flex justify-between" data-envio-linea><span>{E2("Envío", "Delivery")}</span><span className="font-mono text-ink">{envioC ? money(envioC) : E2("Gratis", "Free")}</span></div>}
        {tipOn && <div className="flex justify-between"><span>{E2("Propina", "Tip")}</span><span className="font-mono text-ink">{money(tipC)}</span></div>}
        {cup && <div className="flex justify-between" data-cupon-linea><span>{E2(`Cupón ${cup.code}`, `Coupon ${cup.code}`)}</span><span className="font-mono text-open-text">−{money(cupOff)}</span></div>}
        <div className="flex justify-between"><span>{taxL}</span><span className="font-mono text-ink">{money(taxCup)}</span></div>
        {KC.servicio > 0 && <div className="flex justify-between" data-cargo-servicio><button type="button" onClick={() => setVerCargos((x) => !x)} aria-expanded={verCargos} className="flex items-center gap-1.5 text-left">
          <span>{E2("Cargo de servicio", "Service fee")}</span><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></button><span className="font-mono text-ink">{money(KC.servicio)}</span></div>}
        {KC.pequeno > 0 && <div className="flex justify-between" data-pedido-pequeno><button type="button" onClick={() => setVerCargos((x) => !x)} aria-expanded={verCargos} className="flex items-center gap-1.5 text-left">
          <span>{E2("Pedido pequeño", "Small order fee")}</span><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></button><span className="font-mono text-ink">{money(KC.pequeno)}</span></div>}
        {verCargos && (KC.servicio > 0 || KC.pequeno > 0) && <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60" data-cargos-info>
          {explicaCargos}
        </div>}
        <div className="h-px bg-line" />
        <div className="flex items-baseline justify-between"><span className="text-[13.5px] font-bold text-ink">Total</span><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em] text-ink">{money(total)}</span></div>
      </div>
    </>
  );
  const notaPago = (
    <div className="flex items-start gap-2.5 rounded-2xl bg-pro/[.12] px-3.5 py-[13px]">
      <span className="grid flex-none pt-px"><Icon name="lock" size={16} color="var(--tl-pro-ink)" /></span>
      <span className="text-pretty text-[12.5px] font-medium leading-[1.55] text-pro-ink">{hold}{!dl && conTarjeta && <span data-no-recogido className="mt-1 block">{noRecogido}</span>}</span>
    </div>
  );
  // 9e · El primer pedido (o el primero después de una versión nueva): «Al enviar aceptas…»; queda anotado en legal_acceptances al enviar.
  const aceptaLinea = acepta ? (
    <p data-acepta-pedido className="m-0 px-1 text-[12px] font-medium leading-normal text-ink/60">
      {E2("Al enviar el pedido aceptas los ", "By placing the order you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener" className="font-bold text-action">{E2("Términos", "Terms")}</a>
      {E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener" className="font-bold text-action">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino.", ".")}
    </p>) : null;
  const boton = <Button variant="action" block disabled={enviando || sinPedidos || buscaDrive} onClick={enviar}>{enviando ? E2("Enviando…", "Sending…") : cta}</Button>;

  if (limpio) {
    const hayTarjeta = conPm, hayEfectivo = conEf && !(pago && conAlcohol), min = (a: number, b: number) => (a === b ? `${a} min` : E2(`${a} a ${b} min`, `${a} to ${b} min`)), ya = !conF && !est.later;
    // La cantidad se cambia aquí con el mismo tope y el mismo mínimo del menú. Después de un intento de envío, solo desde el menú: la llave del envío va con lo que se mandó.
    const cantidad = (i: number, d: 1 | -1): string | null => {
      const l = lines[i]!, it = m.items[l.id]!, otras = lines.filter((x, j) => x.id === l.id && j !== i).reduce((a, x) => a + unidades(it, x), 0), q = otras + unidades(it, l), nueva = masMenos(it, l, d), cap = Math.min(it.left ?? 99, it.maxQ || 99);
      if (d > 0 && (nueva === l || otras + unidades(it, nueva) > cap)) return cap >= 99 ? E2("Hasta 99 por pedido.", "Up to 99 per order.") : it.maxQ && it.maxQ <= (it.left ?? 99) ? E2(`Máximo ${cap} por pedido.`, `Up to ${cap} per order.`) : E2(`Solo quedan ${cap}.`, `Only ${cap} left.`);
      const fuera = d < 0 && !!it.encargo && q <= it.encargo.min && lines.filter((x) => x.id === l.id).length === 1;
      const n = lines.map((x, j) => (j === i ? (fuera ? { ...x, q: 0 } : nueva) : x)).filter((x) => x.q > 0);
      setCart(n); guardarCarrito(biz, n); setError(null); setArreglar(null);
      if (cup) { const code = cup.code; setCup(null); setCupErr(""); if (n.length) { setCupBusy(true); void cuponPago(biz, code, calc(m, n).subCupon).then((r) => { if (r.ok) setCup({ code: r.code, off: r.off }); else setCupErr(es ? r.msg.es : r.msg.en); }).catch(() => setCupErr(E2("No se pudo revisar el cupón. Ponlo otra vez.", "Could not check the coupon. Add it again."))).finally(() => setCupBusy(false)); } }
      return n.some((x) => x.id === l.id) ? null : E2(`Quitaste ${it.name}`, `Removed ${it.name}`);
    };
    const rz = alcErr ? { t: textoAlcohol(alcErr.motivo, alcErr.dato, alcErr.msg), s: salidaDeMotivo(alcErr.motivo, alcErr.dato), ids: alcErr.items.length ? alcErr.items : alcIds } : null, conPick = est.modes.includes("pickup");
    // Lo que el dibujo nuevo dice con sus palabras (la vista de siempre sigue con «hold» y «cta»): los montos, los plazos y cuándo se cobra son los mismos.
    const quien = m.negocio.nombre, apartado = cartera ? E2(`${money(total)} quedan apartados en ${cartera.n}`, `${money(total)} is held on ${cartera.n}`) : E2(`${money(total)} quedan apartados en tu tarjeta`, `${money(total)} is held on your card`), sueltan = E2("se sueltan solos", "it is released on its own");
    const antesDel = hayEnc ? (contesta ? E2(` antes del ${cuandoT(contesta)}`, ` before ${cuandoT(contesta)}`) : E2(" a tiempo", " in time")) : plazo && !conF ? ` ${antesDe(plazo.abre && plazo.abre.ymd === plazo.hasta.ymd ? { ...plazo.hasta, dias: plazo.abre.dias } : plazo.hasta, es)}` : E2(" a tiempo", " in time");
    const cobraL = conAlergia ? E2("Se cobra cuando el negocio diga que sí.", "You are charged when the business says yes.") : E2("Se cobra cuando el negocio acepte.", "You are charged when the business accepts.");
    const holdL = !conTarjeta ? (dl ? E2(`Pagas ${money(total)} en efectivo.`, `You pay ${money(total)} in cash.`) : E2(`Pagas ${money(total)} en el local.`, `You pay ${money(total)} at the store.`)) : (enP && !conAlergia) || (auto && !conF) ? hold
      : `${apartado}${hayEnc && dl ? E2(", con el envío y la propina", ", delivery fee and tip included") : ""}. ${cobraL} ${E2(`Si no ${enP || hayEnc || conAlergia ? "contesta" : "acepta"}${antesDel}, ${sueltan}.`, `If they don’t ${enP || hayEnc || conAlergia ? "answer" : "accept"}${antesDel}, ${sueltan}.`)}`;
    const falta = conTramos && !lejos && ENT.blk.startsWith(E2("Delivery desde ", "Delivery from ")) ? D!.min - C.sub : 0; // lo único que impide enviar es el mínimo de esa distancia
    const ctaL = lejos ? E2("No llegan a esa dirección", "They don't deliver there") : falta ? E2(`Te faltan ${conCentavos(money(falta))}`, `Add ${conCentavos(money(falta))} more`) : conAlergia || conF && !paraOtro ? cta : cartera ? cta.replace(/^Enviar pedido/, `Pagar con ${cartera.n}`).replace(/^Place order/, `Pay with ${cartera.n}`) : cta.replace(/^Enviar pedido/, "Hacer pedido");
    const D2: DatosPagar = {
      es, m, vacio: !!cart && !lines.length, lines, volver, aqui, cantidad: intento.current.total === null && !enviando ? cantidad : null, precioDe: (l) => precioLinea(m, l), lbDe: (l) => lbDe(m.items[l.id], l), resumenDe,
      dl, modo, hayEnc, paraOtro, enP, conF, conAlcohol, canOrd: est.canOrd,
      modos: hayEnc ? (encDlv && encPick && !sinRecoger && (!fe?.ok || fe.entrega?.ofrece !== false) ? ["delivery", "pickup"] : []) : paraOtro ? modosO : est.modes, elegirModo: (k) => { cambiaModo(k); if (conF) { setHoraE(null); setErrF(null); } },
      minutos: { delivery: ya && D ? min(D.d1 + C.extra, D.d2 + C.extra) : null, pickup: ya ? min(est.readyMin + C.extra, est.readyMin + C.extra) : null },
      soloEntrega: hayEnc && dl && !(encPick && !sinRecoger && (!fe?.ok || fe.entrega?.ofrece !== false)), soloRecoger: hayEnc && !dl && !encDlv, sinEntrega: hayEnc && !dl && !encDlv && est.encargos.entrega && fe?.ok && fe.entrega?.porque ? (es ? fe.entrega.porque.es : fe.entrega.porque.en) : null,
      dir: dirV ? { id: dirV.id, label: dirV.label, street: dirV.street, apt: dirV.apt ?? null } : null, dirs: limpio.dirs, irDirecciones: (nueva) => router.push(nueva ? `/cuenta/direcciones/nueva?volver=${aqui}` : `/cuenta/direcciones?volver=${aqui}`), editarDir: (id) => router.push(`/cuenta/direcciones/${id}?volver=${aqui}`),
      elegirDir: async (id) => { const r = await dirPredeterminada(id).catch(() => null); if (!r?.ok) return false; refrescar(router); return true; },
      local: { t: alConf && paraOtro && zona ? E2(`Zona de ${zona}`, `${zona} area`) : alConf ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : m.negocio.direccion ?? m.negocio.nombre,
        d: alConf && paraOtro ? E2("La dirección se ve cuando el negocio acepte.", "The address shows once the business accepts.") : m.negocio.pickupNote || E2("Di tu número de pedido.", "Give your order number."),
        mapa: !alConf && m.negocio.lat != null && m.negocio.lng != null ? { lat: m.negocio.lat, lng: m.negocio.lng } : null, llegar: !alConf && m.negocio.lat != null && m.negocio.lng != null ? () => abrirComoLlegar({ lat: m.negocio.lat, lng: m.negocio.lng }) : null },
      cuando, whenL: cuando === "asap" ? E2("Lo antes posible", "As soon as possible") : `${E2("Hoy, ", "Today, ")}${hora(hm2m(cuando))}${dl ? ` ${E2("a", "to")} ${hora(hm2m(cuando) + 10)}` : ""}`,
      whenSub: est.later ? whenSub : cuando === "asap" ? `${dl ? E2("Llega entre ", "Arrives ") : E2("Listo a las ", "Ready at ")}${dl ? E2(`${hora(llega[0]!)} y ${hora(llega[1]!)}`, `between ${hora(llega[0]!)} and ${hora(llega[1]!)}`) : hora(listo)}` : recibe ? (dl ? E2("Llega a esa hora", "It arrives at that time") : E2("Se recoge a esa hora", "Pickup is at that time")) : dl ? E2("Te llega a esa hora", "It arrives at that time") : E2("Lo recoges a esa hora", "You pick it up at that time"),
      chips, llenas: ((dl ? est.llenas?.dlv : est.llenas?.pick) ?? []).filter((s) => hm2m(s.v) <= hasta - 30).map((s) => ({ l: s.l, v: s.v })), cocina: conF || !est.canOrd ? null : est.demora === null ? "nada" : est.demora ? "corre" : null, horaMal, elegirCuando: (v) => { setCuando(v); setHoraMal(null); }, hastaL: hasta < 99999 ? E2(`Tu pedido tiene platos que se sirven hasta las ${hora(hasta)}: puedes programar hasta las ${hora(hasta - 30)}.`, `Your order has dishes served until ${hora(hasta)}: you can schedule up to ${hora(hasta - 30)}.`) : null, otroDia: !!est.otroDia,
      elegirOtro: (on) => { setHoraMal(null); if (on === otroP) return; if (on && fo?.ok && fo.modo !== modo) setModoG(fo.modo); setOtroP(on); setHoraE(null); setErrF(null); setError(null); },
      hoyF: new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date()), mirarDias: setMiraDias, soloAntes: !est.canOrd, millas: dir?.mi ?? null,
      fechas: { cargando: conF ? !fe : miraDias && !!est.otroDia && !feO, error: (() => { const f = conF ? fe : feO; return f && !f.ok ? (es ? f.msg.es : f.msg.en) : null; })(), dias: conF ? dias : feO?.ok ? feO.dias : [], diaE, diaOk, horaOk, horas: diaOk ? (paraOtro ? llenasO.map((h) => ({ h: h.h, t: franjaE(h.h), llena: h.llena })) : diaOk.horas.map((h) => ({ h, t: franjaE(h), llena: false }))) : [],
        elegirDia: (x) => { setDiaE(x); setHoraE(null); setErrF(null); setError(null); }, elegirHora: (h) => { setHoraE(h); setErrF(null); setError(null); }, paraE, cancela: cancela ? cuandoT(cancela) : null, contesta: contesta ? cuandoT(contesta) : null, err: errF, mezcla },
      parada: par ? { par, paradas, hp, local: est.canOrd || !!est.otroDia, elegir: (id) => { setParG(id); guardarParadaElegida(biz, id); setHp(null); setHoraE(null); setErrF(null); setError(null); } } : null,
      tramos: conTramos ? { mi: dirV!.mi!, hasta: D!.zone, fee: envioC, min: D!.min, gratis: D!.free, falta, fuera: lejos, lista: D!.tramos! } : null,
      fuera: hayEnc && dirNoE && !lejos ? dirNoE : null, bloqueo, aviso: lejos || falta ? null : bloqueo && !soloP ? bloqueo : ENT.hasFree && dl && !OD && !soloP ? ENT.freeNote : null, pct: ENT.hasFree && !lejos && !falta ? ENT.freePct : null,
      drop: dropE, setDrop, at, togAt, AT: AT.map(([k, a, b]) => ({ k, l: es ? a : b })), nota, setNota, guardar, setGuardar,
      propina: tipOn ? { ops: ["0", "15", "18", "20"].map((x) => ({ k: `p${x}`, l: x === "0" ? E2("Nada", "None") : `${x}%`, c: Math.round((C.sub * Number(x)) / 100) })), k: tip, c: tipC, elegir: setTip, otra: tipAmt, ponerOtra: (t) => { setTipAmt(t); setTip("otro"); }, mal: (t) => malEscrito(E2, t, leePropina) ?? null, dd: !!OD } : null,
      otra: otraOn ? { v: otra, poner: (v) => { setOtra(v); setErrOtra(null); setError(null); }, no: otraNo, err: errOtra, borra: limpio.borraRecibe } : null,
      cartera, carteras: ofrece.filter((x) => mias.includes(x.k) && valeCartera(x.k)), elegirCartera: (k) => { setPayK("card"); setCarE(k); pmC.current = null; setErrPago(null); setError(null); }, errPago,
      drive: OD ? { acepta: avisosDD, cambia: () => { setAvisosDD(!avisosDD); setErrDD(false); setError(null); }, err: errDD } : null,
      alergias, alergia, setAlergia: (v) => { setAlergia(v); setError(null); },
      edad: conAlcohol ? { vigente: vigenteE, fecha: fechaN, setFecha: (v) => { setFechaN(v); setErrEdad(null); }, confirma: confirmaE, setConfirma: (v) => { setConfirmaE(v); setError(null); setErrEdad(null); }, err: errEdad, pagoAlc, quitar: () => quitarAlcohol([]) } : null,
      rechazo: rz && alcErr ? { t: es ? rz.t.es : rz.t.en, nombres: rz.ids.map((id) => m.items[id]?.name ?? "").filter(Boolean), recoger: rz.s === "pickup" && dl && conPick ? () => { cambiaModo("pickup"); setAlcErr(null); } : null, tarjeta: rz.s === "tarjeta" && pago ? () => { setPayK("card"); setAlcErr(null); } : null,
        quitar: (rz.s === "quitar" || rz.s === "pickup" || (rz.s === "tarjeta" && !pago)) && rz.ids.length ? () => quitarAlcohol(alcErr.items) : null } : null,
      error, sinPedidos, cerrado: { t: est.closedT || E2("Este negocio no toma más pedidos en línea este mes.", "This business takes no more online orders this month."), s: est.closedS || null }, corregir: error && arreglar ? corregir : null, soloP, aRecoger: conPick ? () => cambiaModo("pickup") : null,
      pago: pago ? { modo: pago.modo, pk: pago.pk } : null, conTarjeta, hayTarjeta, hayEfectivo, elegirPago: (k) => { setPayK(k); setCarE(null); setErrPago(null); setError(null); }, tarjetas, tarjeta, declinada, hoja, setHoja,
      usar: (t, nueva) => { setPayK("card"); setCarE(null); setErrPago(null); usarTarjeta(t, nueva); }, notaTarjeta: auto || (enP && !conAlergia) ? E2("Se cobra al enviar", "Charged when you order") : E2("Se cobra cuando el negocio acepta", "Charged when the business accepts"),
      cupon: { puesto: cup ? { code: cup.code, off: cupOff } : null, en: cupIn, escribe: escribeCupon, err: cupErr, busca: cupBusy, aplicar: () => aplicarCupon(), quitar: () => { setCup(null); setCupErr(""); } },
      k: { sub: C.sub, envio: envioC, propina: tipOn ? tipC : null, imp: taxCup, servicio: KC.servicio, pequeno: KC.pequeno, total, explica: explicaCargos },
      hold: holdL, sinRecogerNadie: !dl && conTarjeta ? noRecogido : null, cta: ctaL, enviando, quieto: enviando || sinPedidos || buscaDrive || cupBusy || lejos || falta > 0, enviar: () => void enviar(), acepta, hojas: <>{V.hoja}{llave.hoja}{cartera && pago && (hojaC || verC) ? <CarteraHoja es={es} k={cartera.k} n={cartera.n} monto={verC?.monto ?? total} modo={pago.modo} pk={pago.pk} verificar={verC}
        conPm={async (pm) => { pmC.current = { k: cartera.k, pm }; await enviar(); setHojaC(false); }} aprobado={async () => { const v = verC; await enviar(); setVerC((x) => (x === v ? null : x)); }}
        no={(msg) => { pmC.current = null; setHojaC(false); setVerC(null); setErrPago(msg); verCampo("[data-pago-err]"); }} /> : null}</>,
    };
    return cart ? <PagarNuevo {...D2} /> : <div data-pantalla="APP-NEG-CHECKOUT" className="min-h-dvh" />;
  }

  return (
    <div data-pantalla="APP-NEG-CHECKOUT" className="min-h-dvh bg-paper pb-[130px] lg:px-[30px] lg:pb-[60px] lg:pt-[22px]">
      {/* Teléfono: barra de arriba */}
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:hidden">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid size-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={18} strokeWidth={2} /></button>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{hayEnc ? E2("Finalizar encargo", "Special order") : E2("Finalizar pedido", "Checkout")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{countCaps}</div>
        </div>
        <Icon name="shield" size={19} color="var(--tl-open)" />
      </div>
      {/* Escritorio: volver y título */}
      <div className="mx-auto hidden max-w-[1380px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{m.negocio.nombre}</button>
        <div className="mt-3.5 flex items-center gap-3"><h1 className="font-display text-[32px] font-extrabold leading-none tracking-[-0.045em]">{hayEnc ? E2("Finalizar encargo", "Special order") : E2("Finalizar pedido", "Checkout")}</h1><Icon name="shield" size={22} color="var(--tl-open)" /></div>
        <div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{countCaps}</div>
      </div>

      {cart && !lines.length && (
        <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
          <div className="text-[15px] font-bold">{E2("Tu pedido está vacío", "Your order is empty")}</div>
          <div className="text-[12.5px] font-medium text-ink/60">{E2("Vuelve al menú para agregar platos.", "Go back to the menu to add dishes.")}</div>
          <div className="mt-2.5 flex"><Button variant="secondary" onClick={volver}>{E2("Volver al menú", "Back to menu")}</Button></div>
        </div>
      )}

      {lines.length > 0 && (
        <div className="mx-auto max-w-[1380px] lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start lg:gap-x-12 lg:gap-y-8">
          <div className="flex min-w-0 flex-col gap-3 px-4 pt-4 lg:gap-3.5 lg:p-0">
            {alcErr && <RechazoAlcohol es={es} motivo={alcErr.motivo} dato={alcErr.dato} msg={alcErr.msg} items={alcErr.items.length ? alcErr.items : alcIds} nombres={(alcErr.items.length ? alcErr.items : alcIds).map((id) => m.items[id]?.name ?? "").filter(Boolean)}
              onQuitar={() => quitarAlcohol(alcErr.items)} onPickup={dl && est.modes.includes("pickup") ? () => { cambiaModo("pickup"); setAlcErr(null); } : null} onTarjeta={pago ? () => { setPayK("card"); setAlcErr(null); } : null} />}
            {(error || sinPedidos) && (
              <div data-screen-label="Checkout · no se pudo enviar" role="alert" ref={error && !error.aqui ? verAviso : undefined} className="rounded-2xl border border-danger/25 bg-danger/[.08] px-[15px] py-3.5">
                <div className="flex items-start gap-[11px]">
                  <span className="grid flex-none pt-px"><Icon name="warning" size={17} color="var(--tl-danger)" /></span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-bold leading-[1.4] text-danger">{error ? error.msg : est.closedT || E2("Este negocio no toma más pedidos en línea este mes.", "This business takes no more online orders this month.")}</div>
                    {!error && est.closedS && <div className="mt-[3px] text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{est.closedS}</div>}
                  </div>
                </div>
                {arreglar && <div className="mt-3 flex"><Button variant="secondary" size="md" onClick={corregir}>{E2("Corregir", "Fix it")}</Button></div>}
                {(error?.menu || sinPedidos) && <div className="mt-3 flex"><Button variant="secondary" size="md" onClick={volver}>{E2("Volver al menú", "Back to menu")}</Button></div>}
              </div>
            )}
            {soloP && !error && (
              <div data-screen-label="Checkout · solo para recoger" role="alert" className="rounded-2xl border border-danger/25 bg-danger/[.08] px-[15px] py-3.5">
                <div className="flex items-start gap-[11px]">
                  <span className="grid flex-none pt-px"><Icon name="warning" size={17} color="var(--tl-danger)" /></span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-bold leading-[1.4] text-danger">{soloP}</div>
                    <div className="mt-[3px] text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{E2(`DoorDash no lleva esto y ${m.negocio.nombre} solo entrega con DoorDash.`, `DoorDash does not carry this and ${m.negocio.nombre} only delivers with DoorDash.`)}</div>
                  </div>
                </div>
                {est.modes.includes("pickup") && <div className="mt-3 flex"><Button variant="secondary" size="md" onClick={() => cambiaModo("pickup")}>{E2("Cambiar a recoger", "Switch to pickup")}</Button></div>}
              </div>
            )}
            {(ENT.hasFree && dl && !OD && !soloP && !(hayEnc && dirNoE)) && <EnvioGratis e={ENT} />}
            {enP ? <ParaParada es={es} par={par} paradas={paradas} hp={hp} hora={horaOk} err={errF} local={est.canOrd || !!est.otroDia} onHora={(h) => { setHoraE(h); setErrF(null); setError(null); }} onParada={(id) => { setParG(id); guardarParadaElegida(biz, id); setHp(null); setHoraE(null); setErrF(null); setError(null); }} /> : <div className={caja}>
              {hayEnc ? (encDlv && encPick && !sinRecoger && (!fe?.ok || fe.entrega?.ofrece !== false)
                ? <Modos modes={(["delivery", "pickup"] as const).map((k) => ({ k, l: k === "delivery" ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup"), icon: k === "delivery" ? "truck" : "bag", on: k === modo, onClick: () => { cambiaModo(k); setHoraE(null); setErrF(null); } }))} />
                : dl ? <div data-solo-entrega className="flex items-start gap-[9px] rounded-[14px] bg-ink/5 px-3.5 py-3 text-[12.5px] font-semibold leading-[1.45] text-ink/75"><span className="grid flex-none pt-px"><Icon name="truck" size={15} /></span>{E2("Este encargo es solo con entrega.", "This special order is delivery only.")}</div>
                  : <><SoloRecoger es={es} />{est.encargos.entrega && fe?.ok && fe.entrega?.porque && <div data-sin-entrega className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{es ? fe.entrega.porque.es : fe.entrega.porque.en}</div>}</>)
                : (paraOtro ? modosO : est.modes).length > 0 && <Modos modes={(paraOtro ? modosO : est.modes).map((k) => ({ k, l: k === "delivery" ? "Delivery" : E2("Recoger", "Pickup"), icon: k === "delivery" ? "truck" : "bag", on: k === modo, onClick: () => { cambiaModo(k); if (paraOtro) { setHoraE(null); setErrF(null); } } }))} />}
              <div className={`mt-3.5 ${K}`}>{dl ? E2("ENTREGA", "DELIVER TO") : E2("RECOGER", "PICKUP")}</div>
              {dl ? (
                <div className="mt-[11px] flex items-center gap-[11px]">
                  <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="home" size={17} color="var(--tl-action)" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-bold">{dirV ? dirT : E2("Agrega tu dirección", "Add your address")}</div>
                    <div className="mt-0.5 text-[11.5px] font-medium text-ink/60">{dirV ? [dirV.apt, dropL].filter(Boolean).join(" · ") : E2("A dónde te lo llevan", "Where to deliver")}</div>
                  </div>
                  <button type="button" onClick={() => router.push(dirV ? `/cuenta/direcciones?volver=${aqui}` : `/cuenta/direcciones/nueva?volver=${aqui}`)} className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{dirV ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button>
                </div>
              ) : (
                <div className="mt-[11px] flex items-center gap-[11px]">
                  <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="store" size={17} color="var(--tl-action)" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-bold">{alConf && paraOtro && zona ? E2(`Zona de ${zona}`, `${zona} area`) : alConf ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : <>{E2("Recoges en ", "Pick up at ")}{m.negocio.direccion ?? m.negocio.nombre}</>}</div>
                    <div className="mt-0.5 text-[11.5px] font-medium text-ink/60">{alConf && paraOtro ? E2("La dirección se ve cuando el negocio acepte.", "The address shows once the business accepts.") : m.negocio.pickupNote || E2("Di tu número de pedido.", "Give your order number.")}</div>
                  </div>
                  {!alConf && m.negocio.lat != null && m.negocio.lng != null && (
                    <button type="button" onClick={() => abrirComoLlegar({ lat: m.negocio.lat, lng: m.negocio.lng })} className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{E2("Cómo llegar", "Directions")}</button>
                  )}
                </div>
              )}
              {!conF && <><button type="button" disabled={(!chips.length && !est.otroDia) || sinPedidos} onClick={() => setVerHoras(!verHoras)} className="mt-[13px] flex w-full items-center gap-[11px] border-t border-ink/[.07] pt-[13px] text-left">
                <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-signal/[.14]"><Icon name="clock" size={17} color="var(--tl-open-text)" /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-bold">{whenL}</div>
                  <div className="mt-0.5 text-[11.5px] font-medium text-ink/60">{whenSub}</div>
                </div>
                {(chips.length > 1 || !!est.otroDia) && <span className="flex-none text-[12px] font-bold text-action">{E2("Cambiar", "Change")}</span>}
              </button>
              {verHoras && (
                <div className="mt-3 flex flex-wrap gap-[7px]">
                  {chips.map((x) => <Chip key={x.v} variant={x.v === cuando ? "selected" : "filter"} onClick={() => { setCuando(x.v); setVerHoras(false); }}>{x.l}</Chip>)}
                  {est.otroDia && <Chip variant="filter" onClick={() => { setOtroP(true); setVerHoras(false); setError(null); }}>{E2("Otro día", "Another day")}</Chip>}
                </div>
              )}
              {verHoras && hasta < 99999 && (
                <div className="mt-2.5 text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">
                  {E2(`Tu pedido tiene platos que se sirven hasta las ${hora(hasta)}: puedes programar hasta las ${hora(hasta - 30)}.`, `Your order has dishes served until ${hora(hasta)}: you can schedule up to ${hora(hasta - 30)}.`)}
                </div>
              )}</>}
            </div>}
            {conF && !enP && paraCuando}
            {hayEnc && dirNoE && !error && <div data-fuera-zona role="alert" className="rounded-2xl border border-danger/25 bg-danger/[.08] px-[15px] py-3.5 text-pretty text-[13px] font-bold leading-[1.45] text-danger">{dirNoE}</div>}
            {dl && dirV && (
              <div data-screen-label="Checkout · cómo entregar" className={caja}>
                <div className={K}>{E2("CÓMO TE LO ENTREGAMOS", "HOW WE DELIVER")}</div>
                <div className={`mt-[11px] grid gap-2 ${conAlcohol || conF ? "grid-cols-1" : "grid-cols-2"}`}>
                  {([["mano", "users", E2("En la mano", "Hand it to me"), conAlcohol ? E2("A una persona de 21 años o más, con su identificación", "To a person aged 21 or older, with ID") : E2("Te lo entregan en persona", "Handed to you in person")], ["puerta", "home", E2("Dejar en la puerta", "Leave at door"), E2("Sin contacto", "No contact")]] as const).filter(([k]) => !conAlcohol || k === "mano").filter(([k]) => !conF || k === "mano").map(([k, ic, l, sub]) => {
                    const on = dropE === k;
                    return (
                      <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setDrop(k)} className={`flex flex-col gap-2.5 rounded-[14px] border-[1.5px] bg-white p-3 text-left ${on ? "border-ink" : "border-ink/10"}`}>
                        <div className="flex items-center justify-between">
                          <span className={`grid size-8 place-items-center rounded-[10px] ${on ? "bg-action/10" : "bg-ink/5"}`}><Icon name={ic} size={16} color={on ? "var(--tl-action)" : "rgba(11,14,18,.6)"} /></span>
                          <span className={`size-[18px] rounded-full bg-white ${on ? "border-[5.5px] border-ink" : "border-[1.5px] border-ink/20"}`} />
                        </div>
                        <div><div className="text-[13px] font-bold leading-[1.25]">{l}</div><div className="mt-[3px] text-pretty text-[11px] font-medium leading-[1.4] text-ink/60">{sub}</div></div>
                      </button>
                    );
                  })}
                </div>
                {conF && <div data-en-la-mano className="mt-2.5 text-pretty text-[12px] font-bold leading-[1.5]">{paraOtro ? E2("Se entrega en la mano: un pedido para otro día no se deja en la puerta.", "It is handed to you: an order for another day is not left at the door.") : E2("Se entrega en la mano: un encargo no se deja en la puerta.", "It is handed to you: a special order is not left at the door.")}</div>}
                {conAlcohol && <div data-alcohol-sin-puerta className="mt-2.5 flex items-start gap-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70"><span className="grid flex-none pt-0.5"><Icon name="shield" size={13} color="var(--tl-ink)" /></span>{E2("Un pedido con alcohol nunca se deja en la puerta.", "An alcohol order is never left at the door.")}</div>}
                <div className="mt-3.5 font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("AL LLEGAR", "ON ARRIVAL")}</div>
                <div className="mt-2 flex flex-wrap gap-[7px]">{AT.map(([k, a, b]) => <Chip key={k} variant={at.includes(k) ? "selected" : "filter"} onClick={() => togAt(k)}>{es ? a : b}</Chip>)}</div>
                <div className="mt-3.5 flex items-baseline justify-between gap-2.5"><span className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("INSTRUCCIONES PARA EL REPARTIDOR", "NOTES FOR THE DRIVER")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length}/200</span></div>
                <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 200))} placeholder={E2("Portón, piso, dónde estacionar…", "Gate, floor, where to park…")} aria-label={E2("Instrucciones para el repartidor", "Notes for the driver")} rows={2}
                  className="mt-2 w-full resize-none rounded-[13px] border border-ink/[.12] bg-white px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] text-ink outline-none" />
                {/* La foto al dejarlo y la espera de 5 min las hace la app Repartidor (aún sin diseño): no se promete aquí hasta que exista. */}
                <button type="button" role="checkbox" aria-checked={guardar} onClick={() => setGuardar(!guardar)} className="mt-3 flex w-full items-center gap-2.5 border-t border-ink/[.07] pt-3 text-left">
                  <span className={`grid size-5 flex-none place-items-center rounded-md ${guardar ? "bg-ink" : "border-[1.5px] border-ink/20 bg-white"}`}>{guardar && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.8} />}</span>
                  <span className="text-[12.5px] font-semibold text-ink/75">{E2(`Guardar para ${dirT}`, `Save for ${dirT}`)}</span>
                </button>
              </div>
            )}
            {tipOn && (
              <div className={caja}>
                <div className={K}>{OD ? E2("PROPINA PARA QUIEN TE LO LLEVA", "TIP FOR WHOEVER DELIVERS IT") : E2("PROPINA AL REPARTIDOR", "DRIVER TIP")}</div>
                <div className="mt-[11px] grid grid-cols-4 gap-2">
                  {([["p15", "15%"], ["p18", "18%"], ["p20", "20%"], ["otro", E2("Otro", "Other")]] as const).map(([k, l]) => {
                    const on = tip === k;
                    return (
                      <button key={k} type="button" aria-pressed={on} onClick={() => setTip(k)} className={`flex h-12 flex-col items-center justify-center gap-[3px] rounded-xl border ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-ink"}`}>
                        <span className="text-[12.5px] font-bold">{l}</span>
                        {k !== "otro" && <span className={`font-mono text-[9.5px] font-semibold ${on ? "text-white/60" : "text-ink/60"}`}>{money(Math.round((C.sub * Number(k.slice(1))) / 100))}</span>}
                      </button>
                    );
                  })}
                </div>
                {tip === "otro" && (
                  <div className="mt-2.5" data-propina-otra><CampoDinero {...cajaDinero(E2, { k: E2("MONTO DE LA PROPINA", "TIP AMOUNT"), val: tipAmt, onChange: setTipAmt, ph: "5", cero: true, ...LIM_NUM.propina })} /></div>
                )}
                <div className="mt-2.5 text-[11.5px] font-medium text-ink/60">{OD ? E2("100 % para quien te lo lleva. La eliges ahora: después de la entrega no se puede dar propina.", "100% goes to whoever delivers it. You choose it now: a tip cannot be added after delivery.") : E2("La propina es para quien te lo entrega; con el equipo del negocio, si pagas en efectivo se la queda en el momento; con tarjeta, la recibe el negocio y se la paga.", "The tip is for your driver; with the business’s own team, if you pay in cash they keep it on the spot; by card, the business receives it and pays it to them.")}</div>
              </div>
            )}
            {OD && (
              <div className={caja} data-avisos-drive>
                <div className={K}>{E2("ENTREGA POR DOORDASH", "DOORDASH DELIVERY")}</div>
                <p className="m-0 mt-2 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/70">{E2("Si lo lleva DoorDash, recibe tu nombre, teléfono, dirección e indicaciones de entrega para llevarlo.", "If DoorDash delivers it, it receives your name, phone, address and delivery instructions to deliver it.")}</p>
                <button type="button" role="checkbox" aria-checked={avisosDD} onClick={() => { setAvisosDD(!avisosDD); setErrDD(false); setError(null); }} className="mt-3 flex w-full items-start gap-2.5 border-t border-ink/[.07] pt-3 text-left">
                  <span className={`mt-px grid size-5 flex-none place-items-center rounded-md ${avisosDD ? "bg-ink" : "border-[1.5px] border-ink/20 bg-white"}`}>{avisosDD && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.8} />}</span>
                  <span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{E2("Acepto recibir por mensaje de texto los avisos de DoorDash y de quien lleve mi pedido sobre esta entrega.", "I agree to receive text messages from DoorDash and whoever delivers my order about this delivery.")}</span>
                </button>
                {errDD && !avisosDD && <div role="alert" ref={verAviso} className="mt-2 text-pretty text-[12.5px] font-semibold leading-[1.5] text-danger">{E2("Marca que aceptas los avisos de DoorDash para seguir.", "Check that you accept DoorDash's messages to continue.")}</div>}
                <a href="/privacidad" target="_blank" rel="noopener" className="mt-2 inline-flex min-h-11 items-center text-[12px] font-bold text-action">{E2("Cómo usamos tus datos", "How we use your data")}</a>
              </div>
            )}
            {conAlcohol && <EdadAlcohol es={es} vigente={vigenteE} fecha={fechaN} setFecha={(v) => { setFechaN(v); setErrEdad(null); }} confirma={confirmaE} setConfirma={(v) => { setConfirmaE(v); setError(null); setErrEdad(null); }} entrega={dl ? "delivery" : "pickup"} errorEdad={errEdad} />}
            {pagoAlc && <AvisoAlcohol tono="info" icon="card" id="pago-tarjeta" t={es ? TEXTO_MOTIVO.pago.es : TEXTO_MOTIVO.pago.en} />}
            <div className={caja}>
              <div className={K}>{E2("PAGO", "PAYMENT")}</div>
              <div role="tablist" onKeyDown={flechas} className="mt-[11px] flex gap-1.5 rounded-[14px] bg-ink/5 p-1">
                {(!conEf ? (pago ? [["card", "card", E2("Tarjeta", "Card")]] as const : []) : conF && !conPm ? [["cash", "dollar", E2("Pagas en el local", "Pay at the store")]] as const : pago && conAlcohol ? [["card", "card", E2("Tarjeta", "Card")]] as const // 9al-8 · el alcohol solo se paga con tarjeta: no se ofrece efectivo
                  : pago ? [["card", "card", E2("Tarjeta", "Card")], ["cash", "dollar", dl ? E2("Efectivo al recibir", "Cash on delivery") : E2("Pagas en el local", "Pay at the store")]] as const
                  : [["cash", "dollar", dl ? E2("Efectivo al recibir", "Cash on delivery") : E2("Pagas en el local", "Pay at the store")]] as const).map(([k, ic, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={(conTarjeta ? "card" : "cash") === k} onClick={() => { setPayK(k); setError(null); }} data-pago={k}
                    className={`flex h-[38px] min-w-0 flex-1 items-center justify-center gap-[7px] rounded-[11px] text-[12.5px] font-bold ${(conTarjeta ? "card" : "cash") === k ? "bg-white text-ink shadow-[0_1px_4px_rgba(11,14,18,.1)]" : "text-ink/60"}`}><Icon name={ic} size={15} />{l}</button>
                ))}
              </div>
              {conTarjeta && (
                <button type="button" data-screen-label="Checkout · tarjeta" onClick={() => setHoja(true)} className="mt-2.5 flex w-full items-center gap-3 rounded-[14px] border border-ink/[.12] px-3.5 py-3 text-left">
                  {tarjeta ? <span className="grid h-[26px] w-[40px] flex-none place-items-center rounded-[6px] bg-ink font-mono text-[8.5px] font-extrabold tracking-[0.06em] text-white">{marcaB(tarjeta.marca)}</span>
                    : <span className="grid size-[26px] flex-none place-items-center rounded-[8px] bg-action/10"><Icon name="plus" size={14} color="var(--tl-action)" /></span>}
                  <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agregar tarjeta", "Add a card")}</span>
                    {declinada && tarjeta?.pm === declinada && <span className="mt-0.5 block font-mono text-[9.5px] font-bold tracking-[0.08em] text-danger">{E2("TU BANCO LA RECHAZÓ · CAMBIA DE TARJETA", "YOUR BANK DECLINED IT · CHANGE CARD")}</span>}</span>
                  <span className="flex-none text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : ""}</span>
                </button>
              )}
              <div data-cupon className="mt-3 border-t border-ink/[.07] pt-3">
                {cup ? (
                  <div className="flex items-center gap-[11px]">
                    <span className="grid h-[26px] w-[38px] flex-none place-items-center rounded-[6px] bg-action/10"><Icon name="dollar" size={15} color="var(--tl-action)" /></span>
                    <div className="min-w-0 flex-1"><div className="font-mono text-[13px] font-bold">{cup.code}</div>
                      <div className="mt-0.5 font-mono text-[10.5px] font-semibold text-open-text">{`−${money(cupOff)}${E2(" · APLICADO", " · APPLIED")}`}</div></div>
                    <button type="button" onClick={() => { setCup(null); setCupErr(""); }} className="inline-flex min-h-11 items-center text-[12px] font-bold text-action">{E2("Quitar", "Remove")}</button>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <div className={`flex h-[42px] min-w-0 flex-1 items-center rounded-[12px] border px-3 ${cupErr ? "border-danger/40" : "border-ink/[.12]"}`}>
                        <input value={cupIn} onChange={(e) => escribeCupon(e.target.value)} placeholder={E2("Código de cupón", "Coupon code")}
                          aria-label={E2("Código de cupón", "Coupon code")} autoCapitalize="characters" className="min-w-0 flex-1 bg-transparent font-mono text-[13px] font-bold tracking-[0.06em] text-ink outline-none" />
                      </div>
                      <Button variant="secondary" size="md" disabled={!cupIn || cupBusy} onClick={() => void aplicarCupon()}>{E2("Aplicar", "Apply")}</Button>
                    </div>
                    {cupErr && <div role="alert" className="mt-[7px] text-[11.5px] font-medium leading-[1.45] text-danger">{cupErr}</div>}
                  </>
                )}
              </div>
            </div>
            {alergias && <AlergiaPedido es={es} negocio={m.negocio.nombre} atiende={alergias.atiende} valor={alergia} onCambio={(v) => { setAlergia(v); setError(null); }} />}
            {hayEnc && condiciones}
            <div className={`${caja} lg:hidden`}>{resumen}</div>
            <div className="lg:hidden">{notaPago}</div>
            {aceptaLinea ? <div className="lg:hidden">{aceptaLinea}</div> : null}
          </div>
          <div className="hidden lg:sticky lg:top-[96px] lg:block">
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">
                <div>{resumen}</div>
                <div className="flex">{boton}</div>
              </div>
              {notaPago}
              {aceptaLinea}
            </div>
          </div>
        </div>
      )}

      {lines.length > 0 && (
        <div data-screen-label="Checkout · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">
          <div className="flex">{boton}</div>
        </div>
      )}
      {V.hoja}
      {llave.hoja}
      {hoja && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={pago.modo} pk={pago.pk}
          nota={`${E2("Para tu pedido de ", "For your order of ")}${money(total)}. ${auto ? E2("Se cobra al enviar.", "Charged when you order.") : E2("Se retiene al enviar.", "Held when you order.")}`}
          onClose={() => setHoja(false)}
          onUsar={usarTarjeta} />
      )}
    </div>
  );
}
