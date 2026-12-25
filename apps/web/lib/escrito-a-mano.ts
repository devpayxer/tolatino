/* 1146 (IX) · Lo que un negocio escribe a mano se compara con el catálogo aprobado. UNA función para el alta y el panel: la llama cada sitio que crea o renombra algo de lo que vende, dentro
   de su transacción y después de guardar. La regla (qué es claro y qué es duda) vive en la base: escrito_a_mano() (1146). Aquí, lo que se hace con ella:
   · claro → la fila queda oculta con su motivo (status 'hidden') y entra a la cola «mano»; el dueño lo lee al guardar y en su editor, con cómo seguir.
   · duda  → sale como siempre y entra a la cola para mirarla.
   · nada  → si estaba oculta por esto, vuelve a salir y su caso se cierra (cambió el nombre, o ya tiene la licencia).
   Lo que el equipo decidió para este negocio se recuerda (mismo nombre en los dos idiomas y mismo parecido): aprobado no se vuelve a preguntar; «no» se guarda oculto aunque sea duda. Lo que ocultó el equipo no se toca. Autos y propiedades no pasan por aquí: su nombre es el vehículo o la dirección.
   Plan: docs/diseno/plan/escrito-a-mano.md. Guardián escritoAMano. */
import "server-only";
import type { PoolClient } from "pg";
import { noVuelve } from "./derechos-retencion";
import { visitasDelAnuncio } from "./visitas-inm";
import { avisoMano, MARCA_MANO, textoMano, type ControlMano, type TextoMano } from "./escrito-comun";

type Bi = { es: string; en: string };
export type Revisado = { ocultos: { id: string; nombre: string; control: TextoMano }[]; aviso?: Bi };
type Fila = { id: string; nombre: string; frase: string; status: string; motivo: string | null; city: string; grado: "claro" | "duda" | null; tpl: string | null; control: ControlMano | null; abierta: string | null; camino: "licor" | "subir" | "nada" | null; antes: "ok" | "no" | null; igual: boolean; vgrado: string | null };

/* ids: las filas recién guardadas de este negocio. */
export async function revisarEscritos(c: PoolClient, negocio: string, ids: readonly (string | null | undefined)[]): Promise<Revisado> {
  const L = ids.filter((x): x is string => typeof x === "string" && /^\d{1,18}$/.test(x)), out: Revisado = { ocultos: [] };
  if (!L.length) return out;
  await c.query(`select 1 from items where id = any($1::bigint[]) and business_id = $2 order by id for update`, [L, negocio]);
  /* Lo que salió del catálogo con su propio nombre ya trae su control (articulo_permitido); con otro nombre se compara como lo demás. El alcohol
     clasificado tiene su propio régimen (Entrega › Alcohol). Lo que marca el dueño para DoorDash (restricted) no exime de nada. */
  const F = (await c.query<Fila>(
    `select i.id::text, i.name->>'es' as nombre, n.frase, i.status, i.hidden_reason as motivo, b.city_id as city, r.grado, r.template_id::text as tpl, r.control, v.id::text as abierta,
            case when r.template_id is not null then control_camino(i.business_id, r.template_id) end as camino,
            (select o.estado from item_text_reviews o where o.business_id = i.business_id and o.template_id = r.template_id
                and ((o.estado = 'ok' and o.frase = n.frase) or (o.estado = 'no' and split_part(o.frase, ' / ', 1) = n.es)) order by o.closed_at desc, o.id desc limit 1) as antes,
            coalesce(v.frase = n.frase and v.template_id = r.template_id and v.control = r.control, false) as igual, v.grado as vgrado
       from items i join businesses b on b.id = i.business_id
       cross join lateral (select frase_limpia(i.name->>'es') as es, frase_limpia(i.name->>'en') as en, frase_limpia(i.name->>'es') || ' / ' || frase_limpia(i.name->>'en') as frase) n
       left join lateral escrito_a_mano(i.business_id, i.name->>'es', i.name->>'en', i.descr->>'es') r
         on not (exists (select 1 from catalogo_frases f where f.template_id = i.template_id and f.frase = n.es) and (n.en = '' or exists (select 1 from catalogo_frases f where f.template_id = i.template_id and f.frase = n.en)))
        and not (i.alcohol_class is not null and control_camino(i.business_id, r.template_id) = 'licor')
       left join item_text_reviews v on v.item_id = i.id and v.estado = 'abierta'
      where i.id = any($1::bigint[]) and i.business_id = $2 and i.removed_at is null order by i.id`, [L, negocio])).rows;
  for (const f of F) {
    const grado = f.grado && f.antes === "ok" ? null : f.grado && f.antes === "no" ? "claro" : f.grado, texto = textoMano(f.control, f.camino), suyo = f.status === "hidden" && !!f.motivo?.startsWith(MARCA_MANO), igual = f.igual && f.vgrado === grado;
    if (f.status === "hidden" && !suyo) continue; // la ocultó el equipo, con su motivo
    if (f.abierta && !(grado && igual)) await cerrarRevision(c, f.id, "cambiada", "El dueño lo cambió, o ya tiene lo que pedía");
    if (grado === "claro") {
      if (!suyo || !igual) await c.query(`update items set status = 'hidden', hidden_reason = $3, hidden_by = null, hidden_cause = null, updated_at = now() where id = $1::bigint and business_id = $2`, [f.id, negocio, MARCA_MANO + texto]);
      if (!suyo) await visitasDelAnuncio(c, negocio, f.id, true, true); // S-40 · mientras se decide, sus visitas esperan
      out.ocultos.push({ id: f.id, nombre: f.nombre, control: texto });
    } else if (suyo && !(await noVuelve(c, "item", f.id, (a) => a))) {
      await c.query( // con un aviso de derechos de autor encima, queda oculto por él
      `update items set status = 'live', hidden_reason = null, hidden_by = null, hidden_cause = null, updated_at = now() where id = $1::bigint and business_id = $2`, [f.id, negocio]);
      await visitasDelAnuncio(c, negocio, f.id, false, false);
    }
    if (grado && !igual) {
      await c.query(`insert into item_text_reviews (item_id, business_id, city_id, frase, template_id, control, grado) values ($1::bigint, $2, $3, $4, $5::bigint, $6, $7)`, [f.id, negocio, f.city, f.frase, f.tpl, f.control, grado]);
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('mano', 'listing', $1, $2, $3, $4) on conflict do nothing`, [f.id, negocio, f.city, grado === "claro" ? "alta" : "normal"]);
      await c.query(`insert into audit_entries (actor_kind, action, target_kind, target_id, city_id, after) values ('system', $1, 'business', $2, $3, $4::jsonb)`,
        [grado === "claro" ? "escrito.ocultar" : "escrito.marcar", negocio, f.city, JSON.stringify({ articulo: f.nombre, control: f.control, ref: { item: f.id, plantilla: f.tpl } })]);
    }
  }
  if (out.ocultos[0]) out.aviso = avisoMano(out.ocultos[0].control);
  return out;
}

/* Cierra lo que esa fila tenga abierto: su revisión y su caso. Sin `porque`, el caso lo cierra quien llama (la decisión desde Colas). */
export async function cerrarRevision(c: PoolClient, itemId: string, estado: "ok" | "no" | "cambiada", porque?: string): Promise<void> {
  await c.query(`update item_text_reviews set estado = $2, closed_at = now() where item_id = $1::bigint and estado = 'abierta'`, [itemId, estado]);
  // El equipo cambió de idea (lo muestra después de un «no», o lo oculta después de aprobarlo): vale lo último.
  if (estado !== "cambiada") await c.query(`update item_text_reviews set estado = $2, closed_at = clock_timestamp() where estado in ('ok', 'no') and estado <> $2 and id = (select max(z.id) from item_text_reviews z where z.item_id = $1::bigint)`, [itemId, estado]);
  if (porque) await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_at = now() where queue = 'mano' and subject_kind = 'listing' and subject_id = $1 and status = 'open'`, [itemId, estado, porque]);
}

/* Al verificar una licencia: lo que estaba esperando se vuelve a mirar con ella. */
export async function revisarAbiertos(c: PoolClient, negocio: string): Promise<Revisado> {
  const L = (await c.query<{ id: string }>(`select item_id::text as id from item_text_reviews where business_id = $1 and estado = 'abierta' order by item_id`, [negocio])).rows;
  return revisarEscritos(c, negocio, L.map((x) => x.id));
}

/* La decisión del equipo desde Colas. Con su candado: el caso ya lo tiene quien llama (abrir). «ok» = se muestra y no se vuelve a preguntar; «no» = queda oculto con el motivo. */
export async function decidirEscrito(c: PoolClient, x: { negocio: string; item: string; ok: boolean; motivo: string; staff: string }): Promise<{ nombre: string; estabaOculto: boolean } | null> {
  const i = (await c.query<{ nombre: string; status: string; motivo: string | null }>(`select name->>'es' as nombre, status, hidden_reason as motivo from items where id = $1::bigint and business_id = $2 and removed_at is null for update`, [x.item, x.negocio])).rows[0];
  if (!i) { await cerrarRevision(c, x.item, x.ok ? "ok" : "no"); return null; }
  const suyo = i.status === "hidden" && !!i.motivo?.startsWith(MARCA_MANO);
  await cerrarRevision(c, x.item, x.ok ? "ok" : "no");
  const aviso = x.ok && suyo ? await noVuelve(c, "item", x.item, (a) => a) : null; // lo retiene un aviso de derechos de autor: queda oculto solo por él
  if (x.ok && suyo && !aviso) await c.query(`update items set status = 'live', hidden_reason = null, hidden_by = null, hidden_cause = null, updated_at = now() where id = $1::bigint and business_id = $2`, [x.item, x.negocio]);
  if (!x.ok && (suyo || i.status === "live")) await c.query(`update items set status = 'hidden', hidden_reason = $3, hidden_by = $4, hidden_cause = 'otra', updated_at = now() where id = $1::bigint and business_id = $2`, [x.item, x.negocio, x.motivo, x.staff]);
  if (x.ok ? suyo : suyo || i.status === "live") await visitasDelAnuncio(c, x.negocio, x.item, !x.ok, false); // S-40 · aprobado, siguen; que no, se cancelan con aviso
  return { nombre: i.nombre, estabaOculto: suyo };
}

/* Lo que ve quien decide, con su versión (S-141): el dueño puede cambiar la descripción sin tocar el nombre, y el caso sigue abierto. Se compara con el artículo ya tomado. */
const VISTO_ESCRITO_SQL = (i: string) => `md5(jsonb_build_array(${i}.name, ${i}.descr, ${i}.status = 'hidden', ${i}.removed_at is not null, (select jsonb_agg(jsonb_build_array(z.id, z.status) order by z.id) from licenses z where z.business_id = ${i}.business_id and z.status <> 'withdrawn'))::text)`;
export async function vistoEscrito(c: { query: PoolClient["query"] }, item: string, negocio: string): Promise<string | null> {
  return (await c.query<{ v: string }>(`select ${VISTO_ESCRITO_SQL("i")} as v from items i where i.id = $1::bigint and i.business_id = $2`, [item, negocio])).rows[0]?.v ?? null;
}
export async function casoEscrito(c: { query: PoolClient["query"] }, item: string, negocio: string) {
  return (await c.query<{ nombre: string; en: string; descr: string; precio: number; con: Bi; sub: Bi; motivo: Bi | null; control: ControlMano; grado: "claro" | "duda"; oculto: boolean; quitado: boolean; visto: string; lics: { t: string; st: string }[] }>(
    `select i.name->>'es' as nombre, coalesce(i.name->>'en', '') as en, coalesce(i.descr->>'es', '') as descr, i.price_cents as precio, t.name as con, s.name as sub, t.control_reason as motivo, v.control, v.grado,
            i.status = 'hidden' as oculto, i.removed_at is not null as quitado, ${VISTO_ESCRITO_SQL("i")} as visto,
            coalesce((select jsonb_agg(jsonb_build_object('t', coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es', 'st', l.status) order by l.id) from licenses l join license_kinds k on k.key = l.kind where l.business_id = i.business_id and l.status <> 'withdrawn'), '[]'::jsonb) as lics
       from items i join item_text_reviews v on v.item_id = i.id join service_templates t on t.id = v.template_id join subcategorias_vivas s on s.id = t.subcategory_id
      where i.id = $1::bigint and i.business_id = $2 order by v.id desc limit 1`, [item, negocio])).rows[0] ?? null;
}
