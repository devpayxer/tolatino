import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { pideConfirmar, type CambioPrecio } from "./dinero-comun";
import { VALOR_TECHO_CENTS } from "./reparto-envios";

/* 9w-12h3 · Super Admin › Repartidores › Lo que no se manda: la lista de prohibidos de los Envíos y Mandaos y el tope del valor declarado (plan
   repartidor-envios-mandao.md §6.5). La lista es solo de inserción (shipment_prohibited_lists: un cambio es una versión NUEVA con su motivo y su
   auditoría; nada se edita ni se borra, la base lo impone). Quien pide un Envío o un Mandao acepta la versión VIGENTE: con una versión nueva, la
   siguiente persona la lee y la acepta otra vez (crearEnvio y la base lo exigen). El tope sale de la versión vigente (ya no está fijo en el código);
   una versión nueva puede bajarlo, nunca subirlo de $100 (el techo del abogado, A-57; la base lo exige igual).
   Quién la cambia: el equipo con «Planes › aprobar» de TODAS las ciudades (la lista es de toda la plataforma); con «Planes › ver» se mira. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });

export type ItemProhibido = { k: string; es: string; en: string };
export type VersionLista = { id: string; cuando: string; quien: string; motivo: string; items: number; maxCents: number };
export type VistaProhibidos = { id: string; items: ItemProhibido[]; maxCents: number; techoCents: number; historial: VersionLista[]; puedeCambiar: boolean };
export const MAX_ITEMS = 30;
const CLAVE = /^[a-z][a-z0-9_]{1,23}$/;

const limpio = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

/* Lo que la pantalla lee: la versión vigente y las últimas. Solo «Planes › ver». */
export async function prohibidosParaEditar(s: Staff): Promise<VistaProhibidos | null> {
  if (!s.puede("plan", "ver")) return null;
  const filas = (await db().query<{ id: string; items: ItemProhibido[]; max: number; cuando: string; quien: string; motivo: string }>(
    `select l.id::text, l.items, l.declared_max_cents as max, to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando, l.reason as motivo,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien
       from shipment_prohibited_lists l left join users u on u.id = l.created_by order by l.id desc limit 8`)).rows;
  const v = filas[0];
  if (!v) return null;
  return { id: v.id, items: v.items, maxCents: v.max, techoCents: VALOR_TECHO_CENTS,
    historial: filas.map((f) => ({ id: f.id, cuando: f.cuando, quien: f.quien, motivo: f.motivo, items: f.items.length, maxCents: f.max })),
    puedeCambiar: s.puede("plan", "aprobar") && !(s.ciudadesRol ?? s.cities ?? []).length };
}

/* Una versión nueva de la lista. `vista`: la versión que vio quien la cambia (null si no había): con el candado, dos cambios a la vez no se pisan. */
export async function nuevaListaProhibidos(s: Staff, items: ItemProhibido[], maxCents: number, motivo: string, vista: string | null, confirmado?: CambioPrecio[] | null): Promise<{ ok: true; id: string } | { ok: false; msg: Bi; confirma?: CambioPrecio[] }> {
  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar esta lista.", "You don't have permission to change this list.");
  if ((s.ciudadesRol ?? s.cities ?? []).length) return no("Esta lista es de toda la plataforma: la cambia un rol de todas las ciudades.", "This list covers the whole platform: a role for all cities changes it.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambia la lista (de 3 a 200 letras).", "Write why the list changes (3 to 200 characters).");
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) return no(`La lista lleva de 1 a ${MAX_ITEMS} cosas.`, `The list takes 1 to ${MAX_ITEMS} items.`);
  const claves = new Set<string>(), limpios: ItemProhibido[] = [];
  for (const i of items) {
    const k = String(i?.k ?? ""), es = limpio(i?.es, 200), en = limpio(i?.en, 200);
    if (!CLAVE.test(k) || claves.has(k)) return no("Una cosa de la lista no es válida o está repetida.", "An item on the list is not valid or is repeated.");
    if (es.length < 2 || es.length > 80 || en.length < 2 || en.length > 80) return no("Cada cosa va escrita en español y en inglés (de 2 a 80 letras).", "Every item is written in Spanish and English (2 to 80 characters).");
    claves.add(k); limpios.push({ k, es, en });
  }
  if (!Number.isInteger(maxCents) || maxCents < 0 || maxCents > VALOR_TECHO_CENTS) return no(`El valor declarado va de $0 a $${VALOR_TECHO_CENTS / 100}: ese es el techo, no se sube.`, `The declared value goes from $0 to $${VALOR_TECHO_CENTS / 100}: that is the ceiling, it does not go up.`);
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('prohibidos'))`);
    const antes = (await c.query<{ id: string; items: ItemProhibido[]; max: number }>(`select l.id::text, l.items, l.declared_max_cents as max from shipment_prohibited_lists l order by l.id desc limit 1`)).rows[0] ?? null;
    if ((antes?.id ?? null) !== (vista ?? null)) return no("Alguien cambió esta lista mientras la editabas. Vuelve a abrirla para ver la nueva.", "Someone changed this list while you were editing it. Open it again to see the new one.");
    if (antes && antes.items.length === limpios.length && antes.items.every((a, n) => a.k === limpios[n]!.k && a.es === limpios[n]!.es && a.en === limpios[n]!.en) && antes.max === maxCents) return no("No cambió nada: la lista y el valor son los mismos.", "Nothing changed: the list and the value are the same.");
    // El tope, ya guardado, que cambia diez veces o más se confirma (la pantalla manda `confirmado`, aunque sea null).
    const pide = confirmado === undefined ? null : pideConfirmar([{ campo: "maximo", nombre: { es: "Valor declarado", en: "Declared value" }, antes: antes?.max, ahora: maxCents }], confirmado);
    if (pide) return { ok: false as const, msg: pide.mensaje, confirma: pide.confirma };
    const id = (await c.query<{ id: string }>(`insert into shipment_prohibited_lists (items, declared_max_cents, created_by, reason) values ($1::jsonb, $2, $3::uuid, $4) returning id::text`, [JSON.stringify(limpios), maxCents, s.id, m])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "reparto.prohibidos.nueva", targetKind: "shipment_prohibited_list", targetId: id,
      before: antes ? { lista: antes.id, cosas: antes.items.map((i) => i.k), maxCents: antes.max } : undefined, after: { lista: id, cosas: limpios.map((i) => i.k), maxCents }, reason: m });
    return { ok: true as const, id };
  });
}
