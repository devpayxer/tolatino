"use client";
/* Ig-7 · Los avisos de velorio en Colas (k.queue === "velorio"): lo que se publicó, el permiso de la familia y las peticiones de «Quitar este aviso». Con las piezas de
   siempre (PanelBloques, ConfirmarMotivo). Cada decisión lleva la versión y la última petición que se ve aquí: si cambió, el servidor lo dice y no decide. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { MOTIVOS_EQUIPO_VEL, MOTIVOS_QUITAR, PARENTESCOS_VEL, TIPOS_VEL, cuandoVel, lugarVel, type DecisionVel, type LugarVel, type MotivoQuitar, type ParentescoVel, type PublicoVel, type TipoVel } from "@/lib/velorio-comun";
import { decidirVelorio } from "./acciones-velorio";
import type { Confirmar } from "./Colas";

type EF = (es: string, en: string) => string;
const ES: EF = (es) => es;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };
const cuando = (d: string, en: boolean) => new Date(d).toLocaleString(en ? "en-US" : "es-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
/* Devolver: lo que pasa después con otra petición (también en Negocios 360°). */
export const DEVOLVER_VEL = (E2: EF) => E2("Vuelve a verse. Una petición de otra persona lo esconde otra vez; una más desde la misma conexión no lo esconde sola: entra urgente en Colas.", "It becomes visible again. A request from someone else hides it again; one more from the same connection does not hide it by itself: it goes to Queues as urgent.");
export const tituloVelorio = (k: Caso, E2: EF = ES): string | null => (k.queue === "velorio" ? E2(`Aviso de velorio · ${k.negocio?.name ?? ""}`, `Funeral notice · ${k.negocio?.name ?? ""}`) : null);
export function cuerpoVelorio(k: Caso, x: { setConf: (c: Confirmar) => void; E2?: EF }): { bloques: Bloque[]; acts: Acc[] } | null {
  if (k.queue !== "velorio" || !("velorio" in k)) return null;
  const E2 = x.E2 ?? ES, es = E2("x", "") === "x", v = k.velorio;
  if (!v) return { bloques: [{ type: "empty", icon: "check", t: E2("Este aviso ya se cerró", "This notice is already closed"), s: E2("Al cerrar se borran el nombre, la foto y los lugares.", "When it closes, the name, photo and places are deleted.") }], acts: [] };
  const abierto = k.status === "open", B = (t: { es: string; en: string }) => (es ? t.es : t.en);
  const bloques: Bloque[] = [
    { type: "note", tone: v.pendiente ? "danger" : v.escondido ? "warn" : "info", icon: v.escondido ? "lock" : "info", t: v.pendiente ? (v.escondido ? E2("Alguien pidió quitarlo y ya está escondido. Decide si se devuelve o se queda quitado.", "Someone asked to remove it and it is already hidden. Decide whether it returns or stays removed.") : E2("Alguien pidió quitarlo y pasó el tope por hora, o ya se había decidido una petición suya: sigue a la vista. Míralo primero.", "Someone asked to remove it past the hourly limit, or their earlier request was already decided: it is still visible. Look at it first."))
      : v.escondido ? E2("Está escondido. Editarlo o aprobarlo no lo vuelve a mostrar.", "It is hidden. Editing or approving it does not show it again.") : v.estado === "cancelled" ? E2("Se canceló: la página muestra el nombre y que se canceló, sin fechas ni lugares.", "It was canceled: the page shows the name and that it was canceled, without dates or places.") : E2("Ya se ve. La foto no se ve hasta que la apruebes.", "It is already visible. The photo does not show until you approve it.") },
    ...(v.foto ? [{ type: "photos", k: v.fotoOk ? E2("FOTO · APROBADA", "PHOTO · APPROVED") : E2("FOTO · POR APROBAR", "PHOTO · TO APPROVE"), cols: 3, items: [{ key: v.foto, bg: `url("${v.foto}")`, onClick: () => window.open(v.foto!, "_blank", "noopener") }] } as Bloque] : []),
    { type: "kv", cols: 2, items: [{ k: E2("NOMBRE", "NAME"), v: v.nombre }, { k: E2("ESTADO", "STATUS"), v: v.estado === "cancelled" ? E2("Cancelado", "Canceled") : v.escondido ? E2("Escondido", "Hidden") : E2("Publicado", "Posted") },
      { k: E2("MENOR DE EDAD", "MINOR"), v: v.menor ? E2("Sí", "Yes") : "No" }, { k: E2("SE CIERRA", "CLOSES"), v: fechaCorta(v.cierra, es) },
      { k: E2("BUSCADORES", "SEARCH ENGINES"), v: v.busca ? E2("Sí", "Yes") : "No" }, { k: E2("FOTO AL COMPARTIR", "PHOTO WHEN SHARED"), v: v.comparte ? E2("Sí", "Yes") : "No" }] },
    { type: "rows", k: E2("PERMISO DE LA FAMILIA", "THE FAMILY’S PERMISSION"), items: v.permiso ? [{ icon: "check", t: `${v.permiso.familiar} · ${B(PARENTESCOS_VEL[v.permiso.parentesco as ParentescoVel])}`, s: `${fechaCorta(v.permiso.fecha, es)} · ${E2("foto", "photo")}: ${v.permiso.foto ? E2("sí", "yes") : "no"} · ${E2("buscadores", "search engines")}: ${v.permiso.busca ? E2("sí", "yes") : "no"}`, compact: true }] : [{ icon: "warning", t: E2("Sin permiso anotado", "No permission noted"), compact: true }] },
    ...(v.servicios.length ? [{ type: "rows", k: E2("FECHAS Y LUGARES", "DATES AND PLACES"), items: v.servicios.map((s) => ({ key: s.id, icon: "calendar", t: `${B(TIPOS_VEL[s.tipo as TipoVel])} · ${cuandoVel(s, es)}`, s: lugarVel({ lugar: s.lugar as LugarVel, publico: s.publico as PublicoVel | null, direccion: s.direccion, zona: s.zona }, k.negocio?.name ?? "", es), compact: true })) } as Bloque] : []),
    ...(v.peticiones.length ? [{ type: "rows", k: E2("PETICIONES DE QUITARLO", "REQUESTS TO REMOVE IT"), items: v.peticiones.map((p) => ({ key: p.id, icon: "bubble", t: p.motivo === "equipo" ? E2("Lo escondió el equipo", "Hidden by the team") : B(MOTIVOS_QUITAR[p.motivo as MotivoQuitar]), compact: true,
      s: `${cuando(p.at, !es)} · ${p.decision === "devolver" ? E2("se devolvió", "returned") : p.decision === "quitar" ? E2("se quedó quitado", "kept removed") : p.hid ? E2("lo escondió", "it was hidden") : E2("no lo escondió: por decidir", "not hidden: to decide")}` })) } as Bloque] : []),
  ];
  if (!abierto) return { bloques, acts: [] };
  const con = (que: DecisionVel, titulo: string, cta: string, sub: string, peligro = false) => () => x.setConf({ titulo, cta, sub, peligro, plantillas: MOTIVOS_EQUIPO_VEL[que].map(B), nota: "interna", hacer: (m) => decidirVelorio(k.id, que, v.version, v.peticion, m) });
  const acts: Acc[] = [
    ...(!v.revisada ? [{ l: v.foto && !v.fotoOk ? E2("Aprobar con la foto", "Approve with the photo") : E2("Aprobar", "Approve"), v: "action", icon: "check", onClick: con("aprobar", E2("Aprobar esta versión", "Approve this version"), E2("Aprobar", "Approve"), E2("La foto empieza a verse. Si está escondido, sigue escondido. Un cambio del negocio vuelve a esta cola.", "The photo starts to show. If it is hidden, it stays hidden. A change by the business returns to this queue.")) }] : []),
    ...(v.foto ? [{ l: E2("Quitar la foto", "Remove the photo"), icon: "image", onClick: con("rechazar_foto", E2("Quitar la foto", "Remove the photo"), E2("Quitar la foto", "Remove the photo"), E2("La foto se borra del todo. El resto del aviso sigue igual.", "The photo is deleted for good. The rest of the notice stays the same."), true) }] : []),
    ...(v.escondido && v.peticion ? [{ l: E2("Devolver a la vista", "Show it again"), icon: "check", onClick: con("devolver", E2("Devolver el aviso a la vista", "Show the notice again"), E2("Devolver", "Show again"), DEVOLVER_VEL(E2)) }] : []),
    ...(v.pendiente ? [{ l: E2("Dejarlo quitado", "Keep it removed"), v: "danger", icon: "lock", onClick: con("quitar", E2("Dejarlo quitado", "Keep it removed"), E2("Dejarlo quitado", "Keep it removed"), E2("No se vuelve a ver. Se borra en su fecha de cierre.", "It will not show again. It is deleted on its closing date."), true) }] : []),
    ...(!v.escondido && !v.pendiente ? [{ l: E2("Esconder", "Hide"), v: "danger", icon: "lock", onClick: con("esconder", E2("Esconder el aviso", "Hide the notice"), E2("Esconder", "Hide"), E2("Deja de verse en este momento.", "It stops showing right away."), true) }] : []),
  ];
  return { bloques, acts };
}
