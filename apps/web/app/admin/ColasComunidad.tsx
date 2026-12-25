"use client";
/* 5d · Casos de la Comunidad en Colas (ADM-COLAS qDetail; adm-data rep L159–164, repUsr L170, apel L171): una publicación o un
   comentario reportado o marcado por una regla (sigue visible mientras decides, salvo auto-ocultado), una persona reportada, una foto que
   el modelo marcó o no pudo revisar, y una apelación (segunda revisión: nunca quien ocultó o sancionó). Bloques del sistema (kv, nota,
   filas, fotos, acciones) y confirmación con motivo; cada decisión avisa a la persona con el motivo y abre la apelación. */
import { fechaCasa } from "@/lib/zona";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import { APELABLE, MOTIVO_REP, REP } from "@/lib/moderacion-comun";
import { PLANT_COM } from "@/lib/motivos-plantilla";
import { opcionesSancion, SANCIONES, type Sancion } from "@/lib/sanciones";
import { decidirApel, decidirNumero, decidirFotoCom, decidirRepCom, decidirRepUsr } from "./acciones-confianza";
import type { Confirmar } from "./Colas";
import { decidirRetencion, retenerPorMenores, type ResAdm } from "./acciones-colas";

/* 9f-4 · E2(español, English) según el idioma de la persona del equipo (Colas lo pasa con useE2()); sin él, español. */
type EF = (es: string, en: string) => string;
const ES: EF = (es) => es;
const esEn = (E2: EF) => E2("", "x") === "x";
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };
type Ctx = { setConf: (c: Confirmar) => void; run: (f: () => Promise<ResAdm>, after?: (r: ResAdm) => void) => void; fuera: () => void; abrir: (h: string) => void; mirar: (id: string, tipo: "mp4" | "jpg") => Promise<ResAdm>; usuario: (id: string) => void; apelarDias: number; ahora: number; E2?: EF };
const fecha = (d: string, en = false) => fechaCasa(d, !en, { day: "numeric", month: "short" });
const hace = (d: string, ahora: number, E2: EF = ES) => { const h = (ahora - new Date(d).getTime()) / 3_600_000; return h < 1 ? E2("hace un momento", "just now") : h < 24 ? E2(`hace ${Math.floor(h)} h`, `${Math.floor(h)} h ago`) : E2(`hace ${Math.floor(h / 24)} d`, `${Math.floor(h / 24)} d ago`); };
export const plantCom = (E2: EF = ES) => PLANT_COM(E2);
/* REGLA_L de lib/moderacion-comun.ts (el servidor la usa en español) con su inglés: el mismo español, por E2. */
const REGLA_T = (E2: EF): Record<string, string> => ({
  phone: E2("Teléfono", "Phone number"), pii: E2("Dónde vive alguien", "Where someone lives"), spam: E2("Repetido", "Repeated"),
  hate: E2("Lenguaje discriminatorio", "Discriminatory language"), rev5: E2("Reseñas en ráfaga", "Review burst"), img: E2("Foto", "Photo"),
  autohide: E2("Auto-ocultada", "Auto-hidden"), red: E2("Posible red de cuentas", "Possible account network"),
  estafa: E2("Posible estafa", "Possible scam"), migra: E2("Inmigración", "Immigration"), autolesion: E2("Autolesión", "Self-harm"),
  evt: E2("Señal de Eventos", "Events signal"), vivienda: E2("Vivienda justa", "Fair housing"), foto1: E2("Fotos · modelo propio", "Photos · own model"), foto2: E2("Fotos · segunda opinión", "Photos · second opinion"),
  foto3: E2("Fotos · reportes", "Photos · reports"), foto4: E2("Fotos · confianza", "Photos · confidence")
});
const MOTIVO_REP_EN: Record<string, string> = Object.fromEntries(REP.map(([k, l]) => [k, l.en]));
const sanciones = (admin: boolean, ninguna: boolean, E2: EF = ES) => { const en = esEn(E2); return [...(ninguna ? [{ k: "ninguna", l: E2("Sin sanción", "No sanction") }] : []),
  ...opcionesSancion(["adv", "mute7", "nopub", "susp14", ...(admin ? ["ban"] : [])] as Sancion[], (k) => (en ? { t: SANCIONES[k].en, s: SANCIONES[k].com.en } : { t: SANCIONES[k].es, s: SANCIONES[k].com.es }), en)]; };

/* Seguridad · S-47 · «Retener por protección de menores», para quien ya decide ese caso; confirma con motivo. */
const retenerConf = (video: boolean, E2: EF, mandar: (m: string) => Promise<ResAdm>): Confirmar => ({ titulo: E2("Retener por protección de menores", "Hold for child protection"),
  sub: video ? E2("El video se quita de todas partes, se conserva aparte y pasa a un Admin. Tú ya no lo verás. El dueño recibe el aviso de cualquier video que no cumple las reglas.", "The video is removed everywhere, kept separately and handed to an Admin. You will no longer see it. The owner gets the same notice as for any video that breaks the rules.")
    : E2("La foto se quita de todas partes, se conserva aparte y pasa a un Admin. Tú ya no la verás. Quien la subió recibe el aviso de cualquier foto rechazada.", "The photo is removed everywhere, kept separately and handed to an Admin. You will no longer see it. The uploader gets the same notice as for any rejected photo."),
  peligro: true, cta: E2("Retener", "Hold"), plantillas: [E2("Protección de menores", "Child protection")], nota: "interna", hacer: (m) => mandar(m) });
export const retenerVideoConf = (mandar: (m: string) => Promise<ResAdm>, E2: EF = ES): Confirmar => retenerConf(true, E2, mandar);
export const retenerAcc = (id: string, x: { setConf: (c: Confirmar) => void; E2?: EF; video?: boolean }): Acc => {
  const E2 = x.E2 ?? ES;
  return { l: E2("Retener por protección de menores", "Hold for child protection"), v: "danger", icon: "shield", onClick: () => x.setConf(retenerConf(!!x.video, E2, (m) => retenerPorMenores(id, m))) };
};

export function tituloComunidad(k: Caso, E2: EF = ES): string | null {
  if (k.queue === "medios" && "legal" in k) return E2("Protección de menores", "Child protection");
  if (k.queue === "rep" && "com" in k && k.com) return k.com.kind === "com_post" ? E2(`Publicación de ${k.com.quien}`, `Post by ${k.com.quien}`) : E2(`Comentario de ${k.com.quien}`, `Comment by ${k.com.quien}`);
  if (k.queue === "repUsr" && "persona" in k) return E2(`Vecino reportado · ${k.persona?.quien ?? ""}`, `Reported neighbor · ${k.persona?.quien ?? ""}`);
  if ("revision" in k) return k.revision ? E2(`Revisión de número ${k.revision.numero}`, `Number review ${k.revision.numero}`) : E2("Revisión de número", "Number review");
  if (k.queue === "apel" && "apel" in k) return k.apel ? E2(`Apelación ${k.apel.numero} · ${APELABLE[k.apel.k].es}`, `Appeal ${k.apel.numero} · ${APELABLE[k.apel.k].en}`) : E2("Apelación", "Appeal");
  if (k.queue === "medios" && "fotoCom" in k) return E2("Foto de la Comunidad", "Community photo");
  if (k.queue === "medios" && "fotoChat" in k) return E2(`Foto de Mensajes · ${k.fotoChat.negocioN ?? ""}`, `Messages photo · ${k.fotoChat.negocioN ?? ""}`);
  if (k.queue === "medios" && "fotoDm" in k) return E2("Foto de Mensajes entre vecinos", "Neighbor messages photo");
  return null;
}

export function cuerpoComunidad(k: Caso, x: Ctx): { bloques: Bloque[]; acts: Acc[] } | null {
  const B: Bloque[] = [], E2 = x.E2 ?? ES, en = esEn(E2), P = plantCom(E2);
  const REGLA = REGLA_T(E2), MREP = en ? MOTIVO_REP_EN : MOTIVO_REP;
  const sanL = (kind: string) => { const s = SANCIONES[kind as Sancion]; return s ? (en ? s.en : s.es) : kind; };
  if (k.queue === "rep" && "com" in k && k.com) {
    const c = k.com, auto = c.status === "hidden" && c.hidden_by === "auto";
    B.push({ type: "kv", cols: 2, items: [{ k: E2("AUTOR", "AUTHOR"), v: c.quien }, { k: E2("QUÉ", "WHAT"), v: c.kind === "com_post" ? E2("Publicación", "Post") : E2("Comentario", "Comment") },
      { k: E2("ESTADO", "STATUS"), v: auto ? E2("Oculta por reportes (auto)", "Hidden by reports (auto)") : c.status === "hidden" ? E2("Oculta", "Hidden") : c.status === "deleted" ? E2("La borró su autor", "Deleted by its author") : E2("Visible mientras decides", "Visible while you decide"), fg: c.status === "visible" ? undefined : "var(--tl-danger)" },
      { k: E2("REPORTES ABIERTOS", "OPEN REPORTS"), v: String(c.reportes.length) }, { k: E2("SANCIONES ANTES", "PRIOR SANCTIONS"), v: String(c.historial.sanciones) }, { k: E2("CONTENIDO OCULTO", "HIDDEN CONTENT"), v: String(c.historial.ocultas) }] });
    B.push({ type: "note", tone: "ink", icon: "quote", t: E2(`LO QUE ESCRIBIÓ · «${c.body}»`, `WHAT THEY WROTE · “${c.body}”`) });
    if (c.fotos.length) B.push({ type: "photos", k: E2("FOTOS", "PHOTOS"), cols: 4, items: c.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => x.abrir(u) })) });
    if (auto) B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Se ocultó sola: varias personas con dispositivos distintos la reportaron. «Se queda» la vuelve a mostrar y le avisa a su autor.", "It hid itself: several people on different devices reported it. “Keep” shows it again and notifies its author.") });
    if (c.reportes.length) B.push({ type: "group", k: E2("REPORTES", "REPORTS") }, { type: "rows", items: c.reportes.map((r, i) => ({ key: String(i), icon: "warning", t: MREP[r.reason] ?? E2("Otro motivo", "Other reason"), s: `${r.note ? `«${r.note}» · ` : ""}${r.quien ?? E2("Vecino", "Neighbor")}${r.rango >= 8 ? E2(` · rango ${r.rango}`, ` · rank ${r.rango}`) : ""} · ${hace(r.at, x.ahora, E2)}` })) });
    if (c.marcas.length) B.push({ type: "group", k: E2("LO QUE MARCARON LAS REGLAS", "WHAT THE RULES FLAGGED") }, { type: "rows", items: c.marcas.map((f, i) => ({ key: `f${i}`, icon: "bolt", t: REGLA[f.regla] ?? f.regla, s: `${f.detalle} · ${hace(f.at, x.ahora, E2)}` })) });
    return { bloques: B, acts: [
      { l: E2("Ver en la Comunidad", "See in the Community"), icon: "search", onClick: () => x.abrir(`/comunidad/p/${c.post}`) },
      { l: auto ? E2("Vuelve a verse", "Show again") : E2("Se queda", "Keep"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: auto ? E2("¿Por qué vuelve a verse?", "Why is it shown again?") : E2("¿Por qué se queda?", "Why does it stay?"), sub: E2("Quienes lo reportaron reciben el resultado (sin nombres). Queda en la auditoría.", "Those who reported it get the outcome (no names). It stays in the audit log."), plantillas: P.queda, nota: "interna", hacer: (m) => decidirRepCom(k.id, "mantener", m) }) },
      { l: E2("Ocultar", "Hide"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: c.kind === "com_post" ? E2(`Ocultar la publicación de ${c.quien}`, `Hide ${c.quien}'s post`) : E2(`Ocultar el comentario de ${c.quien}`, `Hide ${c.quien}'s comment`), sub: E2(`Su autor recibe el motivo tal cual y puede apelar ${x.apelarDias} días; la apelación la decide otra persona. Nada se borra.`, `The author gets the reason as written and can appeal for ${x.apelarDias} days; another person decides the appeal. Nothing is deleted.`), peligro: true, plantillas: P.ocultar,
        elegir: { label: E2("SANCIÓN (OPCIONAL)", "SANCTION (OPTIONAL)"), items: sanciones("banea" in k && !!k.banea, true, E2) }, nota: "persona", hacer: (m, e) => decidirRepCom(k.id, "ocultar", m, e && e !== "ninguna" ? e : null) }) },
    ] };
  }
  if (k.queue === "repUsr" && "persona" in k && k.persona) {
    const p = k.persona, c = p.cifras;
    const estado = p.estado === "active" ? E2("activa", "active") : p.estado === "muted" ? E2("silenciada", "muted") : p.estado === "suspended" ? E2("suspendida", "suspended") : p.estado;
    B.push({ type: "rows", items: [{ icon: "users", t: p.quien, s: E2(`${p.ciudad ?? "Sin ciudad"} · en To'Latino desde ${fecha(p.creada)} · rango ${p.rango} · ${estado}`, `${p.ciudad ?? "No city"} · on To'Latino since ${fecha(p.creada, true)} · rank ${p.rango} · ${estado}`), chev: true, onClick: () => x.usuario(p.id) }] });
    B.push({ type: "kv", cols: 2, items: [{ k: E2("PUBLICACIONES · 30 D", "POSTS · 30 D"), v: String(c.posts) }, { k: E2("COMENTARIOS · 30 D", "COMMENTS · 30 D"), v: String(c.cms) }, { k: E2("CONTENIDO OCULTO", "HIDDEN CONTENT"), v: String(c.ocultas) },
      { k: E2("RESEÑAS SIN TRANSACCIÓN · 24 H", "REVIEWS WITHOUT A TRANSACTION · 24 H"), v: String(c.resenas24), fg: c.resenas24 >= 5 ? "var(--tl-danger)" : undefined }, { k: E2("SUS DISPOSITIVOS", "THEIR DEVICES"), v: String(c.dispositivos) }, { k: E2("OTRAS CUENTAS EN ELLOS", "OTHER ACCOUNTS ON THEM"), v: String(c.otras), fg: c.otras ? "var(--tl-danger)" : undefined }] });
    if (p.reportes.length) B.push({ type: "group", k: E2("REPORTES DE VECINOS", "NEIGHBOR REPORTS") }, { type: "rows", items: p.reportes.map((r, i) => ({ key: String(i), icon: "warning", t: MREP[r.reason] ?? E2("Otro motivo", "Other reason"), s: `${r.note ? `«${r.note}» · ` : ""}${r.quien ?? E2("Vecino", "Neighbor")} · ${hace(r.at, x.ahora, E2)}` })) });
    if (p.marcas.length) B.push({ type: "group", k: E2("LO QUE MARCARON LAS REGLAS", "WHAT THE RULES FLAGGED") }, { type: "rows", items: p.marcas.map((f, i) => ({ key: `f${i}`, icon: "bolt", t: REGLA[f.regla] ?? f.regla, s: `${f.detalle} · ${hace(f.at, x.ahora, E2)}` })) });
    if (p.sanciones.length) B.push({ type: "group", k: E2("SANCIONES ANTES", "PRIOR SANCTIONS") }, { type: "rows", items: p.sanciones.map((s, i) => ({ key: `s${i}`, icon: "shield", t: sanL(s.kind), s: `${s.reason} · ${fecha(s.at, en)}${s.vigente ? E2(" · vigente", " · active") : ""}${s.fusionada ? E2(" · de una cuenta fusionada en esta", " · from an account merged into this one") : ""}` })) });
    B.push({ type: "note", tone: "info", t: E2("Escalera: advertencia → silencio 7 días → bloquear publicación 30 días → suspender 14 días → banear (solo un Admin). Toda sanción avisa con el motivo y se puede apelar.", "Ladder: warning → mute 7 days → block posting 30 days → suspend 14 days → ban (Admin only). Every sanction notifies with the reason and can be appealed.") });
    // 30 nov (0258) · Un reporte sobre su propia persona (su cuenta, sus fusionadas en cadena o la cuenta en que terminó): sin botones; decidirRepUsr lo vuelve a exigir.
    const suya = "suya" in k && !!k.suya;
    if (suya) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Es un reporte sobre ti (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s a report about you (your account or one merged with yours): another team member decides it.") });
    return { bloques: B, acts: p.staff || suya ? [] : [
      { l: E2("Sin acción", "No action"), icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué no se hace nada?", "Why is no action taken?"), plantillas: [E2("El reporte no trae evidencia", "The report has no evidence"), E2("No rompe las reglas del barrio", "Doesn't break the neighborhood rules"), E2("Ya se resolvió", "Already resolved")], nota: "interna", hacer: (m) => decidirRepUsr(k.id, "sin_accion", m) }) },
      { l: E2("Sancionar", "Sanction"), v: "danger", icon: "shield", onClick: () => x.setConf({ titulo: E2(`Sancionar a ${p.quien}`, `Sanction ${p.quien}`), sub: E2(`La persona recibe el motivo tal cual y puede apelar ${x.apelarDias} días; la apelación la decide otra persona.`, `The person gets the reason as written and can appeal for ${x.apelarDias} days; another person decides the appeal.`), peligro: true, plantillas: P.usr,
        elegir: { label: E2("SANCIÓN", "SANCTION"), items: sanciones("banea" in k && !!k.banea, false, E2) }, nota: "persona", hacer: (m, e) => decidirRepUsr(k.id, "sancionar", m, e) }) },
    ] };
  }
  if ("revision" in k) {
    const r = k.revision;
    if (!r) return { bloques: [{ type: "empty", icon: "check", t: E2("Ya se decidió", "Already decided"), s: E2("Lo que escribió la persona se borra al decidir.", "What the person wrote is deleted once decided.") }], acts: [] };
    if (r.mia) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tú pusiste el baneo, o la cuenta era tuya: lo decide otro Admin.", "You issued the ban, or the account was yours: another Admin decides.") });
    B.push({ type: "note", tone: "info", icon: "lock", t: E2("Alguien probó con su código que tiene el número de una cuenta que se borró estando baneada. No guardamos el número: solo su huella. Los números cambian de dueño.", "Someone proved with a code that they have the number of an account that was deleted while banned. We don’t keep the number, only its fingerprint. Numbers change owners.") });
    B.push({ type: "kv", cols: 2, items: [{ k: E2("PETICIÓN", "REQUEST"), v: r.numero }, { k: E2("BANEO POR", "BANNED FOR"), v: r.clase === "fraude" ? E2("Fraude", "Fraud") : E2("Seguridad", "Safety") }, { k: E2("LO DECIDIÓ", "DECIDED BY"), v: r.por ?? E2("Equipo", "Team") }, { k: E2("DESDE", "SINCE"), v: fecha(r.desde, en) },
      { k: E2("ENVIADA", "SENT"), v: `${fecha(r.at, en)} · ${hace(r.at, x.ahora, E2)}` }, { k: E2("YA LO PIDIÓ", "ASKED BEFORE"), v: r.veces ? String(r.veces) : E2("No", "No") }] });
    B.push({ type: "rows", items: [{ icon: "users", t: E2("Cuenta borrada", "Deleted account"), s: E2("La que estaba baneada · ver su 360°", "The banned one · see its 360°"), chev: true, onClick: () => x.usuario(r.uid) }] });
    B.push({ type: "note", tone: "info", icon: "shield", t: E2(`MOTIVO DEL BANEO · ${r.motivo}`, `BAN REASON · ${r.motivo}`) }, { type: "note", tone: "ink", icon: "quote", t: E2(`LO QUE ESCRIBIÓ · «${r.texto}»`, `WHAT THEY WROTE · “${r.texto}”`) });
    return { bloques: B, acts: r.mia ? [] : [
      { l: E2("Dejar entrar", "Let them in"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué puede entrar?", "Why can they get in?"), sub: E2("La huella de ese número se borra y puede abrir una cuenta nueva. La cuenta baneada sigue borrada.", "That number’s fingerprint is deleted and it can open a new account. The banned account stays deleted."), cta: E2("Dejar entrar", "Let them in"), plantillas: [E2("El número cambió de dueño", "The number changed owners"), E2("No es la misma persona", "Not the same person")], nota: "interna", hacer: (m) => decidirNumero(k.id, true, m) }) },
      { l: E2("Mantener", "Uphold"), v: "danger", icon: "close", onClick: () => x.setConf({ titulo: E2("¿Por qué se mantiene?", "Why is it upheld?"), sub: E2("El número sigue sin poder usarse. Puede volver a pedirlo en 30 días.", "The number still can’t be used. They can ask again in 30 days."), peligro: true, cta: E2("Mantener", "Uphold"), plantillas: [E2("Todo indica que es la misma persona", "Everything points to the same person"), E2("No explica desde cuándo es suyo", "Doesn’t explain since when it’s theirs")], nota: "interna", hacer: (m) => decidirNumero(k.id, false, m) }) },
    ] };
  }
  if (k.queue === "apel" && "apel" in k) {
    const a = k.apel;
    if (!a) return { bloques: [{ type: "empty", icon: "check", t: E2("Ya se decidió", "Already decided"), s: E2("Lo apelado solo se ve con la apelación abierta.", "The appealed item is only visible while the appeal is open.") }], acts: [] };
    if (a.mia) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tú ocultaste o sancionaste esto: la apelación la decide otra persona del equipo.", "You hid or sanctioned this: another team member decides the appeal.") });
    // 30 nov (0258) · La apelación de su propia persona (su cuenta, sus fusionadas en cadena o la cuenta en que terminó): sin botones; decidirApelacion y la base lo vuelven a exigir.
    else if (a.suya) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Es tu apelación (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.", "It’s your appeal (from your account or one merged with yours): another team member decides it.") });
    // ADM-4 · Lo apelado ya volvió (se levantó, terminó o ya se ve): no se «mantiene» (decidirApelacion y la base lo rechazan); solo queda cerrarla a su favor.
    if (a.volvio) B.push({ type: "note", tone: "warn", icon: "warning", t: a.k === "sanction" ? E2("Esta sanción ya se levantó o ya terminó: no se puede mantener. Ciérrala con «Levantar» para que la persona reciba su respuesta.", "This sanction was already lifted or has ended: it can't be upheld. Close it with “Lift” so the person gets an answer.")
      : E2("Lo apelado ya se ve otra vez: no se puede mantener. Ciérrala con «Levantar» para que la persona reciba su respuesta.", "The appealed item is already visible again: it can't be upheld. Close it with “Lift” so the person gets an answer.") });
    B.push({ type: "kv", cols: 2, items: [{ k: E2("APELACIÓN", "APPEAL"), v: a.numero }, { k: E2("QUÉ APELA", "APPEALING"), v: a.sancion ? (en ? SANCIONES[a.sancion].en : SANCIONES[a.sancion].es) : en ? APELABLE[a.k].en : APELABLE[a.k].es }, { k: E2("LO DECIDIÓ", "DECIDED BY"), v: a.por ? a.por_nombre ?? E2("Equipo", "Team") : E2("Las reglas (auto-ocultar)", "The rules (auto-hide)") },
      { k: E2("ENVIADA", "SENT"), v: `${fecha(a.at, en)} · ${hace(a.at, x.ahora, E2)}` }, ...(a.hasta ? [{ k: E2("TERMINA", "ENDS"), v: fecha(a.hasta, en) }] : [])] });
    B.push({ type: "rows", items: [{ icon: "users", t: a.quien, s: E2("Quien apela · ver su 360°", "Appellant · see their 360°"), chev: true, onClick: () => x.usuario(a.uid) }] });
    if (a.motivo) B.push({ type: "note", tone: "info", icon: "shield", t: E2(`MOTIVO QUE RECIBIÓ · ${a.motivo}`, `REASON THEY RECEIVED · ${a.motivo}`) });
    if (a.motivoReal) B.push({ type: "note", tone: "info", icon: "shield", t: E2(`MOTIVO DE LA REVISIÓN · SOLO EL EQUIPO · ${a.motivoReal.es}`, `REVIEW REASON · TEAM ONLY · ${a.motivoReal.en}`) });
    B.push({ type: "note", tone: "ink", icon: "quote", t: E2(`LO QUE ESCRIBIÓ · «${a.texto}»`, `WHAT THEY WROTE · “${a.texto}”`) });
    if (a.contenido.foto) B.push({ type: "photos", k: E2("LA FOTO", "THE PHOTO"), cols: 2, items: [{ bg: `url(${a.contenido.foto})`, key: "f", onClick: () => x.abrir(a.contenido.foto!) }] });
    if (a.contenido.texto) B.push({ type: "note", tone: "ink", icon: "quote", t: E2(`LO APELADO · «${a.contenido.texto}»`, `APPEALED CONTENT · “${a.contenido.texto}”`) });
    if (a.historial.length) B.push({ type: "group", k: E2("SU HISTORIAL", "THEIR HISTORY") }, { type: "rows", items: a.historial.map((s, i) => ({ key: String(i), icon: "shield", t: sanL(s.kind), s: `${s.reason} · ${fecha(s.at, en)}${s.lifted ? E2(" · levantada", " · lifted") : ""}${s.fusionada ? E2(" · de una cuenta fusionada en esta", " · from an account merged into this one") : ""}` })) });
    return { bloques: B, acts: a.mia || a.suya ? [] : [
      ...(a.contenido.href ? [{ l: E2("Ver dónde estaba", "See where it was"), icon: "search", onClick: () => x.abrir(a.contenido.href!) }] : []),
      { l: E2("Levantar", "Lift"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué se levanta?", "Why is it lifted?"), sub: a.k === "sanction" ? E2("La sanción termina y la cuenta vuelve a la normalidad. La persona recibe el motivo.", "The sanction ends and the account goes back to normal. The person gets the reason.") : E2("El contenido vuelve a verse y los casos abiertos se cierran. La persona recibe el motivo.", "The content is shown again and open cases are closed. The person gets the reason."), cta: E2("Levantar", "Lift"), plantillas: P.levantar, nota: "persona", hacer: (m) => decidirApel(k.id, "lifted", m) }) },
      ...(a.k === "media" ? [retenerAcc(k.id, x)] : []),
      ...(a.volvio ? [] : [{ l: E2("Mantener", "Uphold"), v: "danger", icon: "close", onClick: () => x.setConf({ titulo: E2("¿Por qué se mantiene?", "Why is it upheld?"), sub: E2("Esta revisión es final. La persona recibe el motivo.", "This review is final. The person gets the reason."), peligro: true, cta: E2("Mantener", "Uphold"), plantillas: P.mantener, nota: "persona", hacer: (m) => decidirApel(k.id, "upheld", m) }) }]),
    ] };
  }
  // S-47 · Lo retenido por protección de menores (solo un Admin): sin miniatura; verla es un paso aparte.
  if (k.queue === "medios" && "legal" in k) {
    const l = k.legal;
    if (!l) return { bloques: [{ type: "empty", icon: "lock", t: E2("Ese caso no está", "That case is not here"), s: E2("Solo lo ve un Admin.", "Only an Admin can see it.") }], acts: [] };
    const vid = l.tipo === "mp4" || l.tipo === "jpg", pap = l.papel, esPapel = l.donde === "papel";
    B.push({ type: "kv", cols: 2, items: [
      { k: E2("ESTADO", "STATUS"), v: l.estado === "sin_confirmar" ? pap ? E2("Por decidir", "To decide") : E2("Sin confirmar", "Unconfirmed") : l.estado === "confirmada" ? E2("Confirmada", "Confirmed") : E2("Levantada", "Lifted") },
      { k: pap ? E2("LO APARTÓ", "SET ASIDE BY") : vid ? E2("LO RETUVO", "HELD BY") : E2("LA RETUVO", "HELD BY"), v: pap ? E2("La revisión automática", "The automatic check") : l.origen === "modelo" ? E2("El modelo", "The model") : E2("Una persona del equipo", "A team member") },
      { k: E2("DESDE", "SINCE"), v: `${fecha(l.puesta, en)} · ${hace(l.puesta, x.ahora, E2)}` }, { k: vid || pap ? E2("CUENTAS QUE LO SUBIERON", "ACCOUNTS THAT UPLOADED IT") : E2("CUENTAS QUE LA SUBIERON", "ACCOUNTS THAT UPLOADED IT"), v: String(l.cuentas) },
      ...(pap ? [{ k: E2("QUÉ ES", "WHAT IT IS"), v: pap === "constancia" ? E2("Constancia RAMP", "RAMP certificate") : E2("Documento de repartidor", "Driver document") }, { k: E2("POR QUÉ ESTÁ AQUÍ", "WHY IT IS HERE"), v: E2("Se parece a algo retenido", "It looks like something held") }] : [
      { k: E2("COPIA APARTE", "SEPARATE COPY"), v: l.sinArchivo ? E2("Sin archivo", "No file") : l.copiada ? E2("Guardada", "Saved") : E2("Pendiente", "Pending"), fg: l.copiada ? undefined : "var(--tl-danger)" },
      { k: E2("DATOS DE LA CUENTA", "ACCOUNT DATA"), v: l.datos ? E2("Guardados, cifrados", "Saved, encrypted") : l.estado === "levantada" ? E2("Borrados", "Deleted") : E2("Pendientes", "Pending") }])] });
    if (l.subio) { const subio = l.subio; B.push({ type: "rows", items: [{ icon: "users", t: l.quien ?? E2("Cuenta borrada", "Deleted account"), s: vid || pap ? E2("Quien lo subió · ver su 360°", "Uploader · see their 360°") : E2("Quien la subió · ver su 360°", "Uploader · see their 360°"), chev: true, onClick: () => x.usuario(subio) }] }); }
    if (l.nota) B.push({ type: "kv", cols: 1, items: [{ k: vid ? E2("POR QUÉ LO RETUVO", "WHY IT WAS HELD") : E2("POR QUÉ LA RETUVO", "WHY IT WAS HELD"), v: l.nota }] });
    for (const a of l.apelaciones) B.push({ type: "kv", cols: 1, items: [{ k: `${E2("APELACIÓN", "APPEAL")} ${a.numero}`, v: a.texto }] });
    if (pap) B.push({ type: "note", tone: "info", icon: "info", t: E2("Mientras decides, no sale en la cola del equipo. Quien lo subió lo ve «en revisión», como cualquier otro.", "While you decide, it is not in the team’s queue. Whoever uploaded it sees it “under review”, like any other.") });
    B.push({ type: "note", tone: "warn", icon: "lock", t: vid || pap ? E2("Nadie más lo ve. Ábrelo solo si hace falta para decidir: cada vez queda en la auditoría.", "No one else can see it. Open it only if you need to in order to decide: every view is logged.") : E2("Nadie más la ve. Ábrela solo si hace falta para decidir: cada vez queda en la auditoría.", "No one else can see it. Open it only if you need to in order to decide: every view is logged.") });
    if (l.estado === "levantada" || k.status !== "open" || k.suyoP) return { bloques: B, acts: [] };
    // Un video se baja entero y se mira en este caso; lo guardado al lado (otra copia suya), igual y con su propio renglón.
    const mirar = (id: string, tipo: "mp4" | "jpg", l1: string): Acc => ({ l: l1, icon: "lock", onClick: () => x.run(() => x.mirar(id, tipo)) });
    return { bloques: B, acts: [
      ...(pap ? [{ l: E2("Abrir el papel", "Open the document"), icon: "lock", onClick: () => x.setConf({ titulo: E2("¿Abrir el papel?", "Open the document?"), sub: E2("Queda en la auditoría con tu nombre.", "It is logged with your name."), cta: E2("Abrir", "Open"), plantillas: [E2("Para decidir el caso", "To decide the case")], nota: "interna",
        hacer: async () => { x.abrir(`/api/medios/legal/${l.id}`); return { ok: true as const }; } }) } as Acc] : l.tipo === "mp4" || l.tipo === "jpg" ? [...(l.copiada ? [mirar(l.id, l.tipo, l.tipo === "mp4" ? E2("Abrir el video", "Open the video") : E2("Abrir su portada", "Open its cover"))] : []),
        ...l.otras.flatMap((o, i) => (o.tipo === "foto" || o.tipo === "pdf" ? [] : [mirar(o.id, o.tipo, o.tipo === "mp4" ? E2(`Abrir otra copia · ${i + 1}`, `Open another copy · ${i + 1}`) : E2(`Abrir otra portada · ${i + 1}`, `Open another cover · ${i + 1}`))]))]
        : l.copiada ? [{ l: esPapel ? E2("Abrir el papel", "Open the document") : E2("Abrir la foto", "Open the photo"), icon: "lock", onClick: () => x.setConf({ titulo: esPapel ? E2("¿Abrir el papel?", "Open the document?") : E2("¿Abrir la foto retenida?", "Open the held photo?"), sub: E2("Queda en la auditoría con tu nombre.", "It is logged with your name."), cta: E2("Abrir", "Open"), plantillas: [E2("Para decidir el caso", "To decide the case")], nota: "interna",
        hacer: async () => { x.abrir(`/api/medios/legal/${l.id}`); return { ok: true as const }; } }) } as Acc] : []),
      { l: E2("Confirmar", "Confirm"), v: "danger", icon: "shield", onClick: () => x.setConf({ titulo: E2("Confirmar la retención", "Confirm the hold"), sub: E2("Se conserva aparte, sin plazo, y no vuelve a publicarse. No se puede deshacer desde aquí.", "It is kept separately with no end date and is never published again. It can’t be undone from here."), peligro: true, cta: E2("Confirmar", "Confirm"), plantillas: [E2("Protección de menores", "Child protection")], nota: "interna", hacer: (m) => decidirRetencion(k.id, "confirmar", m) }) },
      { l: E2("Levantar", "Lift"), icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué se levanta?", "Why is it lifted?"), sub: pap ? E2("Solo si está bien. Sigue su revisión normal en la cola del equipo.", "Only if it’s fine. It goes on with its normal review in the team’s queue.") : vid ? E2("Solo si fue un error. Se borran su copia aparte y los datos guardados. Si está bien, vuelve a la cola de revisión: no se publica solo.", "Only if it was a mistake. Its separate copy and the saved data are deleted. If it’s fine, it goes back to the review queue: it isn’t published on its own.") : E2("Solo si fue un error. Se borran su copia y los datos guardados.", "Only if it was a mistake. Its copy and the saved data are deleted."), cta: E2("Levantar", "Lift"), plantillas: [E2("Fue un error del modelo", "The model made a mistake"), E2("Se retuvo por error", "It was held by mistake")],
        elegir: pap ? undefined : vid ? { label: E2("EL VIDEO", "THE VIDEO"), items: [{ k: "bien", l: E2("Está bien: vuelve a revisión", "It’s fine: back to review") }, { k: "regla", l: E2("Rompe otra regla: sigue quitado", "It breaks another rule: it stays removed") }] } : esPapel ? { label: E2("EL PAPEL", "THE DOCUMENT"), items: [{ k: "bien", l: E2("Está bien: puede volver a subirse", "It’s fine: it can be uploaded again") }, { k: "regla", l: E2("Rompe otra regla: sigue rechazado", "It breaks another rule: it stays rejected") }] } : { label: E2("LA FOTO", "THE PHOTO"), items: [{ k: "bien", l: E2("Está bien: puede publicarse", "It’s fine: it can be published") }, { k: "regla", l: E2("Rompe otra regla: sigue quitada", "It breaks another rule: it stays removed") }] }, nota: "interna", hacer: (m, e) => decidirRetencion(k.id, "levantar", m, pap ? "bien" : e ?? null) }) },
    ] };
  }
  // 9t · La foto de un mensaje (privada): la ves porque este caso está abierto (queda en la auditoría). La otra parte no la ve hasta decidir.
  if (k.queue === "medios" && "fotoChat" in k) {
    const f = k.fotoChat;
    B.push({ type: "kv", cols: 2, items: [{ k: E2("QUIÉN LA MANDÓ", "SENT BY"), v: f.de === "business" ? (f.negocioN ?? E2("El negocio", "The business")) : f.vecino ?? E2("El vecino", "The neighbor") },
      { k: E2("CONVERSACIÓN", "CONVERSATION"), v: `${f.vecino ?? ""} · ${f.negocioN ?? ""}` }] });
    B.push({ type: "photos", k: f.status === "review" ? E2("NO SE VE HASTA QUE DECIDAS", "HIDDEN UNTIL YOU DECIDE") : E2("VISIBLE", "VISIBLE"), cols: 2, items: [{ bg: `url(${f.url})`, key: "f", onClick: () => x.abrir(f.url) }] });
    for (const m of f.marcas) B.push({ type: "note", tone: "warn", icon: "image", t: `${REGLA[m.regla] ?? m.regla} · ${m.detalle}` });
    B.push({ type: "note", tone: "info", icon: "lock", t: E2("Es una foto privada entre dos personas: la ves solo por este caso y cada vez queda en la auditoría. El texto de la conversación no se lee desde aquí.", "It's a private photo between two people: you see it only through this case and every view is logged. The conversation text isn't readable from here.") });
    B.push({ type: "note", tone: "info", t: E2("El modelo propio (NudeNet) solo mide desnudez. Violencia, texto promocional y fotos de otras personas los decides tú.", "Our own model (NudeNet) only checks for nudity. You decide on violence, promotional text and photos of other people.") });
    return { bloques: B, acts: [
      { l: E2("Está bien", "It's fine"), v: "action", icon: "check", onClick: () => x.run(() => decidirFotoCom(k.id, "mantener", ""), x.fuera) },
      retenerAcc(k.id, x),
      { l: E2("Quitar foto", "Remove photo"), v: "danger", icon: "trash", onClick: () => x.setConf({ titulo: E2("¿Por qué se quita?", "Why is it removed?"), sub: E2("Quien la mandó recibe el motivo. En la conversación sale «Foto quitada por To’Latino».", "The sender gets the reason. The conversation shows “Photo removed by To’Latino”."), peligro: true, plantillas: P.foto, nota: "persona", hacer: (m) => decidirFotoCom(k.id, "quitar", m) }) },
    ] };
  }
  // 9t (19 nov) · La foto de un mensaje entre vecinos (privada): la ves porque este caso está abierto (queda en la auditoría). Ni el texto ni la otra
  // persona se leen desde aquí (los mensajes entre vecinos solo con un reporte abierto). La otra persona no la ve hasta decidir.
  if (k.queue === "medios" && "fotoDm" in k) {
    const f = k.fotoDm;
    B.push({ type: "kv", cols: 2, items: [{ k: E2("QUIÉN LA MANDÓ", "SENT BY"), v: f.de }, { k: E2("DÓNDE", "WHERE"), v: E2("Mensajes entre vecinos", "Neighbor messages") }] });
    B.push({ type: "photos", k: f.status === "review" ? E2("NO SE VE HASTA QUE DECIDAS", "HIDDEN UNTIL YOU DECIDE") : E2("VISIBLE", "VISIBLE"), cols: 2, items: [{ bg: `url(${f.url})`, key: "f", onClick: () => x.abrir(f.url) }] });
    for (const m of f.marcas) B.push({ type: "note", tone: "warn", icon: "image", t: `${REGLA[m.regla] ?? m.regla} · ${m.detalle}` });
    B.push({ type: "note", tone: "info", icon: "lock", t: E2("Es una foto privada entre dos vecinos: la ves solo por este caso y cada vez queda en la auditoría. La conversación no se lee desde aquí.", "It's a private photo between two neighbors: you see it only through this case and every view is logged. The conversation isn't readable from here.") });
    B.push({ type: "note", tone: "info", t: E2("El modelo propio (NudeNet) solo mide desnudez. Violencia, texto promocional y fotos de otras personas los decides tú.", "Our own model (NudeNet) only checks for nudity. You decide on violence, promotional text and photos of other people.") });
    return { bloques: B, acts: [
      { l: E2("Está bien", "It's fine"), v: "action", icon: "check", onClick: () => x.run(() => decidirFotoCom(k.id, "mantener", ""), x.fuera) },
      retenerAcc(k.id, x),
      { l: E2("Quitar foto", "Remove photo"), v: "danger", icon: "trash", onClick: () => x.setConf({ titulo: E2("¿Por qué se quita?", "Why is it removed?"), sub: E2("Quien la mandó recibe el motivo. En la conversación sale «Foto quitada por To’Latino».", "The sender gets the reason. The conversation shows “Photo removed by To’Latino”."), peligro: true, plantillas: P.foto, nota: "persona", hacer: (m) => decidirFotoCom(k.id, "quitar", m) }) },
    ] };
  }
  if (k.queue === "medios" && "fotoCom" in k) {
    const f = k.fotoCom;
    if (!f) return { bloques: [{ type: "empty", icon: "image", t: E2("Esa foto ya no está", "That photo is gone"), s: E2("Su autor la quitó de la publicación.", "Its author removed it from the post.") }], acts: [] };
    B.push({ type: "photos", k: f.status === "review" ? E2("NO SE VE HASTA QUE DECIDAS", "HIDDEN UNTIL YOU DECIDE") : E2("VISIBLE", "VISIBLE"), cols: 2, items: [{ bg: `url(${f.url})`, key: "f", onClick: () => x.abrir(f.url) }] });
    for (const m of f.marcas) B.push({ type: "note", tone: "warn", icon: "image", t: `${REGLA[m.regla] ?? m.regla} · ${m.detalle}` });
    B.push({ type: "note", tone: "info", t: E2("El modelo propio (NudeNet) solo mide desnudez. Violencia, texto promocional y fotos de otras personas los decides tú.", "Our own model (NudeNet) only checks for nudity. You decide on violence, promotional text and photos of other people.") });
    return { bloques: B, acts: [
      ...(f.post ? [{ l: E2("Ver la publicación", "See the post"), icon: "search", onClick: () => x.abrir(`/comunidad/p/${f.post}`) }] : []),
      { l: E2("Está bien", "It's fine"), v: "action", icon: "check", onClick: () => x.run(() => decidirFotoCom(k.id, "mantener", ""), x.fuera) },
      retenerAcc(k.id, x),
      { l: E2("Quitar foto", "Remove photo"), v: "danger", icon: "trash", onClick: () => x.setConf({ titulo: E2("¿Por qué se quita?", "Why is it removed?"), sub: E2(`Su autor recibe el motivo y puede apelar ${x.apelarDias} días.`, `The author gets the reason and can appeal for ${x.apelarDias} days.`), peligro: true, plantillas: P.foto, nota: "persona", hacer: (m) => decidirFotoCom(k.id, "quitar", m) }) },
    ] };
  }
  return null;
}
