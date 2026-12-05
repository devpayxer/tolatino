import "server-only";

/* 9w-11 · El servidor de la app de quien pide un Mandao (diseño R-002: Mandao-App.dc.html y Envio-Link.dc.html; plan repartidor-envios-mandao.md §2.4,
   §3, §5.3 y §6.2). Las pantallas llaman SOLO a este archivo (y a verLink/actuarLink de reparto-envios.ts para el link); aquí se decide todo:
   - «Tu gente» (mandao_contacts, privada de cada persona): el teléfono se guarda cifrado y NUNCA sale (sale «••23»); la dirección la ubica el servidor.
   - La cotización la hace el servidor (cotizar → cotizar_tramo, 0268): la pantalla no calcula ni el viaje ni el total (guardián mandaoPrecioDelServidor) y
     lo que pasa de la distancia máxima de la ciudad no se pide (guardián mandaoLejosNoSePide), tampoco cuando la otra persona pone su dirección por el link.
   - Pedir = crear + atar las cotizaciones que la persona VIO (si la tarifa cambió o vencieron, se rechaza y se recotiza) + retener cada tramo y la propina
     (repartidor-dinero.ts › retenerTramo, 100 % del repartidor) + abrir la búsqueda si es «ahora».
   - Cancelar: gratis mientras ningún repartidor va en camino; con uno en camino, el cargo de la tarifa de la cotización (cancel_cents, entero al
     repartidor) y solo si la persona lo vio; después de recoger, no.
   - Calificar: una vez, solo quien lo pidió, con el Mandao entregado; la propina de después por el mismo camino de cargos (una vez).
   Cada función recibe el id de la SESIÓN (userId): nunca un id que mande la pantalla. Lo de otra persona «no existe». */

export type Bi = { es: string; en: string };
export type No = { ok: false; msg: Bi };
const todaviaNo = (): No => ({ ok: false, msg: { es: "Todavía no está", en: "Not ready yet" } });

/* ════════════════════ Tu gente ════════════════════ */
/* Una dirección como la escribe la persona: la ubica el servidor (lib/direcciones.ts › puntoFinal); `pin` es el ajuste «la puerta está aquí» (vale solo
   cerca de lo que el servidor ubicó). */
export type LugarIn = { calle: string; apto?: string | null; zip: string; notas?: string | null; pin?: { lat: number; lng: number } | null };
export type Contacto = {
  id: string;
  nombre: string;            // como lo escribió («Rosa Gómez»)
  primero: string;           // «Rosa»
  iniciales: string;         // «RG»
  comoLeDices: string | null; // «Mami»
  tel: string;               // «••23» (el número nunca sale)
  direccion: { calle: string; apto: string | null; zip: string; notas: string | null } | null;   // la que guardó quien pide (es suya), o null: «pone su dirección en el link»
  lejos: boolean;            // desde tu dirección predeterminada, en línea recta, ya pasa de la distancia máxima de la ciudad (aviso; el que manda es cotizarMandao)
};
export type ContactoNuevo = { nombre: string; comoLeDices?: string | null; telefono: string; lugar?: LugarIn | null; ciudad: string };

/* Tus personas activas, las más usadas primero (hasta 100; sin N+1). */
export async function tuGente(userId: string): Promise<Contacto[]> { void userId; return []; }
/* Agregar a alguien (nombre 2–40, teléfono de EE. UU. —en pruebas +1570555xxxx—, dirección opcional y ubicada por el servidor). El mismo teléfono otra
   vez = la misma persona (devuelve su id; no duplica). */
export async function agregarContacto(userId: string, c: ContactoNuevo): Promise<{ ok: true; id: string; yaEstaba: boolean } | No> { void userId; void c; return todaviaNo(); }
/* Quitar de tu gente (estado: nada se borra). Los Mandaos que ya pediste no cambian. */
export async function quitarContacto(userId: string, id: string): Promise<{ ok: true } | No> { void userId; void id; return todaviaNo(); }

/* ════════════════════ Cotizar y pedir ════════════════════ */
export type TipoMandao = "send" | "fetch" | "between";   // «Mandar algo» · «Que me traigan algo» · «De una persona a otra»
/* Lo que define el viaje (paso 1 y 2 del asistente). Siempre con contactos de «tu gente» (un contacto nuevo se agrega antes con agregarContacto). */
export type BorradorMandao = {
  ciudad: string;
  tipo: TipoMandao;
  vuelta: boolean;                         // «Que traigan algo de vuelta» (se cobra la vuelta)
  miDireccion?: string | null;             // send/fetch: una dirección guardada tuya (user_addresses.id)
  para: string;                            // el contacto: send = quien recibe; fetch = de quien se trae; between = quien recibe
  de?: string | null;                      // between: quien lo entrega (con su dirección guardada)
  direccion: "guardada" | "laPone" | { otra: LugarIn };   // la del contacto `para`: la guardada, «que la ponga» (link) u otra escrita ahora
};
export type TramoCotizado = {
  seq: number; cotizacion: string; millas: number;
  viajeCents: number;       // «Viaje · 0.9 mi»
  cargoCents: number;       // «Cargo de To'Latino»
  precioCents: number;      // viaje + cargo (lo que se retiene de este tramo)
  lineas: { k: string; cents: number; millas?: number; tarifaCents?: number; minutos?: number }[];   // el desglose del viaje (las palabras las pone la pantalla)
};
export type CotizacionMandao = {
  tramos: TramoCotizado[];  // vacío si la dirección la pone la otra persona (el precio se calcula cuando la ponga)
  totalCents: number;       // la suma de los tramos, sin propina
  vence: string;            // ISO: hasta cuándo vale este precio
  maxMillas: number;        // la distancia máxima de la ciudad
  sinPrecio: boolean;       // true = «se calcula cuando <nombre> ponga su dirección»
};
export type Lejos = { millas: number; max: number };
/* El precio del viaje (paso 2 y 5), del servidor. Muy lejos = { ok:false, lejos }. */
export async function cotizarMandao(userId: string, b: BorradorMandao): Promise<{ ok: true; cot: CotizacionMandao } | (No & { lejos?: Lejos })> { void userId; void b; return todaviaNo(); }

export type PedidoMandao = BorradorMandao & {
  que: string; categoria: "comida" | "llaves" | "documentos" | "ropa" | "regalo" | "otro"; tamano: "envelope" | "bag" | "box" | "large"; marcas?: string[]; valorCents?: number;
  cuando: "asap" | "later" | "counterpart"; ventana?: { desde: string; hasta: string } | null;
  acepto: boolean; lista: string;          // «Acepto» la lista de prohibidos VIGENTE (su id)
  fotoId?: string | null;                  // «Mandar algo» sale de tu casa: la foto de lo que mandas (privada)
  propinaCents: number;                    // 0 (No), 200, 300, 500 u otro monto (1–20000); 100 % del repartidor
  pm: string;                              // la tarjeta (en el sandbox, pm_sim_…)
  cotizaciones: string[];                  // las que la pantalla enseñó (cotizarMandao), en orden de tramo
  totalVistoCents: number;                 // el total que la persona vio (tramos + propina)
  repetir: boolean;                        // «Repetir cada semana» (solo programado)
  clave: string;                           // uuid del toque: la misma clave = el mismo Mandao (doble toque)
};
export type Pedido = { ok: true; numero: string; estado: "buscando" | "programado" | "esperando"; totalCents: number; verificar?: unknown; cadaSemana?: string | null };
/* Pedir y pagar. Precio viejo (la tarifa cambió, venció o el total no es el que el servidor tiene) = { ok:false, recotizar } con el precio nuevo. */
export async function pedirMandao(userId: string, p: PedidoMandao): Promise<Pedido | (No & { recotizar?: CotizacionMandao; lejos?: Lejos })> { void userId; void p; return todaviaNo(); }

/* ════════════════════ Tus Mandaos ════════════════════ */
export type EstadoMandao = "esperando" | "programado" | "buscando" | "va_a_recoger" | "recogiendo" | "en_camino" | "entregado" | "devuelto" | "sin_repartidor" | "cancelado";
export type FilaMandao = {
  numero: string; tipo: TipoMandao; que: string;
  persona: { primero: string; iniciales: string };      // a quién (send/between) o de quién (fetch)
  origen: { primero: string; iniciales: string } | null; // between: de quién
  estado: EstadoMandao; tramo: { seq: number; de: number }; ventana: { desde: string; hasta: string } | null;
  totalCents: number;        // lo que pagaste (tramos + propinas)
  creado: string;
};
export type CadaSemana = { id: string; numero: string; que: string; persona: { primero: string; iniciales: string }; dia: number; desde: string; hasta: string; estado: "active" | "paused"; proxima: string | null };
/* «Tus Mandaos»: en curso (todos), cada semana (activos y en pausa) y la primera página de anteriores. */
export async function tusMandaos(userId: string): Promise<{ enCurso: FilaMandao[]; cadaSemana: CadaSemana[]; anteriores: FilaMandao[]; siguiente: string | null }> {
  void userId; return { enCurso: [], cadaSemana: [], anteriores: [], siguiente: null };
}
/* Más anteriores, por cursor (el `siguiente` de la página de antes). */
export async function mandaosAnteriores(userId: string, cursor: string): Promise<{ filas: FilaMandao[]; siguiente: string | null }> { void userId; void cursor; return { filas: [], siguiente: null }; }
/* «Repetir cada semana» de un Mandao programado tuyo (uno «ahora» no se repite). */
export async function repetirCadaSemana(userId: string, numero: string): Promise<{ ok: true; id: string } | No> { void userId; void numero; return todaviaNo(); }
/* «Quitar» un cada semana (termina; nada se borra). */
export async function quitarCadaSemana(userId: string, id: string): Promise<{ ok: true } | No> { void userId; void id; return todaviaNo(); }

/* ════════════════════ Seguimiento ════════════════════ */
export type SeguimientoMandao = {
  numero: string; tipo: TipoMandao; vuelta: boolean; que: string; categoria: string; tamano: string; creado: string;
  estado: EstadoMandao; tramo: { seq: number; de: number };
  cuando: string; ventana: { desde: string; hasta: string } | null;
  de: { quien: "tu" | "otra" | "origen"; primero: string; calle: string | null };     // recogida del tramo activo
  para: { quien: "tu" | "otra" | "origen"; primero: string; calle: string | null };   // entrega del tramo activo
  codigo: { tuyo: string } | { teEnsena: string } | null;   // «TU CÓDIGO» (recibes tú) o «EL REPARTIDOR TE ENSEÑA» el número del Mandao (entregas tú)
  repartidor: { nombre: string; vehiculo: string | null } | null;   // solo con el tramo en curso
  pasos: { estado: string; at: string }[];
  fotoRecogida: boolean;     // hay foto al recoger (la pantalla la pide a su ruta con fotoRecogidaClave)
  esperaLink: boolean;       // falta que la otra persona ponga su dirección u hora (Reenviar link)
  pagado: { tramosCents: number; propinaCents: number; totalCents: number; cancelacionCents: number };
  cancelar: { se: false } | { se: true; cargoCents: number };   // 0 = gratis
  calificar: { se: boolean; hecho: { estrellas: number; propinaCents: number } | null };
  cadaSemana: { id: string; estado: "active" | "paused" } | null;
};
export async function seguimientoMandao(userId: string, numero: string): Promise<SeguimientoMandao | null> { void userId; void numero; return null; }
/* La foto al recoger de un tramo de TU Mandao: la llave privada (privado/e/…) para que la ruta de la pantalla la sirva. Nunca de otro. */
export async function fotoRecogidaClave(userId: string, numero: string, seq: number): Promise<string | null> { void userId; void numero; void seq; return null; }
/* «Reenviar link»: un link nuevo para la otra persona (el anterior queda revocado) y su SMS. El token no se devuelve (solo sale por el mensaje). */
export async function mandarLink(userId: string, numero: string): Promise<{ ok: true } | No> { void userId; void numero; return todaviaNo(); }
/* «Compartir»: un link que solo sigue el Mandao (sin acción). */
export async function linkParaCompartir(userId: string, numero: string): Promise<{ ok: true; ruta: string } | No> { void userId; void numero; return todaviaNo(); }
/* «Repetir este Mandao»: el borrador prellenado (las personas, qué es, el tamaño y la vuelta), para el paso 3 del asistente. */
export async function repetirMandao(userId: string, numero: string): Promise<{ ok: true; borrador: Partial<PedidoMandao> } | No> { void userId; void numero; return todaviaNo(); }

/* ════════════════════ Cancelar y calificar ════════════════════ */
/* Cancelar: `cargoVistoCents` es el que la pantalla enseñó (0 = «Cancelar», gratis; 300 = «Cancelar · $3»). Si el servidor tiene otro (un repartidor
   aceptó mientras tanto), se rechaza con el cargo de ahora para que la persona lo vea. */
export async function cancelarMandao(userId: string, numero: string, cargoVistoCents: number, llave: string): Promise<{ ok: true; cargoCents: number } | (No & { cargoCents?: number })> {
  void userId; void numero; void cargoVistoCents; void llave; return todaviaNo();
}
/* Calificar (1–5 estrellas, nota opcional de hasta 300) y, si quiere, más propina (0 o 1–20000; 100 % del repartidor). Una vez; solo quien lo pidió; con
   el Mandao entregado. */
export async function calificarMandao(userId: string, numero: string, c: { estrellas: number; nota?: string | null; propinaCents: number; llave: string }): Promise<{ ok: true; propinaCents: number } | No> {
  void userId; void numero; void c; return todaviaNo();
}
