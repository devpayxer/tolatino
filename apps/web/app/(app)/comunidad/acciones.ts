"use server";
/* Comunidad · acciones del vecino (muro, publicar, la publicación y su hilo). Todo pide sesión y que la llamada venga de nuestra
   página; las reglas las deciden lib/comunidad.ts y lib/comunidad-hilo.ts (filtro, sanciones, límites, negocio propio, rango, bloqueos). */
import { revalidatePath } from "next/cache";
import { dentroDelTope } from "@/lib/topes";
import { dispositivo, mismoOrigen, yo } from "@/lib/cuenta";
import { borrar, deshacerBorrar, editar, enComunidad, muro, negociosParaRecomendar, publicar, type Entrada } from "@/lib/comunidad";
import { bloquear, deshacer, dejarDeSeguir, editarPerfil, perfilVecino, seguidores, seguir, siguiendo, silenciar, bloqueadosYSilenciados } from "@/lib/vecinos";
import { conversacion, enviar, misConversaciones, nuevos, reportarConversacion } from "@/lib/mensajes-vecinos";
import { borrarComentario, comentar, ediciones, editarComentario, guardar, hilo, meSirvio, respuestas, votar, votarEncuesta } from "@/lib/comunidad-hilo";
import type { Filtros } from "@/lib/comunidad-comun";
import { ubicacion } from "@/lib/ubicacion";
import { reportar } from "@/lib/moderacion";
import { destacarRecomendacion } from "@/lib/puntos";
import { tabla } from "@/lib/tabla";
import { canjear, cuponesCiudad, misCanjes } from "@/lib/cupones";
import { movimientos } from "@/lib/monedas";

type Bi = { es: string; en: string };
const NO_ORIGEN: Bi = { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." };
const ENTRA: Bi = { es: "Entra para seguir.", en: "Sign in to continue." };
const BIENVENIDA: Bi = { es: "Antes de seguir, termina tu bienvenida a la Comunidad.", en: "Before continuing, finish your Community welcome." };
const MENOR: Bi = { es: "La Comunidad es para personas de 18 años o más.", en: "The Community is for people 18 or older." };
/* Toda acción de la Comunidad pide sesión, que venga de nuestra página y que la persona ya haya entrado (bienvenida + 18 años o más). */
async function quien() {
  if (!(await mismoOrigen())) return { e: { ok: false as const, msg: NO_ORIGEN } };
  const u = await yo();
  if (!u) return { e: { ok: false as const, entrar: true as const, msg: ENTRA } };
  const c = await enComunidad(u.id);
  return c.ok ? { u } : { e: { ok: false as const, msg: c.menor ? MENOR : BIENVENIDA } };
}
const texto = (x: unknown, n: number) => String(x ?? "").slice(0, n);
/* 11 dic (OP1 · D) · La ciudad que la persona está viendo (cookie del servidor): comentar y votar solo ahí o en la de su perfil (lib/comunidad-hilo.ts). */
const dondeEsta = async (u: { id: string }) => (await ubicacion(u)).c.id;
const lista = (x: unknown, n: number, largo: number) => (Array.isArray(x) ? x.slice(0, n + 1).map((y) => texto(y, largo + 1)) : []);
function entrada(p: Partial<Entrada>): Entrada {
  return {
    kind: texto(p?.kind, 20) as Entrada["kind"], body: texto(p?.body, 1001), topic: p?.topic ? texto(p.topic, 20) : null, business: p?.business ? texto(p.business, 80) : null,
    para: lista(p?.para, 3, 40), opts: lista(p?.opts, 4, 60), dias: Number(p?.dias) || 0, fotos: lista(p?.fotos, 4, 36), noEsMio: p?.noEsMio === true,
  };
}

export async function comPublicar(p: Partial<Entrada>) {
  const q = await quien();
  if (q.e) return q.e;
  const loc = await ubicacion(q.u);
  const r = await publicar(q.u.id, loc.c.id, entrada(p));
  /* 18 dic (fundador: «en el móvil el post nuevo se queda en el 4.º lugar») · En el teléfono se vuelve con «atrás» (el gesto del iPhone), y el router de
     Next restauraba el muro de su caché, el de ANTES de publicar. Revalidar en la misma acción vacía esa caché del cliente: al volver, el muro se pide otra
     vez al servidor y lo recién publicado sale primero (muro › mias). */
  if (r.ok) revalidatePath("/comunidad");
  return r;
}
export async function comEditar(id: string, p: Partial<Entrada>) {
  const q = await quien();
  if (q.e) return q.e;
  const e = entrada({ ...p, kind: "publicacion" });
  return editar(q.u.id, texto(id, 20), { body: e.body, topic: e.topic, para: e.para, fotos: e.fotos });
}
export async function comBorrar(id: string) { const q = await quien(); return q.e ?? borrar(q.u.id, texto(id, 20)); }
export async function comDeshacer(id: string) { const q = await quien(); return q.e ?? deshacerBorrar(q.u.id, texto(id, 20)); }
export async function comVotar(id: string, v: number) {
  const q = await quien();
  if (q.e) return q.e;
  return votar(q.u.id, "post", texto(id, 20), v === 1 ? 1 : -1, await dispositivo(false), await dondeEsta(q.u));
}
/* En comentarios y respuestas solo hay voto a favor: el mismo toque lo quita. Otra cosa se rechaza sin tocar nada. */
export async function comVotarCm(id: string, v: number) {
  const q = await quien();
  if (q.e) return q.e;
  if (v !== 1) return { ok: false as const, msg: { es: "En los comentarios solo hay «Me gusta».", en: "Comments only have “Like”." } };
  return votar(q.u.id, "comment", texto(id, 20), 1, await dispositivo(false), await dondeEsta(q.u));
}
export async function comComentar(post: string, p: { body?: unknown; business?: unknown; parent?: unknown; replyTo?: unknown }) {
  const q = await quien();
  if (q.e) return q.e;
  return comentar(q.u.id, texto(post, 20), { body: texto(p?.body, 601), business: p?.business ? texto(p.business, 80) : null, parent: p?.parent ? texto(p.parent, 20) : null, replyTo: p?.replyTo ? texto(p.replyTo, 20) : null }, await dondeEsta(q.u));
}
/* 16 dic · Editar un comentario propio (lib/comunidad-hilo.ts › editarComentario: la misma revisión que comentar; la versión anterior queda). */
export async function comEditarCm(id: string, body: string) {
  const q = await quien(); if (q.e) return q.e;
  // 16 dic · Tope de ediciones por persona y hora (además de las 20 por comentario): editar sin fin no inunda el hilo de avisos en vivo.
  if (!(await dentroDelTope("com_editar", q.u.id, 60, 3600))) return { ok: false as const, msg: { es: "Editaste muchos comentarios seguidos. Prueba en un rato.", en: "You edited many comments in a row. Try again in a while." } };
  return editarComentario(q.u.id, texto(id, 20), texto(body, 601));
}
export async function comBorrarCm(id: string) { const q = await quien(); return q.e ?? borrarComentario(q.u.id, texto(id, 20)); }
export async function comMeSirvio(post: string, cm: string) { const q = await quien(); return q.e ?? meSirvio(q.u.id, texto(post, 20), texto(cm, 20)); }
export async function comEncuesta(id: string, opt: number) { const q = await quien(); return q.e ?? votarEncuesta(q.u.id, texto(id, 20), Number(opt), await dispositivo(true), await dondeEsta(q.u)); }
export async function comGuardar(id: string) { const q = await quien(); return q.e ?? guardar(q.u.id, texto(id, 20)); }

// solo lectura (con sesión): «Ver ediciones» de un comentario, con las mismas reglas que el hilo (lib/comunidad-hilo.ts › ediciones).
export async function comEdiciones(id: string) {
  const q = await quien();
  if (q.e) return q.e;
  const v = await ediciones(texto(id, 20), q.u.id);
  return v ? { ok: true as const, versiones: v } : { ok: false as const, msg: { es: "Ese comentario ya no está.", en: "That comment is gone." } };
}
// solo lectura (con sesión): la página siguiente del muro.
export async function comPagina(f: Filtros, cursor: string) {
  const q = await quien();
  if (q.e) return q.e;
  const loc = await ubicacion(q.u);
  const F: Filtros = { tab: f?.tab === "sig" ? "sig" : "todo", kind: (["pregunta", "recomendacion", "encuesta", "publicacion"] as const).find((k) => k === f?.kind) ?? null,
    dist: ([5, 10, 30] as const).find((d) => d === f?.dist) ?? 0, orden: f?.orden === "new" ? "new" : "top" };
  return { ok: true as const, ...(await muro(q.u.id, loc.c.id, loc, F, texto(cursor, 80))) };
}
// solo lectura (con sesión): negocios de la ciudad para recomendar.
export async function comNegocios(qs: string) {
  const q = await quien();
  if (q.e) return { ok: true as const, items: [] };
  const loc = await ubicacion(q.u);
  return { ok: true as const, items: await negociosParaRecomendar(loc.c.id, texto(qs, 60)) };
}
// solo lectura (con sesión): el hilo (otra página u otro orden) y las respuestas de un comentario.
export async function comHilo(post: string, orden: string, cursor: string | null) {
  const q = await quien();
  if (q.e) return q.e;
  const h = await hilo(texto(post, 20), q.u.id, cursor ? texto(cursor, 40) : null, orden === "new" ? "new" : "top");
  return h ? { ok: true as const, h } : { ok: false as const, msg: { es: "Esta publicación ya no está.", en: "This post is no longer here." } };
}
export async function comRespuestas(root: string, cursor: string | null) {
  const q = await quien();
  if (q.e) return q.e;
  const r = await respuestas(texto(root, 20), q.u.id, cursor ? texto(cursor, 20) : null);
  return r ? { ok: true as const, ...r } : { ok: false as const, msg: { es: "Ese comentario ya no está.", en: "That comment is gone." } };
}

/* ── 5c · Vecinos: seguir, silenciar, bloquear (con Deshacer) y mi perfil ── */
const uid = (x: unknown) => texto(x, 36);
export async function vecSeguir(id: string, on: boolean) { const q = await quien(); return q.e ?? (on ? seguir(q.u.id, uid(id)) : dejarDeSeguir(q.u.id, uid(id))); }
export async function vecBloquear(id: string) { const q = await quien(); return q.e ?? bloquear(q.u.id, uid(id)); }
export async function vecSilenciar(id: string) { const q = await quien(); return q.e ?? silenciar(q.u.id, uid(id)); }
export async function vecDeshacer(id: string, kind: string) { const q = await quien(); return q.e ?? deshacer(q.u.id, uid(id), kind === "mute" ? "mute" : "block"); }
export async function vecPerfil(p: { bio?: unknown; apodo?: unknown; desde?: unknown; ocultar?: unknown }) {
  const q = await quien();
  if (q.e) return q.e;
  return editarPerfil(q.u.id, { bio: texto(p?.bio, 400), apodo: texto(p?.apodo, 60), desde: Number(p?.desde) || null, ocultar: p?.ocultar === true });
}
// solo lectura (con sesión): más publicaciones de un perfil y las listas de Mi cuenta.
export async function vecPublicaciones(id: string, cursor: string) {
  const q = await quien();
  if (q.e) return q.e;
  const v = await perfilVecino(q.u.id, uid(id), texto(cursor, 60));
  return v ? { ok: true as const, pubs: v.pubs, mas: v.mas } : { ok: false as const, msg: { es: "No encontramos a este vecino.", en: "We could not find this neighbor." } };
}
export async function vecLista(l: string, cursor: string) {
  const q = await quien();
  if (q.e) return q.e;
  const c = texto(cursor, 80) || null, es = q.u.lang !== "en";
  if (l === "bloqueados") return { ok: true as const, ...(await bloqueadosYSilenciados(q.u.id, c, es)) };
  return { ok: true as const, ...(await (l === "seguidores" ? seguidores : siguiendo)(q.u.id, c, es)) };
}

/* ── 5c · Mensajes entre vecinos ── */
export async function dmEnviar(otro: string, t: string, foto: string | null = null) {
  const q = await quien();
  if (q.e) return q.e;
  const loc = await ubicacion(q.u);
  // 9t · foto: el id que devolvió /api/mensajes/foto (para=dm); lib/mensajes-vecinos.ts mira que sea de esta persona, sin usar y de las últimas 24 h.
  return enviar(q.u.id, uid(otro), texto(t, 1001), loc.c.id, foto ? texto(foto, 40) : null);
}
export async function dmNuevos(otro: string, desde: string) {
  const q = await quien();
  if (q.e) return q.e;
  const L = await nuevos(q.u.id, uid(otro), texto(desde, 20));
  return L ? { ok: true as const, msjs: L } : { ok: false as const, msg: { es: "No encontramos esta conversación.", en: "We could not find this conversation." } };
}
export async function dmAnteriores(otro: string, antes: string) {
  const q = await quien();
  if (q.e) return q.e;
  const c = await conversacion(q.u.id, uid(otro), texto(antes, 20));
  return c ? { ok: true as const, msjs: c.msjs, mas: c.mas } : { ok: false as const, msg: { es: "No encontramos esta conversación.", en: "We could not find this conversation." } };
}
export async function dmLista(cursor: string) {
  const q = await quien();
  if (q.e) return q.e;
  return { ok: true as const, ...(await misConversaciones(q.u.id, texto(cursor, 60))) };
}
export async function dmReportar(otro: string, motivo: string, nota: string) {
  const q = await quien();
  if (q.e) return q.e;
  return reportarConversacion(q.u.id, uid(otro), texto(motivo, 20), texto(nota, 400), await dispositivo(false));
}

/* ── 5d · Reportar una publicación, un comentario o a una persona (motivo de REP + detalle opcional; el dispositivo sale de la cookie
   del servidor, nunca del cliente: auto-ocultar cuenta personas y dispositivos distintos). ── */
export async function comReportar(que: string, id: string, motivo: string, nota: string) {
  const q = await quien();
  if (q.e) return q.e;
  const k = que === "comment" ? "comment" : que === "user" ? "user" : "post";
  return reportar(q.u.id, k, k === "user" ? uid(id) : texto(id, 20), texto(motivo, 20), texto(nota, 400), await dispositivo(false));
}

/* 5f · La Tabla del Barrio: la página siguiente (cursor) de la ciudad que se está viendo. «Destacar» una recomendación propia (Sargento Mayor). */
export async function tablaMas(mes: string, tab: string, cursor: string) {
  const q = await quien(); if (q.e) return null;
  const loc = await ubicacion(q.u);
  const t = await tabla(q.u.id, loc.c.id, mes === "anterior" ? "anterior" : "actual", tab === "rec" ? "rec" : tab === "resp" ? "resp" : "general", texto(cursor, 80));
  return t ? { filas: t.filas, mas: t.mas } : null;
}
export async function comDestacar(id: string) { const q = await quien(); return q.e ?? destacarRecomendacion(q.u.id, texto(id, 20)); }

/* 5g · Monedas y cupones: canjear (todo lo decide la base: cupo del mes, uno por persona, saldo; gasta y crea el código en la misma
   transacción) y las páginas siguientes (cursor) de los cupones de la ciudad que se ve, mis cupones y los movimientos. */
export async function monCanjear(id: string) { const q = await quien(); return q.e ?? canjear(q.u.id, texto(id, 20)); }
export async function monCupones(cursor: string) {
  const q = await quien(); if (q.e) return null;
  const loc = await ubicacion(q.u);
  return cuponesCiudad(q.u.id, loc.c.id, texto(cursor, 40));
}
export async function monMisCupones(cursor: string) { const q = await quien(); return q.e ? null : misCanjes(q.u.id, texto(cursor, 20)); }
export async function monMovimientos(cursor: string) { const q = await quien(); return q.e ? null : movimientos(q.u.id, texto(cursor, 20)); }
