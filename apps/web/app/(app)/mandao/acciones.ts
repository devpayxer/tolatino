"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { misDirecciones } from "@/lib/direcciones";
import { llamadaDisponible, pedirLlamada } from "@/lib/llamada";
import { agregarContacto, cancelarMandao, editarContacto, quitarContacto, calificarMandao, cotizarMandao, linkParaCompartir, pedirMandao, programarMandao, quitarCadaSemana, reenviarLink, reintentarMandao, repetirCadaSemana, repetirMandao, revocarLinkMandao, ventanaProgramarMin, type BorradorMandao, type OtraVez, type PedidoMandao } from "@/lib/mandao-cliente";
import { vistaCot, ventanaISO } from "@/lib/mandao-vista";
import { zonaDelMandao } from "@/lib/reparto-envios";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { dentroDelTope } from "@/lib/topes";
import { ubicacion } from "@/lib/ubicacion";
import { uuid } from "@/lib/uuid";
import type { Bi, Cot, Entrada, Pedido } from "./tipos";
import { zonaDeCiudad } from "@/lib/zona-servidor";

/* 9w-11 · Las acciones de quien pide un Mandao. Cada una toma la sesión del servidor (nunca un id que mande la pantalla), llama a lib/mandao-cliente.ts y
   devuelve lo que enseña la pantalla. Aquí no se calcula ningún precio: lo dice la cotización del servidor (guardián mandaoPrecioDelServidor). */
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const NUM = /^MD-\d{1,12}$/, ID = /^\d{1,18}$/, UU = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* 9dd-5 · Mandao es de la segunda etapa del reparto: con la etapa 1 NINGUNA acción de este archivo hace nada, aunque alguien la llame directo (quien() lo mira
   primero y, cerrada, devuelve null: el mismo «no» de quien no tiene sesión). Guardián segundaEtapaApagada. */
async function quien() {
  if (!(await mismoOrigen())) return null;
  if (!(await segundaEtapaAbierta())) return null;
  return yo();
}
const SIN = no("Entra para seguir.", "Sign in to continue.");

/* 9w-12l1 (C-9) · Las acciones que tocan la tarjeta, el SMS o el Mandao («Intentar de nuevo», «Programarlo», «Cancelar», «Calificar», «Reenviar link»):
   hasta ACCION_MIN por persona en un minuto, compartido entre procesos (topes.ts; la clave es la huella, nunca el dato). El tope de fondo de «otra vez» lo
   cuenta la base (0299 › mandao_otra_vez_anotar). Guardián mandaoOtraVezConTope. */
const ACCION_MIN = 10;
const MUCHAS = no("Muchos intentos seguidos. Espera un minuto.", "Too many tries in a row. Wait a minute.");
const cabe = (userId: string) => dentroDelTope("mandao_cotizar", `accion:${userId}`, ACCION_MIN);
const PROP = (c: unknown) => { const n = Number(c); return Number.isInteger(n) && n >= 0 && n <= 20000 ? n : 0; };

async function borrador(userId: string, e: Entrada): Promise<{ ok: true; b: BorradorMandao } | { ok: false; msg: Bi }> {
  if (!["send", "fetch", "between"].includes(e?.tipo) || !ID.test(String(e.para ?? ""))) return no("Elige para quién es.", "Choose who it's for.");
  if (e.tipo === "between" && !ID.test(String(e.de ?? ""))) return no("Elige de quién sale.", "Choose who it's from.");
  const ciudad = (await ubicacion(await yo())).c.id;
  let miDireccion: string | null = null;
  if (e.tipo !== "between") {
    const d = (await misDirecciones(userId)).find((x) => x.lat != null && x.lng != null);
    if (!d) return no("Guarda tu dirección para pedir esto.", "Save your address to order this.");
    miDireccion = d.id;
  }
  const o = e.otra;
  const direccion: BorradorMandao["direccion"] = e.direccion === "otra" && o && o.lat != null && o.lng != null
    ? { otra: { calle: String(o.calle).slice(0, 120), apto: o.apto ? String(o.apto).slice(0, 20) : null, zip: String(o.zip), notas: o.notas ? String(o.notas).slice(0, 160) : null, pin: { lat: o.lat, lng: o.lng } } }
    : e.direccion === "laPone" ? "laPone" : "guardada";
  return { ok: true, b: { ciudad, tipo: e.tipo, vuelta: !!e.vuelta, miDireccion, para: e.para, de: e.tipo === "between" ? e.de : null, direccion, propinaCents: PROP(e.propinaCents) } };
}

/* La dirección de una persona de tu gente que manda la pantalla: solo texto y un pin opcional; el servidor la ubica, la pone en la ciudad y decide (mandao-gente.ts). */
export type LugarGente = { calle: string; apto?: string; zip: string; notas?: string; pin?: { lat: number; lng: number } | null };
const lugarDe = (l: LugarGente | null | undefined) => l && typeof l === "object" && String(l.calle ?? "").trim()
  ? { calle: String(l.calle), apto: l.apto ? String(l.apto) : null, zip: String(l.zip ?? ""), notas: l.notas ? String(l.notas) : null, pin: l.pin && Number.isFinite(Number(l.pin.lat)) && Number.isFinite(Number(l.pin.lng)) ? { lat: Number(l.pin.lat), lng: Number(l.pin.lng) } : null }
  : null;
export async function mAgregarGente(nombre: string, apodo: string, telefono: string, lugar?: LugarGente | null): Promise<{ ok: true; id: string; yaEstaba: boolean } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  const r = await agregarContacto(u.id, { nombre: String(nombre ?? ""), comoLeDices: String(apodo ?? "").trim() || null, telefono: String(telefono ?? ""), lugar: lugarDe(lugar), ciudad: (await ubicacion(u)).c.id });
  return r.ok ? { ok: true, id: r.id, yaEstaba: r.yaEstaba } : r;
}
/* «Tu gente» · Editar (cómo le dices y su dirección) y Quitar (estado: nada se borra). Solo personas TUYAS: el servidor mira la sesión, nunca un dueño que mande la pantalla. */
export async function mEditarGente(id: string, apodo: string, lugar: LugarGente | null): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  return editarContacto(u.id, String(id ?? ""), { comoLeDices: String(apodo ?? "").trim() || null, lugar: lugarDe(lugar) });
}
export async function mQuitarGente(id: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  return quitarContacto(u.id, String(id ?? ""));
}
/* 9w-12h2 (M6) · Cada cotización mide la ruta en el servidor y deja su fila: hasta COTIZAR_MIN por persona en un minuto (compartido entre procesos). */
const COTIZAR_MIN = 30;
export async function mCotizar(e: Entrada): Promise<Cot> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await dentroDelTope("mandao_cotizar", u.id, COTIZAR_MIN))) return no("Muchos precios seguidos. Espera un minuto.", "Too many prices in a row. Wait a minute.");
  const b = await borrador(u.id, e);
  if (!b.ok) return b;
  const r = await cotizarMandao(u.id, b.b);
  if (!r.ok) return { ok: false, msg: r.msg, ...(r.lejos ? { lejos: r.lejos } : {}) };
  return vistaCot(r.cot);
}
export async function mPedir(e: Entrada): Promise<Pedido> {
  const u = await quien();
  if (!u) return SIN;
  // Revisión de 9w-12h2 · Pedir con un precio viejo vuelve a cotizar (mide la ruta y deja su fila): cuenta en el mismo tope que cotizar.
  if (!(await dentroDelTope("mandao_cotizar", u.id, COTIZAR_MIN))) return no("Muchos intentos seguidos. Espera un minuto.", "Too many tries in a row. Wait a minute.");
  const b = await borrador(u.id, e);
  if (!b.ok) return b;
  if (!/^\d{1,18}$/.test(String(e.lista ?? ""))) return no("Acepta la lista de lo que no se manda.", "Accept the list of items that can't be sent.");
  const ventana = e.cuando === "later" ? ventanaISO(e.dia, e.hora, 120, await zonaDeCiudad(b.b.ciudad)) : null;
  if (e.cuando === "later" && !ventana) return no("Escoge el día y la hora.", "Pick the day and time.");
  const p: PedidoMandao = { ...b.b, que: String(e.que ?? ""), categoria: e.categoria as PedidoMandao["categoria"], tamano: e.tamano, cuando: e.cuando, ventana, acepto: e.acepto === true, lista: e.lista,
    fotoId: e.tipo === "send" && UU.test(String(e.fotoId ?? "")) ? e.fotoId : null, propinaCents: PROP(e.propinaCents), pm: String(e.pm ?? ""), cotizaciones: (e.cotizaciones ?? []).map(String), totalVistoCents: Number(e.totalVistoCents) || 0,
    topeVistoCents: Number.isInteger(e.topeVistoCents) ? Number(e.topeVistoCents) : null, sinSmsVisto: typeof e.sinSmsVisto === "string" ? e.sinSmsVisto : null, nota: typeof e.nota === "string" ? e.nota.slice(0, 400) : null,
    repetir: !!e.semana && e.cuando === "later", clave: UU.test(String(e.clave ?? "")) ? e.clave : uuid() };
  const r = await pedirMandao(u.id, p);
  // 9w-12i2 · El Mandao quedó pedido pero su link no salió (el tope de SMS se llenó entre el chequeo y el link): se dice por qué (guardián mandaoLinkNoSalio).
  // 9w-12j1 · Y si el banco pide verificar, la pantalla lo recibe (abre la hoja del banco y vuelve a pedir con la MISMA clave: el mismo Mandao).
  if (r.ok) return { ok: true, numero: r.numero, ...(r.linkNo ? { linkNo: r.linkNo } : {}), ...(r.verificar ? { verificar: r.verificar } : {}) };
  return { ok: false, msg: r.msg, ...("recotizar" in r && r.recotizar ? { precioCambio: vistaCot(r.recotizar) } : {}) };
}
export async function mCancelar(numero: string, cargoVistoCents: number): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  const r = await cancelarMandao(u.id, numero, Number(cargoVistoCents) || 0, uuid());
  if (!r.ok) return { ok: false, msg: r.cargoCents != null ? { es: "El cargo cambió: míralo y vuelve a tocar.", en: "The charge changed: take a look and tap again." } : r.msg };
  return { ok: true, msg: r.cargoCents ? { es: "Cancelado. Parte del pago se queda para el repartidor.", en: "Canceled. Part of the payment goes to the driver." } : { es: "Cancelado. Te devolvemos todo.", en: "Canceled. We refund everything." } };
}
export async function mCalificar(numero: string, estrellas: number, propinaCents: number): Promise<{ ok: true; aviso?: Bi } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  const r = await calificarMandao(u.id, numero, { estrellas: Math.trunc(Number(estrellas)), propinaCents: PROP(propinaCents), llave: uuid() });
  return r.ok ? { ok: true, ...(r.aviso ? { aviso: r.aviso } : {}) } : r;
}
export async function mQuitarSemana(id: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!ID.test(String(id))) return no("Eso ya no está.", "That's no longer there.");
  return quitarCadaSemana(u.id, id);
}
export async function mRepetirSemana(numero: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  const r = await repetirCadaSemana(u.id, numero);
  return r.ok ? { ok: true } : r;
}
export async function mReenviar(numero: string): Promise<{ ok: true; papel: "counterpart" | "origin" } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  // Revisión de 9w-12l1 · A la parte cuyo link no salió o cuyo SMS falló (la otra persona o quien entrega), no siempre a la otra persona.
  return reenviarLink(u.id, numero);
}
/* 9w-12i2 · «Nadie lo tomó»: «Intentar de nuevo» y «Programarlo» con el precio que la pantalla enseñó (el servidor lo vuelve a decir; otro = se rechaza con
   el de ahora). Si el banco pide verificar, `verificar` abre la hoja y la pantalla vuelve a llamar igual (la misma llave: no cobra dos veces). */
type Otra = { ok: true; verificar?: unknown } | { ok: false; msg: Bi; precioCents?: number };
const otra = (r: OtraVez): Otra => (r.ok ? { ok: true, ...(r.verificar ? { verificar: r.verificar } : {}) } : { ok: false, msg: r.msg, ...(r.precioCents != null ? { precioCents: r.precioCents } : {}) });
export async function mReintentar(numero: string, precioVistoCents: number): Promise<Otra> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  return otra(await reintentarMandao(u.id, numero, Math.trunc(Number(precioVistoCents))));
}
export async function mProgramar(numero: string, dia: string, hora: number, precioVistoCents: number): Promise<Otra> {
  const u = await quien();
  if (!u) return SIN;
  if (!(await cabe(u.id))) return MUCHAS;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  // Revisión de 9w-12j1 · El largo de la ventana lo pone el servidor con su tope de Configuración (el mismo que la hoja enseña).
  const v = ventanaISO(String(dia ?? ""), Math.trunc(Number(hora)), await ventanaProgramarMin(), await zonaDelMandao(numero, u.id));
  if (!v) return no("Escoge el día y la hora.", "Pick the day and time.");
  return otra(await programarMandao(u.id, numero, v, Math.trunc(Number(precioVistoCents))));
}
/* 9w-12i2 · «Quitar el link»: el link de la otra persona deja de abrir (con confirmación en la pantalla). */
export async function mRevocarLink(numero: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  return revocarLinkMandao(u.id, numero);
}
export async function mCompartir(numero: string): Promise<{ ok: true; ruta: string } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  return linkParaCompartir(u.id, numero);
}
export async function mRepetir(numero: string): Promise<{ ok: true; borrador: { tipo: string; para: string | null; de: string | null; que: string; categoria: string; tamano: string; vuelta: boolean; nota: string } } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  const r = await repetirMandao(u.id, numero);
  if (!r.ok) return r;
  const b = r.borrador;
  return { ok: true, borrador: { tipo: String(b.tipo ?? "send"), para: b.para ?? null, de: b.de ?? null, que: String(b.que ?? ""), categoria: String(b.categoria ?? "otro"), tamano: String(b.tamano ?? "bag"), vuelta: !!b.vuelta, nota: String(b.nota ?? "") } };
}
/* «Llamar» con el número oculto (lib/llamada.ts): el teléfono marca el número de To'Latino, nunca el del repartidor. */
export async function mLlamar(tramo: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; msg: Bi }> {
  const u = await quien();
  if (!u) return SIN;
  if (!ID.test(String(tramo))) return no("No se puede llamar ahora.", "Calling isn't possible right now.");
  const a = await llamadaDisponible({ userId: u.id }, tramo);
  if (!a.includes("driver")) return no("No se puede llamar ahora.", "Calling isn't possible right now.");
  const r = await pedirLlamada({ userId: u.id }, tramo, "driver");
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;
}
