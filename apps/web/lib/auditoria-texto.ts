/* ADM-12 · «antes → después» de la auditoría en palabras (nunca «[object Object]»): solo lo que cambió, con los objetos y listas de dentro legibles y
   recortado. La usan Sistema › Auditoría y las Últimas acciones del Inicio. Pura: sin base ni React. */
type EF = (es: string, en: string) => string;

const BLOQUE: Record<string, [string, string]> = { categorias: ["Categorías", "Categories"], comunidad: ["El barrio está hablando", "The neighborhood is talking"], hoy: ["Hoy en el barrio", "Today nearby"],
  abierto: ["Abierto ahora", "Open now"], semana: ["Esta semana", "This week"], publica: ["Publica tu negocio", "Publish your business"] };
const CLAVE: Record<string, [string, string]> = { aviso: ["aviso", "notice"], bloques: ["bloques", "blocks"], caps: ["aforo por puerta", "capacity per door"], reentrada: ["reentrada", "re-entry"],
  pideId: ["pide identificación", "asks for ID"], cierre: ["cierre de puerta (min)", "door closes (min)"] };

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const recorta = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function legible(v: unknown, E2: EF): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? E2("sí", "yes") : E2("no", "no");
  if (Array.isArray(v)) {
    return v.map((x) => {
      // Un bloque del Inicio ({ key, on }): su nombre, y «(apagado)» si no sale.
      if (obj(x) && typeof x.key === "string" && typeof x.on === "boolean") return `${BLOQUE[x.key] ? E2(...BLOQUE[x.key]!) : x.key}${x.on ? "" : E2(" (apagado)", " (off)")}`;
      return legible(x, E2);
    }).join(", ") || "—";
  }
  if (obj(v)) {
    // Un texto en los dos idiomas: el de quien mira.
    if (typeof v.es === "string" && typeof v.en === "string" && Object.keys(v).length === 2) return E2(v.es, v.en);
    return Object.entries(v).map(([k, x]) => `${k}: ${legible(x, E2)}`).join(", ") || "—";
  }
  return String(v);
}

/* La misma forma sin importar el orden de las llaves (jsonb las reordena). */
const firma = (v: unknown): string => Array.isArray(v) ? `[${v.map(firma).join(",")}]` : obj(v) ? `{${Object.keys(v).sort().map((k) => `${k}:${firma(v[k])}`).join(",")}}` : JSON.stringify(v ?? null);

export function cambioLegible(antes: unknown, despues: unknown, E2: EF): { antes?: string; despues?: string } {
  const ambos = obj(antes) && obj(despues);
  // «evento» solo dice de qué evento es (reglas de la Puerta): no es un cambio.
  const claves = ambos ? [...new Set([...Object.keys(antes), ...Object.keys(despues)])].filter((k) => !(k === "evento" && !(k in antes)) && firma(antes[k]) !== firma(despues[k])) : null;
  const uno = (v: unknown) => {
    if (v === null || v === undefined) return undefined;
    if (!obj(v)) return recorta(legible(v, E2), 300);
    const ks = claves?.length ? claves : Object.keys(v);
    return recorta(ks.map((k) => `${CLAVE[k] ? E2(...CLAVE[k]!) : k}: ${recorta(legible(v[k], E2), 160)}`).join(" · "), 300);
  };
  return { antes: uno(antes), despues: uno(despues) };
}

/* S-73 · Lo que escribió alguien de fuera del equipo (el motivo de un negocio, una nota, una frase) no sale en la auditoría que ve el equipo: su renglón dice quién, qué cambió y
   cuándo. Lo que escribe el equipo (su motivo) sí. `quien`: audit_entries.actor_kind. */
const ESCRITO = new Set(["texto", "motivo", "nota", "note", "frase", "mensaje", "respuesta", "comentario", "pregunta", "relato", "razon", "descripcion", "body"]);
export function sinLoEscrito<T extends { before: unknown; after: unknown; reason: string | null }>(quien: string, x: T): T {
  if (quien === "staff" || quien === "system") return x;
  const quita = (v: unknown): unknown => Array.isArray(v) ? v.map(quita) : obj(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !ESCRITO.has(k)).map(([k, y]) => [k, quita(y)])) : v;
  return { ...x, before: quita(x.before), after: quita(x.after), reason: null };
}
