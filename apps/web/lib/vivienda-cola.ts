import "server-only";
import type { Pool, PoolClient } from "pg";

/* 4ig · Colas › «Vivienda justa» (fase4-iglesias-inmuebles-autos.md §4ig). Dos clases de caso:
   - 'business': el negocio intentó guardar un texto con una frase de la lista (nada se guardó; la frase queda en la auditoría
     `inm.vivienda_justa.frenada`). Un caso abierto por negocio junta las frenadas de 30 días; si ya hay uno abierto, la nueva entra en él.
   - 'listing': una propiedad que se declara vivienda para mayores de 62 nace «por revisar» y abre su caso.
   La decisión (confirmar o no la declaración, revisado o advertencia) sale de aquí para que Negocios 360° y Colas hagan lo mismo. Nunca se
   guarda ni se muestra quién vive, ni datos de las personas que pidieron visitas. */
export async function abrirCasoFrenada(c: PoolClient, negocio: string, ciudad: string) {
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('vivienda', 'business', $1, $1, $2) on conflict do nothing`, [negocio, ciudad]);
}
export async function abrirCasoMayores(c: PoolClient, negocio: string, ciudad: string, itemId: string) {
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('vivienda', 'listing', $1, $2, $3) on conflict do nothing`, [String(itemId), negocio, ciudad]);
}

/* Confirmar o no la declaración de mayores. «No se confirma» oculta la propiedad con el motivo (el dueño la corrige o la cambia de tipo).
   Cierra el caso abierto de esa propiedad (si lo hay). Devuelve el nombre de la propiedad o un texto de error.
   `visto`: la versión que tenía delante quien confirma (updated_at). Si el dueño la guardó después, no se confirma: hay que mirarla otra vez. */
export async function revisarMayores(c: PoolClient, negocio: string, itemId: string, confirma: boolean, motivo: string, staffId: string, visto: string | null): Promise<{ ok: true; nombre: string } | { ok: false; error: string; cambio?: true }> {
  const V = await import("./visitas-inm");
  await V.cerrarAnuncio(c, negocio, itemId); // S-40 · el artículo primero
  const x = (await c.query<{ name: string; st: string; rev: string }>(
    `select i.name->>'es' as name, pl.senior_status as st, pl.updated_at::text as rev from property_listings pl join items i on i.id = pl.item_id
      where pl.item_id = $1::bigint and pl.business_id = $2 and pl.senior_62 for update of pl`, [itemId, negocio])).rows[0];
  if (!x) return { ok: false, error: "Esa propiedad no declara vivienda para mayores." };
  if (confirma && x.rev !== visto) return { ok: false, error: "La propiedad cambió desde que la abriste. Ábrela otra vez y revisa lo nuevo.", cambio: true };
  await c.query(`update property_listings set senior_status = $2, updated_at = now() where item_id = $1::bigint`, [itemId, confirma ? "ok" : "rejected"]);
  // Con una revisión de «Posible estafa» abierta, esto queda anotado debajo y sigue cuando termine (lib/pausas.ts).
  if (!confirma && (await (await import("./pausas")).articuloDebajo(c, negocio, itemId, `Vivienda para mayores no confirmada: ${motivo}`, staffId, "otra", true)) === "no") await c.query(`update items set status = 'hidden', hidden_reason = $3, hidden_by = $4, hidden_cause = 'otra', updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, negocio, `Vivienda para mayores no confirmada: ${motivo}`, staffId]);
  if (!confirma) await V.retirarAnuncio(c, negocio, itemId, "equipo"); // S-40 · sus visitas vivas se cancelan aquí; el aviso, el barrido
  const I = await import("./inmuebles");
  await I.horasVisita(c, negocio, itemId);
  await I.recalcularFiltrosInm(c, negocio);
  await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now()
                  where queue = 'vivienda' and subject_kind = 'listing' and subject_id = $1 and status = 'open'`, [String(itemId), confirma ? "confirmar" : "rechazar", motivo, staffId]);
  return { ok: true, nombre: x.name };
}

/* ¿Queda algo que mirar en el caso además de los textos? Un reporte abierto o una señal: entonces no se cierra solo, lo cierra una persona. */
export async function quedaPorMirar(c: PoolClient, negocio: string): Promise<boolean> {
  const { senalesDe, pasaDeLoNormal } = await import("./vivienda-senales"), { valores } = await import("./config");
  const k = await valores("vivienda_senal_min", "vivienda_senal_pct"), s = await senalesDe(c, negocio);
  return s.republicadas > 0 || pasaDeLoNormal(s, k.vivienda_senal_min, k.vivienda_senal_pct) || (await (await import("./vivienda-reporte")).reportesDe(c, negocio)).some((x) => x.abierto);
}
/* Lo que necesita el caso para decidir. */
export async function datosCasoVivienda(c: Pool | PoolClient, kind: string, subject: string, negocio: string, suyo = false) {
  if (kind === "listing") {
    const p = (await c.query<{ id: string; name: string; st: string; senior: string; rent: number | null; zip: string | null; oculta: boolean; desde: string; razon: string | null; rev: string; textos: string[] }>(
      `select i.id::text, i.name->>'es' as name, pl.status as st, pl.senior_status as senior, pl.rent_cents as rent, pl.zip, i.status = 'hidden' as oculta,
              pl.created_at::text as desde, i.hidden_reason as razon, pl.updated_at::text as rev,
              array_remove(array[nullif(i.descr->>'es', ''), nullif(pl.papers->>'es', ''), nullif(pl.lease->>'es', '')], null) as textos
         from property_listings pl join items i on i.id = pl.item_id where pl.item_id = $1::bigint and pl.business_id = $2`, [subject, negocio])).rows[0];
    return { tipo: "mayores" as const, propiedad: p ? { ...p, addr: await (await import("./inmuebles")).calleParaRevisar(c, negocio, subject) as string | null } : null, frenadas: [] as { frase: string; propiedad: string; at: string; quien: string }[], total: 0, advertencias: 0, textos: [] as Array<import("./vivienda-textos").TextoPorRevisar>, reportes: [] as Array<import("./vivienda-reporte").ReporteVivienda>, senales: null as null | import("./vivienda-senales").Senales };
  }
  // Si quien mira es de ese negocio, el caso sale vacío: ni que hay un reporte, ni las señales (Br-2, 1046).
  if (suyo) return { tipo: "frases" as const, propiedad: null, frenadas: [], total: 0, advertencias: 0, textos: [] as Array<import("./vivienda-textos").TextoPorRevisar>, reportes: [] as Array<import("./vivienda-reporte").ReporteVivienda>, senales: null };
  const L = (await c.query<{ frase: string; propiedad: string; at: string; quien: string }>(
    `select a.after->>'frase' as frase, coalesce(a.after->>'propiedad', '') as propiedad, a.at::text as at,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Alguien del negocio') as quien
       from audit_entries a left join users u on u.id = uuid_o_nulo(a.actor_id)
      where a.action = 'inm.vivienda_justa.frenada' and a.target_id = $1 and a.at > now() - interval '30 days' order by a.at desc limit 12`, [negocio])).rows;
  const x = (await c.query<{ n: number; adv: number }>(
    `select (select count(*)::int from audit_entries a where a.action = 'inm.vivienda_justa.frenada' and a.target_id = $1 and a.at > now() - interval '30 days') as n,
            (select count(*)::int from sanctions where target_kind = 'business' and target_id = $1 and reason like 'Vivienda justa:%' and lifted_at is null) as adv`, [negocio])).rows[0];
  const reportes = await (await import("./vivienda-reporte")).reportesDe(c, negocio), senales = await (await import("./vivienda-senales")).senalesDe(c, negocio);
  return { tipo: "frases" as const, propiedad: null, frenadas: L, total: x?.n ?? L.length, advertencias: x?.adv ?? 0, textos: await (await import("./vivienda-textos")).textosPorRevisar(c, negocio), reportes, senales };
}
