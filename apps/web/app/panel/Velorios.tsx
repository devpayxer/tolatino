"use client";
/* Lo que vendes › Tu herramienta › Avisos de velorio (Ig-7). Se compone con los bloques del panel: la lista, y en su detalle los datos, el permiso de la familia, las
   fechas, la foto y publicar. Sin texto libre: nombre, apellido y la dirección de un lugar público; lo demás se elige. Quien ya no puede publicar solo ve y cancela.
   Los detalles se abren con ids «fe:vel:…» (Fe.tsx › feDetalle). */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { masDias } from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { subirFoto } from "@/lib/subir-foto";
import { DIR_MAX, PARENTESCOS_VEL, PUBLICOS_VEL, TIPOS_VEL, cuandoVel, diaVel, direccionVelOk, horaVel, lugarVel, nombreVelOk, type AvisoVelPanel, type LugarVel, type OpVel, type ParentescoVel, type PublicoVel, type TipoVel, type VelPanel } from "@/lib/velorio-comun";
import { velorioCambiar } from "./acciones-velorio";
import type { Ctx, Sec } from "./Panel";

const nombreDe = (a: AvisoVelPanel) => [a.nombre, a.apellido].filter(Boolean).join(" ");
function estadoDe(a: AvisoVelPanel, c: Ctx, puede: boolean): { t: string; tone: string } {
  const { E2 } = c;
  if (a.estado === "cancelled") return { t: E2("CANCELADO", "CANCELED"), tone: "neutral" };
  if (a.estado === "draft") return { t: E2("BORRADOR", "DRAFT"), tone: "neutral" };
  if (a.escondido || !puede) return { t: E2("ESCONDIDO", "HIDDEN"), tone: "pro" };
  return { t: E2("PUBLICADO", "POSTED"), tone: "signal" };
}
/* La sección en «Tu herramienta» (iglesias y funerarias), solo con el interruptor encendido. */
export function velorioBloques(c: Ctx): Bloque[] {
  const v = c.svc?.velorio, { E2, es } = c;
  if (!v) return [];
  const out: Bloque[] = [{ type: "group", k: E2("AVISOS DE VELORIO", "FUNERAL NOTICES"), ...(v.puede ? { link: E2("Crear aviso", "Create notice"), onLink: () => c.det("fe:vel:new") } : {}) }];
  if (!v.puede) out.push({ type: "note", tone: "warn", icon: "lock", t: v.funeraria ? E2("Para publicar hace falta tu licencia de funeraria del estado, válida y sin vencer. Agrégala en Tu página › Tus licencias.", "To post, you need your state funeral license, valid and not expired. Add it in Your page › Your licenses.") : E2("Para publicar hace falta tu sello de verificada. Pídelo en Tu página.", "To post, you need your verified badge. Ask for it in Your page.") });
  if (v.avisos.length) out.push({ type: "rows", cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: v.avisos.map((a): Fila => {
    const st = estadoDe(a, c, v.puede), s = a.servicios.find((x) => x.dia >= v.hoy) ?? a.servicios[a.servicios.length - 1];
    return { key: a.id, icon: "calendar", t: nombreDe(a), s: s ? cuandoVel(s, es) : E2("Sin fecha todavía", "No date yet"), tag: st.t, tone: st.tone, chev: true, compact: true, onClick: () => c.det(`fe:vel:${a.id}`) }; }) });
  else if (v.puede) out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Un aviso con la fecha, la hora y el lugar, para que la familia lo comparta. Es gratis y se cierra solo 30 días después de la última fecha.", "A notice with the date, time and place for the family to share. It is free and closes by itself 30 days after the last date.") });
  return out;
}
const yaNo = (c: Ctx): Sec => ({ blocks: [{ type: "head", t: c.E2("Ya no está", "No longer here"), onBack: c.closeDet }], ed: null });
const PRIV = (c: Ctx): Bloque => ({ type: "note", tone: "info", icon: "info", t: c.E2("Escribe solo el nombre. Nunca la causa, el hospital ni la dirección de una casa.", "Write only the name. Never the cause, the hospital or a home address.") });

export function velorioDetalle(c: Ctx, id: string): Sec {
  const v = c.svc?.velorio, [, , aid = "", q = "", sid = ""] = id.split(":");
  if (!v) return yaNo(c);
  if (aid === "new") return v.puede ? datos(c, null) : yaNo(c);
  const a = v.avisos.find((x) => x.id === aid);
  if (!a) return yaNo(c);
  const edita = v.puede && a.estado !== "cancelled";
  if (q === "cancelar" && a.estado === "published") return cancelar(c, a);
  if (q && !edita) return yaNo(c);
  if (q === "datos") return datos(c, a);
  if (q === "permiso") return permiso(c, v, a);
  if (q === "fecha") return fecha(c, v, a, sid);
  if (q) return yaNo(c);
  return ver(c, v, a, edita);
}
const mandar = (c: Ctx, p: OpVel, ok: string) => c.run(() => velorioCambiar(c.d.id, p), ok);

function ver(c: Ctx, v: VelPanel, a: AvisoVelPanel, edita: boolean): Sec {
  const { E2, es } = c, st = estadoDe(a, c, v.puede), pub = a.estado === "published", guardado = E2("Guardado.", "Saved.");
  const falta = [!a.permiso ? E2("el permiso de la familia", "the family’s permission") : "", !a.servicios.some((s) => s.dia >= v.hoy) ? E2("una fecha", "a date") : ""].filter(Boolean);
  const B: (Bloque | null)[] = [
    { type: "head", eye: `${E2("AVISO DE VELORIO", "FUNERAL NOTICE")} · ${st.t}`, t: nombreDe(a), s: a.estado === "draft" ? E2(`Borrador: nadie lo ve. Si no lo publicas, se borra solo el ${fechaCorta(a.cierra, es)}.`, `Draft: no one sees it. If you do not post it, it is deleted by itself on ${fechaCorta(a.cierra, es)}.`)
      : E2(`Se cierra solo el ${fechaCorta(a.cierra, es)} y se borran el nombre, la foto y los lugares.`, `It closes by itself on ${fechaCorta(a.cierra, es)}, and the name, photo and places are deleted.`), onBack: c.closeDet },
    pub && a.escondido ? { type: "note", tone: "warn", icon: "lock", t: E2("Está escondido: alguien pidió quitarlo o el equipo lo está revisando. Editarlo no lo vuelve a mostrar; lo decide una persona de To'Latino.", "It is hidden: someone asked to remove it or the team is reviewing it. Editing does not show it again; a person at To'Latino decides.") } : null,
    pub && !a.escondido && a.porRevisar ? { type: "note", tone: "info", icon: "clock", t: E2("Ya se ve. Una persona del equipo lo revisa después de cada cambio.", "It is already visible. A person on the team reviews it after each change.") } : null,
    { type: "rows", items: [
      { icon: "users", t: E2("Nombre", "Name"), s: a.menor ? E2(`${a.nombre} · menor de edad: solo el nombre, sin foto`, `${a.nombre} · minor: first name only, no photo`) : nombreDe(a), chev: edita, onClick: edita ? () => c.det(`fe:vel:${a.id}:datos`) : undefined },
      { icon: "check", t: E2("Permiso de la familia", "The family’s permission"), s: a.permiso ? `${a.permiso.familiar} · ${es ? PARENTESCOS_VEL[a.permiso.parentesco].es : PARENTESCOS_VEL[a.permiso.parentesco].en} · ${fechaCorta(a.permiso.fecha, es)}` : E2("Falta. Sin él no se publica.", "Missing. It cannot be posted without it."), chev: edita, onClick: edita ? () => c.det(`fe:vel:${a.id}:permiso`) : undefined }] },
    { type: "group", k: E2("FECHAS Y LUGARES", "DATES AND PLACES"), ...(edita && a.servicios.length < 6 ? { link: E2("Agregar fecha", "Add date"), onLink: () => c.det(`fe:vel:${a.id}:fecha:new`) } : {}) },
    a.servicios.length ? { type: "rows", items: a.servicios.map((s) => ({ key: s.id, icon: "calendar", t: `${es ? TIPOS_VEL[s.tipo].es : TIPOS_VEL[s.tipo].en} · ${cuandoVel(s, es)}`, s: lugarVel({ lugar: s.lugar, publico: s.publico, direccion: s.direccion, zona: s.zonaNombre }, c.d.name, es), chev: edita, onClick: edita ? () => c.det(`fe:vel:${a.id}:fecha:${s.id}`) : undefined,
      acts: edita && (a.estado === "draft" || a.servicios.length > 1) ? [{ l: E2("Quitar", "Remove"), v: "soft", off: c.pending, onClick: () => mandar(c, { op: "quitarFecha", id: a.id, sid: s.id }, E2("Fecha quitada.", "Date removed.")) }] : undefined })) }
      : { type: "note", tone: "info", icon: "calendar", t: E2("Agrega el velorio, la misa o el entierro con su hora y su lugar.", "Add the viewing, the mass or the burial with its time and place.") },
  ];
  if (edita && !a.menor) {
    if (a.permiso?.foto) B.push({ type: "photos", k: E2("FOTO · OPCIONAL", "PHOTO · OPTIONAL"), count: `${a.foto ? 1 : 0}/1`, cols: 3, items: a.foto ? [{ key: a.foto, bg: `url("${a.foto}")` }] : [], addL: a.foto ? E2("Cambiar foto", "Change photo") : E2("Subir foto", "Upload photo"),
      onAdd: () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fs[0]!, "privado"); if (r.ok && r.id && r.url) await mandar(c, { op: "foto", id: a.id, media: r.id }, E2("Foto guardada. Se ve cuando una persona del equipo la apruebe.", "Photo saved. It shows once a person on the team approves it.")); else c.toast(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("Esa foto no se pudo usar.", "That photo could not be used.")); }) });
    if (a.foto) B.push({ type: "note", tone: a.fotoOk ? "ok" : "info", icon: a.fotoOk ? "check" : "clock", t: a.fotoOk ? E2("Foto aprobada: ya se ve.", "Photo approved: it shows now.") : E2("La foto todavía no se ve: la aprueba una persona del equipo.", "The photo does not show yet: a person on the team approves it."), cta: E2("Quitar foto", "Remove photo"), onCta: () => mandar(c, { op: "foto", id: a.id, media: null }, E2("Foto quitada.", "Photo removed.")) });
    B.push({ type: "rows", k: E2("LO QUE AUTORIZÓ LA FAMILIA", "WHAT THE FAMILY AUTHORIZED"), items: [
      { icon: "share", t: E2("La foto en la vista previa al compartir", "The photo in the preview when shared"), s: a.foto ? E2("Apagado, el enlace se comparte sin foto.", "When off, the link is shared without a photo.") : E2("Primero hace falta la foto y su permiso.", "It first needs the photo and its permission."), tgOn: a.comparte, onTg: () => { if (!a.foto) { c.toast(E2("Primero sube la foto.", "Upload the photo first.")); return; } void mandar(c, { op: "comparte", id: a.id, on: !a.comparte }, guardado); } },
      { icon: "search", t: E2("Que salga en buscadores como Google", "Show it in search engines like Google"), s: a.permiso?.busca ? E2("Apagado, solo lo ve quien tiene el enlace o entra a tu página.", "When off, only people with the link or on your page see it.") : E2("La familia no lo ha autorizado.", "The family has not authorized it."), tgOn: a.busca, onTg: () => { if (!a.permiso?.busca) { c.toast(E2("Anótalo primero en el permiso de la familia.", "Note it first in the family’s permission.")); return; } void mandar(c, { op: "busca", id: a.id, on: !a.busca }, guardado); } }] });
  }
  if (a.estado !== "cancelled") B.push({ type: "note", tone: "info", icon: "chat", t: E2("Díselo a la familia: si el enlace se comparte por WhatsApp, esa vista previa puede seguir en la conversación aunque después se quite el aviso.", "Tell the family: if the link is shared on WhatsApp, that preview may stay in the chat even if the notice is removed later.") });
  if (a.estado === "draft" && edita) {
    if (falta.length) B.push({ type: "note", tone: "warn", icon: "info", t: `${E2("Para publicar falta", "To post, it needs")} ${falta.join(E2(" y ", " and "))}.` });
    B.push({ type: "acts", items: [{ l: E2("Publicar", "Post"), v: "primary", icon: "check", off: c.pending || falta.length > 0, onClick: () => mandar(c, { op: "publicar", id: a.id }, E2("Publicado. Ya se puede compartir.", "Posted. It can be shared now.")) }] });
  }
  if (pub) B.push({ type: "acts", items: [...(v.puede && !a.escondido ? [{ l: E2("Ver y compartir", "View and share"), v: "primary", icon: "share", onClick: () => window.open(`/aviso/${a.id}`, "_blank", "noopener") }] : []), { l: E2("Cancelar el aviso", "Cancel the notice"), v: "danger", onClick: () => c.det(`fe:vel:${a.id}:cancelar`) }] });
  return { blocks: B, ed: null };
}
function datos(c: Ctx, a: AvisoVelPanel | null): Sec {
  const { E2 } = c, F = c.form(`det:fe:vel:${a?.id ?? "new"}:datos`, { menor: a?.menor ?? false, nombre: a?.nombre ?? "", apellido: a?.apellido ?? "" }), z = F.d;
  const fijo = !!a && a.menor && a.estado !== "draft";
  return { blocks: [
    { type: "head", eye: E2("AVISO DE VELORIO", "FUNERAL NOTICE"), t: a ? E2("Nombre", "Name") : E2("Aviso nuevo", "New notice"), s: a ? undefined : E2("Se guarda como borrador. Nadie lo ve hasta que lo publiques.", "It is saved as a draft. No one sees it until you post it."), onBack: c.closeDet },
    { type: "rows", items: [{ icon: "users", t: E2("Es menor de 18 años", "Under 18 years old"), s: fijo ? E2("Ya publicado como de un menor: se queda así.", "Already posted as a minor: it stays that way.") : E2("Solo su nombre, sin apellido y sin foto. Si ya tenían, se borran.", "First name only, no last name and no photo. If there were any, they are deleted."), tgOn: z.menor, onTg: () => { if (!fijo) F.set({ menor: !z.menor, ...(z.menor ? {} : { apellido: "", nombre: z.nombre.trim().split(/\s+/)[0] ?? "" }) }); } }] },
    { type: "field", k: z.menor ? E2("NOMBRE · UNA O DOS PALABRAS", "FIRST NAME · ONE OR TWO WORDS") : E2("NOMBRE", "FIRST NAME"), val: z.nombre, max: 60, onChange: (x) => F.set({ nombre: x.slice(0, 60) }) },
    z.menor ? null : { type: "field", k: E2("APELLIDOS", "LAST NAME"), val: z.apellido, max: 60, onChange: (x) => F.set({ apellido: x.slice(0, 60) }) },
    PRIV(c),
  ], ed: { F, l: a ? E2("Guardar", "Save") : E2("Crear borrador", "Create draft"), always: !a, valid: nombreVelOk(z.nombre, z.menor ? 2 : 4) && (z.menor || nombreVelOk(z.apellido, 4)),
    apply: (d) => velorioCambiar(c.d.id, a ? { op: "datos", id: a.id, menor: d.menor, nombre: d.nombre, apellido: d.apellido } : { op: "crear", menor: d.menor, nombre: d.nombre, apellido: d.apellido }), toast: a ? E2("Guardado.", "Saved.") : E2("Borrador creado. Ábrelo para seguir.", "Draft created. Open it to continue."), onDone: () => c.closeDet() } };
}
/* El calendario del panel, de «desde» a «hasta». */
function calendario(c: Ctx, ymd: string, mes: number, hoy: string, desde: string, hasta: string, set: (p: { ymd?: string; mes?: number }) => void): Bloque {
  const { es } = c, [y0, m0] = hoy.split("-").map(Number) as [number, number], y = y0 + Math.floor((m0 - 1 + mes) / 12), m = (((m0 - 1 + mes) % 12) + 12) % 12, dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const mm = `${y}-${String(m + 1).padStart(2, "0")}`, days: Extract<Bloque, { type: "cal" }>["days"] = Array.from({ length: lead }, () => ({ n: "", off: true }));
  for (let i = 1; i <= dim; i++) {
    const d = `${mm}-${String(i).padStart(2, "0")}`, off = d < desde || d > hasta, on = d === ymd;
    days.push({ n: String(i), off, bg: on ? "var(--tl-ink)" : "transparent", fg: on ? "var(--tl-white)" : off ? "rgba(11,14,18,.22)" : "var(--tl-ink)", ring: d === hoy && !on ? "inset 0 0 0 1.5px rgba(11,14,18,.55)" : "none", fw: on ? 800 : 600, label: fechaCorta(d, es), onClick: () => set({ ymd: d }) });
  }
  while (days.length % 7) days.push({ n: "", off: true });
  return { type: "cal", month: new Date(Date.UTC(y, m, 1)).toLocaleDateString(es ? "es-US" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" }), prevOff: mm <= desde.slice(0, 7), nextOff: mm >= hasta.slice(0, 7), onPrev: () => set({ mes: mes - 1 }), onNext: () => set({ mes: mes + 1 }),
    wd: es ? ["L", "M", "X", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"], days, s: diaVel(ymd, es) };
}
const mesDe = (ymd: string, hoy: string) => (Number(ymd.slice(0, 4)) - Number(hoy.slice(0, 4))) * 12 + Number(ymd.slice(5, 7)) - Number(hoy.slice(5, 7));
function permiso(c: Ctx, v: VelPanel, a: AvisoVelPanel): Sec {
  const { E2, es } = c, p = a.permiso, F = c.form(`det:fe:vel:${a.id}:permiso`, { familiar: p?.familiar ?? "", parentesco: (p?.parentesco ?? null) as ParentescoVel | null, ymd: p?.fecha ?? v.hoy, mes: mesDe(p?.fecha ?? v.hoy, v.hoy), foto: p?.foto ?? false, busca: p?.busca ?? false }), z = F.d;
  return { blocks: [
    { type: "head", eye: E2("AVISO DE VELORIO", "FUNERAL NOTICE"), t: E2("Permiso de la familia", "The family’s permission"), s: E2("Solo lo ven tu equipo y To'Latino. Nunca sale en el aviso.", "Only your team and To'Latino see it. It never shows on the notice."), onBack: c.closeDet },
    { type: "field", k: E2("QUIÉN DIO EL PERMISO", "WHO GAVE PERMISSION"), val: z.familiar, max: 60, ph: E2("Nombre y apellido", "First and last name"), onChange: (x) => F.set({ familiar: x.slice(0, 60) }) },
    { type: "chips", k: E2("PARENTESCO", "RELATIONSHIP"), items: (Object.keys(PARENTESCOS_VEL) as ParentescoVel[]).map((k) => ({ l: es ? PARENTESCOS_VEL[k].es : PARENTESCOS_VEL[k].en, v: z.parentesco === k ? "selected" : "filter", onClick: () => F.set({ parentesco: k }) })) },
    calendario(c, z.ymd, z.mes, v.hoy, masDias(v.hoy, -60), v.hoy, F.set),
    { type: "rows", k: E2("LO QUE ADEMÁS AUTORIZA", "WHAT THEY ALSO AUTHORIZE"), items: [
      ...(a.menor ? [] : [{ icon: "image", t: E2("Poner una foto", "Post a photo"), s: E2("Si lo apagas, la foto se borra.", "If you turn it off, the photo is deleted."), tgOn: z.foto, onTg: () => F.set({ foto: !z.foto }) },
        { icon: "search", t: E2("Que salga en buscadores", "Show it in search engines"), s: E2("Sin esto, Google no lo muestra.", "Without this, Google does not show it."), tgOn: z.busca, onTg: () => F.set({ busca: !z.busca }) }]),
      { icon: "lock", t: E2("Quitarlo cuando quiera", "Remove it at any time"), s: E2("Cualquiera de la familia puede tocar «Quitar este aviso», sin cuenta.", "Anyone in the family can tap “Remove this notice”, no account needed."), compact: true }] },
  ], ed: { F, l: E2("Guardar permiso", "Save permission"), always: !p, valid: nombreVelOk(z.familiar, 6) && !!z.parentesco && z.ymd <= v.hoy,
    apply: (d) => velorioCambiar(c.d.id, { op: "permiso", id: a.id, familiar: d.familiar, parentesco: d.parentesco, fecha: d.ymd, foto: d.foto, busca: d.busca }), toast: E2("Permiso anotado.", "Permission noted."), onDone: () => c.closeDet() } };
}
function fecha(c: Ctx, v: VelPanel, a: AvisoVelPanel, sid: string): Sec {
  const { E2, es } = c, s = a.servicios.find((x) => x.id === sid) ?? null;
  if (!s && sid !== "new") return yaNo(c);
  const hasta = masDias(a.creado, 60), min0 = s ? Number(s.hora.slice(0, 2)) * 60 + Number(s.hora.slice(3)) : 1080;
  const F = c.form(`det:fe:vel:${a.id}:fecha:${sid}`, { tipo: (s?.tipo ?? "velatorio") as TipoVel, ymd: s?.dia ?? v.hoy, mes: mesDe(s?.dia ?? v.hoy, v.hoy), min: min0, lugar: (s?.lugar ?? (v.direccion ? "negocio" : "publico")) as LugarVel, publico: (s?.publico ?? "iglesia") as PublicoVel, dir: s?.direccion ?? "", zona: s?.zona ?? null }), z = F.d;
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const L: [LugarVel, string][] = [...(v.direccion ? [["negocio", E2("En nuestro local", "At our location")] as [LugarVel, string]] : []), ["publico", E2("En otro lugar público", "At another public place")], ...(v.zonas.length ? [["casa", E2("En una casa", "At a home")] as [LugarVel, string]] : [])];
  return { blocks: [
    { type: "head", eye: E2("AVISO DE VELORIO", "FUNERAL NOTICE"), t: s ? E2("Cambiar fecha", "Change date") : E2("Agregar fecha", "Add date"), s: a.estado === "published" ? E2("A quien lo guardó le avisamos del cambio.", "We let people who saved it know about the change.") : undefined, onBack: c.closeDet },
    { type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), items: (Object.keys(TIPOS_VEL) as TipoVel[]).map((k) => ({ l: es ? TIPOS_VEL[k].es : TIPOS_VEL[k].en, v: z.tipo === k ? "selected" : "filter", onClick: () => F.set({ tipo: k }) })) },
    calendario(c, z.ymd, z.mes, v.hoy, v.hoy, hasta, F.set),
    { type: "step", t: E2("Hora", "Time"), v: horaVel(hhmm(z.min)), onM: () => F.set({ min: Math.max(0, z.min - 15) }), onP: () => F.set({ min: Math.min(1425, z.min + 15) }) },
    { type: "chips", k: E2("DÓNDE", "WHERE"), items: L.map(([k, l]) => ({ l, v: z.lugar === k ? "selected" : "filter", onClick: () => F.set({ lugar: k }) })) },
    z.lugar === "publico" ? { type: "chips", k: E2("QUÉ LUGAR ES", "WHAT PLACE IT IS"), items: (Object.keys(PUBLICOS_VEL) as PublicoVel[]).map((k) => ({ l: es ? PUBLICOS_VEL[k].es : PUBLICOS_VEL[k].en, v: z.publico === k ? "selected" : "filter", onClick: () => F.set({ publico: k }) })) } : null,
    z.lugar === "publico" ? { type: "field", k: E2("DIRECCIÓN DEL LUGAR", "ADDRESS OF THE PLACE"), val: z.dir, max: DIR_MAX, ph: E2("Número, calle y ciudad", "Number, street and city"), help: E2("Solo un lugar público. Nunca la dirección de una casa.", "Only a public place. Never a home address."), onChange: (x) => F.set({ dir: x.slice(0, 120) }) } : null,
    z.lugar === "casa" ? { type: "chips", k: E2("ZONA · ES LO ÚNICO QUE SALE", "AREA · THE ONLY THING THAT SHOWS"), items: v.zonas.map((x) => ({ l: es ? x.n.es : x.n.en || x.n.es, v: z.zona === x.id ? "selected" : "filter", onClick: () => F.set({ zona: x.id }) })) } : null,
    z.lugar === "casa" ? { type: "note", tone: "info", icon: "lock", t: E2("El aviso dice la zona y «Pregunta a la familia». Sin dirección y sin mapa.", "The notice shows the area and “Ask the family”. No address and no map.") } : null,
  ], ed: { F, l: s ? E2("Guardar", "Save") : E2("Agregar", "Add"), always: !s, valid: z.lugar === "negocio" || (z.lugar === "casa" ? !!z.zona : direccionVelOk(z.dir)),
    apply: (d) => velorioCambiar(c.d.id, { op: "fecha", id: a.id, sid: s ? s.id : null, tipo: d.tipo, dia: d.ymd, hora: hhmm(d.min), lugar: d.lugar, publico: d.lugar === "publico" ? d.publico : null, direccion: d.lugar === "publico" ? d.dir : "", zona: d.lugar === "casa" ? d.zona : null }), toast: E2("Fecha guardada.", "Date saved."), onDone: () => c.closeDet() } };
}
function cancelar(c: Ctx, a: AvisoVelPanel): Sec {
  const { E2 } = c;
  return { blocks: [
    { type: "head", eye: E2("AVISO DE VELORIO", "FUNERAL NOTICE"), t: E2("Cancelar el aviso", "Cancel the notice"), s: nombreDe(a), onBack: c.closeDet },
    { type: "note", tone: "warn", icon: "info", t: E2("La página dirá que se canceló, sin las fechas ni los lugares. A quien lo guardó le avisamos. No se puede deshacer.", "The page will say it was canceled, without the dates or places. We let people who saved it know. This cannot be undone.") },
    { type: "acts", items: [{ l: E2("Sí, cancelar", "Yes, cancel"), v: "danger", off: c.pending, onClick: () => c.run(() => velorioCambiar(c.d.id, { op: "cancelar", id: a.id }), E2("Aviso cancelado.", "Notice canceled."), () => c.closeDet()) }, { l: E2("No, dejarlo", "No, keep it"), v: "soft", onClick: c.closeDet }] },
  ], ed: null };
}
