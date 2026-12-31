"use client";
/* USR-FAVORITOS (diseño «To'Latino Mi cuenta» · favV): Negocios (los que guardas con el corazón y los que sigues, con
   abierto o cerrado; «Editar» para quitarlos), Platos y productos (9t: los que guardas con el corazón de la hoja del plato; «Pedir» abre el
   negocio en su menú con la hoja del plato; también los productos de Mercados y Tiendas, con «Pedir», «Ver» o «Apartar»; el que ya no sale en su
   página dice «No disponible» y no ofrece la acción; «Editar» para quitarlos),
   Vacantes, Novedades y Eventos (6b: a los que vas con RSVP y los que guardaste con el corazón; solo los que siguen en vivo). */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MisGuardados } from "@/lib/mi-cuenta";
import { bi, pagoL, tipoL } from "@/lib/jobs-txt";
import { guardarNegocio } from "../../acciones";
import { vacGuardar } from "../../n/[id]/acciones-jobs";
import { novGuardar, seguir } from "../../n/[id]/acciones-novedades";
import { evtGuardar, evtQuitarRsvp } from "../../eventos/acciones";
import { platoGuardar } from "../../n/[id]/acciones-platos";
import { comGuardar } from "../../comunidad/acciones";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { TarjetaLimpia } from "../../limpio/Tarjeta";
type MisEventos = { vas: { fid: string; href: string; t: string; s: string; party: number; foto: string | null }[]; guardados: { eid: string; href: string; t: string; s: string; foto: string | null }[] };
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { usd } from "@/lib/dinero-comun";
import { cuandoVel, type VelPublico } from "@/lib/velorio-comun";
import { velorioGuardar } from "../../aviso/acciones";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import type { ReactNode } from "react";

export function Guardados({ dib, d, ev, vel, f, es, yo, tarjetas = [] }: { tarjetas?: TarjetaL[]; dib?: ReactNode; d: MisGuardados; ev: MisEventos; vel: VelPublico[]; f: "biz" | "items" | "vac" | "nov" | "evt" | "pub" | "vel"; es: boolean; yo: Yo }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const router = useRouter(), ui = useCuentaUi();
  const [ed, setEd] = useState(false), [busy, setBusy] = useState(false);
  const quitar = async (f2: () => Promise<{ ok: boolean }>, msg: string) => {
    if (busy) return; setBusy(true);
    const r = await f2().catch(() => null);
    setBusy(false);
    if (r?.ok) { ui.toast(msg); refrescar(router); } else ui.toast(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
  };
  const B: Bloque[] = [{ type: "chips", items: ([["biz", E2("Negocios", "Businesses"), d.negocios.length], ["items", E2("Platos y productos", "Dishes & products"), d.platos.length], ["vac", E2("Vacantes", "Jobs"), d.vacantes.length], ["nov", E2("Novedades", "Updates"), d.novedades.length], ["pub", E2("Comunidad", "Community"), d.publicaciones.length], ["evt", E2("Eventos", "Events"), ev.vas.length + ev.guardados.length], ...(vel.length || f === "vel" ? [["vel", E2("Avisos de velorio", "Funeral notices"), vel.length]] : [])] as [string, string, number][])
    .map(([k, l, n]) => ({ l: `${l} · ${n}`, on: f === k, onClick: () => router.push(k === "biz" ? "/cuenta/guardados" : `/cuenta/guardados?f=${k}`) })) }];
  if (f === "biz") {
    if (!d.negocios.length) B.push({ type: "empty", dib, ic: "heart", t: E2("Todavía no guardas negocios", "No saved businesses yet"), s: E2("Toca el corazón en un negocio, o síguelo desde sus novedades, y aquí lo tienes a mano.", "Tap the heart on a business, or follow it from its updates, and keep it handy here."), cta: E2("Explorar negocios", "Explore businesses"), onCta: () => router.push("/negocios") });
    else {
      B.push({ type: "sec", t: `${d.negocios.length} ${d.negocios.length === 1 ? E2("negocio", "business") : E2("negocios", "businesses")}`, fs: "15px", mt: "2px", a: ed ? E2("Listo", "Done") : E2("Editar", "Edit"), onA: () => setEd(!ed) });
      const meta = (x: MisGuardados["negocios"][number]) => u([x.subs, x.rating ? `★ ${x.rating.toFixed(1)}` : null].filter(Boolean).join(" · "));
      if (!ed) B.push({ type: "biz", items: d.negocios.map((x) => ({ name: x.name, meta: meta(x), ver: x.verified, slot: x.open == null ? "" : x.open ? E2("Abierto", "Open") : E2("Cerrado", "Closed"), img: x.foto ?? undefined, on: () => router.push(`/n/${x.id}`) })) });
      else B.push({ type: "rows", rows: d.negocios.map((x) => ({
        key: x.id, ph: x.foto, ini: x.name.slice(0, 1), t: x.name, tag: x.open == null ? null : x.open ? [E2("ABIERTO", "OPEN"), "signal"] : [E2("CERRADO", "CLOSED"), "neutral"],
        s: [meta(x), x.sigue ? E2("LO SIGUES", "FOLLOWING") : null].filter(Boolean).join(" · "), chev: true, on: () => router.push(`/n/${x.id}`),
        acts: [...(x.saved ? [[E2("Quitar", "Remove"), "secondary", () => quitar(() => guardarNegocio(x.id), E2(`Quitaste ${x.name} de guardados.`, `Removed ${x.name} from saved.`))] as [string, string, () => void]] : []),
          ...(x.sigue ? [[E2("Dejar de seguir", "Unfollow"), "secondary", () => quitar(() => seguir(x.id), E2(`Ya no sigues a ${x.name}.`, `You no longer follow ${x.name}.`))] as [string, string, () => void]] : [])],
      })) });
    }
  }
  // 9t · Platos y productos (favV): foto, nombre, NEGOCIO, precio de su ficha (por libra «/lb», como el mercado) y la acción de su módulo, que abre el
  // negocio en su pestaña con la hoja de ese plato o producto: «Pedir» (menú; mercado que toma pedidos), «Ver» (mercado sin pedidos), «Apartar»
  // (tienda). Lo agotado: «AGOTADO» y «Ver». Lo que ya no sale en su página: «NO DISPONIBLE», sin precio ni acción (abre el negocio). «Editar» → «Quitar».
  if (f === "items") {
    const money = usd;
    type PG = MisGuardados["platos"][number];
    const precio = (x: PG) => `${money(x.cents)}${x.peso ? "/lb" : ""}`;
    const hoja = (x: PG) => (x.mod === "menu" ? `/n/${x.biz}?${x.pro ? "tab=menu&" : ""}plato=${encodeURIComponent(x.id)}` : `/n/${x.biz}?tab=${x.mod === "merc" ? "svc" : "shop"}&producto=${encodeURIComponent(x.id)}`);
    const ir = (x: PG) => (x.disponible ? hoja(x) : `/n/${x.biz}`);
    const accion = (x: PG) => (x.agotado ? E2("Ver", "View") : x.mod === "tienda" ? E2("Apartar", "Hold") : x.mod === "merc" && !x.ord ? E2("Ver", "View") : E2("Pedir", "Order"));
    if (!d.platos.length) B.push({ type: "empty", dib, ic: "heart", t: E2("Sin platos guardados", "No saved dishes"), s: E2("Guarda tus platos favoritos desde el menú de cada negocio.", "Save your favorite dishes from each business menu.") });
    else {
      B.push({ type: "sec", t: `${d.platos.length} ${d.platos.length === 1 ? E2("guardado", "saved") : E2("guardados", "saved")}`, fs: "15px", mt: "2px", a: ed ? E2("Listo", "Done") : E2("Editar", "Edit"), onA: () => setEd(!ed) });
      B.push({ type: "rows", rows: d.platos.map((x) => ({
        key: x.id, ph: x.foto, ini: bi(x.name, es).slice(0, 1), t: bi(x.name, es), s: u(x.bname), chev: true, on: () => router.push(ir(x)),
        ...(x.disponible ? { v: precio(x) } : { tag: [E2("NO DISPONIBLE", "NOT AVAILABLE"), "neutral"] as [string, string], x: E2("No disponible por ahora en la página del negocio.", "Not available on the business’s page right now.") }),
        ...(x.disponible && x.agotado ? { tag: [E2("AGOTADO", "SOLD OUT"), "neutral"] as [string, string] } : {}),
        acts: ed ? [[E2("Quitar", "Remove"), "secondary", () => quitar(() => platoGuardar(x.id), E2(`Quitaste ${bi(x.name, es)} de guardados.`, `Removed ${bi(x.name, es)} from saved.`))]] as [string, string, () => void][]
          : x.disponible ? [[accion(x), "primary", () => router.push(ir(x))]] as [string, string, () => void][] : [],
      })) });
    }
  }
  if (f === "vac") B.push(d.vacantes.length ? { type: "rows", rows: d.vacantes.map((x) => ({
    key: x.id, ph: x.foto, ini: x.bname.slice(0, 1), t: bi(x.title, es), s: u(`${x.bname} · ${tipoL(x.kind, es)}`), v: pagoL(x.payFrom, x.payTo, es), vs: x.tips ? E2("+ PROPINAS", "+ TIPS") : undefined, chev: true,
    on: () => router.push(`/n/${x.biz}/empleo/${x.id}`), acts: [[E2("Quitar", "Remove"), "secondary", () => quitar(() => vacGuardar(x.id), E2("Vacante quitada de guardados.", "Job removed from saved."))]],
  })) } : { type: "empty", dib, ic: "brief", t: E2("Sin vacantes guardadas", "No saved jobs"), s: E2("Guarda vacantes con el corazón en la pestaña Jobs de cada negocio.", "Save jobs with the heart in each business’s Jobs tab."), cta: E2("Explorar negocios", "Explore businesses"), onCta: () => router.push("/negocios") });
  if (f === "nov") B.push(d.novedades.length ? { type: "rows", rows: d.novedades.map((x) => ({
    key: x.id, ph: x.foto, ini: x.bname.slice(0, 1), t: x.title, s: u(x.bname), chev: true, on: () => router.push(`/n/${x.biz}?tab=nov`),
    acts: [[E2("Quitar", "Remove"), "secondary", () => quitar(() => novGuardar(x.id), E2("Novedad quitada de guardados.", "Update removed from saved."))]],
  })) } : { type: "empty", dib, ic: "news", t: E2("Sin novedades guardadas", "No saved updates"), s: E2("Guarda las ofertas que te gustan en las novedades de cada negocio.", "Save the deals you like in each business’s updates.") });
  // 11 dic (QA1) · Las publicaciones de la Comunidad que guardas con «Guardar»: abren la publicación; «Quitar» la saca de guardados (comGuardar alterna).
  if (f === "pub") B.push(d.publicaciones.length ? { type: "rows", rows: d.publicaciones.map((x) => ({
    key: x.id, ini: x.autor.slice(0, 1), t: x.body.length > 90 ? `${x.body.slice(0, 90).trimEnd()}…` : x.body, s: u(x.autor), chev: true, on: () => router.push(`/comunidad/p/${x.id}`),
    acts: [[E2("Quitar", "Remove"), "secondary", () => quitar(() => comGuardar(x.id), E2("Publicación quitada de guardados.", "Post removed from saved."))]],
  })) } : { type: "empty", dib, ic: "heart", t: E2("Sin publicaciones guardadas", "No saved posts"), s: E2("Guarda una publicación de la Comunidad desde su menú y aquí la tienes a mano.", "Save a Community post from its menu and keep it handy here."), cta: E2("Ir a la Comunidad", "Go to the Community"), onCta: () => router.push("/comunidad") });
  // Ig-7 · Los avisos de velorio guardados: solo los que siguen a la vista (velorio_guardados).
  if (f === "vel") B.push(vel.length ? { type: "rows", rows: vel.map((x) => { const p = x.servicios.find((z) => z.dia >= x.hoy) ?? x.servicios[x.servicios.length - 1]; return {
    key: x.id, ini: x.nombre.slice(0, 1), t: x.nombre, s: x.cancelado ? E2("SE CANCELÓ", "CANCELED") : p ? u(cuandoVel(p, es)) : "", chev: true, on: () => router.push(`/aviso/${x.id}`),
    acts: [[E2("Quitar", "Remove"), "secondary", () => quitar(() => velorioGuardar(x.id), E2("Aviso quitado de guardados.", "Notice removed from saved."))]] as [string, string, () => void][] }; }) }
    : { type: "empty", dib, ic: "heart", t: E2("Sin avisos guardados", "No saved notices"), s: E2("Guarda un aviso de velorio y te avisamos si cambia la fecha, la hora o el lugar.", "Save a funeral notice and we let you know if the date, time or place changes.") });
  if (f === "evt") {
    if (!ev.vas.length && !ev.guardados.length) B.push({ type: "empty", dib, ic: "ticket", t: E2("Sin eventos todavía", "No events yet"), s: E2("Toca «Voy» en un evento o guárdalo con el corazón, y aquí lo tienes a mano.", "Tap “I’m going” on an event or save it with the heart, and keep it handy here."), cta: E2("Ver eventos", "See events"), onCta: () => router.push("/eventos") });
    if (ev.vas.length) {
      B.push({ type: "sec", t: E2(`Vas · ${ev.vas.length}`, `Going · ${ev.vas.length}`), fs: "15px", mt: "2px" });
      B.push({ type: "rows", rows: ev.vas.map((x) => ({ key: `v${x.fid}`, ph: x.foto, ini: x.t.slice(0, 1), t: x.t, s: x.s, tag: [x.party > 1 ? E2(`VAS · ${x.party}`, `GOING · ${x.party}`) : E2("VAS", "GOING"), "signal"] as [string, string], chev: true, on: () => router.push(x.href),
        acts: [[E2("Ya no voy", "Not going"), "secondary", () => quitar(() => evtQuitarRsvp(x.fid), E2("Quitamos tu RSVP. Gracias por liberar el lugar.", "We removed your RSVP. Thanks for freeing the spot."))]] as [string, string, () => void][] })) });
    }
    if (ev.guardados.length) {
      B.push({ type: "sec", t: E2(`Guardados · ${ev.guardados.length}`, `Saved · ${ev.guardados.length}`), fs: "15px", mt: "6px" });
      B.push({ type: "rows", rows: ev.guardados.map((x) => ({ key: `g${x.eid}`, ph: x.foto, ini: x.t.slice(0, 1), t: x.t, s: x.s, chev: true, on: () => router.push(x.href),
        acts: [[E2("Quitar", "Remove"), "secondary", () => quitar(() => evtGuardar(x.eid), E2("Evento quitado de guardados.", "Event removed from saved."))]] as [string, string, () => void][] })) });
    }
  }
  if (limpio) {
    /* 31 dic (MJ) · El dibujo: las siete pestañas, los negocios con su tarjeta y lo demás con su acción y «Quitar». */
    const P = [["biz", E2("Negocios", "Businesses")], ["items", E2("Platos", "Dishes")], ["evt", E2("Eventos", "Events")], ["vac", E2("Empleos", "Jobs")], ["nov", E2("Novedades", "Updates")], ["pub", E2("Comunidad", "Community")], ["vel", E2("Velorios", "Funerals")]] as const;
    const L: Bloque[] = [{ type: "chips", items: P.map(([k, l]) => ({ l, on: f === k, onClick: () => router.push(k === "biz" ? "/cuenta/guardados" : `/cuenta/guardados?f=${k}`) })) }];
    const ver = (h: string): [string, string, () => void] => [E2("Ver", "View"), "secondary", () => router.push(h)], fuera = (fn: () => Promise<{ ok: boolean }>): [string, string, () => void] => [E2("Quitar", "Remove"), "secondary", () => quitar(fn, E2("Quitado de guardados", "Removed from saved"))];
    const nada: Bloque = { type: "empty", dib, ic: "heart", t: E2("Nada guardado aquí", "Nothing saved here"), s: "" }, lista = (rows: Fila[]) => L.push(rows.length ? { type: "rows", rows } : nada);
    if (f === "biz") L.push(tarjetas.length ? { type: "pieza", el: <div className="cl-rej">{tarjetas.map((b) => <TarjetaLimpia key={b.id} b={b} origen="/cuenta/guardados" es={es} />)}</div> }
      : { type: "empty", dib, ic: "heart", t: E2("Todavía no guardas negocios", "No saved businesses yet"), s: E2("Toca el corazón de un negocio y lo tienes aquí.", "Tap the heart on a business and it shows here."), cta: E2("Ver negocios", "See businesses"), onCta: () => router.push("/negocios") });
    if (f === "items") lista(d.platos.map((x) => { const h = !x.disponible ? `/n/${x.biz}` : x.mod === "menu" ? `/n/${x.biz}?${x.pro ? "tab=menu&" : ""}plato=${encodeURIComponent(x.id)}` : `/n/${x.biz}?tab=${x.mod === "merc" ? "svc" : "shop"}&producto=${encodeURIComponent(x.id)}`;
      return { key: x.id, ph: x.foto, ini: bi(x.name, es).slice(0, 1), t: bi(x.name, es), tag: !x.disponible ? [E2("No disponible", "Not available"), ""] : x.agotado ? [E2("Agotado", "Sold out"), ""] : null, lin: [x.bname, x.disponible ? `${usd(x.cents)}${x.peso ? E2(" la libra", " a pound") : ""}` : null], on: () => router.push(h), chev: true,
        acts: [x.disponible && !x.agotado && !(x.mod === "merc" && !x.ord) ? [x.mod === "tienda" ? E2("Apartar", "Hold") : E2("Pedir", "Order"), "secondary", () => router.push(h)] : ver(h), fuera(() => platoGuardar(x.id))] }; }));
    if (f === "vac") lista(d.vacantes.map((x) => ({ key: x.id, ph: x.foto, ini: x.bname.slice(0, 1), t: bi(x.title, es), lin: [x.bname, `${pagoL(x.payFrom, x.payTo, es)}${x.tips ? E2(", más propinas", ", plus tips") : ""}`], chev: true, on: () => router.push(`/n/${x.biz}/empleo/${x.id}`), acts: [ver(`/n/${x.biz}/empleo/${x.id}`), fuera(() => vacGuardar(x.id))] })));
    if (f === "nov") lista(d.novedades.map((x) => ({ key: x.id, ph: x.foto, ini: x.bname.slice(0, 1), t: x.title, lin: [x.bname], chev: true, on: () => router.push(`/n/${x.biz}?tab=nov`), acts: [ver(`/n/${x.biz}?tab=nov`), fuera(() => novGuardar(x.id))] })));
    if (f === "pub") lista(d.publicaciones.map((x) => ({ key: x.id, ph: null, gente: true, ini: x.autor.slice(0, 1), t: x.body.length > 90 ? `${x.body.slice(0, 90).trimEnd()}…` : x.body, lin: [x.autor], chev: true, on: () => router.push(`/comunidad/p/${x.id}`), acts: [ver(`/comunidad/p/${x.id}`), fuera(() => comGuardar(x.id))] })));
    if (f === "vel") lista(vel.map((x) => { const p = x.servicios.find((z) => z.dia >= x.hoy) ?? x.servicios[x.servicios.length - 1]; return { key: x.id, ph: null, ini: x.nombre.slice(0, 1), t: x.nombre, lin: [x.cancelado ? E2("Se canceló", "Canceled") : p ? cuandoVel(p, es).replace(/ · /g, ", ") : null, E2("Te avisamos si cambia la hora", "We tell you if the time changes")], chev: true, on: () => router.push(`/aviso/${x.id}`), acts: [ver(`/aviso/${x.id}`), fuera(() => velorioGuardar(x.id))] }; }));
    if (f === "evt") lista([...ev.vas.map((x): Fila => ({ key: `v${x.fid}`, ph: x.foto, ini: x.t.slice(0, 1), t: x.t, tag: [x.party > 1 ? E2(`Van ${x.party}`, `${x.party} going`) : E2("Vas", "Going"), "signal"], lin: [x.s.replace(/ · /g, ", ")], chev: true, on: () => router.push(x.href), acts: [ver(x.href), [E2("Ya no voy", "Not going"), "secondary", () => quitar(() => evtQuitarRsvp(x.fid), E2("Listo. Gracias por liberar el lugar", "Done. Thanks for freeing the spot"))]] })),
      ...ev.guardados.map((x): Fila => ({ key: `g${x.eid}`, ph: x.foto, ini: x.t.slice(0, 1), t: x.t, lin: [x.s.replace(/ · /g, ", ")], chev: true, on: () => router.push(x.href), acts: [ver(x.href), fuera(() => evtGuardar(x.eid))] }))]);
    return <Marco es={es} code="USR-FAVORITOS" t={E2("Guardados", "Saved")} s="" blocks={L} yo={yo} ui={ui} />;
  }
  return <Marco es={es} code="USR-FAVORITOS" t={E2("Guardados", "Saved")} s={`${d.negocios.length}${E2(" NEGOCIOS · ", " BUSINESSES · ")}${d.platos.length}${E2(" PLATOS Y PRODUCTOS · ", " DISHES & PRODUCTS · ")}${d.vacantes.length}${E2(" VACANTES · ", " JOBS · ")}${d.novedades.length}${E2(" NOVEDADES · ", " UPDATES · ")}${d.publicaciones.length}${E2(" PUBLICACIONES · ", " POSTS · ")}${ev.vas.length + ev.guardados.length}${E2(" EVENTOS", " EVENTS")}`} blocks={B} yo={yo} ui={ui} />;
}
