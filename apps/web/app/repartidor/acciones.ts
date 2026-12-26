"use server";
import { after } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { choferAbordo, choferPaso } from "@/lib/chofer";
import { aceptarInvitacion, enLinea, pasoRepartidor, problemaRepartidor, salirEquipo, type PasoRep } from "@/lib/repartidor";
import { aceptarOferta, aceptarTramo, escribirCliente, rechazarOferta, rechazarTramo, soltarTramo } from "@/lib/repartidor-ofertas";
import { detPanel, hrefCliente, KIND_REPARTO } from "@/lib/reparto-comun";
import { reanudar, type RutaEnOtra, type RutaToken } from "@/lib/ruta";
import { codigoTramo, moverTramo, pruebaTramo, type Estado } from "@/lib/reparto-envios";
import { darLatido, guardarPunto, ponerEnLinea, ponerFuente } from "./turno";
import { abrirCuentaRepartidor, alertarAsiento, asentarEntrega, cobrarAhora, fijoSinAlta, soloFijo, SOLO_INDEP } from "@/lib/repartidor-dinero";
import { capturarAlRecoger, retenerVuelta, trasDevolver } from "@/lib/mandao-barrido";
import { invitacionConTerminos, misMovimientos, viajesPagina, type InvitacionVista, type ViajeG } from "@/lib/repartidor-ganancias";
import { responderTerminos } from "@/lib/repartidor-terminos";
import type { Movimiento } from "@/lib/repartidor-dinero";
import { anotarFueraDeZona, enPalabrasTramo, escribirTramo, esPorDistancia, nadieEnOrigen, negarseARecoger } from "@/lib/repartidor-tramo";
import { pedirLlamada, pedirLlamadaPedido } from "@/lib/llamada";
import { ETAPA1_MSG, segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { dentroDelTope } from "@/lib/topes";
import { revisarId, type EntradaRevision, type ResultadoId } from "@/lib/alcohol-id";
import { errorDeBaseAlcohol } from "@/lib/alcohol-pantallas";
import { NUM_REPARTO } from "@/lib/reparto-comun";
import { nadieAbre, pruebasDelRepartidor, type PruebasNadie } from "@/lib/nadie-abre";
import type { PruebaNadie } from "@/lib/encargo-no-entregado-comun";

/* App To'Latino Repartidor: cada acción la hace el repartidor con su cuenta, sobre lo que el negocio le asignó. */
type Bi = { es: string; en: string };
// guardado: no se hizo, pero quedó guardado para que alguien lo decida: la cola ya lo puede soltar. fin: ya no tiene remedio; no se reintenta (con efectivo se queda a la vista).
// sinSesion: la respuesta es «entra para seguir» (no un «no» de la base): la cola sin señal del teléfono no descarta ese paso (9w-7b, M6).
type R = { ok: true; negocio?: string; ruta?: RutaToken | null; tramo?: string } | { ok: false; msg: Bi; sinSesion?: true; reintentar?: true; guardado?: true; fin?: true };
const NO: R = { ok: false, sinSesion: true, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
async function quien() { if (!(await mismoOrigen())) return null; return yo(); }
/* 9dd-5 · Lo de la segunda etapa (el alta del independiente, «Cobrar ahora» y la llamada con número oculto) no hace nada con la etapa 1, aunque alguien llame la acción
   directo: cada una lo pregunta ANTES de tocar nada. Lo del repartidor fijo del negocio no pasa por aquí. Guardián segundaEtapaApagada. */
const ETAPA1 = { ok: false as const, msg: ETAPA1_MSG };

export async function repAceptar(codigo: string, vehiculo: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  return aceptarInvitacion(u.id, u.phone, String(codigo ?? ""), String(vehiculo ?? ""));
}
export async function repEnLinea(id: string, on: boolean): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  return enLinea(u.id, String(id ?? ""), !!on);
}
const TOPE_PASO = 40; // pasos por persona y minuto
export async function repPaso(numero: string, paso: PasoRep, efectivo?: number, prueba?: { codigo?: string; foto?: string }, hora?: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  if (!["empezar", "recogi", "llegue", "entregado"].includes(paso)) return { ok: false, msg: { es: "Ese paso no existe.", en: "That step does not exist." } };
  // Una cola que insiste o un botón repetido no pasan de aquí; el paso se queda en el teléfono y se envía después.
  if (!(await dentroDelTope("ruta_pos", `paso:${u.id}`, TOPE_PASO))) return { ok: false, msg: { es: "Demasiados intentos seguidos. Espera un momento.", en: "Too many attempts in a row. Wait a moment." } };
  const pr = { hora: typeof hora === "string" ? hora : undefined, ...(prueba && typeof prueba === "object" ? { codigo: typeof prueba.codigo === "string" ? prueba.codigo : undefined, foto: typeof prueba.foto === "string" ? prueba.foto : undefined } : {}) };
  // 9al-8 · Un error crudo de la base (alcohol_entrega, sin_revision…) nunca llega a la pantalla: se dice en palabras (y no se confunde con «sin señal»).
  let r: Awaited<ReturnType<typeof pasoRepartidor>>;
  try { r = await pasoRepartidor(u.id, String(numero ?? ""), paso, efectivo, pr); } catch (e) { const m = errorDeBaseAlcohol(e); if (m) return { ok: false, msg: m }; throw e; }
  // 9n · El envío del mercado avisa con los suyos (merc_camino, merc_here) y lleva a /mercado/M-…; el de comida, como siempre.
  if (r.ok && "aviso" in r && r.aviso) {
    const { avisarPedido, avisar } = await import("@/lib/avisos");
    if (r.aviso.tpl === "ord_way") await avisarPedido(r.aviso.numero, "ord_way");
    else {
      const { db } = await import("@/lib/db");
      const o = (await db().query<{ uid: string; negocio: string }>(`select o.user_id::text as uid, b.name as negocio from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.kind in ${KIND_REPARTO}`, [r.aviso.numero])).rows[0];
      if (o) await avisar(o.uid, r.aviso.tpl, { negocio: o.negocio, num: r.aviso.numero }, { href: hrefCliente(r.aviso.numero), ref: ["order", r.aviso.numero] });
    }
  }
  // 8e · El paso que inicia la entrega trae el token de la ruta para el teléfono (solo a este repartidor, solo de esta entrega).
  return r.ok ? { ok: true, ...("ruta" in r ? { ruta: r.ruta ?? null } : {}) } : r;
}
/* 8e · La app se abrió otra vez con una entrega en curso: el teléfono vuelve a compartir con un token nuevo, si la ruta sigue abierta para ti. */
/* `pide`: la persona tocó «Compartir». `previo`: la huella del token que tenía ESTA página. Quién puede tomarlo lo decide el servidor (lib/ruta.ts reanudar). */
export async function repRutaReanudar(numero: string, pide?: boolean, previo?: string | null, puede?: boolean, telefono?: boolean): Promise<RutaToken | RutaEnOtra | null> {
  const u = await quien();
  if (!u) return null;
  return reanudar(u.id, String(numero ?? ""), { pide: pide === true, previo: typeof previo === "string" && /^[a-f0-9]{64}$/.test(previo) ? previo : null, puede: puede !== false, telefono: telefono === true });
}
export async function repProblema(numero: string, motivo: string, nota: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  let r: Awaited<ReturnType<typeof problemaRepartidor>>;
  try { r = await problemaRepartidor(u.id, String(numero ?? ""), String(motivo ?? ""), String(nota ?? "")); } catch (e) { const m = errorDeBaseAlcohol(e); if (m) return { ok: false, msg: m }; throw e; }
  // 9al-8 · El aviso es el que dice la lógica: «biz_alc_vuelve» cuando el alcohol vuelve a la tienda (antes siempre «biz_dlv_issue»).
  if (r.ok && r.aviso) await (await import("@/lib/avisos")).avisarNegocio(r.aviso.negocio, r.tpl ?? "biz_dlv_issue", r.aviso.vars, { href: `/panel/${r.aviso.negocio}/hoy?det=${detPanel(String(numero))}`, ref: ["order", String(numero)] });
  return r.ok ? { ok: true } : r;
}
/* A-1 · «Nadie abre»: el repartidor avisa con sus tres pruebas (esperó, llamó, la foto que subió); no cierra el pedido, lo cierra el negocio. Si falta una,
   dice cuáles (lib/nadie-abre.ts). repPruebasNadie: lo que lleva hecho, para enseñárselo mientras espera. */
export async function repNadieAbre(numero: string, foto: string): Promise<R & { faltan?: PruebaNadie[] }> {
  const u = await quien();
  if (!u) return NO;
  const num = String(numero ?? ""), r = await nadieAbre(u.id, num, String(foto ?? ""));
  if (r.ok && r.aviso) await (await import("@/lib/avisos")).avisarNegocio(r.aviso.negocio, "biz_dlv_issue", r.aviso.vars, { href: `/panel/${r.aviso.negocio}/hoy?det=${detPanel(num)}`, ref: ["order", num] });
  return r.ok ? { ok: true } : { ok: false, msg: r.msg, ...(r.pruebas ? { faltan: r.pruebas.faltan } : {}) };
}
export async function repPruebasNadie(numero: string): Promise<PruebasNadie | null> {
  const u = await quien();
  return u ? pruebasDelRepartidor(u.id, String(numero ?? "")) : null;
}
/* 9al-8 · La revisión de la identificación en la puerta (pedido con alcohol): el repartidor la registra con su ubicación y solo con «ok» se puede entregar.
   El servidor decide (lib/alcohol-id.ts); aquí solo se resuelve el pedido DE ESTE repartidor y se dice el error en palabras. */
export async function repRevisarId(numero: string, entrada: EntradaRevision, punto: { lat: number; lng: number } | null): Promise<R & { resultado?: ResultadoId; entregar?: boolean; mensaje?: Bi }> {
  const u = await quien();
  if (!u) return NO;
  const num = String(numero ?? "");
  if (!NUM_REPARTO.test(num)) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
  const { db } = await import("@/lib/db");
  const o = (await db().query<{ id: string }>(`select o.id::text from operations o join delivery_drivers d on d.id = o.driver_id where o.number = $2 and d.user_id = $1 and d.status = 'active' and d.kind = 'fixed'`, [u.id, num])).rows[0];
  if (!o) return { ok: false, msg: { es: "Este pedido ya no es tuyo.", en: "This order is no longer yours." } };
  const r = await revisarId(u.id, "repartidor", o.id, entrada, punto);
  return r.ok ? { ok: true, resultado: r.resultado, entregar: r.entregar, mensaje: r.msg } : r;
}
/* 9n · La oferta con cuenta regresiva: «Aceptar» inicia la entrega (trae el token de la ruta, como «Voy por el pedido»). */
export async function repOfertaAceptar(id: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await aceptarOferta(u.id, String(id ?? ""));
  if (r.ok && "aviso" in r && r.aviso) await (await import("@/lib/avisos")).avisarNegocio(r.aviso.negocio, "biz_oferta_ok", r.aviso.vars, { href: `/panel/${r.aviso.negocio}/hoy?det=${detPanel(String(r.aviso.vars.num))}`, ref: ["order", String(r.aviso.vars.num)] }).catch(() => undefined);
  if (r.ok && "cambio" in r && r.cambio?.length) await (await import("@/lib/repartidor-pase")).avisarPase(r.cambio).catch(() => undefined);
  return r.ok ? { ok: true, ruta: r.ruta ?? null } : r;
}
/* repartidor2-6 · Te pasan un pedido que ya salió: «Ya lo tengo» (cambia de manos) o «No puedo». */
export async function repPaseResponder(id: string, tengo: boolean): Promise<R & { numero?: string }> {
  const u = await quien();
  if (!u) return NO;
  const P = await import("@/lib/repartidor-pase");
  const r = await P.responderPase(u.id, String(id ?? ""), tengo === true);
  if (!r.ok) return r;
  await P.avisarPase(r.avisos).catch(() => undefined);
  return { ok: true, ruta: r.ruta, numero: r.numero };
}
export async function repOfertaRechazar(id: string, motivo: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await rechazarOferta(u.id, String(id ?? ""), String(motivo ?? ""));
  if (r.ok && "vencio" in r && r.vencio) await (await import("@/lib/avisos")).avisarNegocio(r.vencio.negocio, "biz_oferta_vencio", { num: r.vencio.numero }, { href: `/panel/${r.vencio.negocio}/hoy?det=${detPanel(r.vencio.numero)}`, ref: ["order", r.vencio.numero] }).catch(() => undefined);
  return r.ok ? { ok: true } : r;
}
/* 9n · Escribirle al cliente dentro de la app (§6 #20): una frase fija o un texto corto; el repartidor nunca recibe su teléfono. */
export async function repEscribir(numero: string, kind: string, texto: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await escribirCliente(u.id, String(numero ?? ""), String(kind ?? ""), String(texto ?? ""));
  if (r.ok && "aviso" in r && r.aviso) await (await import("@/lib/avisos")).avisar(r.aviso.uid, "ord_rep_msg", r.aviso.vars, { href: hrefCliente(String(numero)), ref: ["order", String(numero)] }).catch(() => undefined);
  return r.ok ? { ok: true } : r;
}
export async function repSalir(id: string): Promise<R> {

  const u = await quien();
  if (!u) return NO;
  return salirEquipo(u.id, String(id ?? ""));
}

/* 4y-3b · El chofer: sus salidas (Abordó / No llegó, Va tarde, Salió, Llegó). El servidor revisa que la salida sea suya. */
export async function choferPasoAccion(run: string, paso: "tarde" | "salio" | "llego", min?: number): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  if (!["tarde", "salio", "llego"].includes(paso)) return { ok: false, msg: { es: "Ese paso no existe.", en: "That step does not exist." } };
  return choferPaso(u.id, String(run ?? ""), paso, min == null ? undefined : Number(min));
}
export async function choferAbordoAccion(run: string, numero: string, si: boolean): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  return choferAbordo(u.id, String(run ?? ""), String(numero ?? ""), si === true);
}

/* ════════ 9w-7 · El turno y el viaje por tramos (Envíos, Mandao y los pedidos de To'Latino) ════════
   Cada acción es del repartidor con su sesión; el servidor (9w-4) decide con la base: aquí solo se llama y se dice en palabras lo que respondió. */
export async function repConectar(on: boolean): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  return ponerEnLinea(u.id, on === true);
}
export async function repFuente(id: string, on: boolean): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  return ponerFuente(u.id, String(id ?? ""), on === true);
}
/* 9w-12i1 (revisión de seguridad 9w-12, B1) · El punto y el latido escriben driver_profiles en cada llamada: con tope por persona (el mismo de
   /api/ruta/posicion, compartido entre procesos: lib/topes.ts). La app manda uno cada 30 s y el latido cada minuto (y un punto antes de cada paso con
   distancia): 20 al minuto sobra. Pasado el tope, no se escribe nada y se dice. Guardián puntoConTope. */
const TOPE_PUNTO = 20, TOPE_CUENTA_PAGOS = 5;
const MUCHOS: R = { ok: false, msg: { es: "Demasiadas ubicaciones seguidas. Espera un momento.", en: "Too many location updates in a row. Wait a moment." } };
export async function repPunto(lat: number, lng: number): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  if (!(await dentroDelTope("ruta_pos", u.id, TOPE_PUNTO))) return MUCHOS;
  return guardarPunto(u.id, Number(lat), Number(lng));
}
/* 9w-12b · El latido de la app mientras está conectado (cada minuto): si se cierra sin decirlo, el barrido lo desconecta pasado el plazo. */
export async function repLatido(): Promise<R & { enLinea?: boolean }> {
  const u = await quien();
  if (!u) return NO;
  if (!(await dentroDelTope("ruta_pos", u.id, TOPE_PUNTO))) return MUCHOS;
  return darLatido(u.id);
}
/* Aceptar EXIGE conexión: el teléfono no lo encola (aceptarTramo lo rechaza con `encolado`; aquí se manda ya, en vivo). */
export async function repTramoAceptar(oferta: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await aceptarTramo(u.id, String(oferta ?? ""));
  return r.ok ? { ok: true, tramo: r.tramo } : r;
}
export async function repTramoRechazar(oferta: string, motivo: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await rechazarTramo(u.id, String(oferta ?? ""), String(motivo ?? ""));
  return r.ok ? { ok: true } : r;
}
export async function repTramoSoltar(tramo: string, motivo: string, hora: string | null): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await soltarTramo(u.id, String(tramo ?? ""), String(motivo ?? ""), typeof hora === "string" ? hora : null);
  return r.ok ? { ok: true } : r;
}
/* 9w-12k3 (B-2, plan §3.8) · «No puedo recogerlo»: en la recogida, con su motivo; el envío se cancela, lo retenido se suelta y el equipo decide lo demás. */
export async function repTramoNegarse(tramo: string, motivo: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await negarseARecoger(u.id, String(tramo ?? ""), String(motivo ?? ""));
  return r.ok ? { ok: true } : r;
}
const PASOS_TRAMO: Estado[] = ["at_pickup", "picked_up", "at_dropoff", "delivered", "returning", "returned"];
// Solo «Llegué» se encola sin señal: es el único paso que lleva la hora del teléfono (la de cuando se tocó; la base la acota y la guarda como device_at).
const PASOS_CON_HORA: Estado[] = ["at_pickup", "at_dropoff"];
/* Un paso del viaje; un paso repetido no daña (la base lo rechaza en palabras). «Nadie recibe» (returning) lo deja la base después de 5 minutos en la puerta. */
export async function repTramoPaso(tramo: string, a: Estado, o: { bolsa?: { revisados: number; total: number } | null; hora?: string | null; nadieOrigen?: boolean } = {}): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  if (!PASOS_TRAMO.includes(a)) return { ok: false, msg: { es: "Ese paso no existe.", en: "That step does not exist." } };
  const hora = PASOS_CON_HORA.includes(a) && typeof o.hora === "string" ? o.hora : null;
  // 9w-12i1 · La geocerca y el intento de contacto (0290, tramo_mover) los dice la base; aquí, en palabras (lo demás lo traduce moverTramo o se relanza).
  // «Nadie en el origen» (§3.6) es un «Devuelto» con su incidencia: la base lo cierra (tramo_nadie_origen: foto, geocerca, intento) y lo que sigue es lo
  // MISMO que cualquier «Devuelto» (abajo: la vuelta y el libro, una sola vez y solo desde aquí).
  let r: Awaited<ReturnType<typeof moverTramo>> | Awaited<ReturnType<typeof nadieEnOrigen>>;
  if (o.nadieOrigen === true) {
    if (a !== "returned") return { ok: false, msg: { es: "Ese paso no existe.", en: "That step does not exist." } };
    r = await nadieEnOrigen(u.id, String(tramo ?? ""));
  } else {
    // 9w-12m2 · Un «lejos» o «sin ubicación» queda anotado para el equipo (delivery_geo_fallos, sin posición) y se relanza: lo que se le dice no cambia.
    try { r = await moverTramo({ userId: u.id, papel: "driver" }, String(tramo ?? ""), a, { bolsa: o.bolsa ?? null, horaTelefono: hora }).catch(async (e: unknown) => { if (esPorDistancia(e)) await anotarFueraDeZona(u.id, String(tramo ?? ""), a, e); throw e; }); }
    catch (e) { const m = enPalabrasTramo(e); if (m) return esPorDistancia(e) ? { ok: false, msg: m, reintentar: true } : { ok: false, msg: m }; throw e; }
  }
  // 9w-8 · Entregado o devuelto: el libro asienta lo CAPTURADO de ese tramo (asentarEntrega, 9w-2: una vez por cobro, la propina retenida se cobra al mismo
  // repartidor). Sin cobro capturado no asienta nada y el viaje sigue «por confirmar». Si falla, el viaje ya quedó: no se deshace y nunca se le dice «no» a
  // quien ya entregó. Lo que no llegó al libro lo asienta la red del barrido (capturasTramoAlLibro, «pagosRepartidor») y, si lanzó, queda la alerta
  // asiento-tramo:<tramo>; la propina que Stripe rechazó deja la suya dentro de asentarEntrega (cobro-tramo:<cobro>).
  // 9w-12c · «Recogí»: se cobra lo retenido del tramo de un Mandao (lib/mandao-barrido.ts › capturarAlRecoger; nunca lanza ni deshace el paso).
  if (r.ok && a === "picked_up") await capturarAlRecoger(String(tramo)).catch(() => 0);
  // 9w-12h1 · La vuelta al origen de un Mandao (plan §3.6): se retiene a quien lo pidió al «Nadie recibe» y se cobra al «Devuelto» (antes que el asiento,
  // que la pone en el libro con la regla única); al «Devuelto» también se suelta lo retenido de la vuelta del pedido que la base canceló
  // (lib/mandao-barrido.ts › retenerVuelta, trasDevolver; nunca lanzan ni deshacen el paso; lo que no alcanzan, el barrido).
  if (r.ok && a === "returning") await retenerVuelta(String(tramo)).catch(() => "no");
  if (r.ok && a === "returned") await trasDevolver(String(tramo)).catch(() => undefined);
  // 9w-12j2 · La propina retenida se cobra DESPUÉS de contestar (after): el toque no espera a Stripe; lo capturado se asienta ya.
  if (r.ok && (a === "delivered" || a === "returned")) await asentarEntrega(String(tramo), { luego: after }).catch((e) => alertarAsiento(String(tramo), `asiento-tramo:${tramo}`, String((e as Error)?.message ?? e), String((e as Error)?.message ?? e)));
  return r.ok ? { ok: true } : r;
}
/* 9w-12i1 · Escribir desde el viaje (una frase fija) y «Llamar» con número oculto: cada uno queda como intento de contacto (lo exige la base para «Nadie
   recibe» y «Nadie en el origen»). Llamar devuelve SOLO el número de To'Latino que el teléfono marca. */
export async function repTramoEscribir(tramo: string, frase: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await escribirTramo(u.id, String(tramo ?? ""), String(frase ?? ""));
  return r.ok ? { ok: true } : r;
}
export async function repTramoLlamar(tramo: string, a: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Extract<R, { ok: false }>;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  const r = await pedirLlamada({ userId: u.id }, String(tramo ?? ""), String(a ?? ""));
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;
}
/* 9w-12p1 · «Llamar al cliente» en un pedido de comida o del mercado: con número oculto, las mismas reglas que un tramo (lib/llamada.ts › pedirLlamadaPedido).
   Devuelve SOLO el número de To'Latino que el teléfono marca y el PIN de ese intento: nunca el teléfono del cliente. */
export async function repPedidoLlamar(numero: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Extract<R, { ok: false }>;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  const r = await pedirLlamadaPedido(u.id, String(numero ?? ""));
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;
}
export async function repTramoCodigo(tramo: string, codigo: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await codigoTramo(u.id, String(tramo ?? ""), String(codigo ?? ""));
  return r.ok ? { ok: true } : { ok: false, msg: r.msg };
}
export async function repTramoPrueba(tramo: string, tipo: "recogida" | "puerta" | "devuelto", media: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await pruebaTramo(u.id, String(tramo ?? ""), tipo, String(media ?? ""));
  return r.ok ? { ok: true } : r;
}

/* ════════ 9w-8 · Ganancias y Cuenta ════════
   El servidor decide todos los montos (lib/repartidor-ganancias.ts y lib/repartidor-dinero.ts): aquí solo se pide y se dice en palabras lo que respondió. */
/* «Cobrar ahora»: el monto que pide es el que vio (el servidor lo vuelve a poner a prueba: no deja más de lo disponible ni más veces de las de la tarifa);
   `token` es el del intento: dos toques con el mismo token son el MISMO pago. */
type Mal = Extract<R, { ok: false }>;
/* `cargoVisto` es el cargo que la persona VIO antes de confirmar: solo se compara (si la base pone otro, no se cobra), nunca es un monto ni un cargo. */
export async function repCobrarAhora(centavos: number, token: string, cargoVisto: number): Promise<{ ok: true; monto: number; cargo: number; estado: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Mal;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros ni movimientos de To'Latino
  const r = await cobrarAhora(u.id, Number(centavos), String(token ?? ""), Number(cargoVisto));
  return r.ok ? { ok: true, monto: r.monto, cargo: r.cargo, estado: r.estado } : r;
}
export async function repMovimientos(cursor: string | null): Promise<{ filas: Movimiento[]; siguiente: string | null } | null> {
  const u = await quien();
  if (u && (await soloFijo(u.id))) return null; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros ni movimientos de To'Latino
  return u ? misMovimientos(u.id, typeof cursor === "string" ? cursor : null) : null;
}
/* 9w-12j4 · Más viajes (la pantalla «Viajes»), por cursor, solo los de la sesión. */
export async function repViajes(cursor: string | null): Promise<{ filas: ViajeG[]; siguiente: string | null } | null> {
  const u = await quien();
  return u ? viajesPagina(u.id, typeof cursor === "string" ? cursor : null, 30) : null;
}
/* El enlace para conectar (o seguir conectando) su cuenta de pagos. */
export async function repCuentaPagos(): Promise<{ ok: true; enlace: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Mal;
  if (!(await segundaEtapaAbierta())) return ETAPA1; // 9dd-5 · las cuentas Stripe Connect del independiente son de la segunda etapa
  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros de To'Latino
  // 9w-12k3 (C-10) · Cada toque crea un enlace en Stripe: con tope por persona (compartido entre procesos; llave propia dentro del cubo «ruta_pos», no el del punto). 5 al minuto sobra para quien reintenta.
  if (!(await dentroDelTope("ruta_pos", `cuenta-pagos:${u.id}`, TOPE_CUENTA_PAGOS))) return { ok: false, msg: { es: "Demasiados intentos seguidos. Espera un momento.", en: "Too many attempts in a row. Wait a moment." } };
  return abrirCuentaRepartidor(u.id);
}
/* Lo que el negocio le propone a quien trae un código (antes de entrar al equipo): solo con el teléfono de su sesión. */
export async function repInvitacion(codigo: string): Promise<InvitacionVista | null> {
  const u = await quien();
  return u ? invitacionConTerminos(u.phone, String(codigo ?? "")) : null;
}
export async function repTerminos(id: string, acepta: boolean): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  const r = await responderTerminos(u.id, String(id ?? ""), acepta === true);
  return r.ok ? { ok: true } : r;
}

/* ════════ 9w-con · El alta del independiente (pantallas de alta-bloques.ts conectadas) ════════
   El servidor decide todo (lib/repartidor-papeles.ts, con el interruptor reparto.independientes de la ciudad): aquí solo se llama y se dice en palabras. */
export async function repAltaVehiculo(v: { nombre: string; tipo: string; marca: string; modelo: string; anio: string; color: string; placa: string; bolsa: boolean }): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  const { ubicacion } = await import("@/lib/ubicacion");
  const loc = await ubicacion(u);
  const { empezarAlta } = await import("@/lib/repartidor-papeles");
  const r = await empezarAlta(u.id, loc.c.id, { nombre: v?.nombre, tipo: v?.tipo, marca: v?.marca, modelo: v?.modelo, anio: v?.anio, color: v?.color, placa: v?.placa, bolsa: v?.bolsa });
  return r.ok ? { ok: true } : r;
}
/* «Autorizo y seguir»: el consentimiento con la versión que leyó y, con él, la página del proveedor de la verificación (la base exige el consentimiento). */
export async function repAntecedentesAutorizo(version: string): Promise<{ ok: true; enlace: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Extract<R, { ok: false }>;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  if (await fijoSinAlta(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · la verificación es del alta: solo con el alta empezada
  const { consentirAntecedentes, pedirAntecedentes } = await import("@/lib/repartidor-papeles");
  const c = await consentirAntecedentes(u.id, String(version ?? ""));
  if (!c.ok) return c;
  const r = await pedirAntecedentes(u.id, c.consentimiento);
  return r.ok ? { ok: true, enlace: r.url } : r;
}
/* «Seguir en la página del servicio»: el enlace de SU verificación ya pedida (solo la dueña). */
export async function repAntecedentesEnlace(): Promise<{ ok: true; enlace: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Extract<R, { ok: false }>;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  if (await fijoSinAlta(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · la verificación es del alta: solo con el alta empezada
  const { enlaceAntecedentes } = await import("@/lib/repartidor-papeles");
  const r = await enlaceAntecedentes(u.id);
  return r.ok ? { ok: true, enlace: r.url } : r;
}
/* «Ver mi documento»: el enlace firmado de 5 minutos, solo de la persona dueña. */
export async function repDocumentoVer(id: string): Promise<{ ok: true; enlace: string } | { ok: false; msg: Bi; sinSesion?: true }> {
  const u = await quien();
  if (!u) return NO as Extract<R, { ok: false }>;
  if (!(await segundaEtapaAbierta())) return ETAPA1;
  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · ni documentos de independiente
  const { enlaceDocumento } = await import("@/lib/repartidor-papeles");
  const e = await enlaceDocumento(u.id, String(id ?? ""));
  return e ? { ok: true, enlace: e.url } : { ok: false, msg: { es: "No pudimos abrir el documento.", en: "We could not open the document." } };
}

/* 0829 · Lo que subió tarde (lib/cobro-tardio.ts): el repartidor ve qué pasó con cada cobro suyo y, si se decidió que no cobró, dice una vez que no está de acuerdo. */
export async function repCobrosTarde(): Promise<Array<import("@/lib/cobro-tardio").MiCobroTarde>> {
  const u = await quien();
  return u ? (await import("@/lib/cobro-tardio")).misCobrosTarde(u.id) : [];
}
export async function repCobroDesacuerdo(cobro: string, nota: string): Promise<R> {
  const u = await quien();
  if (!u) return NO;
  return (await import("@/lib/cobro-tardio")).noDeAcuerdo(u.id, String(cobro ?? ""), String(nota ?? ""));
}
