/* Ig-7 · El aviso de velorio: lo que comparten el servidor, el panel, la página pública y el Super Admin. Sin server-only.
   No hay texto libre: nombre y apellido con una lista de letras y palabras; lo demás se elige. La base (1029) repite cada regla.
   Con quién se comparó: Ever Loved (el aviso con fecha, hora y lugar para compartir; no se toma su recaudación) y Legacy.com (lo escribe la funeraria,
   con foto; no se toma su libro de comentarios). */
import { fechaCorta } from "./inscripciones-comun";
type Bi = { es: string; en: string };

export const FLAG_VEL = "iglesias_velorio";
/* La misma lista que velorio_vetada (1029), y LUGAR_NO la de velorio_direccion_ok; el guardián velorioSinCausaNiCasa compara las dos. */
export const PALABRAS_NO = ["murio", "murieron", "muerte", "muerto", "muerta", "fallecio", "fallecido", "fallecida", "cancer", "covid", "tumor", "leucemia", "accidente", "suicidio",
  "asesinado", "asesinada", "asesinato", "homicidio", "sobredosis", "infarto", "enfermedad", "baleado", "baleada", "balacera", "tiroteo", "died", "killed",
  "murdered", "suicide", "overdose", "accident", "disease", "shooting", "zelle", "cashapp", "venmo", "paypal", "gofundme", "gofund", "donacion", "donaciones",
  "donativo", "donativos", "colecta", "dinero", "donate", "donation", "donations", "fundraiser", "money", "apartamento", "apartment", "apt", "domicilio", "vivienda", "death", "dead", "murder", "victim", "victima", "attack", "shot", "stabbed"];
export const LUGAR_NO = ["unit", "unidad", "piso", "floor", "casa", "www", "http", "https", "com", "vive", "viven", "vivia", "donde", "familia", "residencia", "lives", "lived", "where",
  "my", "apto", "depto", "departamento"];
const pelado = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), palabrasDe = (t: string) => pelado(t).split(/[^a-z]+/);
const vetada = (t: string) => /[a-z0-9-]{2,}\.(com|org|net|me|co|io|us|info|link|ly|gg|app|shop|site|online)\b/.test(pelado(t)) || palabrasDe(t).some((w) => PALABRAS_NO.includes(w));
/* El apóstrofo del teléfono («O’Neill») se guarda como el de siempre. */
export const limpioVel = (t: unknown) => (typeof t === "string" ? t.replace(/[’‘ʼ´`]/g, "'").replace(/\s+/g, " ").trim() : "");
export function nombreVelOk(t: string, palabras: number): boolean {
  const x = limpioVel(t);
  return x.length >= 2 && x.length <= 60 && /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñÀÈÌÒÙàèìòùÂÊÎÔÛâêîôûÄËÏÖäëïöÃÕãõÇç][A-Za-zÁÉÍÓÚÜÑáéíóúüñÀÈÌÒÙàèìòùÂÊÎÔÛâêîôûÄËÏÖäëïöÃÕãõÇç .'-]*$/.test(x)
    && x.split(" ").length <= palabras && !vetada(x) && !palabrasDe(x).includes("hospital");
}
/* La de un lugar público: empieza con su número. «Suite» sí (hay funerarias y salones en una); apartamento, piso o quién vive ahí, no. */
export const DIR_MAX = 80;
export function direccionVelOk(t: string): boolean {
  const x = limpioVel(t);
  return x.length >= 6 && x.length <= DIR_MAX && x.split(" ").length <= 14 && /^[0-9]{1,6}([A-Za-z]|-[0-9]{1,6})? [A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ .,'-]+$/.test(x)
    && !/[0-9]{7,}/.test(x) && !/[0-9]{3}[ .-][0-9]{3}[ .-]?[0-9]{4}/.test(x) && !/\b[0-9]{3}[ .-][0-9]{4}\b/.test(x) && !vetada(x) && !palabrasDe(x).some((w) => LUGAR_NO.includes(w));
}

export type TipoVel = "velatorio" | "servicio" | "misa" | "rosario" | "entierro";
export const TIPOS_VEL: Record<TipoVel, Bi> = { velatorio: { es: "Velorio", en: "Viewing" }, servicio: { es: "Servicio fúnebre", en: "Funeral service" }, misa: { es: "Misa", en: "Mass" }, rosario: { es: "Rosario", en: "Rosary" }, entierro: { es: "Entierro", en: "Burial" } };
export type LugarVel = "negocio" | "publico" | "casa";
export type PublicoVel = "iglesia" | "funeraria" | "cementerio" | "salon";
export const PUBLICOS_VEL: Record<PublicoVel, Bi> = { iglesia: { es: "Iglesia", en: "Church" }, funeraria: { es: "Funeraria", en: "Funeral home" }, cementerio: { es: "Cementerio", en: "Cemetery" }, salon: { es: "Salón", en: "Hall" } };
export type ParentescoVel = "conyuge" | "hijo" | "padre" | "hermano" | "nieto" | "otro";
export const PARENTESCOS_VEL: Record<ParentescoVel, Bi> = { conyuge: { es: "Esposo o esposa", en: "Spouse" }, hijo: { es: "Hijo o hija", en: "Son or daughter" }, padre: { es: "Padre o madre", en: "Parent" },
  hermano: { es: "Hermano o hermana", en: "Sibling" }, nieto: { es: "Nieto o nieta", en: "Grandchild" }, otro: { es: "Otro familiar", en: "Other relative" } };
export type MotivoQuitar = "familia" | "error" | "privacidad" | "menor";
export const MOTIVOS_QUITAR: Record<MotivoQuitar, Bi> = { familia: { es: "Soy de la familia y no lo queremos publicado", en: "I am family and we do not want it posted" }, error: { es: "Los datos están equivocados", en: "The details are wrong" },
  privacidad: { es: "Muestra algo privado", en: "It shows something private" }, menor: { es: "Es de un menor", en: "It is about a minor" } };
/* Los motivos del equipo son una lista: la auditoría nunca guarda texto libre de un aviso de velorio. */
export const MOTIVOS_EQUIPO_VEL: Record<DecisionVel, Bi[]> = {
  aprobar: [{ es: "El aviso está en orden", en: "The notice is in order" }],
  rechazar_foto: [{ es: "La foto no es de la persona", en: "The photo is not of the person" }, { es: "En la foto salen otras personas o menores", en: "The photo shows other people or minors" }, { es: "La foto no es apropiada", en: "The photo is not appropriate" }],
  esconder: [{ es: "Muestra algo que la familia no autorizó", en: "It shows something the family did not authorize" }, { es: "Los datos no coinciden", en: "The details do not match" }, { es: "Es de un menor y muestra de más", en: "It is about a minor and shows too much" }],
  devolver: [{ es: "La familia confirmó que sigue autorizado", en: "The family confirmed it is still authorized" }, { es: "La petición no era de la familia", en: "The request was not from the family" }, { es: "El negocio ya corrigió los datos", en: "The business already fixed the details" }],
  quitar: [{ es: "La familia pidió quitarlo", en: "The family asked to remove it" }, { es: "No se pudo confirmar el permiso", en: "The permission could not be confirmed" }],
};
export type DecisionVel = "aprobar" | "rechazar_foto" | "esconder" | "devolver" | "quitar";

export type ServicioVel = { id: string; tipo: TipoVel; dia: string; hora: string; lugar: LugarVel; publico: PublicoVel | null; direccion: string | null; lat: number | null; lng: number | null; zona: Bi | null };
export type VelPublico = { id: string; cancelado: boolean; menor: boolean; nombre: string; negocio: string; negocioNombre: string; ciudad: string; hoy: string; foto: boolean; comparteFoto: boolean; busca: boolean; servicios: ServicioVel[] };

/* La hora es LOCAL de la ciudad, tal como se escribió: no pasa por ningún instante, así que ni la hora de verano ni el reloj del teléfono la mueven. */
export const horaVel = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number) as [number, number]; return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const diaVel = (ymd: string, es: boolean) => {
  const d = new Date(`${ymd}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { weekday: "long", timeZone: "UTC" });
  return `${d.replace(/^./, (x) => x.toUpperCase())} ${fechaCorta(ymd, es)}`;
};
export const cuandoVel = (s: { dia: string; hora: string }, es: boolean) => `${diaVel(s.dia, es)} · ${horaVel(s.hora)}`;
export function lugarVel(s: Pick<ServicioVel, "lugar" | "publico" | "direccion" | "zona">, negocio: string, es: boolean): string {
  if (s.lugar === "casa") return `${es ? "En una casa" : "At a home"}${s.zona ? ` · ${es ? s.zona.es : s.zona.en || s.zona.es}` : ""}. ${es ? "Pregunta a la familia." : "Ask the family."}`;
  const q = s.lugar === "negocio" ? negocio : s.publico ? (es ? PUBLICOS_VEL[s.publico].es : PUBLICOS_VEL[s.publico].en) : "";
  return [q, s.direccion].filter(Boolean).join(" · ");
}

/* ── Lo del panel ── */
export type AvisoVelPanel = {
  id: string; estado: "draft" | "published" | "cancelled"; menor: boolean; nombre: string; apellido: string; foto: string | null; fotoOk: boolean; comparte: boolean; busca: boolean;
  escondido: boolean; porRevisar: boolean; creado: string; cierra: string;
  permiso: { familiar: string; parentesco: ParentescoVel; fecha: string; foto: boolean; busca: boolean } | null;
  servicios: { id: string; tipo: TipoVel; dia: string; hora: string; lugar: LugarVel; publico: PublicoVel | null; direccion: string | null; zona: string | null; zonaNombre: Bi | null }[];
};
export type VelPanel = { puede: boolean; funeraria: boolean; hoy: string; direccion: boolean; zonas: { id: string; n: Bi }[]; avisos: AvisoVelPanel[] };
export type OpVel =
  | { op: "crear"; menor: boolean; nombre: string; apellido: string }
  | { op: "datos"; id: string; menor: boolean; nombre: string; apellido: string }
  | { op: "permiso"; id: string; familiar: string; parentesco: ParentescoVel; fecha: string; foto: boolean; busca: boolean }
  | { op: "fecha"; id: string; sid: string | null; tipo: TipoVel; dia: string; hora: string; lugar: LugarVel; publico: PublicoVel | null; direccion: string; zona: string | null }
  | { op: "quitarFecha"; id: string; sid: string }
  | { op: "foto"; id: string; media: string | null }
  | { op: "comparte" | "busca"; id: string; on: boolean }
  | { op: "publicar" | "cancelar"; id: string };

/* Lo que contesta la base cuando no deja (el «hint» de 1029), en palabras. */
export const ERROR_VEL: Record<string, Bi> = {
  vel_no_publica: { es: "Hoy no puedes publicar avisos: la funeraria necesita su licencia del estado al día; la iglesia, su sello de verificada.", en: "You cannot post notices today: a funeral home needs its current state license; a church, its verified badge." },
  vel_sin_permiso: { es: "Falta anotar el permiso de la familia.", en: "The family’s permission is missing." },
  vel_sin_fecha: { es: "Falta al menos una fecha de hoy en adelante. Si ya no se hará, cancela el aviso.", en: "It needs at least one date from today on. If it will not take place, cancel the notice." },
  vel_permiso_foto: { es: "La familia no ha autorizado la foto.", en: "The family has not authorized the photo." },
  vel_permiso_busca: { es: "La familia no ha autorizado que salga en buscadores.", en: "The family has not authorized search engines." },
  vel_permiso_fecha: { es: "El permiso no puede tener una fecha futura.", en: "The permission cannot have a future date." },
  vel_menor: { es: "Un aviso publicado de un menor se queda así.", en: "A posted notice about a minor stays that way." },
  vel_foto: { es: "Esa foto no se puede usar. Sube otra.", en: "That photo cannot be used. Upload another one." },
  vel_fecha: { es: "La fecha va de hoy a 60 días desde que creaste el aviso.", en: "The date goes from today to 60 days after you created the notice." },
  vel_muchas: { es: "Un aviso lleva hasta 6 fechas.", en: "A notice holds up to 6 dates." },
  vel_lugar: { es: "Tu negocio no tiene una dirección pública. Elige otro lugar.", en: "Your business has no public address. Choose another place." },
  vel_cerrado: { es: "Este aviso ya no se puede cambiar.", en: "This notice can no longer be changed." },
  vel_estado: { es: "Ese cambio no se puede hacer.", en: "That change cannot be made." },
};
