/* P-1 (DA) · Corte y punto por línea (Mercados y Bodegas): los grupos de opciones de un producto, lo que la persona eligió y lo que suma. Puro (sin base
   ni cookies): la ficha y el carrito lo usan para mostrar; el servidor (lib/mercado.ts) lo corre con lo que lee de la base y decide.
   - La línea nueva dice por grupo qué posición eligió (ch), la etiqueta que vio (k) y los centavos que vio (c). Si algo ya no coincide, «cambió, elígela
     otra vez»: nunca otro corte ni otro precio en silencio.
   - El cuerpo viejo (o: posición entre las encendidas del primer grupo obligatorio) se acepta un ciclo, solo si la opción cuesta 0 y ninguna del grupo
     está apagada (con una apagada, la posición puede ser otra que la que vio).
   - Los centavos de las opciones se suman al precio por unidad o por libra (el servidor los guarda dentro de unit_price_cents). */
type Bi = { es: string; en: string };
export type OpcionMerc = { es: string; en: string; cents: number; off: boolean }; // su posición en la lista es la que va en `ch`
export type GrupoMerc = { id: string; name: Bi; req: boolean; max: number; o: OpcionMerc[] };
export type ElegidaMerc = { gid: string; ix: number; g: Bi; o: Bi; cents: number }; // lo que guarda operation_lines.options
export type OpcionLinea = { g: Bi; o: Bi; cents: number };                         // lo que se muestra de una línea guardada
export type MercLineaIn = { item: string; q: number; o?: number | null; ch?: Record<string, number[]>; k?: Record<string, string[]>; c?: Record<string, number[]>; nota?: string };

const bi = (x: unknown): Bi => { const b = (x ?? {}) as Partial<Bi>, es = typeof b.es === "string" ? b.es : ""; return { es, en: (typeof b.en === "string" && b.en) || es }; };
const cent = (x: unknown) => Math.max(0, Math.round(Number(x) || 0));

/* Los grupos vivos del producto, en el orden que puso el negocio (`i` = alias de items). */
export const GRUPOS_MERC_SQL = (i: string) => `(select coalesce(jsonb_agg(jsonb_build_object('id', g.id::text, 'name', g.name, 'req', g.required, 'max', g.max_pick, 'o', g.options) order by array_position(${i}.group_ids, g.id)), '[]'::jsonb)
                 from option_groups g where g.id = any(${i}.group_ids) and g.business_id = ${i}.business_id and g.removed_at is null)`;
export function gruposMerc(x: unknown): GrupoMerc[] {
  return (Array.isArray(x) ? x : []).map((g) => ({ id: String(g.id), name: bi(g.name), req: !!g.req, max: Math.max(1, Number(g.max) || 1),
    o: (Array.isArray(g.o) ? g.o : []).map((o: { cents?: unknown; on?: unknown }) => ({ ...bi(o), cents: cent(o?.cents), off: !o?.on })) }));
}
/* Un grupo obligatorio sin ninguna opción encendida: el producto no se puede pedir (como en Comida). */
export const sinOpciones = (G: GrupoMerc[]) => G.some((g) => g.req && g.o.every((o) => o.off));
/* El grupo que lee la pantalla de antes: el primer obligatorio, solo lo encendido. */
const primero = (G: GrupoMerc[]) => G.filter((g) => g.req).sort((a, b) => Number(a.id) - Number(b.id))[0];
export function opcVieja(G: GrupoMerc[]): { t: Bi; o: Bi[] } | null {
  const g = primero(G);
  return g ? { t: g.name, o: g.o.filter((o) => !o.off).map((o) => ({ es: o.es, en: o.en })) } : null;
}

export type Eleccion = { ok: true; ops: ElegidaMerc[]; extra: number } | { ok: false; por: "cambio" | "falta"; msg: Bi };
export function elegirOpciones(nombre: Bi, G: GrupoMerc[], l: MercLineaIn): Eleccion {
  const n = bi(nombre);
  const cambio: Eleccion = { ok: false, por: "cambio", msg: { es: `Una opción de «${n.es}» cambió. Elígela otra vez.`, en: `An option for “${n.en}” changed. Choose it again.` } };
  const falta = (g: GrupoMerc): Eleccion => ({ ok: false, por: "falta", msg: g.max === 1
    ? { es: `Elige una opción en «${g.name.es}» de «${n.es}».`, en: `Choose one option in “${g.name.en}” for “${n.en}”.` }
    : { es: `Elige ${g.req ? "de 1 a" : "hasta"} ${g.max} opciones en «${g.name.es}» de «${n.es}».`, en: `Choose ${g.req ? "1 to" : "up to"} ${g.max} options in “${g.name.en}” for “${n.en}”.` } });
  const ops: ElegidaMerc[] = [], pon = (g: GrupoMerc, ix: number) => { const o = g.o[ix]!; ops.push({ gid: g.id, ix, g: g.name, o: { es: o.es, en: o.en }, cents: o.cents }); };
  if (l.ch == null) {
    const g = primero(G);
    if (l.o != null) {
      const ix = Number(l.o), o = g?.o[ix];
      if (!g || !o || g.o.some((x) => x.off) || o.cents !== 0) return cambio;
      pon(g, ix);
    }
    const f = G.find((x) => x.req && !(x === g && ops.length));
    return f ? falta(f) : { ok: true, ops, extra: 0 };
  }
  if (typeof l.ch !== "object" || Object.keys(l.ch).some((id) => !G.some((g) => g.id === id))) return cambio;
  for (const g of G) {
    const sel = l.ch[g.id] ?? [], k = l.k?.[g.id], c = l.c?.[g.id];
    if (!Array.isArray(sel) || new Set(sel).size !== sel.length) return cambio;
    if (sel.length > g.max || (g.req && !sel.length)) return falta(g);
    for (const [i, ix] of sel.entries()) {
      const o = Number.isInteger(ix) ? g.o[ix] : undefined;
      if (!o || o.off || !Array.isArray(k) || k[i] !== o.es || !Array.isArray(c) || c[i] !== o.cents) return cambio;
      pon(g, ix);
    }
  }
  return { ok: true, ops, extra: ops.reduce((a, o) => a + o.cents, 0) };
}

/* Las opciones de una línea guardada, para mostrarlas: las nuevas {gid, ix, g, o, cents} y las de antes {g, o}. */
export const opcionesDeLinea = (x: unknown): OpcionLinea[] => (Array.isArray(x) ? x : []).filter((z) => z?.o?.es).map((z) => ({ g: bi(z.g), o: bi(z.o), cents: cent(z.cents) }));
