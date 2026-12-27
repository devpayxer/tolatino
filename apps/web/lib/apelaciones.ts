import "server-only";
import { cfgSql } from "./config";
import type { PoolClient } from "pg";
import { avisar } from "./avisos";
import { db, tx } from "./db";
import { dondeSubio, seVe, type DondeSubio } from "./foto-propia";
import { calla, noVuelve } from "./derechos-retencion";
import { tapar } from "./compa/tapar";
import type { Lang } from "./idioma";
import { EVENTO_EN, EVENTO_ES, lenguaDe, motivoNegocioSql } from "./motivo-seguridad";
import { MOTIVO_TEXTO, motivoVisible, type MotivoRechazo } from "./fotos-decision";
import { APELABLE, MAX_APELACION, MIN_APELACION, type Apelable } from "./moderacion-comun";
import { EVT_NO } from "./evt-comun";
import { motivoBi } from "./motivos-plantilla";
import { SANCIONES, type ClaseBaneo, type Sancion } from "./sanciones";

/* 5d · Avisos de moderación y apelaciones (fase5-comunidad.md §3 «Moderación con plazo», §4 5d; hueco #3).
   - avisarOculto() / avisarSancion(): TODA acción que oculta algo de la Comunidad o sanciona a una persona avisa con el motivo y
     lleva a «Apelar» (/cuenta/moderacion; guardián ocultarAvisaYApela). Sin SMS.
   - misAvisos() / avisoDe(): lo que To'Latino ocultó de la persona (publicaciones, comentarios, mensajes, fotos) y sus sanciones
     vivas, con el motivo, hasta cuándo puede apelar (14 días) y cómo va su apelación.
   - apelar(): una vez por cosa, 20–500 letras, en 14 días → caso en la cola «apel» (72 h) → «Recibimos tu apelación. Te respondemos
     en 72 h.». La base pone quién sancionó (sanctioned_by) y rechaza que esa persona la decida (segunda revisión).
   - decidirApelacion(): otra persona del equipo; «lifted» devuelve el contenido (o levanta la sanción y la cuenta vuelve a activa si
     no le queda otra) y cierra los casos abiertos de ese contenido; «upheld» la mantiene. La decisión es final y avisa con el motivo.
   23 dic (ADM-4) · Una sanción a una persona se levanta SOLO en levantarSanciones() (la llaman decidirApelacion y Usuarios 360° › Levantar), y todo lo que devuelve algo
   por otro camino (mostrar el contenido, permitir otra vez los eventos, publicar la foto) cierra su apelación abierta con cerrarApelacionesDe(). Lo que ya volvió no se
   «mantiene»: decidirApelacion y la base (1160) lo rechazan. Guardián sancionLevantada. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
export const RUTA_AVISO = (k: Apelable, id: string) => `/cuenta/moderacion?k=${k}&id=${encodeURIComponent(id)}`;
const okId = (k: string, id: string) => (k === "media" ? UUID.test(id) : k === "evt_org" ? /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id.length <= 80 : ID.test(id));

/* ── Avisos ── */
/* TAR-4 · El motivo de un aviso en los dos idiomas (la plantilla del equipo; lo escrito a mano, igual en los dos): avisar() pone el de quien lo recibe. */
const motivoAviso = (m: string): Bi => { const b = motivoBi(m, EVT_NO); return { es: b.es.slice(0, 160), en: b.en.slice(0, 160) }; };
export async function avisarOculto(userId: string, k: Exclude<Apelable, "sanction">, id: string, motivo: string, o: { auto?: boolean } = {}) {
  if (await calla(k, id, motivo)) return; // 24 dic · lo ocultó un aviso de derechos de autor: sale el suyo (dmca_oculto), que lleva a contestar
  const tpl = k === "com_post" ? (o.auto ? "com_autohide" : "com_hide") : k === "com_comment" ? (o.auto ? "com_cm_autohide" : "com_cm_hide") : k === "dm_message" ? "dm_hide" : "mod_foto";
  await avisar(userId, tpl, { motivo: motivoAviso(motivo) }, { href: RUTA_AVISO(k, id), ref: [k, id], sinSms: true }).catch(() => undefined);
}
/* 9n-3 · Una advertencia solo va a la campana; lo que le quita algo a la persona (silencio, bloqueo, suspensión, baneo) también sale por SMS de respaldo cuando no hay push
   que lo lleve (la plantilla mod_sancion es «sin_push»; respeta STOP y las horas de silencio): quien está suspendido quizá ya no abre la app. */
export async function avisarSancion(userId: string, sancionId: string, kind: Sancion, motivo: string) {
  await avisar(userId, "mod_sancion", { sancion: { es: SANCIONES[kind].es, en: SANCIONES[kind].en }, motivo: motivoAviso(motivo) }, { href: RUTA_AVISO("sanction", sancionId), ref: ["sanction", sancionId], sinSms: kind === "adv" }).catch(() => undefined);
}

/* 29 nov · Una sanción que no se aplica (lanza dentro de la transacción de quien decide: se deshace entera, nada a medias). Quien llama la convierte en
   el texto que ve el equipo con textoSiNoAplica (cualquier otro error sigue subiendo). */
export class SancionNoAplica extends Error {
  constructor(msg: string) { super(msg); this.name = "SancionNoAplica"; }
}
export const textoSiNoAplica = (e: unknown): string => { if (e instanceof SancionNoAplica) return e.message; throw e; };

/* Aplicar una sanción a una persona (dentro de la transacción de quien decide). El efecto en la Comunidad lo lee efectoSancion().
   Quien llama avisa después con avisarSancion() (guardián ocultarAvisaYApela).
   29 nov (LAUNCH 9b «Fusión de cuentas: lo que dejó la segunda revisión de Fable») · Primero el candado de la cuenta, el mismo que toma la fusión
   (select … for update): una sanción que llega mientras la fusión tiene la cuenta espera y la ve ya fusionada; una fusión que llega después espera y
   ve la sanción (cuenta_estado) y no fusiona. A una cuenta fusionada no se le aplica nada (no entra; lo suyo ya pasó a la que quedó: la sanción
   quedaría muda): lanza SancionNoAplica con la cuenta que quedó (siguiendo la cadena de fusiones), para sancionar esa.
   30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Ni a su propia persona: la cuenta de quien sanciona, sus fusionadas en cadena y la
   cuenta en que terminó (cuenta_que_queda de las dos es la misma). Es el camino que sanciona a una persona en la Comunidad (las sanciones no tienen
   disparador; las de un repartidor van por lib/repartidor-admin.ts, con la misma regla): cada lugar que sanciona lo dice antes, y esto lo vuelve a exigir, antes que el aviso de la cuenta fusionada (que mandaría a sancionar la que quedó:
   la suya). `E2`: el texto en el idioma de quien sanciona (lo pone la acción del Super Admin). Guardián equipoNoActuaSobreSuPersona. */
export async function aplicarSancion(c: Q, s: { userId: string; ciudad: string | null; kind: Sancion; clase?: ClaseBaneo | null; motivo: string; staffId: string; ref?: [string, string] | null; E2?: (a: string, b: string) => string }) {
  const u = (await c.query<{ status: string; hacia: string | null; suya: boolean | null }>(
    `select status, merged_into::text as hacia, cuenta_que_queda(id) = cuenta_que_queda($2::uuid) as suya from users where id = $1::uuid for update`, [s.userId, s.staffId])).rows[0];
  const E2 = s.E2 ?? ((a: string) => a);
  if (u?.suya) throw new SancionNoAplica(E2("No te sancionas a ti: esa cuenta es tuya o se juntó con la tuya. Lo decide otra persona del equipo.", "You don’t sanction yourself: that account is yours or was merged with yours. Another team member decides."));
  if (u?.status === "merged") {
    let h = u.hacia, nombre: string | null = null;
    for (let i = 0; h && i < 20; i++) {
      const x = (await c.query<{ status: string; hacia: string | null; nombre: string | null }>(
        `select status, merged_into::text as hacia, nullif(trim(coalesce(first_name, '') || ' ' || left(coalesce(last_name, ''), 1)), '') as nombre from users where id = $1::uuid`, [h])).rows[0];
      if (!x) break;
      nombre = x.nombre;
      if (x.status !== "merged" || !x.hacia) break;
      h = x.hacia;
    }
    throw new SancionNoAplica(`Esa cuenta se fusionó con ${nombre ? `la de ${nombre}` : "otra cuenta"}: sanciona la que quedó (Usuarios 360°). No se guardó nada.`);
  }
  // KR · Un baneo dice por qué es: de eso depende si deja huella al borrarse la cuenta.
  if (s.kind === "ban" && !s.clase) throw new SancionNoAplica(E2("Elige por qué es el baneo.", "Pick the reason for the ban."));
  const k = SANCIONES[s.kind], fin = k.dias ? `now() + interval '${k.dias} days'` : "null";
  const id = (await c.query<{ id: string }>(
    `insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff, ends_at, ref_kind, ref_id, ban_class) values ('user', $1, $2, $3, $4, $5, ${fin}, $6, $7, $8) returning id::text`,
    [s.userId, s.ciudad, s.kind, s.motivo, s.staffId, s.ref?.[0] ?? null, s.ref?.[1] ?? null, s.kind === "ban" ? s.clase : null])).rows[0]!.id;
  await ponerCuentaAlDia(c, s.userId); // manda la sanción más fuerte que siga viva, no la última
  if (s.kind === "susp14" || s.kind === "ban") await c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), salio_solo = false where user_id = $1 and (signed_out_at is null or salio_solo)`, [s.userId]);
  return id;
}

/* 23 dic (ADM-4) · LA única forma de levantar una sanción a una persona (dentro de la transacción de quien decide). Con la cuenta bloqueada primero, como aplicarSancion: apelar, decidir la
   apelación y levantar van en fila. `soloId`: esa sanción (la de una apelación; también si ya venció); sin él, todas las vigentes. La cuenta queda con la sanción más fuerte que
   le quede (nunca una mayor que la que tenía) o activa. Quien la llama cierra las apelaciones abiertas (cerrarApelacionesDe) y avisa. */
const FUERZA = ["active", "muted", "suspended", "banned"];
export type Levantada = { id: string; kind: Sancion };
export async function levantarSanciones(c: Q, x: { userId: string; staffId: string; motivo: string; soloId?: string }): Promise<Levantada[]> {
  await c.query(`select 1 from users where id = $1::uuid for update`, [x.userId]);
  const L = (await c.query<Levantada>(
    `select id::text, kind from sanctions where target_kind = 'user' and target_id = $1::text and lifted_at is null
        and case when $2::bigint is null then ends_at is null or ends_at > now() else sanctions.id = $2::bigint end order by sanctions.id for update`, [x.userId, x.soloId ?? null])).rows;
  if (L.length) await c.query(`update sanctions set lifted_at = now(), lifted_by = $2, lift_reason = $3, lift_reason_visible = true where id = any($1::bigint[]) and lifted_at is null`, [L.map((s) => s.id), x.staffId, x.motivo.slice(0, 500)]);
  await ponerCuentaAlDia(c, x.userId, true);
  return L;
}
/* 23 dic · El estado de la cuenta sale de sus sanciones vivas: manda la más fuerte (de dos iguales, la que termina más tarde). Con `levanta` (levantarSanciones) la cuenta puede bajar, o
   volver a activa si no queda ninguna; sin él (aplicar una sanción, entrar después de una que venció, restaurar una cuenta) nunca baja. No toca una cuenta borrada, borrándose o fusionada.
   Va dentro de la transacción de quien la llama, con la cuenta ya bloqueada. */
export async function ponerCuentaAlDia(c: Q, userId: string, levanta = false): Promise<void> {
  const quedan = (await c.query<{ kind: Sancion; hasta: string | null; motivo: string }>(
    `select kind, ends_at as hasta, reason as motivo from sanctions where target_kind = 'user' and target_id = $1::text and lifted_at is null and (ends_at is null or ends_at > now())
        and kind in ('mute7', 'nopub', 'susp14', 'ban') order by ends_at desc nulls first, id desc`, [userId])).rows;
  const nivel = (k: Sancion) => FUERZA.indexOf(SANCIONES[k].estado);
  const r = [...quedan].sort((a, b) => nivel(b.kind) - nivel(a.kind))[0];
  if (r) await c.query(`update users set status = $2, status_until = $3, status_reason = $4 where id = $1 and case when $6::boolean then status else cuenta_estado(status, status_until) end = any($5::text[])`,
    [userId, SANCIONES[r.kind].estado, r.hasta, r.motivo, levanta ? FUERZA.slice(nivel(r.kind)) : FUERZA.slice(0, nivel(r.kind) + 1), levanta]);
  else if (levanta) await c.query(`update users set status = 'active', status_until = null, status_reason = null where id = $1 and status in ('muted', 'suspended', 'banned')`, [userId]);
}

/* Después de guardar «Levantar» desde Usuarios 360°: UN aviso con el motivo. Si apeló, la respuesta a su apelación (la de siempre); si no, «Levantamos tu sanción». */
export async function avisarLevantada(h: { userId: string; sanciones: Levantada[]; estado: string; apeladas: Cerrada[]; motivo: string }) {
  const fuera = h.estado === "suspended" || h.estado === "banned", a = h.apeladas[0];
  if (a) return avisarDecision({ ...a, numero: h.apeladas.map((x) => x.numero).join(", ") }, "lifted", h.motivo, fuera);
  // Una cuenta silenciada, suspendida o baneada sin su fila de sanción: se nombra por su estado.
  const K = h.sanciones.length ? h.sanciones.map((s) => s.kind) : [h.estado === "banned" ? "ban" as const : h.estado === "suspended" ? "susp14" as const : "mute7" as const], id = h.sanciones[h.sanciones.length - 1]?.id;
  await avisar(h.userId, "sancion_levantada", { sancion: { es: K.map((k) => SANCIONES[k].es).join(", "), en: K.map((k) => SANCIONES[k].en).join(", ") }, motivo: motivoAviso(h.motivo) },
    { href: id ? RUTA_AVISO("sanction", id) : "/cuenta/moderacion", ...(id ? { ref: ["sanction", id] as [string, string] } : {}), sinSms: !fuera }).catch(() => undefined);
}

/* ── Lo que la persona ve: sus avisos de moderación ── */
export type AvisoMod = {
  k: Apelable; id: string; que: Bi; motivo: Bi | null; at: string; texto: string; foto: string | null; auto: boolean; href: string | null;
  efecto: Bi | null; hasta: string | null; vence: string; puedeApelar: boolean; derechos: string | null; /* 24 dic · el aviso de derechos de autor que lo oculta: se contesta, no se apela */
  /* TAR-3 · Ya no está en pie: la sanción se levantó o terminó, o lo oculto ya se ve otra vez. null = sigue. */
  fin: "levantada" | "terminada" | "volvio" | null;
  /* Por qué se levantó, solo si se escribió para la persona (lift_reason_visible, 1164); lo de antes era una nota del equipo. */
  porque: Bi | null;
  /* R3 · Una foto que la revisión automática no publicó: su estado y el motivo en los dos idiomas (la pantalla elige). null = lo demás. */
  fotoRev: { estado: "retenida" | "rechazada" | "oculta"; motivo: Bi | null } | null;
  /* S-47 · De una foto suya: cuándo la subió, dónde y cuál era de las que iban juntas. Una rechazada no lleva `foto`. null = no es una foto. */
  donde: DondeSubio | null;
  apelacion: { numero: string; estado: "open" | "upheld" | "lifted"; texto: string; at: string; decision: Bi | null; decidida: string | null } | null;
};
type Fila = { k: Apelable; id: string; motivo: string | null; at: string; texto: string; foto: string | null; auto: boolean; href: string | null; kind: Sancion | null; hasta: string | null; fm?: string | null; fin?: AvisoMod["fin"]; porque?: string | null };
const DIAS = cfgSql("com_apelar_dias"); // 5i · valor de Configuración (lib/config.ts)
const FILAS = (filtro: string, frase: string) => `
  select 'com_post' as k, p.id::text as id, p.hidden_reason as motivo, p.hidden_at as at, left(p.body, 280) as texto, null::text as foto, p.hidden_by = 'auto' as auto, '/comunidad/p/' || p.id as href, null::text as kind, null::timestamptz as hasta, null::text as fm
    from com_posts p where p.author_user_id = $1 and p.status = 'hidden' and p.hidden_at > now() - interval '90 days' ${filtro.replace(/\$K/g, "'com_post'").replace(/\$X/g, "p.id::text")}
  union all
  select 'com_comment', c.id::text, c.hidden_reason, c.hidden_at, left(c.body, 280), null, c.hidden_by = 'auto', '/comunidad/p/' || c.post_id, null, null, null
    from com_comments c where c.author_user_id = $1 and c.status = 'hidden' and c.hidden_at > now() - interval '90 days' ${filtro.replace(/\$K/g, "'com_comment'").replace(/\$X/g, "c.id::text")}
  union all
  select 'media', m.id::text, m.removed_note, m.removed_at, coalesce(left(p.body, 120), ''), null, false, '/comunidad/p/' || p.id, null, null, null
    from media m join com_posts p on m.owner_kind = 'com_post' and p.id = entero_o_nulo(m.owner_id)
   where m.uploaded_by = $1 and m.status = 'removed' and m.removed_reason = 'admin' and m.removed_at > now() - interval '90 days' ${filtro.replace(/\$K/g, "'media'").replace(/\$X/g, "m.id::text")}
  union all
  -- AJ · La foto que la revisión automática retuvo, rechazó u ocultó por reportes («Pedir revisión»): sin dirección pública (está en la llave privada).
  -- R3 · La que sigue en revisión enseña su miniatura (/api/medios/revision/{id}: solo quien la subió; seVe); una rechazada, nunca. Y «fm» lleva su estado: status:motivo:capa.
  -- 9u-2 · Sin rev_nota (la nota de la revisión es del equipo): la pantalla pinta el motivo traducido de «fm» (rev_motivo), nunca esta nota.
  select 'media', m.id::text, null::text, m.rev_at, '', case when m.rev_llave is not null and ${seVe("m")} then '/api/medios/revision/' || m.id end, m.rev_capa = 'c3', null, null, null,
         m.status || ':' || coalesce(m.rev_motivo, '') || ':' || coalesce(m.rev_capa, '')
    from media m
   where m.uploaded_by = $1 and (m.rev_llave is not null or m.removed_reason = 'revision') and m.rev_at is not null and m.purged_at is null and (m.status = 'review' or (m.status = 'removed' and m.removed_reason = 'revision'))
     and m.rev_at > now() - interval '90 days' ${filtro.replace(/\$K/g, "'media'").replace(/\$X/g, "m.id::text")}
  union all
  select 'event', e.id::text, coalesce(${motivoNegocioSql("e.hidden_reason", "e.hidden_cause", frase)}, e.review_note), coalesce(e.hidden_at, e.reviewed_at), e.title->>'es', null, false, '/panel/' || e.business_id || '/eventos?det=evt:' || e.id, null, null, null
    from events e join business_members bm on bm.business_id = e.business_id and bm.kind = 'owner' and bm.status = 'active' and bm.user_id = $1
   where (e.hidden_at is not null or e.status = 'rejected') and coalesce(e.hidden_at, e.reviewed_at) > now() - interval '90 days' ${filtro.replace(/\$K/g, "'event'").replace(/\$X/g, "e.id::text")}
  union all
  select 'evt_org', o.business_id, o.blocked_reason, o.blocked_at, b.name, null, false, '/panel/' || o.business_id || '/eventos', null, null, null
    from event_organizers o join businesses b on b.id = o.business_id join business_members bm on bm.business_id = o.business_id and bm.kind = 'owner' and bm.status = 'active' and bm.user_id = $1
   where o.blocked_at is not null ${filtro.replace(/\$K/g, "'evt_org'").replace(/\$X/g, "o.business_id")}
  union all
  select 'sanction', s.id::text, s.reason, s.starts_at, '', null, false, null, s.kind, s.ends_at, null
    from sanctions s where s.target_kind = 'user' and s.target_id = $1::text and s.lifted_at is null and (s.ends_at is null or s.ends_at > now())
     and s.kind in ('adv', 'mute7', 'nopub', 'susp14', 'ban') and s.starts_at > now() - interval '90 days' ${filtro.replace(/\$K/g, "'sanction'").replace(/\$X/g, "s.id::text")}`;

const QUE_FOTO: Record<NonNullable<AvisoMod["fotoRev"]>["estado"], Bi> = {
  retenida: { es: "Tu foto está en revisión", en: "Your photo is under review" },
  oculta: { es: "Ocultamos tu foto mientras la revisamos", en: "We hid your photo while we review it" },
  rechazada: { es: "No publicamos tu foto", en: "We did not publish your photo" },
};
async function armar(userId: string, F: Fila[]): Promise<AvisoMod[]> {
  if (!F.length) return [];
  const [A, dias, DR, D] = await Promise.all([
    db().query<{ k: Apelable; id: string; numero: string; estado: "open" | "upheld" | "lifted"; texto: string; at: string; decision: string | null; decidida: string | null }>(
      `select target_kind as k, target_id as id, number as numero, status as estado, text as texto, created_at as at, decision_reason as decision, decided_at as decidida
         from appeals where user_id = $1 and (target_kind, target_id) in (select * from unnest($2::text[], $3::text[]))`, [userId, F.map((x) => x.k), F.map((x) => x.id)]),
    db().query<{ d: number }>(`select ${DIAS} as d`),
    db().query<{ k: string; id: string; n: string }>(`select x.k, x.id, derechos_retenido(x.k, x.id) as n from unnest($1::text[], $2::text[]) as x (k, id) where derechos_retenido(x.k, x.id) is not null`, [F.map((x) => x.k), F.map((x) => x.id)]),
    dondeSubio(userId, F.filter((x) => x.k === "media").map((x) => x.id)),
  ]);
  const d = dias.rows[0]!.d;
  return F.map((x) => {
    const ap = A.rows.find((a) => a.k === x.k && a.id === x.id) ?? null, vence = new Date(new Date(x.at).getTime() + d * 86_400_000).toISOString();
    const s = x.kind ? SANCIONES[x.kind] : null, der = DR.rows.find((d) => d.k === x.k && d.id === x.id)?.n ?? null;
    // fm = «status:motivo:capa» de una foto de la revisión automática: rechazada (removed), oculta por reportes (review · c3) o retenida (review).
    const [fst, fmot, fcapa] = (x.fm ?? "").split(":");
    const fotoRev: AvisoMod["fotoRev"] = fst ? { estado: fst === "removed" ? "rechazada" : fcapa === "c3" ? "oculta" : "retenida", motivo: fst === "removed" && fmot && fmot in MOTIVO_TEXTO ? MOTIVO_TEXTO[motivoVisible(fmot as MotivoRechazo)] : null } : null;
    return {
      k: x.k, id: x.id, que: x.k === "sanction" && s ? { es: s.es, en: s.en } : fotoRev ? QUE_FOTO[fotoRev.estado] : { es: APELABLE[x.k].oculto.es, en: APELABLE[x.k].oculto.en }, motivo: x.motivo ? motivoBi(x.motivo, EVT_NO) : null, at: new Date(x.at).toISOString(),
      texto: x.texto, foto: x.foto, auto: x.auto, href: x.href, efecto: s ? s.com : null, hasta: x.hasta ? new Date(x.hasta).toISOString() : null, vence,
      porque: x.porque ? motivoBi(x.porque, EVT_NO) : null, fin: x.fin ?? null, puedeApelar: !ap && !x.fin && Date.now() < new Date(vence).getTime() && !der, derechos: der, fotoRev, donde: x.k === "media" ? D.get(x.id) ?? null : null,
      apelacion: ap ? { numero: ap.numero, estado: ap.estado, texto: ap.texto, at: new Date(ap.at).toISOString(), decision: ap.decision ? motivoBi(ap.decision, EVT_NO) : null, decidida: ap.decidida ? new Date(ap.decidida).toISOString() : null } : null,
    };
  });
}

/* Todo lo de la persona (lo más reciente primero) y sus apelaciones ya decididas (90 días). */
export async function misAvisos(userId: string) {
  const { mensajesOcultosDe } = await import("./mensajes-vecinos"), lang = await lenguaDe();
  const [F, M, D] = await Promise.all([
    db().query<Fila>(`${FILAS("", lang === "en" ? EVENTO_EN : EVENTO_ES)} order by at desc limit 60`, [userId]),
    mensajesOcultosDe(userId, null),
    // 9u-2 · Sin hidden_reason: «Apelaciones decididas» pinta la decisión; el motivo copiado puede ser la nota interna de la revisión de fotos.
    db().query<{ numero: string; k: Apelable; id: string; estado: "upheld" | "lifted"; decision: string; decidida: string }>(
      `select number as numero, target_kind as k, target_id as id, status as estado, decision_reason as decision, decided_at as decidida
         from appeals where user_id = $1 and status <> 'open' and decided_at > now() - interval '90 days' order by decided_at desc limit 30`, [userId]),
  ]);
  const items = (await armar(userId, [...F.rows, ...M.map((m) => ({ ...m, k: "dm_message" as const, foto: null, auto: false, kind: null, hasta: null }))])).sort((a, b) => b.at.localeCompare(a.at));
  return { items, decididas: D.rows.map((x) => ({ ...x, decision: motivoBi(x.decision, EVT_NO), decidida: new Date(x.decidida).toISOString() })) };
}
export type MisAvisos = Awaited<ReturnType<typeof misAvisos>>;

/* TAR-3 · Lo que ya no está en FILAS pero sigue siendo un aviso de ESTA persona: su sanción que se levantó, terminó o tiene más de 90 días, y lo que apeló (aceptado o no). Solo lo suyo: la
   sanción con target_id = ella, la apelación con user_id = ella; el texto y el enlace, solo si el contenido sigue siendo suyo. El motivo de una foto no se copia de la apelación (9u-2: puede
   ser la nota interna de la revisión). */
const PASADO = `
  select 'sanction' as k, s.id::text as id, s.reason as motivo, s.starts_at as at, '' as texto, null::text as foto, false as auto, null::text as href, s.kind, s.ends_at as hasta, null::text as fm,
         case when s.lifted_at is not null then 'levantada' when s.ends_at <= now() then 'terminada' end as fin,
         case when s.lifted_at is not null and s.lift_reason_visible then s.lift_reason end as porque
    from sanctions s where $2::text = 'sanction' and s.id = entero_o_nulo($3::text) and s.target_kind = 'user' and s.target_id = $1::text and s.kind in ('adv', 'mute7', 'nopub', 'susp14', 'ban')
  union all
  select a.target_kind, a.target_id, case when a.target_kind = 'media' then null else a.hidden_reason end, a.created_at, coalesce(left(p.body, 280), left(cm.body, 280), e.title->>'es', b.name, ''), m.url, false,
         case when p.id is not null then '/comunidad/p/' || p.id when cm.id is not null then '/comunidad/p/' || cm.post_id when m.owner_kind = 'com_post' then '/comunidad/p/' || m.owner_id
              when e.id is not null then '/panel/' || e.business_id || '/eventos?det=evt:' || e.id when b.id is not null then '/panel/' || b.id || '/eventos' when a.target_kind = 'dm_message' then '/comunidad/mensajes' end,
         null, null, null, case when a.status = 'lifted' or apelado_ya_volvio(a.target_kind, a.target_id) then 'volvio' end, null
    from appeals a
    left join com_posts p on a.target_kind = 'com_post' and p.id = entero_o_nulo(a.target_id) and p.author_user_id = $1::uuid and p.status <> 'deleted'
    left join com_comments cm on a.target_kind = 'com_comment' and cm.id = entero_o_nulo(a.target_id) and cm.author_user_id = $1::uuid and cm.status <> 'deleted'
    left join media m on a.target_kind = 'media' and m.id = uuid_o_nulo(a.target_id) and m.uploaded_by = $1::uuid and m.status = 'visible' and m.purged_at is null and not m.private
    left join events e on a.target_kind = 'event' and e.id = entero_o_nulo(a.target_id) and exists (select 1 from business_members bm where bm.business_id = e.business_id and bm.user_id = $1::uuid and bm.kind = 'owner' and bm.status = 'active')
    left join businesses b on a.target_kind = 'evt_org' and b.id = a.target_id and exists (select 1 from business_members bm where bm.business_id = b.id and bm.user_id = $1::uuid and bm.kind = 'owner' and bm.status = 'active')
   where $2::text <> 'sanction' and a.user_id = $1::uuid and a.target_kind = $2::text and a.target_id = $3::text
  union all
  -- El organizador que ya puede publicar otra vez y no apeló: el aviso que recibió su dueño.
  select 'evt_org', b.id, null, (select max(n.created_at) from notifications n where n.user_id = $1::uuid and n.tpl = 'evt_bloqueado' and n.ref_kind = 'business' and n.ref_id = b.id), b.name, null, false,
         '/panel/' || b.id || '/eventos', null, null, null, 'volvio', null
    from businesses b join event_organizers o on o.business_id = b.id and o.blocked_at is null
   where $2::text = 'evt_org' and b.id = $3::text and exists (select 1 from business_members bm where bm.business_id = b.id and bm.user_id = $1::uuid and bm.kind = 'owner' and bm.status = 'active')
     and exists (select 1 from notifications n where n.user_id = $1::uuid and n.tpl = 'evt_bloqueado' and n.ref_kind = 'business' and n.ref_id = b.id)
     and not exists (select 1 from appeals a where a.user_id = $1::uuid and a.target_kind = 'evt_org' and a.target_id = b.id)`;
const pasadoDe = async (userId: string, k: string, id: string) => (await armar(userId, (await db().query<Fila>(PASADO, [userId, k, id])).rows))[0] ?? null;

export async function avisoDe(userId: string, k: string, id: string): Promise<AvisoMod | null> {
  if (!(k in APELABLE) || !okId(k, id)) return null;
  if (k === "dm_message") {
    const { mensajesOcultosDe } = await import("./mensajes-vecinos");
    const M = await mensajesOcultosDe(userId, id);
    return (await armar(userId, M.map((m) => ({ ...m, k: "dm_message" as const, foto: null, auto: false, kind: null, hasta: null }))))[0] ?? pasadoDe(userId, k, id);
  }
  const lang = await lenguaDe();
  const F = (await db().query<Fila>(`select * from (${FILAS("and $K = $2 and $X = $3", lang === "en" ? EVENTO_EN : EVENTO_ES)}) x`, [userId, k, id])).rows;
  return (await armar(userId, F))[0] ?? pasadoDe(userId, k, id);
}

/* ── Apelar ── */
export async function apelar(userId: string, k: string, id: string, texto: string): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  const t = tapar(String(texto ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim()).texto;
  if (t.length < MIN_APELACION) return no(`Cuéntanos un poco más: al menos ${MIN_APELACION} letras.`, `Tell us a bit more: at least ${MIN_APELACION} characters.`);
  if (t.length > MAX_APELACION) return no(`Máximo ${MAX_APELACION} letras.`, `${MAX_APELACION} characters at most.`);
  const a = await avisoDe(userId, k, id);
  if (!a) return no("No encontramos lo que quieres apelar.", "We could not find what you want to appeal.");
  if (a.apelacion) return no(`Ya apelaste (${a.apelacion.numero}). La revisión es una sola.`, `You already appealed (${a.apelacion.numero}). There is a single review.`);
  if (a.fin) return no(a.fin === "levantada" ? "Esta sanción ya se levantó: no hay nada que apelar." : a.fin === "terminada" ? "Esta sanción ya terminó: no hay nada que apelar." : "Ya se ve otra vez: no hay nada que apelar.",
    a.fin === "levantada" ? "This sanction was already lifted: there is nothing to appeal." : a.fin === "terminada" ? "This sanction has already ended: there is nothing to appeal." : "It is already visible again: there is nothing to appeal.");
  if (a.derechos) return no(`Lo oculta el aviso de derechos de autor ${a.derechos}: contéstalo desde ese aviso.`, `Copyright notice ${a.derechos} keeps it hidden: answer it from that notice.`);
  if (!a.puedeApelar) return no("Ya pasaron los días para apelar.", "The time to appeal has passed.");
  const r = await tx(async (c) => {
    await tomarCosa(c, k as Apelable, id, userId); // si justo la están levantando o devolviendo, espera y la base ve cómo quedó
    const ap = (await c.query<{ id: string; numero: string; ciudad: string | null }>(
      `insert into appeals (user_id, target_kind, target_id, text) values ($1, $2, $3, $4) on conflict (target_kind, target_id, user_id) do nothing returning id::text, number as numero, city_id as ciudad`,
      [userId, k, id, t])).rows[0];
    if (!ap) return null;
    const ciudad = ap.ciudad ?? (await c.query<{ c: string | null }>(`select home_city_id as c from users where id = $1`, [userId])).rows[0]?.c ?? "hzl";
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'appeal', $1, $2, 'normal') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [ap.id, ciudad]);
    return ap;
  }).catch((e) => { if (/apelar|oculto|sanción/.test(String(e?.message))) return null; throw e; });
  if (!r) return no("No encontramos lo que quieres apelar.", "We could not find what you want to appeal.");
  await avisar(userId, "apel_recibida", { numero: r.numero }, { href: RUTA_AVISO(k as Apelable, id), ref: ["appeal", r.id], sinSms: true }).catch(() => undefined);
  return { ok: true, numero: r.numero };
}

/* ── Para la cola «apel»: la apelación y lo apelado (para decidir; el mensaje de un vecino solo con la apelación abierta) ── */
export async function apelacionDeCaso(staff: string, appealId: string) {
  if (!ID.test(appealId)) return null;
  const a = (await db().query<{ id: string; numero: string; k: Apelable; tid: string; texto: string; estado: string; at: string; motivo: string | null; uid: string; quien: string;
    por: string | null; por_nombre: string | null; sancion: Sancion | null; hasta: string | null; volvio: boolean; por_hoy: string | null }>(
    `select /* pantalla */ a.id::text, a.number as numero, a.target_kind as k, a.target_id as tid, a.text as texto, a.status as estado, a.created_at as at, a.hidden_reason as motivo, a.user_id::text as uid,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Vecino') as quien, coalesce(a.sanctioned_by, apelado_oculto_por(a.target_kind, a.target_id))::text as por,
            nullif(trim(coalesce(st.first_name, '') || ' ' || left(coalesce(st.last_name, ''), 1)), '') as por_nombre, s.kind as sancion, s.ends_at as hasta,
            apelado_ya_volvio(a.target_kind, a.target_id) as volvio, apelado_oculto_por(a.target_kind, a.target_id)::text as por_hoy
       from appeals a join users u on u.id = a.user_id left join users st on st.id = coalesce(a.sanctioned_by, apelado_oculto_por(a.target_kind, a.target_id)) left join sanctions s on s.id = a.sanction_id where a.id = $1::bigint`, [appealId])).rows[0];
  if (!a) return null;
  let contenido: { texto: string; foto: string | null; href: string | null } = { texto: "", foto: null, href: null };
  if (a.k === "com_post") contenido = (await db().query<{ texto: string; href: string }>(`select body as texto, '/comunidad/p/' || id as href, null as foto from com_posts where id = $1::bigint`, [a.tid])).rows[0] as typeof contenido ?? contenido;
  if (a.k === "com_comment") contenido = (await db().query<{ texto: string; href: string }>(`select body as texto, '/comunidad/p/' || post_id as href, null as foto from com_comments where id = $1::bigint`, [a.tid])).rows[0] as typeof contenido ?? contenido;
  // AJ · Una foto de la revisión automática no tiene dirección pública: el equipo la ve por /api/medios/revision/{id} (con la apelación abierta).
  if (a.k === "media") contenido = (await db().query<{ texto: string; foto: string; href: string | null }>(
    `select '' as texto, case when retencion_viva(id) then null when rev_llave is not null then '/api/medios/revision/' || id::text else url end as foto, case when owner_kind = 'com_post' then '/comunidad/p/' || owner_id end as href
       from media where id = $1::uuid`, [a.tid])).rows[0] ?? contenido;
  // S-47 · El motivo de la revisión, si no es el que recibió la persona: solo para el equipo.
  const real = a.k === "media" ? await (await import("./fotos-revision")).motivoDelEquipo(db(), a.tid) : null;
  const motivoReal = real && real in MOTIVO_TEXTO && motivoVisible(real) !== real ? MOTIVO_TEXTO[real as MotivoRechazo] : null;
  if (a.k === "dm_message" && a.estado === "open") contenido = { texto: (await (await import("./admin-dm")).dmApelado(staff, a.tid)) ?? "", foto: null, href: null };
  if (a.k === "sanction" && a.sancion) contenido = { texto: `${SANCIONES[a.sancion].es} · ${SANCIONES[a.sancion].com.es}`, foto: null, href: null };
  if (a.k === "event") contenido = (await db().query<{ texto: string; href: string; foto: string | null }>(
    `select e.title->>'es' || ' · ' || b.name as texto, '/admin/eventos/' || e.id as href,
            (select m.url from media m where m.owner_kind = 'event' and m.owner_id = e.id::text and m.status = 'visible' order by m.sort limit 1) as foto
       from events e join businesses b on b.id = e.business_id where e.id = $1::bigint`, [a.tid])).rows[0] ?? contenido;
  if (a.k === "evt_org") contenido = (await db().query<{ texto: string; href: string }>(`select 'Bloqueo de eventos · ' || name as texto, '/admin/eventos?tab=org' as href, null as foto from businesses where id = $1`, [a.tid])).rows[0] as typeof contenido ?? contenido;
  const [hist] = await Promise.all([
    // 29 nov · Con las de sus cuentas fusionadas (sus_cuentas, 0244): fusionar no reinicia la escalera; «fusionada» lo dice en la fila.
    db().query<{ kind: Sancion; at: string; reason: string; lifted: boolean; fusionada: boolean }>(
      `select kind, starts_at as at, reason, lifted_at is not null as lifted, target_id <> $1::text as fusionada from sanctions
        where target_kind = 'user' and target_id = any (sus_cuentas($1::uuid)) order by starts_at desc, id desc limit 10`, [a.uid]),
  ]);
  return { ...a, motivoReal, contenido, historial: hist.rows };
}

/* 23 dic (ADM-4) · El orden de los candados, uno solo para apelar, decidir y devolver: primero lo apelado (una sanción: la cuenta; el contenido: su caso de reportes o de fotos y después su
   fila), y solo entonces la apelación y su caso. Un mensaje entre vecinos no se toma: solo vuelve por su apelación. */
async function tomarCosa(c: Q, k: Apelable, id: string, userId: string): Promise<void> {
  if (k === "sanction") await c.query(`select 1 from users where id = $1::uuid for update`, [userId]);
  if (k === "com_post" || k === "com_comment" || k === "media") await c.query(`select 1 from queue_items where queue in ('rep', 'medios') and subject_kind = $1 and subject_id = $2 and status = 'open' order by id for update`, [k, id]);
  if (k === "com_post") await c.query(`select 1 from com_posts where id = $1::bigint for update`, [id]);
  if (k === "com_comment") await c.query(`select 1 from com_comments where id = $1::bigint for update`, [id]);
  if (k === "media") await c.query(`select 1 from media where id = $1::uuid for update`, [id]);
  if (k === "event") await c.query(`select 1 from events where id = $1::bigint for update`, [id]);
  if (k === "evt_org") await c.query(`select 1 from event_organizers where business_id = $1 for update`, [id]);
}
/* Para la cola «apel»: lo apelado por ese caso, antes de abrirlo. */
export async function tomarLoApelado(c: Q, casoId: string): Promise<void> {
  if (!ID.test(String(casoId))) return;
  const a = (await c.query<{ k: Apelable; id: string; uid: string }>(
    `select a.target_kind as k, a.target_id as id, a.user_id::text as uid from queue_items q join appeals a on a.id = entero_o_nulo(q.subject_id) where q.id = $1::bigint and q.queue = 'apel' and q.subject_kind = 'appeal'`, [casoId])).rows[0];
  if (a) await tomarCosa(c, a.k, a.id, a.uid);
}
export const textoYaVolvio = (E2: (a: string, b: string) => string) => E2("Lo que apela ya se levantó o ya terminó: no se puede mantener. Ciérrala con «Levantar».", "What they appeal was already lifted or has ended: it can't be upheld. Close it with “Lift”.");

/* 23 dic (ADM-4) · Lo apelado volvió por otro camino (Usuarios 360° › Levantar, «Se queda», volver a mostrar un evento, publicar la foto…): sus apelaciones abiertas se deciden aquí, a
   favor, con decidirApelacion (la misma forma que «Levantar» desde Colas), con su caso cerrado y su auditoría, en la transacción de quien lo devolvió. Quien la llama avisa después,
   una vez. Si quien lo devolvió no puede decidir esa apelación (sancionó, o es suya) o fue la revisión automática (staffId null), queda sin decidor: lo guarda la auditoría.
   Si lo apelado sigue oculto por otra razón, no la toca. */
export type Cerrada = { id: string; numero: string; k: Apelable; tid: string; uid: string };
export async function cerrarApelacionesDe(c: PoolClient, k: Apelable, ids: string[], staffId: string | null, motivo: string): Promise<Cerrada[]> {
  if (!ids.length) return [];
  const A = (await c.query<{ id: string }>(`select id::text from appeals where target_kind = $1 and target_id = any($2::text[]) and status = 'open' order by appeals.id desc for update`, [k, ids])).rows, out: Cerrada[] = [];
  for (const { id } of A) {
    const d = await decidirApelacion(c, staffId, id, "lifted", motivo, undefined, true);
    if (d.err || !d.a) continue;
    await c.query(`update queue_items set status = 'decided', decision = 'lifted', reason = $2, decided_by = $3::uuid, decided_at = now() where queue = 'apel' and subject_kind = 'appeal' and subject_id = $1 and status = 'open'`, [id, motivo, staffId]);
    if (staffId) await (await import("./admin")).auditar(c, { actor: staffId, action: "apelacion.levantar", targetKind: "appeal", targetId: d.a.numero, city: d.a.ciudad,
      before: { apelacion: "abierta", que: d.a.k }, after: { apelacion: "levantada", porque: k === "sanction" ? "se levantó la sanción" : "volvió por otra decisión", ref: { [d.a.k]: d.a.tid } }, reason: motivo });
    out.push({ id: d.a.id, numero: d.a.numero, k: d.a.k, tid: d.a.tid, uid: d.a.uid });
  }
  return out;
}

/* Seguridad · S-47 · Las apelaciones que esperaban un caso del Admin, con lo que él decidió (lib/retencion-decidir.ts, en su transacción). No cierra la que
   escribió su persona ni la de algo que ella sancionó o quitó (S-66): la misma regla de appeals_antes; esa la decide otro Admin en Apelaciones. */
export type ApelacionCerrada = { k: "media"; numero: string; tid: string; uid: string; estado: "upheld" | "lifted"; motivo: string };
export async function cerrarPorElCaso(c: PoolClient, medias: string[], staffId: string, estado: "upheld" | "lifted", motivo: string): Promise<ApelacionCerrada[]> {
  if (!medias.length) return [];
  return (await c.query<{ uid: string; numero: string; tid: string }>(
    `update appeals set status = $3, decided_by = $2::uuid, decided_at = now(), decision_reason = $4 where target_kind = 'media' and target_id = any($1::text[]) and status = 'open'
        and cuenta_que_queda(user_id) is distinct from cuenta_que_queda($2::uuid) and (sanctioned_by is null or cuenta_que_queda(sanctioned_by) is distinct from cuenta_que_queda($2::uuid))
        and coalesce(cuenta_que_queda(apelado_oculto_por(target_kind, target_id)) <> cuenta_que_queda($2::uuid), true)
      returning user_id::text as uid, number as numero, target_id as tid`, [medias, staffId, estado, motivo])).rows.map((x) => ({ ...x, k: "media" as const, estado, motivo }));
}

/* ── Decidir (segunda revisión). Lo llama app/admin/acciones-confianza.ts dentro de su permiso; la base vuelve a impedir que lo
   decida quien sancionó. Devuelve qué avisar después de guardar.
   30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Ni quien apela ni quien sancionó son de la persona de quien decide (la cuenta en que
   termina cada una: cuenta_que_queda; la misma cuenta, también): la apelación de algo que se ocultó en su otra cuenta antes de juntarlas la decide otra
   persona del equipo. `E2`: el texto en el idioma de quien decide. La base lo vuelve a exigir (appeals_antes). Guardián equipoNoActuaSobreSuPersona.
   23 dic (ADM-4) · `yaVolvio` (solo cerrarApelacionesDe): lo apelado ya se devolvió en esta transacción; no se devuelve otra vez, solo se anota la decisión. ── */
export async function decidirApelacion(c: PoolClient, staffId: string | null, appealId: string, accion: "upheld" | "lifted", motivo: string, E2: (a: string, b: string) => string = (a) => a, yaVolvio = false) {
  const a = (await c.query<{ id: string; numero: string; k: Apelable; tid: string; uid: string; por: string | null; estado: string; sid: string | null; ciudad: string | null; por_suya: boolean | null; suya: boolean | null; volvio: boolean; oculta_hoy: boolean }>(
    `select id::text, number as numero, target_kind as k, target_id as tid, user_id::text as uid, sanctioned_by::text as por, status as estado, sanction_id::text as sid, city_id as ciudad,
            cuenta_que_queda(sanctioned_by) = cuenta_que_queda($2::uuid) as por_suya, cuenta_que_queda(user_id) = cuenta_que_queda($2::uuid) as suya,
            coalesce(cuenta_que_queda(apelado_oculto_por(target_kind, target_id)) = cuenta_que_queda($2::uuid), false) as oculta_hoy,
            apelado_ya_volvio(target_kind, target_id) as volvio
       from appeals where id = $1::bigint for update`, [appealId, staffId])).rows[0];
  if (!a) return { err: "Esa apelación no existe." };
  if (a.estado !== "open") return { err: "Esta apelación ya se decidió." };
  // Seguridad · S-66
  if (a.oculta_hoy) a.por_suya = true;
  let decide = staffId;
  if (yaVolvio) {
    if (accion !== "lifted" || !a.volvio) return { err: "Lo apelado sigue oculto o sancionado." };
    if (a.por_suya || a.suya) decide = null;
    a.por_suya = a.suya = false;
  } else if (!staffId) return { err: "La decide una persona del equipo." };
  if (a.por_suya) return { err: E2("Tú ocultaste o sancionaste esto: la apelación la decide otra persona del equipo.", "You hid or sanctioned this: another team member decides the appeal.") };
  if (a.suya) return { err: E2("Es tu apelación (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.", "It’s your appeal (from your account or one merged with yours): another team member decides it.") };
  // S-47 · Lo retenido lo decide un Admin en su caso: su apelación espera ese caso.
  if (a.k === "media" && (await (await import("./retencion-legal")).fotoRetenida(a.tid, c))) return { err: E2("Esta apelación ya no se decide aquí.", "This appeal is no longer decided here.") };
  // Lo que ya se levantó, terminó o se ve otra vez no se «mantiene» (la base también lo rechaza).
  if (accion === "upheld" && a.volvio) return { err: textoYaVolvio(E2) };
  // 24 dic · Lo que retiene un aviso de derechos de autor no vuelve por una apelación (ni la que ya estaba abierta).
  const dr = accion === "lifted" && (a.k === "com_post" || a.k === "com_comment" || a.k === "media" || a.k === "event") ? await noVuelve(c, a.k, a.tid, E2) : null;
  if (dr) return { err: dr };
  if (accion === "lifted" && !yaVolvio && staffId) {
    if (a.k === "com_post" || a.k === "com_comment") {
      const tabla = a.k === "com_post" ? "com_posts" : "com_comments";
      await c.query(`update ${tabla} set status = 'visible', hidden_by = null, hidden_staff_id = null, hidden_reason = null, hidden_at = null where id = $1::bigint and status = 'hidden'`, [a.tid]);
      // Los casos abiertos de ese contenido se cierran con esta decisión; sus reportes quedan descartados.
      await c.query(`update queue_items set status = 'decided', decision = 'apelacion', reason = $3, decided_by = $4, decided_at = now() where queue = 'rep' and subject_kind = $1 and subject_id = $2 and status = 'open'`, [a.k, a.tid, motivo, staffId]);
      await c.query(`update content_reports set status = 'dismissed', decided_by = $3, decided_at = now() where target_kind = $1 and target_id = $2 and status = 'open'`, [a.k, a.tid, staffId]);
    } else if (a.k === "dm_message") {
      await (await import("./admin-dm")).restaurarDmApelado(c, staffId, a.tid);
    } else if (a.k === "media") {
      // AJ · Una foto de la revisión automática: se publica (vuelve a lo público, memoria de contenido) en esta misma transacción.
      if (!(await (await import("./fotos-revision")).decidirFotoPorPersona(c, a.tid, staffId, "lifted", motivo, true))) {
        // 30 nov (revisiones de Fable de 8f52880 y 377d59e) · Una foto que quitó el equipo vuelve por devolverQuitada (lib/fotos-revision-copia.ts): la fila
        // que la apelación nombra, tomada con su predicado (quitada por el equipo), y solo con su maestra pública (o desde su copia de revisión) y si la
        // revisión automática no la tiene oculta ni rechazada. Si no está así, la apelación sigue como antes (no cambia la foto).
        const C = await import("./fotos-revision-copia");
        const v = await C.devolverQuitada(c, { id: a.tid, negocio: null });
        if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") return { err: C.textoVuelta(v, E2) };
      }
    } else if (a.k === "event") {
      // 6a · Tenía razón: el evento vuelve a verse; si no se había aprobado, queda aprobado por quien decide la apelación.
      await c.query(`update events set hidden_at = null, hidden_by = null, hidden_reason = null where id = $1::bigint and hidden_at is not null`, [a.tid]);
      const ap = await c.query(`update events set status = 'live', approved_at = now(), approved_by = $2, reviewed_at = now(), reviewed_by = $2, review_note = null, review_reason_key = null
                                 where id = $1::bigint and status = 'rejected' and not exists (select 1 from event_organizers o where o.business_id = events.business_id and o.blocked_at is not null)`, [a.tid, staffId]);
      if (ap.rowCount) await (await import("./evt")).registrar(c, a.tid, "approved", "staff", staffId, null, `Apelación ${a.numero}: ${motivo}`.slice(0, 500));
    } else if (a.k === "evt_org") {
      await c.query(`update event_organizers set blocked_at = null, blocked_by = null, blocked_reason = null, updated_at = now() where business_id = $1 and blocked_at is not null`, [a.tid]);
    } else if (a.sid) {
      await levantarSanciones(c, { userId: a.uid, staffId, motivo: `Apelación ${a.numero}: ${motivo}`, soloId: a.sid });
    }
    // 5f · Puntos: al volver a verse, la base devuelve lo que se restó al ocultar (trigger → pts_restaurar_objetivo: asiento inverso del
    // inverso); el rango se recalcula después de guardar (avisarDecision).
  }
  await c.query(`update appeals set status = $2, decided_by = $3, decided_at = now(), decision_reason = $4 where id = $1::bigint`, [a.id, accion, decide, motivo]);
  if (accion === "upheld" && a.k === "media" && staffId) {
    // AJ · Se mantiene (después de guardar la decisión: la foto rechazada lleva a quien la decidió): una foto retenida u oculta de la revisión automática queda rechazada (la memoria de contenido la rechaza para cualquiera).
    await (await import("./fotos-revision")).decidirFotoPorPersona(c, a.tid, staffId, "upheld", motivo);
  }
  return { err: null, a };
}
/* Después de guardar la decisión: el aviso a quien apeló, con el motivo. */
export async function avisarDecision(a: { numero: string; k: Apelable; tid: string; uid: string }, accion: "upheld" | "lifted", motivo: string, noEntraba = false) {
  if (accion === "lifted") await (await import("./puntos")).recalcularRango(a.uid).catch(() => undefined);
  // AJ · Una foto de la revisión que se publicó: sus variantes y la copia privada fuera (después de guardar; nunca lanza).
  if (accion === "lifted" && a.k === "media") await (await import("./fotos-revision")).despuesDePersona(a.tid).catch(() => undefined);
  // Los dos idiomas: avisos › avisar pone el de quien lo recibe (antes se leía su idioma aquí y se armaba solo uno).
  const que: { es: string; en: string } = a.k === "sanction" ? { es: "levantamos la sanción", en: "the sanction was lifted" } : a.k === "evt_org" ? { es: "puedes publicar eventos otra vez", en: "you can publish events again" }
    : { es: `tu ${APELABLE[a.k].es} se ve otra vez`, en: `your ${APELABLE[a.k].en} is visible again` };
  // 9n-7 · La respuesta a la apelación de una suspensión o un baneo también sale por SMS (sin push): esa persona no puede abrir la app (0152).
  // TAR-3 · Si se levantó, ya entra: el aviso abre su apelación (sin sesión, «Entrar» la devuelve ahí).
  const fuera = noEntraba || a.k === "sanction" && !!(await db().query(`select 1 from sanctions where id = $1::bigint and kind in ('susp14', 'ban')`, [a.tid])).rowCount;
  await avisar(a.uid, accion === "lifted" ? "apel_lifted" : "apel_upheld", { numero: a.numero, que, motivo: motivoAviso(motivo) }, { href: fuera && accion === "upheld" ? "/entrar" : RUTA_AVISO(a.k, a.tid), ref: ["appeal", a.numero], sinSms: !fuera }).catch(() => undefined);
}
