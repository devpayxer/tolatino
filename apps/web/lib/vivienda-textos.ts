import "server-only";
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Bi } from "./visitas-inm-comun";
import { db, tx } from "./db";
import { esBusqueda, ofreceVivienda, revisarTexto, varianteDudosa } from "./vivienda-justa";

/* 23 dic (Br-2; docs/diseno/plan/bienes-raices-completa.md §5, regla 2 de vivienda justa) · Todo lo que escribe un negocio de Bienes Raíces pasa por la misma lista (lib/vivienda-justa.ts):
   1. AL GUARDAR (frenoVivienda): servicios, Quiénes somos, novedades, ofertas, cupones, respuestas a reseñas, la nota de El Compa. Lo que excluye no se guarda y se dice qué quitar.
   2. DESPUÉS (barrerTextosVivienda): la base marca cada texto que cambia, entre por la pantalla que entre (0 disparadores olvidados: migración 1041), y aquí se revisa. Lo dudoso, o lo que
      excluye y ya estaba publicado, abre el caso del negocio en Colas › Vivienda justa. Nada se quita solo: decide una persona.
   3. Una frase nueva en la lista deja todo por revisar otra vez.
   En Comunidad, una publicación que OFRECE vivienda sigue la misma regla; quien BUSCA cuarto no ofrece nada y no se le mira. */
type Q = Pool | PoolClient;
export const MSG_FRENO = (f: string): Bi => ({
  es: `No puede ir «${f}»: la ley de vivienda justa no deja preferir ni excluir a nadie por quién es. Quítalo y guarda otra vez.`,
  en: `“${f}” cannot be used: fair housing law does not allow preferring or excluding anyone because of who they are. Remove it and save again.`,
});

/* La puerta de un texto del negocio. null = puede guardarse (también si el negocio no es de Bienes Raíces). `donde` es lo que se ve en la cola: «Quiénes somos», el nombre del servicio…
   La frenada queda en la auditoría y en el caso del negocio aunque quien llama deshaga su transacción: se escribe aparte. */
export async function frenoVivienda(negocio: string, x: { es: (string | null | undefined)[]; en?: (string | null | undefined)[]; donde: string; actor: string }): Promise<Bi | null> {
  const b = (await db().query<{ city: string }>(`select city_id as city from businesses where id = $1 and category_id = 'NEG-INMUEBLE'`, [negocio])).rows[0];
  if (!b) return null;
  const T = (L?: (string | null | undefined)[]) => (L ?? []).filter((t): t is string => typeof t === "string" && !!t.trim());
  const f = await revisarTexto(T(x.es), T(x.en));
  if (!f) return null;
  await tx(async (c) => {
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('user', $1, 'inm.vivienda_justa.frenada', 'business', $2, $3, $4::jsonb, $5)`,
      [x.actor, negocio, b.city, JSON.stringify({ propiedad: x.donde.slice(0, 80), frase: f.frase }), "Frase de la lista de vivienda justa"]);
    await (await import("./vivienda-cola")).abrirCasoFrenada(c, negocio, b.city);
  });
  return MSG_FRENO(f.frase);
}
/* El alta (todavía no hay negocio) y el equipo que edita (Negocios 360°): se dice qué quitar y no se guarda; sin caso. */
export async function frenoViviendaDe(categoria: string | null | undefined, textos: (string | null | undefined)[]): Promise<Bi | null> {
  if (categoria !== "NEG-INMUEBLE") return null;
  const f = await revisarTexto(textos.filter((t): t is string => typeof t === "string" && !!t.trim()), []);
  return f ? MSG_FRENO(f.frase) : null;
}
/* La puerta de Comunidad: solo lo que ofrece vivienda. */
export async function frenoViviendaCom(texto: string): Promise<Bi | null> {
  if (!ofreceVivienda(texto) || esBusqueda(texto)) return null;
  const f = await revisarTexto([texto], []);
  return f ? MSG_FRENO(f.frase) : null;
}

/* Dónde vive cada texto y cómo se quita. `lee` devuelve solo lo que se ve hoy: lo oculto o borrado sale de la revisión. */
export type Fuente = "item" | "about" | "post" | "coupon" | "reply" | "bio" | "section" | "note" | "com" | "comment" | "special";
export const FUENTE_L: Record<Fuente, Bi> = {
  item: { es: "Lo que vende", en: "What they sell" }, about: { es: "Quiénes somos", en: "About us" }, post: { es: "Novedades", en: "Updates" }, coupon: { es: "Cupón", en: "Coupon" },
  reply: { es: "Respuesta a una reseña", en: "Reply to a review" }, bio: { es: "Una persona de su equipo", en: "Someone on their team" }, section: { es: "Categoría de su página", en: "Section of their page" },
  comment: { es: "Respuesta a un comentario", en: "Reply to a comment" }, special: { es: "Un día especial", en: "A special day" },
  note: { es: "Lo que El Compa dice por el negocio", en: "What El Compa says for the business" }, com: { es: "Publicación de Comunidad", en: "Community post" },
};
// Las opciones de un servicio: el nombre del grupo y el de cada opción, en los dos idiomas.
const OPCIONES = `coalesce((select array_agg(v.x) from jsonb_array_elements(case when jsonb_typeof(i.svc_opts) = 'array' then i.svc_opts else '[]'::jsonb end) g,
  lateral (select g->'t'->>'es' as x union all select g->'t'->>'en' union all select n.x from jsonb_array_elements(case when jsonb_typeof(g->'o') = 'array' then g->'o' else '[]'::jsonb end) o, lateral (values (o->'n'->>'es'), (o->'n'->>'en')) n(x)) v), '{}'::text[])`;
// El nombre de cada otro pago de una propiedad.
const CARGOS = `coalesce((select array_agg(v.x) from jsonb_array_elements(case when jsonb_typeof(pl.fees) = 'array' then pl.fees else '[]'::jsonb end) f, lateral (values (f->'label'->>'es'), (f->'label'->>'en')) v(x)), '{}'::text[])`;
/* Quien decide cierra primero la fila de donde vive el texto y después su marca, igual que el dueño al guardar (su cambio y luego el disparador): así no se esperan el uno al otro. */
const CIERRA = {
  about: `select 1 from businesses where id = $1 for update`, post: `select 1 from business_posts where id = $1::bigint for update`, coupon: `select 1 from coupons where id = $1::bigint for update`,
  reply: `select 1 from reviews where id = $1::bigint for update`, bio: `select 1 from business_members where id = $1::uuid for update`, section: `select 1 from item_sections where id = $1::bigint for update`,
  comment: `select 1 from post_comments where id = $1::bigint for update`, special: `select 1 from special_hours where id = $1::bigint and status = 'active' for update`,
  note: `select 1 from compa_business_settings where business_id = $1 for update`,
};
const LEE: Record<Fuente, string> = {
  item: `select i.id::text as id, array[i.name->>'es', i.name->>'en', i.descr->>'es', i.descr->>'en', pl.papers->>'es', pl.papers->>'en', pl.lease->>'es', pl.lease->>'en'] || ${OPCIONES} || ${CARGOS} as t
           from items i left join property_listings pl on pl.item_id = i.id where i.id = any($1::text[]::bigint[]) and i.removed_at is null and i.status = 'live'`,
  about: `select b.id, array[b.name, b.about->>'es', b.about->>'en'] as t from businesses b where b.id = any($1::text[])`,
  post: `select id::text, array[title, body, aviso->>'day', aviso->>'hrsT'] || coalesce(poll, '{}'::text[]) as t from business_posts where id = any($1::text[]::bigint[]) and status = 'live' and hidden_at is null`,
  coupon: `select id::text, array[title->>'es', title->>'en', terms->>'es', terms->>'en'] as t from coupons where id = any($1::text[]::bigint[]) and status <> 'ended'`,
  reply: `select id::text, array[reply] as t from reviews where id = any($1::text[]::bigint[]) and reply is not null and status = 'visible'`,
  bio: `select id::text, array[bio->>'es', bio->>'en', role->>'es', role->>'en', display_name] || coalesce((select array_agg(v.x) from jsonb_array_elements(case when jsonb_typeof(specialties) = 'array' then specialties else '[]'::jsonb end) e, lateral (values (e->>'es'), (e->>'en')) v(x)), '{}'::text[]) as t
          from business_members where id = any($1::text[]::uuid[]) and status = 'active'`,
  comment: `select id::text, array[reply] as t from post_comments where id = any($1::text[]::bigint[]) and reply is not null and status = 'visible'`,
  special: `select id::text, array[label->>'es', label->>'en'] as t from special_hours where id = any($1::text[]::bigint[]) and label is not null and status = 'active'`,
  section: `select id::text, array[name->>'es', name->>'en'] as t from item_sections where id = any($1::text[]::bigint[]) and removed_at is null and visible`,
  note: `select business_id as id, array[owner_note->>'es', owner_note->>'en'] as t from compa_business_settings where business_id = any($1::text[])`,
  com: `select id::text, array[body] as t from com_posts where id = any($1::text[]::bigint[]) and status = 'visible'`,
};
const huella = (t: string[]) => createHash("sha256").update(JSON.stringify(t)).digest("hex").slice(0, 32);
async function leer(c: Q, s: Fuente, ids: string[]) {
  const r = (await c.query<{ id: string; t: (string | null)[] }>(LEE[s], [ids])).rows;
  return new Map(r.map((x) => [x.id, x.t.filter((t): t is string => !!t && !!t.trim())]));
}

/* Cada minuto, hasta 200 textos por revisar (los más viejos primero). Las filas quedan tomadas: dos barridos a la vez no repiten y una edición que llega en medio vuelve a marcarla.
   Los casos se abren DESPUÉS, con las marcas ya soltadas (abrirPendientes): quien guarda o decide tiene su fila o su caso y espera la marca; esperarse al revés bloquearía a los dos. */
export async function barrerTextosVivienda(tope = 200): Promise<{ revisados: number; casos: number }> {
  const revisados = await tx(async (c) => {
    const F = (await c.query<{ id: string; source: Fuente; sid: string; biz: string | null; city: string | null; kept: string | null }>(
      `select id::text, source, source_id as sid, business_id as biz, city_id as city, kept_hash as kept from fair_housing_texts where checked_at is null order by marked_at, fair_housing_texts.id limit $1 for update skip locked`, [tope])).rows;
    if (!F.length) return 0;
    const T = new Map<Fuente, Map<string, string[]>>();
    for (const s of new Set(F.map((x) => x.source))) T.set(s, await leer(c, s, F.filter((x) => x.source === s).map((x) => x.sid)));
    const lista = (await c.query<{ phrase: string }>(`select phrase from fair_housing_phrases where active order by id`)).rows.map((x) => x.phrase);
    const R: { id: string; r: "ok" | "sure" | "doubt"; f: string | null }[] = [];
    for (const x of F) {
      const t = T.get(x.source)?.get(x.sid) ?? [];
      const mira = t.length > 0 && x.kept !== huella(t) && (x.source !== "com" || (ofreceVivienda(t[0]!) && !esBusqueda(t[0]!)));
      const sure = mira ? (await revisarTexto(t, [], c, lista))?.frase ?? null : null, duda = mira && !sure ? varianteDudosa(t) : null, f = sure ?? duda;
      R.push({ id: x.id, r: sure ? "sure" : duda ? "doubt" : "ok", f: f?.slice(0, 120) ?? null });
    }
    await c.query(`update fair_housing_texts t set checked_at = now(), result = r.r, phrase = r.f from unnest($1::bigint[], $2::text[], $3::text[]) as r(id, r, f) where t.id = r.id`, [R.map((x) => x.id), R.map((x) => x.r), R.map((x) => x.f)]);
    return F.length;
  });
  return { revisados, casos: await abrirPendientes() };
}
const DETALLE_COM = ["Vivienda justa: «", "». Una vivienda no se ofrece prefiriendo ni excluyendo a nadie por quién es."] as const;
/* Lo marcado y sin caso, en su cola: sale de lo guardado, así que si algo se corta a la mitad la próxima pasada lo completa. */
async function abrirPendientes(): Promise<number> {
  const n = await tx(async (c) => (await c.query(
    `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id)
     select 'vivienda', 'business', b.id, b.id, b.city_id from businesses b
      where b.id in (select t.business_id from fair_housing_texts t where t.result in ('sure', 'doubt') and t.checked_at is not null and t.business_id is not null)
        and not exists (select 1 from queue_items q where q.queue = 'vivienda' and q.subject_kind = 'business' and q.subject_id = b.id and q.status = 'open')
     on conflict do nothing`)).rowCount ?? 0);
  const L = (await db().query<{ sid: string; f: string; city: string | null; autor: string | null }>(
    `select t.source_id as sid, t.phrase as f, t.city_id as city, p.author_user_id::text as autor from fair_housing_texts t join com_posts p on p.id = t.source_id::bigint
      where t.business_id is null and t.result in ('sure', 'doubt') and t.checked_at is not null and t.source = 'com'
        and not exists (select 1 from mod_flags m where m.target_kind = 'com_post' and m.target_id = t.source_id and m.rule_key = 'vivienda' and m.detail = $1 || t.phrase || $2) limit 200`, [...DETALLE_COM])).rows;
  for (const x of L) await tx(async (c) => (await import("./moderacion")).marcar(c, { kind: "com_post", id: x.sid, regla: "vivienda", detalle: DETALLE_COM.join(x.f), autor: x.autor, ciudad: x.city }));
  return n;
}

/* Los textos publicados de un negocio que esperan a una persona, con el texto de ahora. */
export type TextoPorRevisar = { id: string; fuente: Fuente; frase: string; excluye: boolean; texto: string; huella: string };
export async function textosPorRevisar(c: Q, negocio: string): Promise<TextoPorRevisar[]> {
  const F = (await c.query<{ id: string; source: Fuente; sid: string; r: string; f: string | null }>(
    `select id::text, source, source_id as sid, result as r, phrase as f from fair_housing_texts where business_id = $1 and result in ('sure', 'doubt') and checked_at is not null order by (result = 'sure') desc, fair_housing_texts.id limit 40`, [negocio])).rows;
  const out: TextoPorRevisar[] = [];
  for (const s of new Set(F.map((x) => x.source))) {
    const T = await leer(c, s, F.filter((x) => x.source === s).map((x) => x.sid));
    for (const x of F) { const t = x.source === s ? T.get(x.sid) : undefined; if (t?.length) out.push({ id: x.id, fuente: s, frase: x.f ?? "", excluye: x.r === "sure", texto: conFrase(t, x.f), huella: huella(t) }); }
  }
  return out;
}
/* Del texto entero, el trozo donde está la frase (para leerlo en la cola sin abrir la página). */
const conFrase = (t: string[], f: string | null) => {
  const q = f ? t.find((x) => varianteDudosa([x])) ?? t.find((x) => x.toLowerCase().includes(f.toLowerCase())) : null;
  return (q ?? t[0]!).slice(0, 220);
};

/* Lo que decide la persona sobre UN texto. «queda»: ese texto exacto no vuelve a la cola. «quitar»: deja de verse, con el motivo; lo que había queda en la auditoría de quien llama.
   `vista` es la huella del texto que la persona leyó: si el negocio lo cambió entretanto, no se decide sobre otro texto. */
export async function decidirTexto(c: PoolClient, negocio: string, id: string, accion: "queda" | "quitar", motivo: string, staffId: string, vista: string): Promise<{ ok: true; fuente: Fuente; antes: string[]; quedan: number } | { ok: false; error: Bi }> {
  const no = (es: string, en: string) => ({ ok: false as const, error: { es, en } });
  const p = /^\d{1,18}$/.test(id) ? (await c.query<{ source: Fuente; sid: string }>(`select source, source_id as sid from fair_housing_texts where id = $1::bigint and business_id = $2`, [id, negocio])).rows[0] : undefined;
  if (p?.source === "item") await (await import("./visitas-inm")).cerrarAnuncio(c, negocio, p.sid); // S-40 · el negocio y el artículo primero
  else if (p && p.source in CIERRA) await c.query(CIERRA[p.source as keyof typeof CIERRA], [p.sid]);
  const x = /^\d{1,18}$/.test(id) ? (await c.query<{ source: Fuente; sid: string }>(`select source, source_id as sid from fair_housing_texts where id = $1::bigint and business_id = $2 and result in ('sure', 'doubt') and checked_at is not null for update`, [id, negocio])).rows[0] : null;
  if (!x) return no("Ese texto ya cambió o ya se decidió.", "That text already changed or was already decided.");
  const t = (await leer(c, x.source, [x.sid])).get(x.sid);
  if (!t?.length || huella(t) !== vista) return no("El negocio cambió ese texto. Vuelve a abrir el caso.", "The business changed that text. Open the case again.");
  // Lo que se rechaza, antes de escribir nada.
  if (x.source === "com") return no("Eso se decide en la cola de Comunidad.", "That is decided in the Community queue.");
  if (accion === "quitar" && x.source === "about" && !(await c.query(`select 1 from businesses where id = $1 and about is not null`, [negocio])).rowCount) return no("La frase está en el nombre del negocio: cámbialo en Negocios 360°.", "The phrase is in the business name: change it in Businesses 360°.");
  if (accion === "quitar") {
    const m = `Vivienda justa: ${motivo}`.slice(0, 500), W = [x.sid, negocio, m, staffId];
    if (x.source === "item") {
      await c.query(`update items set status = 'hidden', hidden_reason = $3, hidden_by = $4, hidden_cause = 'otra', updated_at = now() where id = $1::bigint and business_id = $2`, W);
      await (await import("./visitas-inm")).retirarAnuncio(c, negocio, x.sid, "equipo"); // S-40 · sus visitas vivas se cancelan aquí; el aviso, quien llama o el barrido
      if ((await c.query(`select 1 from property_listings where item_id = $1::bigint`, [x.sid])).rowCount) { const I = await import("./inmuebles"); await I.horasVisita(c, negocio, x.sid); await I.recalcularFiltrosInm(c, negocio); }
    } else if (x.source === "post") await c.query(`update business_posts set hidden_at = now(), hidden_reason = $3, hidden_by = $4, pinned = false, updated_at = now() where id = $1::bigint and business_id = $2`, W);
    else if (x.source === "coupon") await c.query(`update coupons set status = 'ended', ended_by = 'admin', ended_reason = $3, ended_at = now() where id = $1::bigint and business_id = $2`, W.slice(0, 3));
    else if (x.source === "about") {
      await c.query(`update businesses set about = null, updated_at = now() where id = $1`, [negocio]);
    } else if (x.source === "reply") {
      await c.query(`insert into review_reply_history (review_id, business_id, previous_reply, previous_offer, edited_by) select id, business_id, reply, reply_offer, $3::uuid from reviews where id = $1::bigint and business_id = $2`, [x.sid, negocio, staffId]);
      await c.query(`update reviews set reply = null, reply_at = null, reply_offer = false where id = $1::bigint and business_id = $2`, [x.sid, negocio]);
    } else if (x.source === "bio") await c.query(`update business_members set bio = null, role = null, specialties = '[]'::jsonb, updated_at = now() where id = $1::uuid and business_id = $2`, [x.sid, negocio]);
    else if (x.source === "comment") await c.query(`update post_comments k set reply = null, reply_at = null, reply_by = null from business_posts p where k.id = $1::bigint and p.id = k.post_id and p.business_id = $2`, [x.sid, negocio]);
    else if (x.source === "special") await c.query(`update special_hours set label = null where id = $1::bigint and business_id = $2`, [x.sid, negocio]);
    else if (x.source === "section") await c.query(`update item_sections set visible = false, updated_at = now() where id = $1::bigint and business_id = $2`, [x.sid, negocio]);
    else if (x.source === "note") await c.query(`update compa_business_settings set owner_note = '{"es":"","en":""}'::jsonb, updated_by = $2::uuid where business_id = $1`, [negocio, staffId]);
  }
  await c.query(`update fair_housing_texts set result = 'ok', phrase = null, checked_at = case when $2::text is null then null else now() end, kept_hash = $2 where id = $1::bigint`, [id, accion === "queda" ? huella(t) : null]); // lo quitado se vuelve a mirar: puede quedar algo en otro campo
  return { ok: true, fuente: x.source, antes: t, quedan: (await textosPorRevisar(c, negocio)).length };
}
