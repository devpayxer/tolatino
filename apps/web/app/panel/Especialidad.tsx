"use client";
/* Seguridad · S-91 · Escoger de qué especialidad es un servicio: la hoja de opciones, la fila que lo pide en Servicios y su punto en «Lo que falta». Solo pregunta: qué sale en la
   página y hasta cuándo lo decide la base (1263). Componentes del panel (rows, note, head): nada nuevo. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { SinEspecialidad } from "@/lib/especialidad-servicio";
import { servicioEspecialidad } from "./acciones-servicios";
import { faltaPermiso } from "./Licencias";
import type { Ctx, Sec } from "./Panel";

const dia = (c: Pick<Ctx, "es">, d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(c.es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: "UTC" });
const de = (c: Pick<Ctx, "d">, id: string): SinEspecialidad | undefined => c.d.especialidad.faltan.find((x) => x.id === id);
/* Publicado, con su plazo pasado: ya no sale (para contar lo que se ve). */
export const sinSalir = (c: Pick<Ctx, "d">, id: string): boolean => !!de(c, id)?.pasada;
const estado = (c: Ctx, x: SinEspecialidad): string => x.fija ? c.E2("NO SE PASA A OTRA · NO SALE EN TU PÁGINA", "CAN’T BE MOVED · NOT ON YOUR PAGE") : x.oculto ? c.E2("SIN ESPECIALIDAD · NO SALE TODAVÍA", "NO SPECIALTY · NOT SHOWN YET") : x.pasada ? c.E2("SIN ESPECIALIDAD · NO SALE EN TU PÁGINA", "NO SPECIALTY · NOT ON YOUR PAGE")
  : x.vence ? c.E2(`SIN ESPECIALIDAD · SALE HASTA EL ${dia(c, x.vence).toUpperCase()}`, `NO SPECIALTY · SHOWS UNTIL ${dia(c, x.vence).toUpperCase()}`) : c.E2("SIN ESPECIALIDAD", "NO SPECIALTY");

/* En la lista de Servicios (también la de Auto y Hogar). */
export function faltaEspecialidad(c: Ctx, id: string): Partial<Fila> | null {
  const x = de(c, id);
  if (!x) return null;
  const P = x.pasada || x.oculto ? null : faltaPermiso(c, id); // donde lo escrito a mano ya pide el permiso del negocio: se dicen las dos cosas, y lleva a Tus licencias
  if (x.fija) return { m: x.revision ? c.E2(`ERA DE ${x.fija.es.toUpperCase()}, EN REVISIÓN · NO SALE EN TU PÁGINA`, `IT WAS ${(x.fija.en || x.fija.es).toUpperCase()}, UNDER REVIEW · NOT ON YOUR PAGE`)
    : c.E2(`ERA DE ${x.fija.es.toUpperCase()}, QUE PIDE PERMISO · NO SALE EN TU PÁGINA`, `IT WAS ${(x.fija.en || x.fija.es).toUpperCase()}, WHICH NEEDS A PERMIT · NOT ON YOUR PAGE`), mFg: "var(--tl-danger)",
    acts: [{ l: c.E2("Qué puedes hacer", "What you can do"), v: "secondary", icon: "info", onClick: () => c.det(`esp:${id}`) }, ...(x.revision ? [] : faltaPermiso(c, id)?.acts ?? [])] };
  if (P) return { m: c.d.enRevision.includes(id) ? c.E2("SIN ESPECIALIDAD · EN REVISIÓN · NO SALE EN TU PÁGINA", "NO SPECIALTY · UNDER REVIEW · NOT ON YOUR PAGE") : c.E2("SIN ESPECIALIDAD · FALTA TU PERMISO · NO SALE EN TU PÁGINA", "NO SPECIALTY · PERMIT NEEDED · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)", acts: [{ l: c.E2("Escoger especialidad", "Pick specialty"), v: "secondary", icon: "edit", onClick: () => c.det(`esp:${id}`) }, ...(P.acts ?? [])] };
  return { m: estado(c, x), mFg: x.oculto || x.pasada ? "var(--tl-danger)" : undefined, acts: [{ l: c.E2("Escoger especialidad", "Pick specialty"), v: "secondary", icon: "edit", onClick: () => c.det(`esp:${id}`) }] };
}
/* «Lo que falta»: un punto para todos los publicados, no uno por servicio. */
export function faltaEspecialidades(c: Ctx, antes: Bloque[] = [] /* lo demás de «Lo que falta»: van juntos bajo un solo rótulo */): Bloque[] {
  const L = c.d.especialidad.faltan.filter((x) => !x.oculto && !x.fija && (x.vence || x.pasada)); // el mismo criterio que cuenta el equipo (especialidadAdmin)
  if (!L.length) return antes;
  const otras = antes.flatMap((b) => (b.type === "rows" ? b.items : []));
  const fuera = L.filter((x) => x.pasada).length, n = L.length, v = L.filter((x) => !x.pasada && x.vence).map((x) => x.vence!).sort()[0];
  return [{ type: "rows", k: c.E2("LO QUE FALTA", "WHAT’S LEFT"), items: [...otras, { icon: "scissors", t: n === 1 ? c.E2("Escoge la especialidad de 1 servicio", "Pick the specialty of 1 service") : c.E2(`Escoge la especialidad de ${n} servicios`, `Pick the specialty of ${n} services`),
    s: v && fuera ? c.E2(`${fuera} ya no ${fuera === 1 ? "sale" : "salen"} en tu página; para lo demás tienes hasta el ${dia(c, v)}. Lo ya reservado sigue.`, `${fuera} no longer on your page; for the rest you have until ${dia(c, v)}. Existing bookings stay.`)
      : v ? c.E2(`Tienes hasta el ${dia(c, v)}. Después ${n === 1 ? "deja" : "dejan"} de salir en tu página; lo ya reservado sigue.`, `You have until ${dia(c, v)}. After that ${n === 1 ? "it stops" : "they stop"} showing on your page; existing bookings stay.`)
      : c.E2(`${fuera === 1 ? "Ya no sale" : "Ya no salen"} en tu página hasta que la escojas. Lo ya reservado sigue.`, "Not on your page until you pick it. Existing bookings stay."),
    chev: true, onClick: () => c.det(n === 1 ? `esp:${L[0]!.id}` : "esp:lista") }] }];
}
/* La hoja: `esp:<servicio>` pregunta; `esp:lista` enseña los que faltan. */
export function especialidadDetalle(c: Ctx, id: string): Sec {
  const { E2, es } = c, X = c.d.especialidad, bi = (n: { es: string; en: string }) => (es ? n.es : n.en || n.es);
  const cerrar = () => { c.setUi({ espPub: null, espConf: null }); c.closeDet(); };
  if (id === "lista") return { ed: null, blocks: [
    { type: "head", eye: E2("SERVICIOS", "SERVICES"), t: E2("Escoge la especialidad", "Pick the specialty"), s: E2("Una de tus especialidades pide permiso, así que cada servicio dice de cuál es.", "One of your specialties needs a permit, so each service says which one it belongs to."), onBack: cerrar },
    X.faltan.length ? { type: "rows", k: E2(`FALTAN · ${X.faltan.length}`, `MISSING · ${X.faltan.length}`), items: X.faltan.map((x): Fila => ({ key: x.id, icon: "scissors", t: bi(x.name), m: estado(c, x), mFg: x.oculto || x.pasada ? "var(--tl-danger)" : undefined, chev: true, onClick: () => c.det(`esp:${x.id}`) })) }
      : { type: "note", tone: "ok", icon: "check", t: E2("Todos tus servicios tienen su especialidad.", "All your services have their specialty.") }] };
  const x = de(c, id);
  if (!x) return { ed: null, blocks: [{ type: "head", eye: E2("SERVICIOS", "SERVICES"), t: E2("Especialidad", "Specialty"), onBack: cerrar }, { type: "note", tone: "ok", icon: "check", t: E2("Este servicio ya tiene su especialidad.", "This service already has its specialty.") }] };
  if (x.fija) return { ed: null, blocks: [
    { type: "head", eye: E2("ESPECIALIDAD", "SPECIALTY"), t: E2(`«${bi(x.name)}» no sale en tu página`, `“${bi(x.name)}” is not on your page`), onBack: cerrar },
    { type: "note", tone: "warn", icon: "law", t: x.revision ? E2(`Era de ${bi(x.fija)}, que está en revisión, y tu negocio ya no tiene esa especialidad. No se pasa a otra y ninguna licencia lo cambia. Si es otro servicio, créalo aparte con su especialidad.`,
      `It belonged to ${bi(x.fija)}, which is under review, and your business no longer has that specialty. It can’t be moved to another one and no license changes that. If it is a different service, create it separately with its specialty.`)
      : E2(`Era de ${bi(x.fija)}, que pide ${x.pide ? bi(x.pide) : "un permiso"}, y hoy no lo tienes verificado. Tu negocio ya no tiene esa especialidad, y por eso no se pasa a otra. Si es otro servicio, créalo aparte con su especialidad. Con ese permiso verificado podrás escogerle otra.`,
      `It belonged to ${bi(x.fija)}, which needs ${x.pide ? bi(x.pide) : "a permit"}, and you don’t have it verified. Your business no longer has that specialty, so it can’t be moved to another one. If it is a different service, create it separately with its specialty. With that permit verified, you can pick another.`) },
    { type: "acts", items: [{ l: E2("Crear otro servicio", "Create another service"), v: "primary", icon: "plus", onClick: () => c.det(c.ofi ? "of:new" : "svc:new") }, ...(c.d.lic && !x.revision ? [{ l: E2("Tus licencias", "Your licenses"), v: "secondary" as const, icon: "law", onClick: () => c.go("pag", "lic") }] : [])] }] };
  const publicar = c.ui.espPub === id, sale = !x.oculto && !x.pasada && !c.d.sinPermiso.includes(id);
  const poner = (o: { id: string; name: { es: string; en: string } }) => { if (!c.pending) void c.run(() => servicioEspecialidad(c.d.id, id, o.id, publicar), (r) => (r?.aviso ? E2(r.aviso.es, r.aviso.en) : E2(`Listo: es de ${o.name.es}.`, `Done: it belongs to ${o.name.en || o.name.es}.`)), cerrar); };
  const conf = sale ? X.opciones.find((o) => !o.vale && c.ui.espConf === `${id}:${o.id}`) : undefined;
  if (conf) return { ed: null, blocks: [
    { type: "head", eye: E2("ESPECIALIDAD", "SPECIALTY"), t: E2(`¿«${bi(x.name)}» es de ${bi(conf.name)}?`, `Does “${bi(x.name)}” belong to ${bi(conf.name)}?`), onBack: () => c.setUi({ espConf: null }) },
    { type: "note", tone: "warn", icon: "law", t: E2(`Pide ${conf.permiso ? bi(conf.permiso) : "un permiso"} y hoy no lo tienes vigente. Si la escoges, este servicio deja de salir en tu página ahora mismo, hasta que el permiso esté verificado. Lo ya reservado sigue. Después no se cambia.`,
      `It needs ${conf.permiso ? bi(conf.permiso) : "a permit"} and you don’t have it current. If you pick it, this service stops showing on your page right away, until the permit is verified. Existing bookings stay. It can’t be changed later.`) },
    { type: "acts", items: [{ l: E2("Sí, es esa", "Yes, that’s the one"), v: "primary", onClick: () => poner(conf) }, { l: E2("Escoger otra", "Pick another"), v: "secondary", onClick: () => c.setUi({ espConf: null }) }] }] };
  return { ed: null, blocks: [
    { type: "head", eye: E2("ESPECIALIDAD", "SPECIALTY"), t: E2(`¿De qué especialidad es «${bi(x.name)}»?`, `Which specialty is “${bi(x.name)}”?`),
      s: publicar ? E2("Quedó guardado. Al escogerla sale en tu página.", "It is saved. Once you pick it, it shows on your page.") : E2("Escoge la que corresponde a este servicio. Después no se cambia.", "Pick the one that matches this service. It can’t be changed later."), onBack: cerrar },
    { type: "rows", items: X.opciones.map((o): Fila => ({ key: o.id, icon: o.permiso ? "law" : "scissors", t: bi(o.name), s: o.permiso ? (o.vale ? E2(`Pide: ${bi(o.permiso)} · la tienes`, `Needs: ${bi(o.permiso)} · you have it`) : E2(`Pide: ${bi(o.permiso)} · te falta`, `Needs: ${bi(o.permiso)} · you don’t have it`)) : undefined, chev: true,
      onClick: () => { if (sale && !o.vale) c.setUi({ espConf: `${id}:${o.id}` }); else poner(o); } })) },
    { type: "note", tone: "info", icon: "info", t: X.opciones.length ? E2("Si pide un permiso, el servicio sale cuando tu licencia esté verificada.", "If it needs a permit, the service shows once your license is verified.") : E2("Tus especialidades están en revisión: por ahora no se agregan servicios ahí. Escríbenos por Soporte.", "Your specialties are under review: services can’t be added there for now. Contact Support.") }] };
}
