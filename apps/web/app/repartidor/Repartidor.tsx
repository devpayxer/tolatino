"use client";
/* App To'Latino Repartidor (plan apps-delivery-checkin.md §1.3; sin pantallas en el diseño: compuesta con los bloques del
   sistema y la barra inferior, anotado en REVISION). Botones grandes, un paso a la vez. Sin señal: el paso se guarda en el
   teléfono y se envía solo cuando vuelve la señal (el servidor ignora un paso repetido). */
import { avisoPanel } from "@/app/_aviso/avisoPanel";
import { FRASES_CLIENTE } from "@/lib/chat-cliente-frases";
import * as UI from "@tolatino/ui";
import type { SalidaC } from "@/lib/chofer";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ComponentType } from "react";
import { franjaRepTexto } from "@/lib/pedido-tarde-comun";
import type { EntregaRep, MiRep, PasoRep } from "@/lib/repartidor";
import type { OfertaRep, OfertaTramo } from "@/lib/repartidor-ofertas";
import type { Turno, Viaje } from "./turno";
import type { Movimiento, Saldo } from "@/lib/repartidor-dinero";
import type { ViajeG } from "@/lib/repartidor-ganancias";
import type { Ganancias, InvitacionVista, PerfilRep, VistaCobro } from "@/lib/repartidor-ganancias";
import type { MisPapeles } from "@/lib/repartidor-papeles";
import type { Terminos } from "@/lib/repartidor-terminos";
import type { MiCalificacion } from "@/lib/repartidor-tramo";
import { bloquesNadie } from "./nadie-bloques";
import type { PruebasNadie } from "@/lib/nadie-abre";
import { bloquesMiRamp, type MiRampVista } from "./alcohol-bloques";
import { bloquesCobrar, bloquesCobros, bloquesCuenta, bloquesDocumentos, bloquesGanancias, bloquesMovimientos, bloquesTrabajo, bloquesViajes, textoTerminos } from "./cuenta-bloques";
import { bloquesPase } from "./pase-bloques";
import { bloquesMisCobros, bloquesParados, type FormaNo } from "./cobro-bloques";
import type { MiCobroTarde } from "@/lib/cobro-tardio";
import type { PaseRep } from "@/lib/repartidor-pase-comun";
import { bloquesOferta, bloquesTurno, bloquesViaje, MOTIVOS_RECHAZO, ofertaDePedido, ofertaDeViaje, type OfertaVista, type PasoViaje } from "./turno-bloques";
import { choferAbordoAccion, choferPasoAccion, repAceptar, repCobrarAhora, repConectar, repCuentaPagos, repEscribir, repFuente, repInvitacion, repMovimientos, repViajes, repOfertaAceptar, repOfertaRechazar, repPaseResponder, repPaso, repRevisarId, repLatido, repProblema, repPunto, repRutaReanudar, repSalir, repTramoAceptar, repTramoCodigo, repTramoEscribir, repPedidoLlamar, repTramoLlamar, repTramoPaso, repTramoPrueba, repTramoRechazar, repCobrosTarde, repCobroDesacuerdo, repTerminos, repTramoSoltar, repTramoNegarse, repNadieAbre, repPruebasNadie, repAltaVehiculo, repAntecedentesAutorizo, repDocumentoVer, repAntecedentesEnlace } from "./acciones";
import { bloquesAlta, bloquesAntecedentes, bloquesAutorizo, bloquesAviso, bloquesBancoAlta, bloquesDocDetalle, bloquesDocsLista, bloquesImpuestos, bloquesSubir, bloquesUnirme, bloquesVehiculo, type SubirForm, type TipoDocA, type VehiculoForm } from "./alta-bloques";
import { subirFotoEntrega, subirFotoViaje } from "@/lib/subir-foto";
import { fijarDueno, guardarTurno, conEspera, leerCola, ponerPaso, quitarParado, quitarPaso, reemplazarPaso, toca, type Cola } from "./sin-conexion/local";
import { alCambiarRed, sinRed, refrescar } from "@/lib/nativo/senal";
import { useAvisos, usePermiso } from "@/app/_cascara/HojaPermiso";
import { compartirRuta, dejarDeCompartir, esTelefono, estadoRuta, guardarPrevia, puedeCompartir, rutaPrevia, type EstadoRuta, type TokenRuta } from "@/lib/nativo/ruta";
import { mantenerEncendida } from "@/lib/nativo/pantalla";
import { vibrar } from "@/lib/nativo/haptica";
import { horaCorta } from "@/lib/mapa-ruta";
import { numVisible, repartirEfectivo, topeEfectivo, topeTotal } from "@/lib/reparto-comun";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { uuid } from "@/lib/uuid";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { BottomNav } = UI as unknown as Record<"BottomNav", ComponentType<any>>;
type Tab = "inicio" | "pedidos" | "ganancias" | "perfil";
type Gan = { dia: string; entregas: number; propinas: number; efectivo: number };
import { cajaDinero, centavosDe, leerDinero, textoDeCentavos, usd as money } from "@/lib/dinero-comun";
import { bloquesRevisionId, entradaDeRevision, REV_VACIA, type RevForm } from "./alcohol-bloques";
const hora = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
/* «Hoy» en la ciudad de quien reparte (`tz`, del servidor), nunca la del teléfono. */
const hoyNY = () => ({ en: (tz: string) => new Date().toLocaleDateString("en-CA", { timeZone: tz }) }); // el nombre lo busca el «al revés» de la fase 8a
const VEH = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["pie", E2("A pie", "On foot")], ["bici", E2("Bici", "Bike")], ["moto", E2("Moto", "Motorbike")], ["auto", E2("Auto", "Car")], ["camioneta", E2("Camioneta", "Van")]]; };
const MOT = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["noresponde", E2("El cliente no responde", "Customer not answering")], ["direccion", E2("La dirección está mal", "Wrong address")], ["demora", E2("El negocio se está tardando", "The business is running late")], ["incompleto", E2("El pedido está incompleto", "Order is incomplete")], ["accidente", E2("Tuve un accidente o un problema con el vehículo", "Accident or vehicle problem")], ["otro", E2("Otro problema", "Something else")]]; };
const AT = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { timbre: E2("Toca el timbre", "Ring the bell"), noTimbre: E2("No toques el timbre", "Don't ring the bell"), llamar: E2("Llámame al llegar", "Call me on arrival"), texto: E2("Escríbeme al llegar", "Text me on arrival") }; };

// 9n · Lo que el repartidor le puede escribir al cliente (las mismas frases del servidor, lib/repartidor-ofertas.ts FRASES).
const FRASE = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["afuera", E2("Llegué, estoy afuera.", "I'm here, I'm outside.")], ["puerta", E2("Estoy en la puerta, ¿me abres?", "I'm at the door, can you open?")], ["direccion", E2("No encuentro la dirección.", "I can't find the address.")], ["cinco", E2("Llego en unos 5 minutos.", "About 5 minutes out.")], ["texto", E2("Otro mensaje", "Another message")]]; };
type RutaAbierta = { numero: string; negocio: string; desde: string; ultima: string | null };
export function Repartidor({ tz, yo, es, t, c = null, vuelta = false, gan = null, cobroAhora = null, movs = null, viajesL = null, terminos = [], perfil = null, papeles = null, altaOn = false, aviso = null, simInv = null, pagos = null, calif = null, ramp = [], p, nombre, tel, equipos, entregas, llamarPedidos = [], ganancias, salidas, s, rutas = [], ofertas = [], sancion = null, turno, viaje = null, ofertasViaje = [], pases = [], sinPago = [] }: { tz: string;
  yo: string; es: boolean; t: Tab; p: string | null; nombre: string; tel: string; equipos: MiRep[]; entregas: EntregaRep[]; llamarPedidos?: string[]; ganancias: Gan[]; salidas: SalidaC[]; s: string | null; rutas?: RutaAbierta[];
  ofertas?: OfertaRep[]; sancion?: "suspension" | "baneo" | null;
  // 9w-7 · El turno (fuentes y conexión), el viaje en curso, las ofertas de viajes y lo acordado con cada negocio (todo del servidor).
  turno: Turno; viaje?: Viaje | null; ofertasViaje?: OfertaTramo[];
  // 9w-8 · Ganancias y Cuenta: el libro y lo de la persona, todo del servidor; `c` es la pantalla de dentro (cobrar, movimientos, dónde trabajo, documentos, cobros).
  c?: "cobrar" | "movs" | "viajes" | "trabajo" | "docs" | "cobros" | null; vuelta?: boolean; gan?: Ganancias | null; cobroAhora?: VistaCobro | null; movs?: { filas: Movimiento[]; siguiente: string | null } | null; viajesL?: { filas: ViajeG[]; siguiente: string | null } | null;
  terminos?: Terminos[]; perfil?: PerfilRep | null; papeles?: MisPapeles | null; altaOn?: boolean; aviso?: { version: string; texto: { es: string; en: string } } | null; simInv?: string | null; pagos?: Saldo | null; calif?: MiCalificacion | null;
  // 9al-13 · Su constancia RAMP por negocio (estado, vencimiento y motivo; la sube el negocio, nunca el archivo).
  ramp?: MiRampVista[];
  // repartidor2-6 · Un pedido que ya salió y cambia de repartidor: los que te pasan y los que pasas.
  pases?: PaseRep[];
  // KU · Los que se cancelaron hace poco sin poder cobrarse (solo el número y el negocio).
  sinPago?: { n: string; neg: string }[];
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), [pend, start] = useTransition();
  const [toast, setToast] = useState(""), [err, setErr] = useState("");
  const [cod, setCod] = useState(""), [veh, setVeh] = useState("moto");
  // 8c · Al ponerse en línea: la hoja previa de los avisos (te asignan una entrega), una vez por teléfono.
  const avisos = useAvisos(es);
  const [cobro, setCobro] = useState(false), [otro, setOtro] = useState<string | null>(null), [prob, setProb] = useState(false), [mot, setMot] = useState(""), [nota, setNota] = useState("");
  const [cola, setCola] = useState<Cola>([]);
  if (typeof window !== "undefined") fijarDueno(yo); // lo guardado sin señal es de esta cuenta
  const [rev, setRevF] = useState<RevForm>(REV_VACIA), setRev = (p: Partial<RevForm>) => setRevF((o) => ({ ...o, ...p }));
  // 9n · Prueba de entrega y código de recogida: lo que escribe o la foto que sube (el servidor compara; nunca recibe los códigos).
  const [codRec, setCodRec] = useState(""), [codCli, setCodCli] = useState(""), [fotoId, setFotoId] = useState<string | null>(null), [subiendo, setSubiendo] = useState(false);
  const [escr, setEscr] = useState<string | null>(null), [texto, setTexto] = useState("");
  const fotoRef = useRef<HTMLInputElement>(null);
  // A-1 · «Nadie abre»: el pedido que se está revisando, lo que dice el servidor y su foto (aparte de la de «Entregado»).
  const [nad, setNad] = useState<string | null>(null), [pru, setPru] = useState<PruebasNadie | null>(null), [fotoN, setFotoN] = useState<string | null>(null), [ahoraN, setAhoraN] = useState(0);
  const paraNadie = useRef(false);
  const revisarNadie = useCallback((numero: string) => { void repPruebasNadie(numero).then((x) => { if (x) setPru(x); }).catch(() => undefined); }, []);
  useEffect(() => { setPru(null); setFotoN(null); }, [nad]);
  useEffect(() => { setNad(null); }, [p]);
  useEffect(() => {
    if (!nad) return;
    revisarNadie(nad); setAhoraN(Date.now());
    const reloj = setInterval(() => setAhoraN(Date.now()), 1000), ver = setInterval(() => revisarNadie(nad), 5000);
    return () => { clearInterval(reloj); clearInterval(ver); };
  }, [nad, revisarNadie]);
  // 9n · La cuenta regresiva de las ofertas: los segundos los da el servidor; aquí solo se descuentan desde que llegaron.
  const [t0, setT0] = useState(0), [tick, setTick] = useState(0);
  useEffect(() => { setT0(Date.now()); setTick(Date.now()); }, [ofertas, ofertasViaje]);
  const hayOfertas = ofertas.length + ofertasViaje.length + pases.length;
  useEffect(() => {
    if (!hayOfertas) return;
    const i = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(i);
  }, [hayOfertas]);
  const quedan = (o: { seg: number }) => Math.max(0, o.seg - (t0 ? Math.floor((tick - t0) / 1000) : 0));
  const vencida = [...ofertas, ...ofertasViaje].some((o) => quedan(o) === 0);
  useEffect(() => { if (vencida) refrescar(router); }, [vencida]); // eslint-disable-line react-hooks/exhaustive-deps
  const ir = (q: string) => router.push("/repartidor" + q);
  // 9w-7 · El turno y el viaje: lo que la persona escribe o marca (el servidor decide todo lo demás).
  // 9w-8 · «Cobrar ahora»: la llave del intento (dos toques con la misma son el MISMO pago; se renueva al abrir la pantalla y al terminar) y los movimientos de más páginas.
  const nuevaLlave = () => uuid().replace(/-/g, "");
  const llaveCobro = useRef(nuevaLlave());
  useEffect(() => { llaveCobro.current = nuevaLlave(); }, [c]);
  const [movMas, setMovMas] = useState<Movimiento[]>([]), [movSig, setMovSig] = useState<string | null>(null);
  useEffect(() => { setMovMas([]); setMovSig(movs?.siguiente ?? null); }, [movs]);
  const [viaMas, setViaMas] = useState<ViajeG[]>([]), [viaSig, setViaSig] = useState<string | null>(null);
  useEffect(() => { setViaMas([]); setViaSig(viajesL?.siguiente ?? null); }, [viajesL]);
  // Los interruptores de «Recibir pedidos de» (revisión de Opus a 9w-8, B2): lo que la persona acaba de tocar (fuenteOpt) se ve hasta que llega el turno del
  // servidor; cada interruptor tiene SU pendiente (fuenteEnCurso, síncrono: dos toques en el mismo cuadro no pasan los dos; fuentePend, lo que se pinta:
  // el interruptor se ve ocupado y no se puede tocar hasta que su acción termina). Un turno nuevo borra lo tocado de los que ya terminaron, no de los que
  // siguen en camino (el refresco de una acción anterior no lo devuelve al valor viejo). Guardián interruptorEsperaSuAccion.
  const [fuenteOpt, setFuenteOpt] = useState<Record<string, boolean>>({});
  const fuenteEnCurso = useRef(new Set<string>()), [fuentePend, setFuentePend] = useState<Record<string, true>>({});
  useEffect(() => { setFuenteOpt((o) => Object.fromEntries(Object.entries(o).filter(([id]) => fuenteEnCurso.current.has(id)))); }, [turno]);
  const [invit, setInvit] = useState<InvitacionVista | null>(null);
  useEffect(() => {
    if (cod.length !== 6) { setInvit(null); return; }
    let vivo = true;
    void repInvitacion(cod).then((x) => { if (vivo) setInvit(x); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [cod]);
  const [rechazando, setRechazando] = useState<string | null>(null), [motivoR, setMotivoR] = useState("");
  const [unir, setUnir] = useState(false);
  const [check, setCheck] = useState(false), [fotoV, setFotoV] = useState<string | null>(null), [codV, setCodV] = useState(""), [subV, setSubV] = useState(false);
  const [soltando, setSoltando] = useState(false), [negando, setNegando] = useState(false), [motivoS, setMotivoS] = useState("");
  const [fraseV, setFraseV] = useState<string | null>(null);
  // 9w-12o1 (B8) · El PIN del último «Llamar» del viaje (lo da el servidor): se enseña junto a los botones, por si To'Latino lo pide al marcar.
  const [pinV, setPinV] = useState<{ tramo: string; pin: string } | null>(null);
  // 9w-12p1 · Lo mismo en un pedido de comida o del mercado («Llamar al cliente»): el PIN del último intento de ese pedido.
  const [pinP, setPinP] = useState<{ pedido: string; pin: string } | null>(null);
  useEffect(() => { setCheck(false); setFotoV(null); setCodV(""); setSoltando(false); setNegando(false); setMotivoS(""); setFraseV(null); }, [viaje?.id, viaje?.estado]);
  // 8e · La ubicación durante la entrega. Empieza SOLO con el token que da el servidor en el paso que inicia la entrega («Voy por el pedido» o
  // «Recogí»), o al reanudarla si la app se cerró; para al marcar «Entregado» o cuando el servidor ya no tiene la entrega activa. La hoja previa
  // del permiso sale antes de que el sistema pregunte. Mientras hay entrega activa, la pantalla se queda encendida.
  const { hoja: hojaPermiso, conPermiso } = usePermiso(es), [ruta, setRuta] = useState<EstadoRuta | null>(null), [sinUbic, setSinUbic] = useState<"negado" | "sin_gps" | "no" | "pc" | null>(null);
  // 26 dic · `enOtra`: otra sesión suya comparte esta entrega; se dice en la banda, con «Compartir» para traerla aquí.
  const [enOtra, setEnOtra] = useState(false), sinUbicR = useRef(sinUbic); useEffect(() => { sinUbicR.current = sinUbic; }, [sinUbic]);
  const empezando = useRef(false); // con la hoja del permiso abierta no se pide otro token
  const iniciar = useCallback((tk: TokenRuta) => {
    setEnOtra(false); empezando.current = true;
    void guardarPrevia(tk).then(() => conPermiso("ubicacion",
      () => { void compartirRuta(tk, es).then((r) => { setSinUbic(r === "ok" ? null : r); void estadoRuta().then(setRuta); }).finally(() => { empezando.current = false; }); },
      () => { empezando.current = false; setSinUbic("no"); }));
  }, [conPermiso, es]);
  const abierta = rutas[0]?.numero ?? null;
  useEffect(() => {
    if (!abierta) { void dejarDeCompartir(); void mantenerEncendida(false); setRuta(null); setEnOtra(false); return; }
    void mantenerEncendida(true);
    let vivo = true, pidiendo = false, vuelta = 0;
    // Sola: el servidor no se la quita a otra sesión que esté compartiendo (dice `enOtra`); cuando esa lleve un rato callada, sí la da.
    // Quien no puede compartir (sin permiso, sin GPS, o dijo «Ahora no») pregunta para decir la verdad en la banda, sin llevarse el token.
    const pedir = async () => {
      if (pidiendo || empezando.current) return;
      pidiendo = true;
      const puede = sinUbicR.current === "no" ? "no" : await puedeCompartir().catch(() => "sin_gps" as const);
      const tk = vivo && !empezando.current ? await repRutaReanudar(abierta, false, rutaPrevia(abierta), puede === true, esTelefono()).catch(() => undefined) : undefined;
      pidiendo = false;
      if (tk && "token" in tk) { if (vivo) iniciar(tk); else await guardarPrevia(tk); return; }
      if (!vivo || tk === undefined) return;
      setEnOtra(!!tk); if (!tk && puede !== true) setSinUbic(puede); else if (!tk && !esTelefono()) setSinUbic("pc"); // una computadora no la toma sola: solo con «Compartir»
    };
    void estadoRuta().then(async (e) => {
      if (!vivo) return;
      setRuta(e);
      // La app se volvió a abrir con la entrega en curso y el teléfono no comparte: token nuevo (solo si la ruta sigue abierta para ti).
      if (!e.activo || e.entrega !== abierta) await pedir();
    });
    // Si este teléfono deja de compartir (otra sesión la tomó) o espera a que la otra calle, lo vuelve a preguntar cada 15 s: nunca se queda la entrega sin nadie.
    const i = setInterval(() => { void estadoRuta().then((e) => { if (!vivo) return; setRuta(e); if (e.activo) { setEnOtra(false); return; }
      if (++vuelta % 3 === 0 && !sinRed()) void pedir(); }); }, 5000);
    return () => { vivo = false; clearInterval(i); };
  }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { void mantenerEncendida(false); }, []);
  useEffect(() => { if (!toast) return; const x = setTimeout(() => setToast(""), 2600); return () => clearTimeout(x); }, [toast]);
  useEffect(() => { setCobro(false); setOtro(null); setProb(false); setErr(""); setCodRec(""); setCodCli(""); setFotoId(null); setEscr(null); setTexto(""); setRevF(REV_VACIA); }, [p]); // 9al-8 · la revisión de la ID es de ESE pedido: al cambiar de pedido se empieza de cero
  // 9w-12i1 (B6) · Antes de un paso con distancia («Llegué al lugar», «Llegué», «Nadie recibe», «Devuelto», «Nadie en el origen»), el punto de AHORA: la
  // base lo compara con el lugar (y exige que sea reciente). Sin permiso o sin GPS sigue igual: la base dice qué falta. Nunca tarda más de 9 s.
  // Revisión (Fable) · Con un viaje en curso y DESCONECTADO (otra sesión lo desconectó, o se le vencieron ofertas), la base no guarda su punto y el paso
  // diría «Conéctate» en una pantalla que no tiene ese botón (el inicio pinta el viaje): se conecta antes de mandar el punto. Al suspendido la base no lo
  // conecta y recibe su propio texto.
  const puntoAhora = () => new Promise<void>((listo) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { listo(); return; }
    const conectado = viaje && !turno.enLinea ? repConectar(true).then(() => undefined, () => undefined) : Promise.resolve();
    const t = setTimeout(listo, 9000);
    navigator.geolocation.getCurrentPosition((x) => { void conectado.then(() => repPunto(x.coords.latitude, x.coords.longitude)).catch(() => undefined).finally(() => { clearTimeout(t); listo(); }); },
      () => { clearTimeout(t); listo(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 });
  });
  // REP-1 · Sus cobros que subieron tarde (qué se decidió), y el pedido que dejó de estar en su lista: se dice, no se salta a Inicio sin explicar.
  const [cobros, setCobros] = useState<MiCobroTarde[]>([]), [formaNo, setFormaNo] = useState<FormaNo>(null);
  const traerCobros = useCallback(async () => { if (sinRed()) return; const x = await repCobrosTarde().catch(() => null); if (x) setCobros(x); }, []);
  const antesActivas = useRef(new Map<string, EntregaRep>()), [idos, setIdos] = useState<EntregaRep[]>([]), [yaCobre, setYaCobre] = useState<{ n: string; v: string } | null>(null);
  useEffect(() => {
    const van = new Set(entregas.map((x) => x.numero)), faltan = [...antesActivas.current.values()].filter((x) => !van.has(x.numero));
    antesActivas.current = new Map(entregas.filter((x) => x.status === "confirmed").map((x) => [x.numero, x]));
    setIdos((o) => [...o.filter((x) => !van.has(x.numero) && !faltan.some((f) => f.numero === x.numero)), ...faltan]);
    if (faltan.length) void traerCobros();
  }, [entregas, traerCobros]);
  // Con un pedido en la mano la pantalla se entera sola de que se lo quitaron o lo cancelaron.
  const conPedido = !!p || entregas.some((x) => x.status === "confirmed");
  useEffect(() => {
    void traerCobros();
    const i = setInterval(() => { if (document.visibilityState !== "visible" || sinRed()) return; void traerCobros(); if (conPedido) refrescar(router); }, 15000);
    return () => clearInterval(i);
  }, [conPedido, traerCobros, router]);
  // Sin señal: lo pendiente se envía al volver la señal (y cada 15 s mientras quede algo).
  const enviando = useRef(0), dicho = useRef(new Set<string>());
  const enviarCola = useCallback(async (yaMismo = false) => {
    // Un envío a la vez: el reloj, la señal que vuelve y la pantalla lo llaman a la par. Si un paso lleva más de 90 s sin respuesta, el siguiente intento sigue (el servidor no repite un paso).
    if (Date.now() - enviando.current < 90000) return;
    enviando.current = Date.now();
    const resto: Cola = [];
    let c: Cola = [];
    try {
    const todo = await leerCola();
    c = todo.filter((x) => toca(x, yaMismo)); // cada paso a su tiempo; al volver la señal o abrir la app, todos
    if (!c.length || sinRed()) { setCola(todo); return; }
    for (const x of c) {
      enviando.current = Date.now();
      try {
        // 9w-7 · Un paso de un viaje (llegué): va con la hora del teléfono de cuando se tocó; si el viaje ya no es suyo, la base lo dice y se descarta.
        // 9w-7b (M6) · Sin sesión (venció mientras no había señal) NO se descarta: se queda en la cola y se pide entrar; solo un «no» de la base lo descarta.
        // 9w-12i1 · Antes, el punto de AHORA (la base mira la geocerca con él): si ya se fue del lugar, el «no» llega en palabras y el paso se toca otra vez allí.
        // 9w-12j4 · Un «no» de DISTANCIA (ya estaba lejos del lugar al enviarse) NO se descarta: queda en la cola con lo que dijo la base, en palabras, y no se reenvía solo
        // (seguiría lejos): la persona lo reintenta desde el lugar (el viaje › «Reintentar»). Cualquier otro «no» (el viaje ya no es suyo, ya terminó) sí se descarta, diciéndolo.
        if (x.paso === "tramo" && x.a) {
          if (x.no) { resto.push(x); continue; }
          await puntoAhora(); const r = await repTramoPaso(x.numero, x.a as "at_pickup" | "at_dropoff", { hora: new Date(x.at).toISOString() });
          if (!r.ok) { if (r.sinSesion) resto.push(x); else if (r.reintentar) resto.push({ ...x, no: r.msg }); if (!r.reintentar) setErr(es ? r.msg.es : r.msg.en); }
          continue;
        }
        // Un paso solo sale del teléfono cuando el servidor dice que lo hizo o que lo guardó (o, sin efectivo, que ya no tiene remedio). Un cobro en efectivo sin remedio se queda parado y a
        // la vista (`alto`). Cualquier otro «no» se dice una vez y el paso espera su próximo intento.
        const r = await repPaso(x.numero, x.paso as PasoRep, x.efectivo, undefined, new Date(x.at).toISOString());
        if (!r.ok) {
          const m = `${numVisible(x.numero)}: ${es ? r.msg.es : r.msg.en}`, k = `${x.numero}:${x.paso}:${x.at}:${r.msg.es}`;
          if (r.guardado) { setToast(es ? "Lo guardamos: lo aclara el negocio." : "We saved it: the business will sort it out."); void traerCobros(); }
          else if (!dicho.current.has(k)) { dicho.current.add(k); setErr(r.sinSesion ? (es ? r.msg.es : r.msg.en) : m); }
          if (!r.guardado && !(r.fin && x.efectivo === undefined)) { resto.push(r.fin ? { ...x, alto: r.msg } : x); continue; }
        }
        await quitarPaso(x);
        if (r.ok && r.ruta) iniciar(r.ruta);
      } catch { resto.push(x); }
    }
    } finally { enviando.current = 0; }
    // Los viajes: lo contestado sale, y lo rechazado por distancia queda con su motivo. Solo si sigue guardado: lo que la persona cambió mientras tanto manda.
    const k = (x: Cola[number]) => `${x.numero}:${x.paso}:${x.at}`, sigue = new Set((await leerCola()).map(k)), queda = new Set(resto.map(k));
    for (const x of c) if (sigue.has(k(x)) && !queda.has(k(x))) await quitarPaso(x);
    for (const x of resto) if (sigue.has(k(x))) await ponerPaso(x.no || x.alto ? x : conEspera(x));
    setCola(await leerCola());
    if (resto.length < c.length) refrescar(router);
  }, [router, iniciar, es, traerCobros]);
  // 8a · En la app: lo pendiente y las entregas del turno quedan en el teléfono para abrir sin señal (/repartidor/sin-conexion).
  useEffect(() => { void guardarTurno(entregas, es, tz); }, [entregas, es, tz]);
  const alAbrir = useRef(true);
  useEffect(() => {
    void enviarCola(alAbrir.current); alAbrir.current = false;
    const on = () => void enviarCola(true); const quitar = alCambiarRed((r) => { if (r) on(); });
    const vuelve = () => { if (document.visibilityState === "visible") on(); }, i = setInterval(() => void enviarCola(), 15000);
    document.addEventListener("visibilitychange", vuelve);
    return () => { quitar(); document.removeEventListener("visibilitychange", vuelve); clearInterval(i); };
  }, [enviarCola]);
  // 9w-7 · «¿Sigues ahí?»: mientras está conectado, el teléfono manda su ÚLTIMO punto cada 30 s (la base guarda solo ese, sin historial) y la pantalla
  // pregunta por ofertas nuevas cada 8 s (además del aviso). Sin conexión no manda nada; sin permiso de ubicación, lo dice.
  useEffect(() => {
    if (!turno.enLinea || !turno.perfil) return;
    let vivo = true;
    const mandar = () => {
      if (sinRed() || typeof navigator === "undefined" || !navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition((x) => { if (vivo) { setSinUbic(null); void repPunto(x.coords.latitude, x.coords.longitude).catch(() => undefined); } }, () => { if (vivo) setSinUbic("negado"); }, { maximumAge: 20000, timeout: 10000 });
    };
    mandar();
    const i = setInterval(mandar, 30000);
    // 9w-12b · El latido (aunque no haya permiso de ubicación): si la app se cierra sin decirlo, el barrido la desconecta pasado el plazo. Si ya la
    // desconectó, la pantalla se vuelve a pintar («Conectarme»).
    const latir = () => { if (!sinRed()) void repLatido().then((r) => { if (vivo && r.ok && r.enLinea === false) refrescar(router); }).catch(() => undefined); };
    latir();
    const j = setInterval(latir, 60000);
    return () => { vivo = false; clearInterval(i); clearInterval(j); };
  }, [turno.enLinea, turno.perfil]); // eslint-disable-line react-hooks/exhaustive-deps
  const buscando = turno.enLinea && !viaje && !p && t === "inicio";
  useEffect(() => {
    if (!buscando) return;
    const i = setInterval(() => { if (document.visibilityState === "visible" && !sinRed()) refrescar(router); }, 8000);
    return () => clearInterval(i);
  }, [buscando]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (f: () => Promise<{ ok: boolean; msg?: { es: string; en: string } }>, ok: string, luego?: () => void) => start(async () => {
    setErr("");
    const r = await f().catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(r.msg ? (es ? r.msg.es : r.msg.en) : E2("No se pudo.", "Could not.")); return; }
    if (ok) setToast(ok); luego?.(); refrescar(router);
  });
  const paso = (numero: string, ps: PasoRep, ok: string, efectivo?: number, prueba?: { codigo?: string; foto?: string }) => {
    const guardar = async () => { setCola(await reemplazarPaso({ numero, paso: ps, efectivo, at: Date.now() })); /* el mismo paso tocado otra vez cambia lo guardado, no lo repite */ setToast(E2("Sin señal: se guardó y se envía solo.", "No signal: saved, it sends on its own.")); };
    // 9n · Un paso con código o foto necesita señal: el servidor los revisa en el momento.
    if (sinRed() && (prueba?.codigo || prueba?.foto)) { setErr(E2("Necesitas señal para revisar el código o la foto. Muévete a donde haya señal.", "You need signal to check the code or photo. Move to where there is signal.")); return; }
    if (sinRed()) { void guardar(); return; }
    start(async () => {
      setErr("");
      try {
        const r = await repPaso(numero, ps, efectivo, prueba, new Date().toISOString());
        // Hecho o guardado: si el mismo paso esperaba en el teléfono, ya no hace falta.
        if (r.ok || r.guardado) { for (const x of await leerCola()) if (x.numero === numero && x.paso === ps) await quitarPaso(x); setCola(await leerCola()); }
        if (!r.ok && r.guardado) { setCobro(false); setYaCobre(null); setToast(E2("Lo guardamos: lo aclara el negocio.", "We saved it: the business will sort it out.")); void traerCobros(); refrescar(router); return; }
        if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
        if (r.ruta) iniciar(r.ruta); // el paso que inicia la entrega: el teléfono empieza a compartir
        if (ps === "entregado") { vibrar("hecho"); if (rutas.length <= 1) void dejarDeCompartir(); }
        setToast(ok); setCobro(false); refrescar(router);
      } catch {
        if (prueba?.codigo || prueba?.foto) { setErr(E2("Se cortó la señal y no sabemos si quedó. Vuelve a tocarlo cuando tengas señal.", "The signal dropped and we don't know if it went through. Tap it again when you have signal.")); return; }
        await guardar();
      }
    });
  };

  const B: Bloque[] = [];
  const cuenta = { nombre, tel, equipos, terminos, perfil, papeles, pagos, calif, altaOn };
  // 9w-7 · Quien reparte solo como independiente de To'Latino no tiene equipo de negocio, pero sí turno: con un equipo O con una fuente hay app (la barra de
  // abajo y el inicio). Con «Unirme a un negocio con un código» abierto, no: sale el formulario del código. (9w-7b, M8: ya no se arma un equipo falso con
  // id «»; nada manda el id de una fila que no existe.)
  const hayFuentes = turno.fuentes.length > 0;
  // 9w-8 · También con un perfil de repartidor aunque todavía no tenga de dónde recibir (en trámite como independiente): necesita Cuenta (documentos, cobros).
  const conApp = !unir && (equipos.length > 0 || hayFuentes || turno.perfil);
  // 9w-7 · Conectarse (la hoja previa del permiso de ubicación, una vez; sin ubicación igual se conecta, y lo dice) y las fuentes.
  const conectar = () => void conPermiso("ubicacion", () => run(() => repConectar(true), E2("Conectado. Buscando pedidos.", "Online. Looking for orders."), () => { void avisos.ofrecer(); }),
    () => { setSinUbic("no"); run(() => repConectar(true), E2("Conectado. Buscando pedidos.", "Online. Looking for orders.")); });
  const desconectar = () => run(() => repConectar(false), E2("Desconectado.", "Offline."));
  // 9w-7 · Un paso del viaje. «Llegué» se guarda sin señal y se envía solo (con la hora del teléfono); recoger, entregar y devolver necesitan señal: el
  // servidor revisa la foto y el código en el momento. «Aceptar» una oferta tampoco se encola.
  const sinSenalMsg = E2("Necesitas señal para este paso: el servidor revisa la foto o el código. Muévete a donde haya señal.", "You need signal for this step: the server checks the photo or code. Move to where there is signal.");
  const CON_DISTANCIA: PasoViaje[] = ["at_pickup", "at_dropoff", "returning", "returned"];
  const pasoViaje = (a: PasoViaje) => {
    if (!viaje) return;
    const v = viaje, cola = a === "at_pickup" || a === "at_dropoff", hora = new Date().toISOString();
    const guardar = async () => { await ponerPaso({ numero: v.id, paso: "tramo" as const, a, at: Date.now() }); setCola(await leerCola()); setToast(E2("Sin señal: se guardó y se envía solo.", "No signal: saved, it sends on its own.")); };
    if (sinRed()) { if (cola) void guardar(); else setErr(sinSenalMsg); return; }
    start(async () => {
      setErr("");
      if (a === "delivered" && v.modo === "hand") {
        const c = await repTramoCodigo(v.id, codV).catch(() => null);
        if (!c) { setErr(sinSenalMsg); return; }
        if (!c.ok) { setErr(es ? c.msg.es : c.msg.en); return; }
      }
      if (CON_DISTANCIA.includes(a)) await puntoAhora();
      // La revisión de lo que lleva: un envío declara UNA cosa (shipments.what, la fila «Lo que llevas»); se manda lo que la persona marcó de esa lista.
      const piezas = [v.que];
      const r = await repTramoPaso(v.id, a, { bolsa: a === "picked_up" ? { revisados: check ? piezas.length : 0, total: piezas.length } : null, hora: cola ? hora : null }).catch(() => null);
      if (!r) { if (cola) await guardar(); else setErr(sinSenalMsg); return; }
      if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); refrescar(router); return; }
      if (a === "delivered" || a === "returned") { vibrar("hecho"); router.push(`/repartidor?v=${v.id}`); }
      setToast(a === "at_pickup" ? E2("Avisamos que llegaste.", "We told them you arrived.") : a === "picked_up" ? E2("Recogido. Ahora, a entregar.", "Picked up. Now, deliver it.") : a === "at_dropoff" ? E2("Avisamos que llegaste.", "We told them you arrived.")
        : a === "returning" ? E2("Avisamos que nadie recibió. Llévalo de vuelta.", "We told them no one was there. Take it back.") : a === "returned" ? E2("Devuelto. Gracias.", "Returned. Thanks.") : E2("Entregado. Gracias.", "Delivered. Thanks."));
      refrescar(router);
    });
  };
  // 9w-12j4 · Un «Llegué» que se envió ya lejos del lugar se quedó en la cola con lo que dijo la base (x.no): «Reintentar» lo saca de la cola y lo toca otra vez desde donde
  // está la persona (punto fresco de ahora, hora de ahora): si sigue lejos, el «no» vuelve a salir en palabras y el paso queda abierto para tocarlo allí.
  const colaNo = viaje ? cola.find((x) => x.numero === viaje.id && x.paso === "tramo" && x.no)?.no ?? null : null;
  const reintentarViaje = () => { if (viaje) reintentarCola(viaje.id); };
  // 9w-12j4 (revisión de Opus) · El de un viaje que ya NO es el de la pantalla (lo canceló el equipo, se soltó, o hay otro en curso): abrir ?v= no lo muestra
  // (miViaje solo da los suyos en curso) y el aviso quedaba para siempre. Se reintenta desde aquí, igual que el del viaje: la base dice si sigue siendo suyo; si no,
  // se descarta diciéndolo; si sigue lejos, vuelve a la cola con lo que dijo.
  const reintentarCola = (numero: string) => {
    void (async () => {
      const c = await leerCola(), x = c.find((y) => y.numero === numero && y.paso === "tramo" && y.no);
      if (!x?.a) return;
      await quitarPaso(x); setCola(await leerCola());
      if (viaje && viaje.id === numero) { pasoViaje(x.a as PasoViaje); return; }
      const volver = async (y: Cola[number]) => { await ponerPaso(y); setCola(await leerCola()); };
      if (sinRed()) { await volver(x); setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
      start(async () => {
        setErr("");
        await puntoAhora();
        const r = await repTramoPaso(numero, x.a as "at_pickup" | "at_dropoff", { hora: new Date().toISOString() }).catch(() => null);
        if (!r) { await volver(x); setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
        if (!r.ok) { if (r.sinSesion) await volver(x); else if (r.reintentar) await volver({ ...x, no: r.msg }); setErr(es ? r.msg.es : r.msg.en); return; }
        setToast(E2("Avisamos que llegaste.", "We told them you arrived.")); router.push(`/repartidor?v=${numero}`); refrescar(router);
      });
    })();
  };
  const tomarFotoViaje = (f: File | null | undefined) => {
    if (!f || !viaje) return;
    const tipo = viaje.estado === "at_pickup" ? "recogida" : viaje.estado === "at_dropoff" ? "puerta" : "devuelto";
    setSubV(true); setErr("");
    const mal = () => { setSubV(false); setErr(E2("No se pudo subir la foto. Revisa tu señal.", "Could not upload the photo. Check your signal.")); };
    void subirFotoViaje(viaje.id, f).then(async (r) => {
      if (!r.ok || !r.id) { setSubV(false); setErr(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto. Revisa tu señal.", "Could not upload the photo. Check your signal.")); return; }
      const g = await repTramoPrueba(viaje.id, tipo, r.id).catch(() => null);
      setSubV(false);
      if (!g) { mal(); return; }
      if (!g.ok) { setErr(es ? g.msg.es : g.msg.en); return; }
      setFotoV(r.id); setToast(E2("Foto lista.", "Photo ready."));
    }, mal);
  };
  // 9w-12i1 · Escribir (frase fija) y «Llamar» desde el viaje: cada uno queda como intento de contacto (la base lo exige para «Nadie recibe»).
  const escribirViaje = () => viaje && fraseV && run(() => repTramoEscribir(viaje.id, fraseV), E2("Le llegó en la app.", "They got it in the app."), () => setFraseV(null));
  // 7 dic · Primero el marcador y la recarga DESPUÉS (al volver a la app, o a los 2 s): en Safari (iPhone, iPad) `refrescar(router)` justo antes de
  // `tel:` cortaba la recarga y la página entera se volvía a cargar, y el PIN de la llamada desaparecía (rojo de la programada de anchos,
  // corrida 47733040182). Guardián telSinRecargaAntes.
  const marcar = (numero: string) => {
    window.location.href = `tel:${numero}`;
    let hecho = false;
    const al = () => { if (hecho || document.visibilityState !== "visible") return; hecho = true; document.removeEventListener("visibilitychange", al); refrescar(router); };
    document.addEventListener("visibilitychange", al);
    setTimeout(al, 2000);
  };
  const llamarViaje = (quien: string) => viaje && start(async () => {
    setErr("");
    const r = await repTramoLlamar(viaje.id, quien).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    setPinV({ tramo: viaje.id, pin: r.pin });
    marcar(r.numero);
  });
  const llamarPedido = (numero: string) => start(async () => {
    setErr("");
    const r = await repPedidoLlamar(numero).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    setPinP({ pedido: numero, pin: r.pin });
    marcar(r.numero);
  });
  const nadieOrigen = () => viaje && start(async () => {
    setErr("");
    if (sinRed()) { setErr(sinSenalMsg); return; }
    const v = viaje;
    await puntoAhora();
    const r = await repTramoPaso(v.id, "returned", { nadieOrigen: true }).catch(() => null);
    if (!r) { setErr(sinSenalMsg); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); refrescar(router); return; }
    vibrar("hecho"); setToast(E2("Lo dejaste en la puerta. Nuestro equipo lo revisa.", "You left it at the door. Our team reviews it.")); router.push(`/repartidor?v=${v.id}`); refrescar(router);
  });
  const soltarViaje = () => viaje && run(() => repTramoSoltar(viaje.id, motivoS, new Date().toISOString()), E2("Lo soltaste. Se lo ofrecemos a otra persona.", "You released it. We offer it to someone else."), () => { setSoltando(false); router.push("/repartidor"); });
  // 9w-12k3 (B-2) · «No puedo recogerlo»: en vivo (no se encola: cancela el envío y lo ve soporte); a la lista de viajes al terminar.
  const negarViaje = () => viaje && run(() => repTramoNegarse(viaje.id, motivoS), E2("Listo. Cancelamos el envío y soporte lo revisa contigo.", "Done. We canceled the delivery and support reviews it with you."), () => { setNegando(false); router.push("/repartidor"); });
  // 9w-7 · Las ofertas (de viajes y de pedidos del negocio) pasan por UN solo pintor, bloquesOferta: pago, millas y zona SIEMPRE a la vista.
  const vistas: OfertaVista[] = [...ofertasViaje.map((o) => ofertaDeViaje(o, E2)), ...ofertas.map((o) => ofertaDePedido(o, E2))];
  const aceptarOferta = (o: OfertaVista) => start(async () => {
    setErr("");
    if (sinRed()) { setErr(E2("Para aceptar un pedido necesitas conexión.", "You need a connection to accept an order.")); return; }
    const r = await (o.clase === "viaje" ? repTramoAceptar(o.id) : repOfertaAceptar(o.id)).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); refrescar(router); return; }
    if (o.clase === "pedido") { if (r.ruta) iniciar(r.ruta); setToast(E2("Es tuyo. El negocio ya sabe que vas por él.", "It is yours. The business knows you are on the way.")); router.push(`/repartidor?p=${ofertas.find((x) => x.id === o.id)?.numero ?? ""}`); }
    else { setToast(E2("Es tuyo. Ve a recogerlo.", "It is yours. Go pick it up.")); router.push("/repartidor"); }
    refrescar(router);
  });
  const contestarPase = (x: PaseRep, tengo: boolean) => start(async () => {
    setErr("");
    if (sinRed()) { setErr(E2("Para confirmarlo necesitas conexión.", "You need a connection to confirm it.")); return; }
    const r = await repPaseResponder(x.id, tengo).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); refrescar(router); return; }
    if (tengo) { if (r.ruta) iniciar(r.ruta); setToast(E2("Es tuyo. Ya lo saben el negocio y el cliente.", "It is yours. The business and the customer know.")); router.push(`/repartidor?p=${x.numero}`); }
    else setToast(E2("Listo. El negocio ya lo sabe.", "Done. The business knows."));
    refrescar(router);
  });
  const rechazarOferta = (o: OfertaVista) => start(async () => {
    setErr("");
    const r = await (o.clase === "viaje" ? repTramoRechazar(o.id, motivoR) : repOfertaRechazar(o.id, motivoR)).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); refrescar(router); return; }
    setToast(E2("Rechazada.", "Declined.")); setRechazando(null); setMotivoR(""); refrescar(router);
  });
  // 9n · La foto de la entrega: se toma con la cámara del teléfono, se sube privada y queda lista para «Entregado».
  const tomarFoto = (numero: string, f: File | null | undefined) => {
    if (!f) return;
    setSubiendo(true); setErr("");
    const puerta = paraNadie.current;
    void subirFotoEntrega(numero, f).then((r) => { setSubiendo(false); if (r.ok && r.id) { (puerta ? setFotoN : setFotoId)(r.id); setToast(E2("Foto lista.", "Photo ready.")); } else setErr(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto. Revisa tu señal.", "Could not upload the photo. Check your signal.")); },
      () => { setSubiendo(false); setErr(E2("No se pudo subir la foto. Revisa tu señal.", "Could not upload the photo. Check your signal.")); });
  };
  const activas = entregas.filter((x) => x.status === "confirmed"), hechas = entregas.filter((x) => x.status === "done");
  const colaEsperan = cola.filter((x) => !x.no && !x.alto), colaRechazados = cola.filter((x) => x.no);
  if (colaEsperan.length) B.push({ type: "note", tone: "warn", icon: "wifi", t: E2(`Sin señal: ${colaEsperan.length} ${colaEsperan.length === 1 ? "paso espera" : "pasos esperan"} enviarse. Se envían solos al volver la señal.`, `No signal: ${colaEsperan.length} ${colaEsperan.length === 1 ? "step is" : "steps are"} waiting. They send on their own when signal returns.`) });
  // REP-1 · Lo parado y lo que subió tarde, arriba: es dinero suyo o del negocio.
  B.push(...bloquesParados({ E2, es, cola, quitar: (n, at) => { void quitarParado(n, at).then(setCola); } }));
  const enviarNo = (f: { id: string; nota: string }) => run(async () => { const r = await repCobroDesacuerdo(f.id, f.nota); if (r.ok) { setFormaNo(null); await traerCobros(); } return r; }, E2("Enviado al equipo.", "Sent to the team."));
  if (p ? true : t === "inicio" || t === "pedidos") B.push(...bloquesMisCobros({ E2, filas: p ? cobros.filter((x) => x.numero === p) : cobros, forma: formaNo, set: setFormaNo, pend, enviar: enviarNo }));
  // Pedido que dejó de estar en su lista (quitado, cancelado o cerrado): qué pasó y, si era en efectivo y ya lo había cobrado, decirlo.
  const fuera = (n: string, x: EntregaRep | null) => {
    const porAclarar = cobros.some((k) => k.numero === n && k.estado === "abierto"), enCola = cola.some((k) => k.numero === n && k.paso === "entregado" && !k.alto);
    B.push({ type: "note", tone: "warn", icon: "warning", t: E2(`El pedido ${numVisible(n)} ya no es tuyo: el negocio te lo quitó, se canceló o lo cerraron. Si lo tienes contigo, habla con el negocio antes de entregarlo o cobrarlo.`, `Order ${numVisible(n)} is no longer yours: the business took it off your list, it was cancelled or it was closed. If you have it with you, talk to the business before delivering or charging it.`) });
    if (!x || x.efectivo == null || porAclarar || enCola) return;
    if (yaCobre?.n !== n) { B.push({ type: "acts", items: [{ l: E2("Ya lo había cobrado", "I had already collected it"), v: "secondary", icon: "dollar", onClick: () => setYaCobre({ n, v: textoDeCentavos(x.efectivo!) }) }] }); return; }
    const tope = topeEfectivo(x.efectivo), cents = centavosDe(yaCobre.v), l = leerDinero(yaCobre.v, tope), vale = Number.isSafeInteger(cents) && l.ok;
    B.push(cajaDinero(E2, { k: E2("¿CUÁNTO TE QUEDASTE EN TOTAL, YA DADO EL CAMBIO?", "HOW MUCH DID YOU KEEP IN TOTAL, AFTER GIVING CHANGE?"), val: yaCobre.v, onChange: (v: string) => setYaCobre({ n, v }), cero: true, ...tope }));
    B.push({ type: "acts", items: [{ l: vale ? E2(`Cobré ${money(cents)} · Entregado`, `Collected ${money(cents)} · Delivered`) : E2("Escribe cuánto te dieron", "Type how much you got"), v: "primary", icon: "check", off: pend || !vale, onClick: () => paso(n, "entregado", E2("Entregado. Gracias.", "Delivered. Thanks."), cents) },
      { l: E2("Volver", "Back"), v: "secondary", onClick: () => setYaCobre(null) }] });
  };
  if (!p && (t === "inicio" || t === "pedidos")) for (const x of idos) fuera(x.numero, x);
  // 9w-12j4 · Un «Llegué» guardado sin señal que se envió ya lejos del lugar: no se perdió; se dice por qué (lo que dijo la base) y se abre su viaje para reintentarlo allí.
  for (const x of colaRechazados.filter((y) => !(viaje && viaje.id === y.numero))) { B.push({ type: "note", tone: "warn", icon: "warning", t: x.no ? (es ? x.no.es : x.no.en) : "" }); B.push({ type: "acts", items: [{ l: E2("Ver el viaje y reintentar", "See the trip and retry"), v: "secondary", icon: "pin", off: pend, onClick: () => reintentarCola(x.numero) }] }); }
  const TAG: Record<string, [string, string]> = { accepted: [E2("POR RECOGER", "TO PICK UP"), "neutral"], preparing: [E2("EN COCINA", "COOKING"), "neutral"], ready: [E2("LISTO PARA RECOGER", "READY"), "action"], on_the_way: [E2("EN CAMINO", "ON THE WAY"), "action"], delivered: [E2("ENTREGADO", "DELIVERED"), "signal"] };
  const fila = (x: EntregaRep): Fila => ({ key: x.numero, icon: x.status === "done" ? "check" : "truck", t: `${numVisible(x.numero)} · ${x.calle ?? E2("Sin dirección", "No address")}`,
    s: `${x.encargo ? `${x.encargo.pedido ? E2("Pedido", "Order") : E2("Encargo", "Special order")} · ${E2(franjaRepTexto(x.encargo).es, franjaRepTexto(x.encargo).en)} · ` : ""}${x.negocio.nombre} · ${x.cliente}${x.cobroPorAclarar ? ` · ${E2("no cobres", "do not collect")}` : x.efectivo != null ? ` · ${x.status === "done" ? `${E2("cobraste", "you collected")} ${money(x.cobrado ?? x.efectivo)}` : `${E2("cobrar", "collect")} ${money(x.efectivo)}`}` : x.sinCobrar ? E2(" · con tarjeta", " · by card") : x.pagado ? E2(" · pagado", " · paid") : ""}`,
    tag: (TAG[x.status === "done" ? "delivered" : x.stage] ?? TAG.accepted!)[0], tone: (TAG[x.status === "done" ? "delivered" : x.stage] ?? TAG.accepted!)[1], chev: true, onClick: () => ir(`?p=${x.numero}`),
    bd: x.status === "confirmed" ? "1.5px solid var(--tl-ink)" : undefined });

  const det = p ? entregas.find((x) => x.numero === p) ?? null : null;
  const sal = s ? salidas.find((x) => x.run === s) ?? null : null;
  const nmB = (b: { es: string; en: string } | null) => (b ? (es ? b.es : b.en || b.es) : "");
  const filaS = (x: SalidaC): Fila => { const n = x.pasajeros.reduce((a, q) => a + q.adultos + q.ninos, 0), sub = x.pasajeros.filter((q) => q.abordo === "boarded").reduce((a, q) => a + q.adultos + q.ninos, 0);
    return { key: x.run, icon: "truck", t: `${hora(x.m)} · ${nmB(x.svc)}`, s: `${x.negocio} · ${n} ${n === 1 ? E2("pasajero", "passenger") : E2("pasajeros", "passengers")}${sub ? E2(` · ${sub} abordaron`, ` · ${sub} boarded`) : ""}`,
      tag: x.st === "departed" ? E2("EN CAMINO", "ON THE WAY") : x.tarde != null ? E2(`TARDE · ${hora(x.tarde)}`, `LATE · ${hora(x.tarde)}`) : x.dia === hoyNY().en(tz) ? E2("HOY", "TODAY") : E2("MAÑANA", "TOMORROW"),
      tone: x.st === "departed" ? "signal" : x.tarde != null ? "action" : "neutral", chev: true, onClick: () => ir(`?s=${x.run}`) }; };
  // 8i · 9b-1 · Mi cuenta (idioma, privacidad y Borrar mi cuenta), «Reportar un problema de la app» e «Ir a To’Latino»: en Perfil y TAMBIÉN sin
  // equipo (quien todavía no entra a uno, o salió del último, no tiene barra de abajo ni Perfil; sin esto no llegaba a borrar su cuenta desde la
  // app: Apple 5.1.1(v), guardián borrarCuentaEnCadaApp).
  // 9w-con · El alta del independiente (alta-bloques.ts, aprobada con «Ok todas»): el paso en que va, el vehículo, el archivo a subir. Todo lo decide el servidor
  // (reparto.independientes de la ciudad, los papeles, el aviso y el banco); aquí solo se muestra y se llama.
  const [pa, setPa] = useState<string | null>(null), [saltarAlta, setSaltarAlta] = useState(false);
  const [vf, setVf] = useState<VehiculoForm>({ tipo: perfil?.vehiculo ?? "moto", marca: "", modelo: "", anio: "", color: "", placa: "", bolsa: false, nombre: perfil?.nombre ?? nombre });
  const [sf, setSf] = useState<{ archivo: File | null; vence: string; hecho: boolean; error: { es: string; en: string } | null; subiendo: boolean }>({ archivo: null, vence: "", hecho: false, error: null, subiendo: false });
  const archivoRef = useRef<HTMLInputElement>(null);
  const irAlta = (x: string) => { setErr(""); setSf({ archivo: null, vence: "", hecho: false, error: null, subiendo: false }); if (x === "inicio") { setPa(null); ir(""); } else if (x === "soporte") router.push("/soporte"); else setPa(x); };
  const abrirEnlace = (f: () => Promise<{ ok: true; enlace: string } | { ok: false; msg: { es: string; en: string } }>) => start(async () => {
    setErr(""); const r = await f().catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    // El simulador del sandbox (sin proveedor real) no tiene página: la dirección es de nuestra API y la pantalla ofrece sus botones (simularAntecedentes).
    if (r.enlace.startsWith("/api/repartidor/antecedentes/simulador")) { setPa("antecedentes"); refrescar(router); return; }
    window.location.assign(r.enlace);
  });
  const simularAntecedentes = (res: "clear" | "consider") => start(async () => {
    setErr(""); if (!simInv) return;
    const r = await fetch(`/api/repartidor/antecedentes/simulador?inv=${encodeURIComponent(simInv)}&resultado=${res}`, { method: "POST", credentials: "same-origin" }).catch(() => null);
    if (!r?.ok) { setErr(E2("No se pudo simular. Intenta otra vez.", "Could not simulate. Try again.")); return; }
    refrescar(router);
  });
  const subirDoc = async (tipo: TipoDocA) => {
    if (!sf.archivo) return;
    setSf((x) => ({ ...x, subiendo: true, error: null }));
    try {
      const fd = new FormData(); fd.append("tipo", tipo); fd.append("vence", sf.vence); fd.append("documento", sf.archivo);
      const r = await fetch("/api/repartidor/documento", { method: "POST", body: fd, credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; mensaje?: { es: string; en: string } } | null;
      if (r.ok && j?.ok) { setSf((x) => ({ ...x, subiendo: false, hecho: true })); refrescar(router); return; }
      setSf((x) => ({ ...x, subiendo: false, error: j?.mensaje ?? { es: "No se pudo subir. Revisa tu señal y prueba otra vez.", en: "Could not upload. Check your signal and try again." } }));
    } catch { setSf((x) => ({ ...x, subiendo: false, error: { es: "No se pudo subir. Revisa tu señal y prueba otra vez.", en: "Could not upload. Check your signal and try again." } })); }
  };
  const estadoAlta = (perfil && perfil.estado !== "none" ? perfil.estado : perfil ? "applying" : "none") as "none" | "applying" | "review" | "active" | "paused" | "suspended";
  const docDe = (k: string) => papeles?.documentos.find((d) => d.tipo === k);
  const pantallaAlta = (): Bloque[] | null => {
    if (!altaOn) return null;
    const volver = () => setPa(null);
    const dAlta = { estado: estadoAlta, papeles, pagos };
    if (pa === "vehiculo") return bloquesVehiculo({ E2, v: vf, set: (x) => setVf((y) => ({ ...y, ...x })), volver, seguir: () => run(() => repAltaVehiculo(vf), "", () => { setPa(null); ir("?t=perfil&c=docs"); }) });
    if (pa?.startsWith("subir:")) { const tipo = pa.slice(6) as TipoDocA;
      return bloquesSubir({ E2, f: { tipo, archivo: sf.archivo?.name ?? null, vence: sf.vence } as SubirForm, error: sf.error, subiendo: sf.subiendo, hecho: sf.hecho, set: (x) => setSf((y) => ({ ...y, vence: x.vence ?? y.vence, error: null })), volver: () => irAlta(docDe(tipo) ? `doc:${tipo}` : "docs"),
        elegir: () => archivoRef.current?.click(), subir: () => { void subirDoc(tipo); }, siguiente: () => { setPa(null); ir("?t=perfil&c=docs"); } }); }
    if (pa?.startsWith("doc:")) { const d = docDe(pa.slice(4)); if (d) return bloquesDocDetalle({ E2, es, d, volver: () => { setPa(null); }, ver: () => abrirEnlace(() => repDocumentoVer(d.id)), subirNuevo: () => irAlta(`subir:${d.tipo}`) }); }
    if (pa === "aviso" && aviso) return bloquesAviso({ E2, es, aviso, volver, seguir: () => setPa("autorizo") });
    if (pa === "autorizo" && aviso) return bloquesAutorizo({ E2, version: aviso.version, pend, volver, leerOtraVez: () => setPa("aviso"), autorizo: () => abrirEnlace(() => repAntecedentesAutorizo(aviso.version)) });
    if (pa === "antecedentes" && papeles?.antecedentes) return bloquesAntecedentes({ E2, es, b: papeles.antecedentes, volver, simulador: !!simInv, simular: simularAntecedentes, pend, continuar: () => (papeles.antecedentes?.estado === "invited" ? abrirEnlace(repAntecedentesEnlace) : setPa("aviso")), soporte: () => router.push("/soporte") });
    if (pa === "banco") return bloquesBancoAlta({ E2, pend, volver, conectar: () => abrirEnlace(repCuentaPagos) });
    if (pa === "impuestos") return bloquesImpuestos({ E2, cuenta: !!pagos?.cuenta, volver, stripe: () => (pagos?.cuenta ? abrirEnlace(repCuentaPagos) : setPa("banco")), viajes: () => { setPa(null); ir("?t=ganancias&c=viajes"); }, soporte: () => router.push("/soporte") });
    if (pa === "docs" && papeles) return bloquesDocsLista({ E2, es, p: papeles, volver, ir: irAlta });
    if (pa) return null;
    if (!conApp && !det && (saltarAlta || unir)) return bloquesUnirme({ E2, nombre, tel: tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3"), cod, veh, invit, textoTerminos: invit ? textoTerminos(E2, invit.terminos) : "", pend, setCod: (v) => setCod(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)), setVeh,
      volver: () => { setUnir(false); setSaltarAlta(false); }, entrar: () => run(() => repAceptar(cod, veh), E2("Listo: ya eres parte del equipo.", "Done: you are on the team."), () => setUnir(false)) });
    if (!conApp && !det) return bloquesAlta({ E2, es, d: dAlta, ir: irAlta, volver: () => setSaltarAlta(true) });
    if (t === "perfil" && c === "docs") return estadoAlta === "active" && papeles ? bloquesDocsLista({ E2, es, p: papeles, volver: () => ir("?t=perfil"), ir: irAlta }) : bloquesAlta({ E2, es, d: dAlta, ir: irAlta, volver: () => ir("?t=perfil") });
    return null;
  };
  const altaB = pantallaAlta();
  const filasCuenta: Fila[] = [
    { icon: "language", t: E2("Idioma y cuenta", "Language and account"), s: E2("Mi cuenta de To’Latino: idioma, privacidad y borrar tu cuenta.", "My To’Latino account: language, privacy and deleting your account."), onClick: () => router.push("/cuenta/ajustes") },
    // 8f · Reportar un problema de la APP (no de una entrega: ese va al negocio desde el pedido). Lo ve el equipo de To’Latino.
    { icon: "warning", t: E2("Reportar un problema de la app", "Report an app problem"), s: E2("Algo no funciona en la app: lo ve el equipo de To’Latino.", "Something is not working in the app: the To’Latino team sees it."), onClick: () => router.push("/soporte/reportar") },
    { icon: "home", t: E2("Ir a To’Latino", "Go to To’Latino"), onClick: () => router.push("/") },
  ];
  if (altaOn && perfil) filasCuenta.unshift({ icon: "law", t: E2("Impuestos", "Taxes"), s: E2("Tus formularios y lo que te toca reportar.", "Your forms and what you have to report."), chev: true, onClick: () => setPa("impuestos") });
  if (altaB) {
    B.push(...altaB);
    if (!conApp && !det && !pa) B.push({ type: "rows", items: filasCuenta });
  } else if (sal) {
    // Chofer · la salida: pasajeros con Abordó / No llegó; Va tarde · Salió · Llegó (los mismos pasos del panel).
    const x = sal;
    B.push({ type: "head", eye: `${x.negocio.toUpperCase()} · ${E2("SALIDA", "DEPARTURE")}`, t: `${hora(x.m)} · ${nmB(x.svc)}`, s: [nmB(x.from), nmB(x.to)].filter(Boolean).join(" → "), onBack: () => ir("") });
    if (x.tarde != null) B.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Sale a las ${hora(x.tarde)}: los pasajeros ya lo saben.`, `Leaves at ${hora(x.tarde)}: passengers already know.`) });
    B.push(x.pasajeros.length ? { type: "rows", k: E2("PASAJEROS", "PASSENGERS"), items: x.pasajeros.map((q): Fila => ({ key: q.numero, icon: "users",
      t: `${q.quien} · ${q.adultos + q.ninos}`, s: `${q.numero}${q.ninos ? E2(` · ${q.ninos} niño${q.ninos > 1 ? "s" : ""}`, ` · ${q.ninos} child${q.ninos > 1 ? "ren" : ""}`) : ""}${q.nino ? E2(" · asiento de niño", " · child seat") : ""}${q.maletas ? E2(` · ${q.maletas} maleta extra`, ` · ${q.maletas} extra bag`) : ""}`,
      tag: q.abordo === "boarded" ? E2("ABORDÓ", "BOARDED") : q.abordo === "noshow" ? E2("NO LLEGÓ", "NO-SHOW") : undefined, tone: q.abordo === "boarded" ? "signal" : "danger", chev: false,
      acts: x.st === "scheduled" ? [{ l: E2("Abordó", "Boarded"), v: q.abordo === "boarded" ? "primary" : "secondary", icon: "check", onClick: () => run(() => choferAbordoAccion(x.run, q.numero, true), E2("Abordó.", "Boarded.")) },
        { l: E2("No llegó", "No-show"), v: "secondary", icon: null, onClick: () => run(() => choferAbordoAccion(x.run, q.numero, false), E2("No llegó.", "No-show.")) }] : undefined })) }
      : { type: "empty", icon: "users", t: E2("Sin pasajeros de la app", "No app passengers"), s: E2("Los vendidos en la oficina no salen aquí.", "Office sales do not show here.") });
    if (x.st === "scheduled") {
      B.push({ type: "acts", items: [{ l: E2("Salió", "It left"), v: "primary", icon: "truck", off: pend, onClick: () => run(() => choferPasoAccion(x.run, "salio"), E2("Listo: los pasajeros saben que va en camino.", "Done: passengers know it is on the way.")) }] });
      B.push({ type: "chips", k: E2("¿VA TARDE?", "RUNNING LATE?"), help: E2("A CADA PASAJERO LE LLEGA LA HORA NUEVA", "EVERY PASSENGER GETS THE NEW TIME"), items: [10, 15, 20, 30, 45, 60].map((m) => ({ l: `${m} min`, v: "filter", onClick: () => run(() => choferPasoAccion(x.run, "tarde", m), E2("Avisamos la hora nueva.", "We sent the new time.")) })) });
    }
    if (x.st === "departed") B.push({ type: "acts", items: [{ l: E2("Llegó", "Arrived"), v: "primary", icon: "check", off: pend, onClick: () => run(() => choferPasoAccion(x.run, "llego"), E2("Listo: viaje terminado.", "Done: trip finished."), () => ir("")) }] });
  } else if (p && !det && conApp) {
    B.push({ type: "head", eye: E2("PEDIDO", "ORDER"), t: `${E2("Pedido", "Order")} ${numVisible(p)}`, onBack: () => ir("") });
    if (err) B.push({ type: "note", tone: "danger", icon: "warning", t: err });
    fuera(p, idos.find((x) => x.numero === p) ?? null);
  } else if (viaje && !det && t === "inicio") {
    // 9w-7 · R-001 2a–2f: el viaje en curso, un paso a la vez.
    B.push(...bloquesViaje({ E2, v: viaje, err, pend, enCola: cola.some((c) => c.numero === viaje.id), rechazado: colaNo ? (es ? colaNo.es : colaNo.en) : null, reintentar: reintentarViaje, check, setCheck, fotoId: fotoV, subiendo: subV, tomarFoto: () => fotoRef.current?.click(),
      codigo: codV, setCodigo: setCodV, soltando, motivo: motivoS, setMotivo: setMotivoS, pedirSoltar: () => setSoltando(true), cancelarSoltar: () => { setSoltando(false); setMotivoS(""); }, soltar: soltarViaje, negando, pedirNegar: () => setNegando(true), cancelarNegar: () => { setNegando(false); setMotivoS(""); }, negar: negarViaje,
      paso: pasoViaje, navegar: (dir) => abrirComoLlegar({ dir }), problema: () => router.push("/soporte/reportar"),
      frase: fraseV, setFrase: setFraseV, escribir: () => { void escribirViaje(); }, llamar: llamarViaje, pinLlamada: pinV?.tramo === viaje.id ? pinV.pin : null, nadieOrigen: () => { void nadieOrigen(); }, terminar: () => run(() => repConectar(false), E2("Desconectado.", "Offline."), () => router.push("/repartidor")), seguir: () => router.push("/repartidor") }));
  } else if (!conApp && !det) {
    // DLV-ONB: entrar al equipo con el código del negocio.
    B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2(`Hola, ${nombre}`, `Hi, ${nombre}`), s: E2("Para repartir, entra al equipo del negocio con el código que te dio. Usa este mismo teléfono.", "To deliver, join the business team with the code they gave you. Use this same phone.") });
    B.push({ type: "field", k: E2("CÓDIGO DEL NEGOCIO · 6 LETRAS Y NÚMEROS", "BUSINESS CODE · 6 LETTERS AND NUMBERS"), val: cod, onChange: (v: string) => setCod(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)) });
    // 9w-8 · Lo que el negocio propone con ese código (solo con el teléfono de esta sesión), antes de entrar al equipo.
    if (invit) B.push({ type: "rows", k: E2(`${invit.negocio.toUpperCase()} TE PROPONE`, `${invit.negocio.toUpperCase()} OFFERS`), items: [{ key: "invit", icon: "sign", t: E2("Lo acordado para repartir", "What is agreed for delivering"), s: textoTerminos(E2, invit.terminos), chev: false, bd: "1.5px solid var(--tl-ink)" }] });
    B.push({ type: "chips", k: E2("¿CÓMO REPARTES?", "HOW DO YOU DELIVER?"), items: VEH(es).map(([k, a]) => ({ l: a, v: veh === k ? "selected" : "filter", onClick: () => setVeh(k) })) });
    B.push({ type: "acts", items: [{ l: pend ? E2("Entrando…", "Joining…") : E2("Entrar al equipo", "Join the team"), v: "primary", icon: "check", off: pend || cod.length !== 6, onClick: () => run(() => repAceptar(cod, veh), E2("Listo: ya eres parte del equipo.", "Done: you are on the team."), () => setUnir(false)) }, ...(unir ? [{ l: E2("Volver", "Back"), v: "secondary", onClick: () => setUnir(false) }] : [])] });
    B.push({ type: "note", tone: "ink", icon: "shield", t: E2(`Entraste con ${tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3")}. El código solo sirve con el teléfono que te invitó el negocio.`, `Signed in as ${tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3")}. The code only works with the phone the business invited.`) });
    B.push({ type: "rows", items: filasCuenta });
  } else if (det) {
    // DLV-PEDIDOS · detalle con el paso que sigue (botón grande).
    const x = det, cash = x.efectivo != null, vivo = x.status === "confirmed";
    B.push({ type: "head", eye: `${x.negocio.nombre.toUpperCase()} · ${x.mercado ? E2("PEDIDO DEL MERCADO", "MARKET ORDER") : x.encargo && !x.encargo.pedido ? E2("ENCARGO", "SPECIAL ORDER") : E2("PEDIDO", "ORDER")} ${numVisible(x.numero)}`, t: x.calle ?? E2("Entrega", "Delivery"), s: [x.apto, x.zip, x.mi != null ? `${x.mi} mi` : null].filter(Boolean).join(" · "), onBack: () => ir(t === "inicio" ? "" : `?t=${t}`) });
    B.push({ type: "kv", items: [{ k: E2("CLIENTE", "CUSTOMER"), v: x.cliente }, { k: E2("LLEGA", "ARRIVES"), v: x.encargo ? E2(franjaRepTexto(x.encargo).es, franjaRepTexto(x.encargo).en) : x.llega ?? x.listo ?? "—" },
      { k: E2("COBRO", "PAYMENT"), v: x.cobroPorAclarar ? E2("No cobres: se está aclarando", "Do not collect: being sorted out") : cash ? (x.status !== "done" ? E2(`Cobrar ${money(x.efectivo!)} en efectivo`, `Collect ${money(x.efectivo!)} cash`) : E2(`Cobrados ${money(x.cobrado ?? x.efectivo!)} en efectivo`, `${money(x.cobrado ?? x.efectivo!)} cash collected`)) : x.espera ? E2("El pago todavía no está confirmado", "The payment is not confirmed yet") : x.sinCobrar ? E2("Con tarjeta: el cobro sigue pendiente. No le cobres tú: lo ve el negocio.", "By card: the charge is still pending. Do not collect it: the business handles it.") : x.pagado ? E2("Pagado con tarjeta", "Paid by card") : E2("Pagado", "Paid") },
      { k: E2("PROPINA", "TIP"), v: cash && x.cobrado != null ? money(repartirEfectivo(x.cobrado, x.efectivo!, x.propina).propina) : x.propina ? cash && vivo ? E2(`${money(x.propina)} · te la quedas`, `${money(x.propina)} · you keep it`) : money(x.propina) : "—" }] });
    if (x.espera && vivo) B.push({ type: "note", tone: "warn", icon: "clock", t: E2("No te lo lleves todavía: falta confirmar el pago. El negocio ya lo sabe; pregúntale si esperas. Si se paga en efectivo, aquí te dice cuánto cobrar.", "Do not take it yet: the payment is not confirmed. The business already knows; ask them whether to wait. If it is paid in cash, this screen tells you how much to collect.") });
    // REP-1 · Otra persona ya marcó que cobró este pedido: no se le vuelve a pedir al cliente mientras el negocio lo aclara.
    if (x.cobroPorAclarar && vivo) {
      B.push({ type: "note", tone: "danger", icon: "warning", t: E2("No cobres: otra persona ya marcó el cobro y el negocio lo está aclarando. Si hay que entregarlo, habla con el negocio.", "Do not collect: someone else already marked it as paid and the business is sorting it out. If it has to be delivered, talk to the business.") });
      if (yaCobre?.n !== x.numero) B.push({ type: "acts", items: [{ l: E2("Ya me pagaron a mí", "They already paid me"), v: "secondary", icon: "dollar", onClick: () => setYaCobre({ n: x.numero, v: "" }) }] });
      else {
        const lim = topeTotal(x.total), cents = centavosDe(yaCobre.v), l = leerDinero(yaCobre.v, lim), vale = Number.isSafeInteger(cents) && l.ok;
        B.push(cajaDinero(E2, { k: E2(`SE DEBÍA COBRAR ${money(x.total)} · ¿CUÁNTO TE QUEDASTE, YA DADO EL CAMBIO?`, `${money(x.total)} WAS DUE · HOW MUCH DID YOU KEEP, AFTER GIVING CHANGE?`), val: yaCobre.v, onChange: (v: string) => setYaCobre({ n: x.numero, v }), cero: true, ...lim }));
        B.push({ type: "acts", items: [{ l: vale ? E2(`Cobré ${money(cents)}`, `I collected ${money(cents)}`) : E2(`Escribe hasta ${money(x.total)}`, `Type up to ${money(x.total)}`), v: "primary", icon: "check", off: pend || !vale, onClick: () => paso(x.numero, "entregado", E2("Entregado. Gracias.", "Delivered. Thanks."), cents) },
          { l: E2("Volver", "Back"), v: "secondary", onClick: () => setYaCobre(null) }] });
      }
    }
    if (x.encargo && vivo) B.push({ type: "note", tone: "info", icon: "calendar", t: x.encargo.pedido ? E2(`Pedido para otro día: se entrega ${x.encargo.dia ? "el " : "hoy, "}${franjaRepTexto(x.encargo).es}, en la mano.`, `Order for a set day: deliver ${x.encargo.dia ? "on " : "today, "}${franjaRepTexto(x.encargo).en}, handed over in person.`) : E2(`Encargo: se entrega ${x.encargo.dia ? "el " : "hoy, "}${franjaRepTexto(x.encargo).es}, en la mano.`, `Special order: deliver ${x.encargo.dia ? "on " : "today, "}${franjaRepTexto(x.encargo).en}, handed over in person.`) });
    // 9n · El envío del mercado: ya está pesado y pagado con tarjeta (no se cobra nada al entregar) y siempre lleva prueba.
    if (x.mercado && vivo) B.push({ type: "note", tone: "info", icon: "bag", t: E2("Pedido del mercado: ya está pesado y pagado con tarjeta, no cobras nada. Al entregar, toma la foto o escribe el código que te dice el cliente: es obligatorio.", "Market order: it is already weighed and paid by card, you collect nothing. On delivery, take the photo or type the code the customer tells you: it is required.") });
    // 9n · Sin el teléfono del cliente (§6 #20): «Escribir» le manda un mensaje dentro de la app; para hablar, «Llamar al cliente» (9w-12p1: número oculto) o al negocio.
    if (vivo) B.push({ type: "rows", items: [
      { icon: "pin", t: x.calle ?? "—", s: [x.apto, x.zip].filter(Boolean).join(" · ") || undefined, chev: false, compact: true,
        acts: [{ l: E2("Abrir mapa", "Open map"), v: "secondary", icon: "pin", onClick: () => abrirComoLlegar({ dir: `${x.calle ?? ""}, ${x.zip ?? ""}` }) },
          { l: E2("Escribir", "Message"), v: "secondary", icon: "chat", onClick: () => { setEscr(escr ? null : "afuera"); setTexto(""); } }] },
      ...(x.entrega ? [{ icon: x.entrega.drop === "puerta" ? "home" : "users", t: x.entrega.drop === "puerta" ? E2("Dejar en la puerta", "Leave at door") : E2("En la mano", "Hand it to them"),
        s: [x.entrega.at.map((k) => (AT(es)[k])).filter(Boolean).join(" · "), x.entrega.note ? `“${x.entrega.note}”` : ""].filter(Boolean).join(" · ") || undefined, chev: false, compact: true } as Fila] : []),
      { icon: "store", t: E2(`Recoges en ${x.negocio.nombre}`, `Pick up at ${x.negocio.nombre}`), s: x.negocio.direccion ?? undefined, chev: false, compact: true,
        acts: x.negocio.tel ? [{ l: E2("Llamar al negocio", "Call the business"), v: "secondary", icon: "phone", onClick: () => { location.href = `tel:${x.negocio.tel}`; } }] : undefined },
    ] });
    // 9w-12p1 · «Llamar al cliente» con número oculto: el teléfono marca el de To'Latino (nunca el del cliente) y solo donde la base deja llamar.
    if (vivo && llamarPedidos.includes(x.numero)) B.push({ type: "acts", items: [{ l: E2("Llamar al cliente", "Call the customer"), v: "secondary", icon: "phone", off: pend, onClick: () => llamarPedido(x.numero) }] });
    if (vivo && pinP?.pedido === x.numero && llamarPedidos.includes(x.numero)) B.push({ type: "note", tone: "ink", icon: "phone", t: E2(`PIN de esta llamada: ${pinP.pin}. Márcalo si te lo piden al llamar.`, `PIN for this call: ${pinP.pin}. Enter it if asked when you call.`) });
    // 9w-con · Lo que el cliente le escribió (chat del seguimiento, con «reparto.chat_cliente» encendido): lo ve quien lleva el pedido.
    if (vivo && x.delCliente?.length) B.push({ type: "group", k: E2("EL CLIENTE TE ESCRIBIÓ", "THE CUSTOMER WROTE") }, { type: "rows", items: x.delCliente.map((m, i): Fila => ({ key: `cc${i}`, icon: "chat", t: (m.kind === "texto" ? m.body : (FRASES_CLIENTE as Record<string, { es: string; en: string }>)[m.kind]?.[es ? "es" : "en"]) ?? "", chev: false, compact: true })) });
    if (vivo && escr) {
      B.push({ type: "group", k: E2(`ESCRIBIRLE AL CLIENTE · LE LLEGA EN LA APP · ${x.mensajes} ${x.mensajes === 1 ? "ENVIADO" : "ENVIADOS"}`, `MESSAGE THE CUSTOMER · THEY GET IT IN THE APP · ${x.mensajes} SENT`) });
      B.push({ type: "chips", items: FRASE(es).map(([k, a]) => ({ l: a, v: escr === k ? "selected" : "filter", onClick: () => setEscr(k) })) });
      if (escr === "texto") B.push({ type: "field", k: E2("TU MENSAJE · SIN NÚMEROS DE TELÉFONO", "YOUR MESSAGE · NO PHONE NUMBERS"), val: texto, max: 140, count: `${texto.length}/140`, onChange: (v: string) => setTexto(v.slice(0, 140)) });
      B.push({ type: "acts", items: [{ l: E2("Enviar", "Send"), v: "primary", icon: "chat", off: pend || (escr === "texto" && texto.trim().length < 2), onClick: () => run(() => repEscribir(x.numero, escr, texto), E2("Le llegó en la app.", "They got it in the app."), () => { setEscr(null); setTexto(""); }) },
        { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => setEscr(null) }] });
      B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Por seguridad no ves el teléfono del cliente: «Llamar al cliente» marca un número de To’Latino. Si no contesta, llama al negocio o repórtalo.", "For safety you do not see the customer’s phone: “Call the customer” dials a To’Latino number. If they do not answer, call the business or report it.") });
    }
    B.push({ type: "rows", k: E2("LO QUE LLEVAS", "WHAT YOU CARRY"), items: x.lineas.map((l, i): Fila => ({ key: String(i), icon: "bag", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t: `${x.mercado && l.lb != null ? `${l.lb} lb` : `${l.q} ×`} ${es ? l.name.es : l.name.en || l.name.es}`, compact: true, chev: false })) });
    const st = x.stage, en = st === "on_the_way", empezo = x.empezo || rutas.some((r) => r.numero === x.numero);
    B.push({ type: "timeline", k: E2("PASOS", "STEPS"), items: [
      { t: E2("Voy por el pedido", "Heading to pick up"), s: empezo || en || x.status === "done" ? E2("HECHO", "DONE") : E2("AHORA", "NOW"), now: !empezo && !en && vivo },
      { t: E2("Recogido · en camino", "Picked up · on the way"), s: en || x.status === "done" ? E2("HECHO", "DONE") : empezo ? E2("AHORA", "NOW") : "", now: empezo && !en && vivo, future: !empezo && !en },
      { t: E2("Llegué", "Arrived"), s: x.llegue ? E2("HECHO", "DONE") : "", now: en && !x.llegue, future: !en },
      { t: E2("Entregado", "Delivered"), s: x.status === "done" ? E2("HECHO", "DONE") : "", now: en && x.llegue, future: !en },
    ] as never });
    if (err) B.push(avisoPanel(err));
    // 8e · «Voy por el pedido» inicia la entrega: el negocio te ve en el mapa desde aquí (el cliente, desde «Recogí»).
    if (vivo && !en && !empezo) B.push({ type: "acts", items: [{ l: E2("Voy por el pedido", "Heading to pick up"), v: "primary", icon: "pin", off: pend, onClick: () => paso(x.numero, "empezar", E2("El negocio ya ve que vas por el pedido.", "The business sees you are heading there.")) }] });
    // 9n · Código de recogida: el negocio te lo dice cuando te da el pedido.
    const pideRec = x.pideRecogida && !x.recogido;
    if (vivo && !en && pideRec) B.push({ type: "field", k: E2("CÓDIGO DE RECOGIDA · TE LO DICE EL NEGOCIO", "PICKUP CODE · THE BUSINESS TELLS YOU"), val: codRec, onChange: (v: string) => setCodRec(v.replace(/\D/g, "").slice(0, 4)) });
    if (vivo && !en) B.push({ type: "acts", items: [{ l: E2("Recogí, voy en camino", "Picked up, on my way"), v: empezo ? "primary" : "secondary", icon: "truck", off: pend || x.espera || (pideRec && codRec.length !== 4),
      onClick: () => paso(x.numero, "recogi", E2("El cliente ya sabe que vas en camino.", "The customer knows you are on the way."), undefined, pideRec ? { codigo: codRec } : undefined) }] });
    if (vivo && en && !x.llegue) B.push({ type: "acts", items: [{ l: E2("Llegué", "I'm here"), v: "primary", icon: "pin", off: pend, onClick: () => paso(x.numero, "llegue", E2("Le avisamos al cliente que llegaste.", "We told the customer you arrived.")) }] });
    // 9n · Prueba de entrega: la foto (en la puerta, siempre) o el código que te dice el cliente. Si el negocio la pide, «Entregado» la exige.
    const puerta = x.entrega?.drop === "puerta", prueba = fotoId ? { foto: fotoId } : codCli.length === 4 ? { codigo: codCli } : undefined, sinEntrega = x.alcohol && (x.vuelta || (rev.res !== "" && rev.res !== "ok")), faltaPrueba = (x.pidePrueba && !prueba) || (x.alcohol && !x.revisionOk); // 9al-8 · con alcohol no se entrega sin la revisión de la identificación en regla
    if (x.alcohol && vivo && en && (x.llegue || x.vuelta)) {
      B.push(...(bloquesRevisionId({ E2, es, x, f: rev, set: setRev, pend,
        guardar: () => run(async () => {
          const ent = entradaDeRevision(rev); if (!ent) return { ok: false, msg: { es: "Falta algo de la identificación.", en: "Something about the ID is missing." } };
          const punto = await new Promise<{ lat: number; lng: number } | null>((ok) => { if (typeof navigator === "undefined" || !navigator.geolocation) { ok(null); return; } navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { maximumAge: 60000, timeout: 8000 }); });
          const r = await repRevisarId(x.numero, ent, punto);
          if (r.ok) setRev({ res: r.resultado ?? "" });
          return r;
        }, "", undefined),
        volver: () => run(() => repProblema(x.numero, rev.res, ""), E2("El negocio ya lo sabe. Vuelve a la tienda con el pedido.", "The business knows. Take the order back to the store."), () => setRevF(REV_VACIA)) }) as never[]));
    }
    if (vivo && en && x.llegue && !sinEntrega && nad !== x.numero) { // con «Nadie abre» abierto se ve solo lo suyo (una sola foto a la vez)
      B.push({ type: "group", k: x.mercado ? E2("PRUEBA DE ENTREGA · OBLIGATORIA EN EL MERCADO", "PROOF OF DELIVERY · REQUIRED FOR MARKET ORDERS") : x.pruebaUbicacion ? E2("PRUEBA DE ENTREGA · OBLIGATORIA EN ESTA ENTREGA", "PROOF OF DELIVERY · REQUIRED FOR THIS DELIVERY") : x.pidePrueba ? E2("PRUEBA DE ENTREGA · LA PIDE EL NEGOCIO", "PROOF OF DELIVERY · THE BUSINESS ASKS FOR IT") : E2("PRUEBA DE ENTREGA · OPCIONAL", "PROOF OF DELIVERY · OPTIONAL") });
      B.push({ type: "rows", items: [{ icon: "image", t: fotoId ? E2("Foto de la entrega lista", "Delivery photo ready") : E2("Tomar la foto de la entrega", "Take the delivery photo"),
        s: puerta ? E2("Lo dejas en la puerta: toma la foto del pedido en la puerta. Solo la ven el cliente, el negocio y To’Latino.", "You leave it at the door: photograph the order at the door. Only the customer, the business and To’Latino see it.")
          : E2("Solo la ven el cliente, el negocio y To’Latino.", "Only the customer, the business and To’Latino see it."),
        tag: fotoId ? E2("LISTA", "READY") : undefined, tone: "signal", chev: false, compact: true,
        acts: [{ l: subiendo ? E2("Subiendo…", "Uploading…") : fotoId ? E2("Otra foto", "Retake") : E2("Tomar foto", "Take photo"), v: fotoId ? "secondary" : "primary", icon: "image", off: subiendo || pend, onClick: () => { paraNadie.current = false; fotoRef.current?.click(); } }] }] });
      if (!puerta && !fotoId && !x.codigoAgotado) B.push({ type: "field", k: E2("O EL CÓDIGO DEL CLIENTE · 4 NÚMEROS", "OR THE CUSTOMER’S CODE · 4 DIGITS"), val: codCli, onChange: (v: string) => setCodCli(v.replace(/\D/g, "").slice(0, 4)),
        help: E2("Lo ve el cliente en su pedido. Pídeselo al darle el pedido.", "The customer sees it in their order. Ask for it when you hand it over.") });
      if (x.codigoAgotado && !fotoId) B.push({ type: "note", tone: "warn", icon: "image", t: E2("El código ya no sirve para este pedido: toma la foto de la entrega.", "The code no longer works for this order: take the delivery photo.") });
    }
    // REP-1 · «Entregado» ya guardado en el teléfono: no se vuelve a pedir el cobro.
    const guardado = cola.some((k) => k.numero === x.numero && k.paso === "entregado" && !k.alto);
    if (vivo && guardado) B.push({ type: "note", tone: "warn", icon: "clock", t: E2("«Entregado» está guardado en este teléfono y se envía solo. No lo cobres otra vez.", "“Delivered” is saved on this phone and sends on its own. Do not collect again.") });
    if (vivo && en && (x.llegue || cobro) && !sinEntrega && nad !== x.numero && !guardado && !x.cobroPorAclarar) {
      if (cash && !cobro) B.push({ type: "acts", items: [{ l: E2(`Cobrar ${money(x.efectivo!)}`, `Collect ${money(x.efectivo!)}`), v: "primary", icon: "dollar", off: pend, onClick: () => setCobro(true) }] });
      else if (cash && cobro) {
        // JW · Lo que es del negocio y lo que es suyo, con LA cuenta (repartirEfectivo), la misma del servidor. «Me dieron otra cantidad»: menos sale primero de la propina.
        const tope = topeEfectivo(x.efectivo!), dado = otro === null ? x.efectivo! : centavosDe(otro), l = otro === null ? null : leerDinero(otro, tope), vale = Number.isSafeInteger(dado) && (!l || l.ok);
        const ef = vale ? repartirEfectivo(dado, x.efectivo!, x.propina) : null;
        B.push({ type: "note", tone: "warn", icon: "dollar", t: E2(`Cobra ${money(x.efectivo!)} en efectivo. Si te dan más, da el cambio.`, `Collect ${money(x.efectivo!)} in cash. Give change if they hand you more.`) });
        if (otro !== null) B.push(cajaDinero(E2, { k: E2("¿CUÁNTO TE QUEDASTE EN TOTAL, YA DADO EL CAMBIO?", "HOW MUCH DID YOU KEEP IN TOTAL, AFTER GIVING CHANGE?"), val: otro, onChange: setOtro, cero: true, ...tope }));
        if (ef) B.push({ type: "kv", items: [{ k: E2("ENTREGA AL NEGOCIO", "HAND TO THE BUSINESS"), v: money(ef.negocio) }, { k: E2("TU PROPINA", "YOUR TIP"), v: money(ef.propina) }] });
        if (ef?.falta) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`Le faltan ${money(ef.falta)} al negocio. Lo va a ver en su corte de hoy.`, `The business is ${money(ef.falta)} short. It will see it in today's cash.`) });
        else if (ef && ef.propina < x.propina) B.push({ type: "note", tone: "ink", icon: "info", t: E2("Lo que faltó salió de tu propina: al negocio se le entrega completo.", "What was missing came out of your tip: the business gets its full part.") });
        B.push({ type: "acts", items: [{ l: vale ? E2(`Cobré ${money(dado)} · Entregado`, `Collected ${money(dado)} · Delivered`) : E2("Escribe cuánto te dieron", "Type how much you got"), v: "primary", icon: "check", off: pend || faltaPrueba || !vale, onClick: () => paso(x.numero, "entregado", E2("Entregado. Gracias.", "Delivered. Thanks."), dado, prueba) },
          { l: otro === null ? E2("Me dieron otra cantidad", "I was given another amount") : E2("Me dieron el total", "I was given the total"), v: "secondary", onClick: () => setOtro(otro === null ? "" : null) },
          { l: E2("Volver", "Back"), v: "secondary", onClick: () => { setCobro(false); setOtro(null); } }] });
      } else B.push({ type: "acts", items: [{ l: E2("Entregado", "Delivered"), v: "primary", icon: "check", off: pend || faltaPrueba, onClick: () => paso(x.numero, "entregado", E2("Entregado. Gracias.", "Delivered. Thanks."), undefined, prueba) }] });
    }
    // A-1 · «Nadie abre» (después de «Llegué»): avisa al negocio con las tres pruebas; no cierra nada. Con alcohol sigue la revisión de la identificación.
    if (vivo && en && x.llegue && !x.alcohol && !cobro) {
      if (nad !== x.numero) B.push({ type: "acts", items: [{ l: E2("Nadie abre", "No one answers"), v: "secondary", icon: "clock", onClick: () => setNad(x.numero) }] });
      else B.push(...bloquesNadie({ E2, p: pru, ahora: ahoraN, foto: !!fotoN, subiendo, pend, puedeLlamar: llamarPedidos.includes(x.numero), llamar: () => llamarPedido(x.numero),
        tomarFoto: () => { paraNadie.current = true; fotoRef.current?.click(); },
        avisar: () => run(() => repNadieAbre(x.numero, fotoN ?? ""), E2("El negocio ya lo sabe.", "The business knows."), () => revisarNadie(x.numero)), volver: () => setNad(null) }));
    }
    if (x.status === "done" && x.foto) B.push({ type: "note", tone: "ok", icon: "image", t: E2("Entregado con foto.", "Delivered with a photo.") });
    if (vivo && !prob) B.push({ type: "acts", items: [{ l: E2("Reportar un problema", "Report a problem"), v: "secondary", icon: "warning", onClick: () => { setProb(true); setMot(""); setNota(""); } }] });
    if (vivo && prob) {
      B.push({ type: "group", k: E2("¿QUÉ PASÓ? · LE LLEGA AL NEGOCIO", "WHAT HAPPENED? · THE BUSINESS GETS IT") });
      B.push({ type: "chips", items: MOT(es).map(([k, a]) => ({ l: a, v: mot === k ? "selected" : "filter", onClick: () => setMot(k) })) });
      B.push({ type: "field", k: E2("DETALLE · OPCIONAL", "DETAIL · OPTIONAL"), val: nota, area: true, rows: 2, max: 200, count: `${nota.length}/200`, onChange: (v: string) => setNota(v.slice(0, 200)) });
      B.push({ type: "acts", items: [{ l: E2("Enviar al negocio", "Send to the business"), v: "primary", icon: "check", off: pend || !mot, onClick: () => run(() => repProblema(x.numero, mot, nota), E2("El negocio ya lo sabe.", "The business knows."), () => setProb(false)) },
        { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => setProb(false) }] });
      B.push({ type: "note", tone: "ink", icon: "emergency", t: E2("Si alguien está en peligro, llama al 911 primero.", "If someone is in danger, call 911 first.") });
    }
  } else if (t === "inicio") {
    const hoy = ganancias[0] && ganancias[0].dia === hoyNY().en(tz) ? ganancias[0] : { entregas: 0, propinas: 0, efectivo: 0 };
    // 9w-7 · R-001 «Desconectado» y «Buscando pedidos»: de dónde recibe, conectarse, lo de hoy. Las ofertas abiertas van ARRIBA de todo (con su cuenta regresiva).
    for (const x of pases) B.push(...bloquesPase({ E2, x, pend, tengo: () => contestarPase(x, true), noPuedo: () => contestarPase(x, false), llamar: x.negocio.tel ? () => { window.location.href = `tel:${x.negocio.tel}`; } : null }));
    if (vistas.length) {
      const o = vistas[0]!;
      B.push(...bloquesOferta({ E2, o, quedan: quedan(o), pend, rechazando: rechazando === o.id, motivo: motivoR, motivos: MOTIVOS_RECHAZO(E2),
        aceptar: () => aceptarOferta(o), pedirRechazo: () => { setRechazando(o.id); setMotivoR(""); }, rechazar: () => rechazarOferta(o), cancelarRechazo: () => setRechazando(null), elegirMotivo: setMotivoR }));
      if (vistas.length > 1) B.push({ type: "note", tone: "ink", icon: "info", t: E2(`Tienes ${vistas.length - 1} oferta${vistas.length > 2 ? "s" : ""} más esperando. Primero decide esta.`, `You have ${vistas.length - 1} more offer${vistas.length > 2 ? "s" : ""} waiting. Decide this one first.`) });
    }
    if (!vistas.length) {
    // Un interruptor manda lo contrario de lo que MUESTRA (lo tocado, fuenteOpt, o el turno del servidor) y, mientras SU acción corre, se ve ocupado y un toque
    // más se ignora: dos toques rápidos no mandan dos veces el mismo valor. Guardián interruptorEsperaSuAccion.
    B.push(...bloquesTurno({ E2, t: { ...turno, fuentes: turno.fuentes.map((f) => (f.id in fuenteOpt ? { ...f, receiving: fuenteOpt[f.id]! } : f)) }, nombre, pend, hoy, sinUbic, conectar, desconectar, unirme: () => setUnir(true),
      ocupadas: fuentePend,
      fuente: async (id, on) => {
        if (fuenteEnCurso.current.has(id)) return;
        fuenteEnCurso.current.add(id); setFuentePend((o) => ({ ...o, [id]: true })); setFuenteOpt((o) => ({ ...o, [id]: on })); setErr("");
        const r = await repFuente(id, on).catch(() => null);
        fuenteEnCurso.current.delete(id); setFuentePend((o) => { const n = { ...o }; delete n[id]; return n; });
        if (!r || !r.ok) { setFuenteOpt((o) => { const n = { ...o }; delete n[id]; return n; }); setErr(!r ? E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.") : es ? r.msg.es : r.msg.en); return; }
        setToast(on ? E2("Listo: recibirás pedidos de ahí.", "Done: you will receive orders from there.") : E2("Listo: ya no recibirás pedidos de ahí.", "Done: you will no longer receive orders from there.")); refrescar(router);
      } }));
    if (terminos.some((x) => x.estado === "propuesta")) B.push({ type: "note", tone: "info", icon: "sign", t: E2("Tu negocio te propuso lo acordado para repartir. Revísalo y acepta o rechaza.", "Your business sent you what is agreed for delivering. Review it and accept or decline."), cta: E2("Revisar", "Review"), onCta: () => ir("?t=perfil&c=trabajo") });
    if (sancion && !turno.suspendido) B.push({ type: "note", tone: "danger", icon: "lock", t: sancion === "baneo" ? E2("Tu cuenta ya no puede repartir en To’Latino.", "Your account can no longer deliver on To’Latino.") : E2("Tu cuenta de repartidor está suspendida.", "Your driver account is suspended.") });
    B.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [
      { k: E2("ENTREGAS HOY", "DELIVERIES TODAY"), v: String(hoy.entregas), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: E2("PROPINAS", "TIPS"), v: money(hoy.propinas) },
      { k: E2("EFECTIVO", "CASH"), v: money(hoy.efectivo), s: E2("para el negocio, sin tu propina", "for the business, without your tip") },
    ] });
    // 4y-3b · Chofer de Transporte: sus salidas de hoy y mañana arriba.
    if (salidas.length) B.push({ type: "rows", k: `${E2("TUS SALIDAS", "YOUR DEPARTURES")} · ${salidas.length}`, items: salidas.map(filaS) });
    if (activas.length || !salidas.length) B.push(activas.length ? { type: "rows", k: E2(`AHORA · ${activas.length}`, `NOW · ${activas.length}`), items: activas.map(fila) }
      : { type: "empty", icon: "truck", t: E2("Sin entregas ahora", "No deliveries now"), s: E2("Cuando el negocio te asigne una, sale aquí y te llega un mensaje.", "When the business assigns one, it shows here and you get a message.") });
    }
  } else if (t === "pedidos") {
    B.push({ type: "head", t: E2("Pedidos", "Orders"), s: E2("Tus entregas activas y las de hoy.", "Your active deliveries and today's.") });
    B.push(activas.length ? { type: "rows", k: E2("ACTIVOS", "ACTIVE"), items: activas.map(fila) } : { type: "empty", icon: "truck", t: E2("Sin entregas activas", "No active deliveries"), s: E2("Ponte en línea en Inicio.", "Go online in Home.") });
    if (hechas.length) B.push({ type: "rows", k: E2(`ENTREGADOS HOY · ${hechas.length}`, `DELIVERED TODAY · ${hechas.length}`), items: hechas.map(fila) });
  } else if (t === "ganancias") {
    // 9w-8 · Ganancias (hoy, semana, por negocio, saldo, «Cobrar ahora» y viajes): todo del libro (lib/repartidor-ganancias.ts); aquí solo se arma la pantalla.
    const irGan = () => ir("?t=ganancias");
    if (c === "cobrar" && cobroAhora) B.push(...bloquesCobrar({ E2, cobro: cobroAhora, pend, volver: irGan, irCobros: () => ir("?t=perfil&c=cobros"), confirmar: () => {
      if (!cobroAhora.ok) return;
      start(async () => {
        setErr("");
        const r = await repCobrarAhora(cobroAhora.monto, llaveCobro.current, cobroAhora.cargo).catch(() => null);
        if (!r) { setErr(E2("No se pudo. Revisa tu señal y toca otra vez: no se cobra dos veces.", "Could not. Check your signal and tap again: it is not charged twice.")); return; }
        if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); refrescar(router); return; }
        if (r.estado === "failed" || r.estado === "reversed") { llaveCobro.current = nuevaLlave(); setErr(E2("No salió. Tu dinero sigue en tu saldo.", "It did not go out. Your money is still in your balance.")); refrescar(router); return; }
        llaveCobro.current = nuevaLlave(); setToast(E2(`Listo: ${money(r.monto)} va en camino a tu cuenta.`, `Done: ${money(r.monto)} is on its way to your account.`)); irGan(); refrescar(router);
      });
    } }));
    else if (c === "movs" && movs) B.push(...bloquesMovimientos({ tz, E2, es, filas: [...movs.filas, ...movMas], hayMas: movSig != null, pend, volver: irGan, verMas: () => {
      if (!movSig) return;
      start(async () => { const r = await repMovimientos(movSig).catch(() => null); if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; } setMovMas((x) => [...x, ...r.filas]); setMovSig(r.siguiente); });
    } }));
    else if (c === "viajes" && viajesL) B.push(...bloquesViajes({ tz, E2, es, filas: [...viajesL.filas, ...viaMas], total: gan?.viajesTotal ?? null, hayMas: viaSig != null, pend, volver: irGan, verMas: () => {
      if (!viaSig) return;
      start(async () => { const r = await repViajes(viaSig).catch(() => null); if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; } setViaMas((x) => [...x, ...r.filas]); setViaSig(r.siguiente); });
    } }));
    else if (gan) B.push(...bloquesGanancias({ tz, E2, es, g: gan, cobro: cobroAhora, pend, cobrar: () => ir("?t=ganancias&c=cobrar"), verMovs: () => ir("?t=ganancias&c=movs"), verViajes: () => ir("?t=ganancias&c=viajes"), irCobros: () => ir("?t=perfil&c=cobros") }));
  } else if (t === "perfil" && c === "trabajo") {
    // 9w-8 · Cuenta › Dónde trabajo (con la invitación con términos), Documentos y Cobros: pantallas de dentro.
    B.push(...bloquesTrabajo({ E2, d: cuenta, pend, volver: () => ir("?t=perfil"), unirme: () => setUnir(true),
      responder: (id, acepta) => run(() => repTerminos(id, acepta), acepta ? E2("Aceptaste lo propuesto.", "You accepted the offer.") : E2("Rechazaste lo propuesto.", "You declined the offer.")),
      salir: (e) => { if (window.confirm(E2(`¿Salir del equipo de ${e.negocio.nombre}?`, `Leave ${e.negocio.nombre}'s team?`))) run(() => repSalir(e.id), E2("Saliste del equipo.", "You left the team.")); } }));
  } else if (t === "perfil" && c === "docs") {
    B.push(...bloquesDocumentos({ E2, es, papeles, volver: () => ir("?t=perfil"), soporte: () => router.push("/soporte") }));
  } else if (t === "perfil" && c === "cobros") {
    B.push(...bloquesCobros({ tz, E2, pagos, pend, vuelta, volver: () => ir("?t=perfil"), conectar: () => start(async () => {
      setErr("");
      const r = await repCuentaPagos().catch(() => null);
      if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
      if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
      window.location.assign(r.enlace);
    }) }));
  } else {
    // 9w-8 · Cuenta: dónde trabajo, documentos y cobros arriba; los ajustes de siempre (idioma y cuenta, reportar, ir a To’Latino) al final.
    B.push({ type: "head", t: nombre, s: tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3") });
    B.push(...bloquesCuenta({ E2, es, d: cuenta, verTrabajo: () => ir("?t=perfil&c=trabajo"), verDocs: () => ir("?t=perfil&c=docs"), verCobros: () => ir("?t=perfil&c=cobros") }));
    B.push(...(bloquesMiRamp({ E2, es, ramp }) as Bloque[]));
    B.push({ type: "rows", items: filasCuenta });
  }
  // KU · Se canceló el que llevaba porque no se pudo cobrar: ya no hay que entregarlo, y su pago lo ve con el negocio.
  if (!det && !viaje && (t === "inicio" || t === "pedidos") && sinPago.length) { const i = B.findIndex((b) => b.type === "head");
    B.splice(i + 1, 0, ...sinPago.map(({ n, neg }): Bloque => ({ type: "note", tone: "ink", icon: "info", t: E2(`Se canceló el pedido ${numVisible(n)} de ${neg}. Ya no hay que entregarlo. Tu pago lo ves con el negocio.`, `Order ${numVisible(n)} from ${neg} was canceled. You don't need to deliver it. Your pay is between you and the business.`) }))); }
  // El error de la última acción, debajo del encabezado (en el detalle va junto a los botones).
  if (err && !det && !(viaje && t === "inicio")) { const i = B.findIndex((b) => b.type === "head"); B.splice(i + 1, 0, avisoPanel(err)); }
  // 8e · La banda «Compartiendo tu ubicación» (hueco #6 del plan: compuesta con la nota del sistema, fija arriba): mientras hay una entrega con la
  // ruta abierta. Verde con la hora de la última posición que llegó al servidor; sin señal, cuántas esperan; si el teléfono no comparte, por qué.
  // Lo toca la persona: sí la toma, si esta página puede compartir (primero el permiso, después el token).
  const compartirAqui = () => { if (abierta) void conPermiso("ubicacion", () => { void puedeCompartir().then(async (puede) => {
    if (puede !== true) { setSinUbic(puede); return; }
    const tk = await repRutaReanudar(abierta, true); if (tk && "token" in tk) iniciar(tk); }).catch(() => undefined); }, () => setSinUbic("no")); };
  const band: Bloque | null = !abierta ? null
    : enOtra && !ruta?.activo ? { type: "note", tone: "warn", icon: "pin", t: E2(`Entrega #${abierta}: tu ubicación se comparte desde otro teléfono o pestaña. Toca «Compartir» para hacerlo desde aquí.`, `Delivery #${abierta}: your location is being shared from another phone or tab. Tap “Share” to do it from here.`),
        cta: E2("Compartir", "Share"), onCta: compartirAqui }
    : sinUbic ? { type: "note", tone: "danger", icon: "pin", t: sinUbic === "sin_gps" ? E2(`Entrega #${abierta}: este navegador no da tu ubicación. Usa la app To’Latino Repartidor para que el negocio y el cliente vean por dónde vas.`, `Delivery #${abierta}: this browser can’t give your location. Use the To’Latino Repartidor app so the business and the customer can see where you are.`)
        : E2(`Entrega #${abierta}: no estás compartiendo tu ubicación. El negocio y el cliente no ven por dónde vas.`, `Delivery #${abierta}: you are not sharing your location. The business and the customer can’t see where you are.`),
        cta: E2("Compartir", "Share"), onCta: compartirAqui }
    : !ruta?.activo ? { type: "note", tone: "ink", icon: "pin", t: E2(`Entrega #${abierta}: tu ubicación todavía no se comparte.`, `Delivery #${abierta}: your location isn’t being shared yet.`) }
    : ruta.sinSenal ? { type: "note", tone: "warn", icon: "wifi", t: E2(`Sin señal · se envía al volver${ruta.pendientes ? ` · ${ruta.pendientes} ${ruta.pendientes === 1 ? "posición espera" : "posiciones esperan"}` : ""}`, `No signal · it sends when it’s back${ruta.pendientes ? ` · ${ruta.pendientes} ${ruta.pendientes === 1 ? "position waiting" : "positions waiting"}` : ""}`) }
    : { type: "note", tone: "ok", icon: "pin", t: (() => { const n = ruta.entrega ?? abierta, u = ruta.ultima ? new Date(ruta.ultima).toISOString() : rutas.find((x) => x.numero === n)?.ultima ?? null;
        return E2(`Compartiendo tu ubicación · Entrega #${n}${u ? ` · última ${horaCorta(u, true, tz)}` : " · esperando la primera posición"}. Al marcar «Entregado» deja de compartirse.`,
          `Sharing your location · Delivery #${n}${u ? ` · last sent ${horaCorta(u, false, tz)}` : " · waiting for the first position"}. It stops when you mark “Delivered”.`); })() };
  return (
    <div className="min-h-dvh bg-paper pb-[110px]">
      {band ? <div data-banda="ubicacion" className="sticky top-0 z-30 bg-paper/95 px-4 pb-2 pt-[calc(8px+env(safe-area-inset-top))] backdrop-blur-[14px]"><div className="mx-auto max-w-[560px]"><PanelBloques bloques={[band]} /></div></div> : null}
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-5">
        <PanelBloques bloques={B} h1={24} />
      </div>
      {avisos.hoja}
      {hojaPermiso}
      <input ref={fotoRef} type="file" accept="image/*" capture="environment" hidden aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (p) tomarFoto(p, f); else tomarFotoViaje(f); }} />

      {pa?.startsWith("subir:") && <input ref={archivoRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; if (f) setSf((x) => ({ ...x, archivo: f, error: null })); }} />}
      {toast && <div role="status" className="fixed bottom-[104px] left-1/2 z-[90] w-[calc(100%-40px)] max-w-[380px] -translate-x-1/2 rounded-[14px] bg-ink px-4 py-3 text-center text-[13px] font-bold text-white">{toast}</div>}
      {conApp && <div className="fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-[14px]">
        <BottomNav items={[{ id: "inicio", label: E2("INICIO", "HOME"), icon: "home" }, { id: "pedidos", label: E2("PEDIDOS", "ORDERS"), icon: "truck" }, { id: "ganancias", label: E2("GANANCIAS", "EARNINGS"), icon: "wallet" }, { id: "perfil", label: E2("PERFIL", "PROFILE"), icon: "users" }]}
          active={p ? "pedidos" : t} onChange={(id: string) => ir(id === "inicio" ? "" : `?t=${id}`)} homeIndicator={false} />
      </div>}
    </div>
  );
}
