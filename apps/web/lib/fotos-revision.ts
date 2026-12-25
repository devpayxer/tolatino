import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { avisar } from "./avisos";
import { encolarBorde, purgarBordeYa } from "./borde";
import { db, tx } from "./db";
import { DE_URL_PRIVADA, guardarVariantesPrivadas, llavePrivada, urlPrivada } from "./fotos-privadas";
import { clavesVariantes, guardarVariantes } from "./fotos-variantes";
import { conReportes, decidir, memoriaDe, MOTIVO_TEXTO, motivoVisible, umbralesDe, type Capa, type Decision, type EntradaDecision, type Memoria, type Motivo, type MotivoRechazo, type PersonaGuardada, type Umbrales, type VeredictoGuardado } from "./fotos-decision";
import { segundaOpinion, type ResultadoSegunda } from "./fotos-segunda-opinion";
import { candadoCopia, llaveRevision, sacarCopiaRevision, sirveLoPublico } from "./fotos-revision-copia";
import { borrarObjeto, guardarObjeto, leerObjeto, mediosListos, tamanoObjeto } from "./medios";
import { reglasMod } from "./moderacion";
import { MOTIVO_VOLVIO } from "./motivos-plantilla";
import { revisarImagen } from "./moderacion-img";
import { candadoRetencion, conservar, contenidoRetenido, fotoRetenida } from "./retencion-legal";
import { COL_DE, valoresDe, type DeDonde } from "./foto-propia";

/* Revisión automática de las fotos públicas (decisión AJ, 20 nov; docs/diseno/plan/fotos-revision-automatica.md). El servidor decide solo, en
   cuatro capas, y al fundador solo le llegan las apelaciones. La decisión es PURA (lib/fotos-decision.ts decidir); aquí se juntan sus entradas
   (memoria por contenido, modelo propio, confianza, segunda opinión) y se APLICA lo que dice:
   - visible: la maestra en n/<uuid>.jpg (+ variantes). Lo hace la subida (app/api/medios) o, más tarde, publicarDeRevision().
   - retenida o rechazada: la maestra SOLO en privado/rev/<uuid>.jpg (nginx nunca sirve /medios/privado/), la fila sin dirección pública que
     se pueda adjuntar (status 'review' o 'removed' + removed_reason 'revision'), aviso a quien la subió y «Pedir revisión» (appeals).
   - cada veredicto: una fila en photo_reviews (solo inserción) EN LA MISMA TRANSACCIÓN que el cambio de estado (anotarVeredicto con el cliente
     de la transacción; guardián fotosRevisionAuditada).
   Capa 3 (reportarFoto): con N reportes de cuentas distintas la foto (y sus copias, que comparten el archivo) deja de verse por el mismo camino
   con que una persona la quita en «Medios marcados» (status fuera de 'visible' y la cuenta de fotos del negocio), su archivo sale de n/ a la
   llave privada (las variantes se quitan: se rehacen al volver) y pasa a la capa 2 en el momento; si la capa 2 la aprueba, vuelve.
   El barrido (barrerRevision, cada minuto) reintenta las retenidas por tandas, con tope de intentos y el tope de gasto de la capa 2.
   30 nov (LAUNCH 9b «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto») · Los borrados que llegan DESPUÉS de un cambio de
   estado vuelven a mirar la base bajo candado antes de borrar: la copia de revisión que sobra al publicar sale por sacarCopiaRevision (el candado de la
   copia, que la capa 3 toma antes de escribirla: lib/fotos-revision-copia.ts) y la pública de una foto oculta por quitarDeLoPublico (el candado de sus
   filas, el que aVisible toma antes de volver a escribirla). Prueba revcopia9b; guardián copiaRevisionBajoCandado. */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DE_URL = /^\/medios\/n\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/;
export const huella = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/* ── Las reglas de las cuatro capas (Contenido › Auto-moderación: foto1…foto4), acotadas a sus límites ── */
export type ReglasFotos = {
  c1: { on: boolean; umbrales: Umbrales };
  c2: { on: boolean; esperaMs: number; intentos: number };
  c3: { on: boolean; reportes: number; edadH: number };
  c4: { on: boolean; fotos: number; dias: number; nuevaDias: number; nuevaHora: number };
};
const entre = (v: unknown, d: number, a: number, b: number) => { const n = typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN; return Math.round(Math.min(b, Math.max(a, Number.isFinite(n) ? n : d))); };
export async function reglasFotos(c?: Q): Promise<ReglasFotos> {
  const R = await reglasMod(c);
  return {
    c1: { on: R.foto1.on, umbrales: umbralesDe(R.foto1.p) },
    c2: { on: R.foto2.on, esperaMs: entre(R.foto2.p.espera_s, 8, 3, 20) * 1000, intentos: entre(R.foto2.p.intentos, 5, 1, 10) },
    c3: { on: R.foto3.on, reportes: entre(R.foto3.p.reportes, 3, 2, 50), edadH: entre(R.foto3.p.edad_h, 72, 0, 720) },
    c4: { on: R.foto4.on, fotos: entre(R.foto4.p.fotos, 10, 1, 100), dias: entre(R.foto4.p.dias, 90, 7, 365), nuevaDias: entre(R.foto4.p.nueva_dias, 7, 0, 60), nuevaHora: entre(R.foto4.p.nueva_hora, 10, 1, 60) },
  };
}

/* ── Tope de subidas por hora. Vale aunque la capa 4 esté apagada (es antiabuso, no confianza).
   - General: 60 por hora para todos, contando TODAS las fotos de la persona (públicas y de destino «privado»).
   - Cuenta nueva (< nueva_dias): además, el de la capa 4 (nueva_hora, 10 por defecto), que cuenta y frena SOLO las de destino PÚBLICO (las que no
     son rev_sin_c2). Una foto de una operación (cita, solicitud, mudanza, la balanza, el daño de una renta…) no puede esperar (la misma regla que
     con el modelo propio caído): una persona del equipo de un mercado recién invitada que pesa 15 productos, o un vecino nuevo que pide una
     mudanza con fotos y luego un pre-estimado, no se quedan bloqueados (confirmación 44847327303: cit3e, ayu4g, res4s, tra4y2). ── */
export const TOPE_HORA = 60;
export type TopeSubidas = { n: number; publicas: number; nueva: boolean; topeNueva: number };
export async function topeSubidas(userId: string, R: ReglasFotos): Promise<TopeSubidas> {
  const r = (await db().query<{ n: number; publicas: number; nueva: boolean }>(
    `select count(*)::int as n, count(*) filter (where not rev_sin_c2)::int as publicas,
            coalesce((select created_at > now() - make_interval(days => $2) from users where id = $1), true) as nueva
       from media where uploaded_by = $1 and created_at > now() - interval '1 hour'`, [userId, R.c4.nuevaDias])).rows[0]!;
  return { n: r.n, publicas: r.publicas, nueva: r.nueva, topeNueva: Math.min(TOPE_HORA, R.c4.nuevaHora) };
}
/* Pura: qué tope frena esta subida (o ninguno). La de destino «privado» solo responde al general. */
export function topeQueFrena(t: TopeSubidas, privada: boolean): "general" | "nueva" | null {
  if (t.n >= TOPE_HORA) return "general";
  if (!privada && t.nueva && t.publicas >= t.topeNueva) return "nueva";
  return null;
}

/* ── Memoria por contenido (sha256 de la maestra normalizada): los veredictos que miraron ese contenido (capa 1, capa 2 o una persona), del más nuevo
   al más viejo, hasta 50; memoriaDe decide con ellos. Corre en CADA subida (y en cada retenida del barrido): SIEMPRE por photo_reviews_memoria_idx
   (0262: (sha256, id desc) con solo esos veredictos), en orden, y lee a lo sumo 50 entradas. 30 nov (LAUNCH «Fotos: memoria() a escala») · Con
   «sha256 = $1 … order by id desc» el plan elegía la llave primaria hacia atrás con el filtro (cree que un contenido que tanto se sube aparece pronto)
   y, con 1 M de «rechazar» de la memoria para ese contenido (alguien que vuelve a subir lo rechazado), recorría la tabla entera: 2,0–2,4 s por subida
   con 5 M de veredictos; el índice parcial solo no bastaba. Ahora:
   - el rango «>= … and <= …» (para un texto, lo mismo que «=») con «order by sha256, id desc» pide un orden que la llave no da: solo el índice;
   - el contenido va como subconsulta («(select $1::text)»): el plan no lo conoce al planear y estima por defecto (0,5 % de los veredictos que cuentan),
     así que, con el límite, recorrer el índice en orden gana a juntar todas las filas del contenido y ordenarlas sea cual sea el contenido (con 1 M de
     veredictos, 186 contra 12 827; ya con 63 mil elige el índice). Con el valor a la vista, un contenido que las estadísticas no conocen (estimado en
     3 filas, con 5 000) empataba los dos caminos (16,62 contra 16,58), y con 63 mil veredictos se elegía juntar y ordenar.
   Mismo resultado que antes para cualquier entrada (scripts/carga/fotos-memoria-comparar.mjs; cifras en LAUNCH). Guardián purgaYFusionConIndice.
   30 nov (0263, LAUNCH «Fotos: la aprobación de una persona se pierde detrás de 50 veredictos de modelos») · Lo de una PERSONA, sin ventana. Antes
   una persona que aprobó para A detrás de 50 rechazos de los modelos (50 cuentas que suben ese contenido) salía de la ventana y A volvía a recibir
   «rechazada», mientras bloqueo (fotos-revision-copia.ts, toda la historia) veía a la persona. Ahora, en UNA ida a la base:
   - «modelos»: la ventana de 50 de siempre, con el «where» exacto de la 0262 (por photo_reviews_memoria_idx, sin filtro): las de una persona que
     caen en ella se descartan DESPUÉS del límite, así que lee a lo sumo 50 entradas aunque el contenido tenga miles de decisiones de personas (con
     «capa in ('c1', 'c2')» el índice las saltaba una por una: 5 001 de personas, 197 páginas, 1,8–2,0 ms). A memoriaDe solo le llegan los modelos:
     con alguna persona en la historia manda ella; sin ninguna, la ventana es la de los 50 modelos más nuevos (la misma foto de la base, una consulta);
   - «persona»: su última decisión (publicar o rechazar) de TODA la historia por photo_reviews_memoria_persona_idx, y en «mio» si alguna persona lo
     aprobó para quien lo sube, por photo_reviews_memoria_persona_quien_idx (sha256, uploader_id); los dos con el MISMO «where» (solo lo de una
     persona: chicos) y la técnica de arriba (rango con el contenido como subconsulta, «order by sha256, id desc», «limit»);
   - el «order by id desc» de fuera ordena esas ≤ 51 filas (el orden de lo que sale de un «with» no está garantizado sin él; el motivo de un rechazo
     es el del más nuevo).
   Cambia el resultado SOLO cuando lo de una persona queda detrás de la ventana: scripts/carga/fotos-memoria-comparar.mjs --cambio persona; EXPLAIN
   y cifras en LAUNCH. Guardián purgaYFusionConIndice. ── */
type FilaMemoria = { decision: "publicar" | "rechazar"; capa: "c1" | "c2" | "persona"; mio: boolean; motivo: string | null };
export async function memoria(sha: string, userId: string | null, c: Q = db()): Promise<Memoria> {
  // Seguridad · S-47 · Un contenido retenido por protección de menores se rechaza siempre, diga lo que diga lo demás.
  if (await contenidoRetenido(sha, c)) return { estado: "rechazada", motivo: "menores" };
  const F = (await c.query<FilaMemoria>(
    `with modelos as (
       select id, decision, capa, coalesce(uploader_id = $2::uuid, false) as mio, motivo from photo_reviews
        where sha256 >= (select $1::text) and sha256 <= (select $1::text) and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona')
        order by sha256, id desc limit 50),
     persona as (
       select id, decision, capa, exists (select 1 from photo_reviews
                where sha256 >= (select $1::text) and sha256 <= (select $1::text) and capa = 'persona' and decision in ('publicar', 'rechazar')
                  and uploader_id = $2::uuid and decision = 'publicar') as mio, motivo from photo_reviews
        where sha256 >= (select $1::text) and sha256 <= (select $1::text) and capa = 'persona' and decision in ('publicar', 'rechazar')
        order by sha256, id desc limit 1)
     select id, decision, capa, mio, motivo from modelos where capa <> 'persona'
     union all select id, decision, capa, mio, motivo from persona order by id desc`, [sha, userId])).rows;
  const modelos: VeredictoGuardado[] = [];
  let persona: PersonaGuardada | null = null;
  for (const x of F) {
    if (x.capa === "persona") persona = { decision: x.decision, motivo: x.motivo, aproboParaMi: x.mio };
    else modelos.push({ decision: x.decision, capa: x.capa, mio: x.mio, motivo: x.motivo });
  }
  return memoriaDe(modelos, persona);
}

/* Seguridad · S-17 (LAUNCH 0263, M4) · La memoria de CADA subida (y de cada retenida del barrido) con la capa 3: ¿ese contenido está oculto AHORA por
   reportes y sin decidir (la fila reportada sigue en revisión de la capa 3, con su copia y sin purgar)? Entonces la subida nueva queda retenida para una
   persona (conReportes, lib/fotos-decision.ts). Por media_oculta_por_reportes_sha (0452: índice parcial por sha256 con SOLO esas filas, pocas, que
   salen solas al decidirse): lee a lo sumo unas pocas entradas y nunca recorre media. Las dos preguntas salen a la vez. */
export async function ocultoPorReportes(sha: string, c: Q = db()): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(sha)) return false;
  return (await c.query<{ v: boolean }>(
    `select exists (select 1 from media where sha256 = $1::text and status = 'review' and rev_capa = 'c3' and rev_llave is not null and purged_at is null) as v`, [sha])).rows[0]?.v === true;
}
export async function memoriaConReportes(sha: string, userId: string | null, c: Q = db()): Promise<Memoria> {
  const [m, oculto] = await Promise.all([memoria(sha, userId, c), ocultoPorReportes(sha, c)]);
  return conReportes(m, oculto);
}

/* ── Capa 4 · Confianza ganada: quien sube es dueño o equipo activo de un negocio verificado (sello, reclamo aprobado o licencia válida) con ≥ N
   fotos visibles, ninguna quitada ni oculta por reportes en D días, y a esta persona no se le rechazó ni ocultó ninguna en D días. ── */
export async function confianza(userId: string, R: ReglasFotos): Promise<boolean> {
  if (!R.c4.on) return false;
  return !!(await db().query<{ v: boolean }>(
    `select exists (
       select 1 from equipo_hoy bm join businesses b on b.id = bm.business_id
        where bm.user_id = $1 and bm.kind in ('owner', 'staff') and b.status = 'active'
          and (exists (select 1 from business_stats_cache s where s.business_id = b.id and s.verified)
               or exists (select 1 from claims cl where cl.business_id = b.id and cl.status = 'approved')
               or exists (select 1 from licenses l where l.business_id = b.id and l.status = 'valid' and l.kind <> 'inspeccion_sin_programa' and licencia_vale(l.id)))
          and (select count(*) from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible') >= $2
          and not exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = b.id
                            and ((m.status = 'removed' and m.removed_at > now() - make_interval(days => $3)) or (m.status = 'review' and m.rev_capa = 'c3'))))
       and not exists (select 1 from photo_reviews r where r.uploader_id = $1 and r.decision in ('rechazar', 'ocultar') and r.created_at > now() - make_interval(days => $3)
                        -- S-47 · Lo que un Admin levantó no le quita la confianza.
                        and not (r.motivo is not distinct from 'menores' and retencion_levantada(r.media_id))
                        -- S-47 · Ni lo de un video (nunca contó para las fotos).
                        and not exists (select 1 from media m where m.id = r.media_id and m.owner_kind in ('video', 'papel'))
                        -- S-47 · Ni una callada (guardarNoPublicada).
                        and not exists (select 1 from media m where m.id = r.media_id and m.owner_kind = 'user' and m.uploaded_by is null)) as v`,
    [userId, R.c4.fotos, R.c4.dias])).rows[0]?.v;
}

/* La segunda opinión que falló por cualquier cosa (la base, la privacidad, el almacén): fallo cerrado, la foto queda retenida. */
const SIN_RESPUESTA: ResultadoSegunda = { estado: "sin_respuesta", modelo: null, costo: 0, tokens: { entrada: 0, salida: 0 }, ms: 0 };

/* ── La revisión de una foto que alguien quiere publicar (en el mismo pedido de la subida). Nada se guarda aquí: decide. ── */
export type Revision = { id: string; d: Exclude<Decision, { estado: "pedir_c2" }>; c2: ResultadoSegunda | null; modeloC1: string | null };
export async function revisarSubida(x: { id: string; datos: Buffer; sha: string; userId: string; sinC2: boolean }, R: ReglasFotos): Promise<Revision> {
  const mem = await memoriaConReportes(x.sha, x.userId);
  let puntaje: number | null = null;
  if (!mem && R.c1.on) puntaje = (await revisarImagen(x.datos, R.c1.umbrales.duda)).desnudez;
  const dudosa = puntaje !== null && puntaje >= R.c1.umbrales.duda && puntaje < R.c1.umbrales.rechazo;
  const e: EntradaDecision = { memoria: mem, c1: { on: R.c1.on, puntaje }, umbrales: R.c1.umbrales, confianza: dudosa ? await confianza(x.userId, R) : false, privada: x.sinC2 };
  const d0 = decidir(e);
  if (d0.estado !== "pedir_c2") return { id: x.id, d: d0, c2: null, modeloC1: R.c1.on && !mem ? "nudenet" : null };
  // Destino «privado» (va solo a un negocio o al equipo): la segunda opinión no se consulta nunca; la dudosa queda retenida («privada»).
  if (x.sinC2) return { id: x.id, d: decidir({ ...e, c2: { estado: "privada" } }) as Revision["d"], c2: null, modeloC1: R.c1.on ? "nudenet" : null };
  const c2 = R.c2.on ? await segundaOpinion({ mediaId: null, llave: `n/${x.id}.jpg`, privada: false, dueno: "user", sinC2: x.sinC2 }, x.datos, { esperaMs: R.c2.esperaMs }).catch(() => SIN_RESPUESTA) : null;
  const d = decidir({ ...e, c2: c2 ?? { estado: "apagada" } });
  return { id: x.id, d: d as Revision["d"], c2, modeloC1: R.c1.on ? "nudenet" : null };
}

/* La nota que lee quien subió la foto (y la apelación): en español (el aviso arma la de su idioma con MOTIVO_TEXTO). */
export function notaDe(d: { estado: string; motivo: Motivo | null }): string | null {
  if (d.estado === "rechazada" && d.motivo && d.motivo in MOTIVO_TEXTO) return `No se publicó: ${MOTIVO_TEXTO[motivoVisible(d.motivo as MotivoRechazo)].es}.`;
  if (d.motivo === "reportes") return "Varias personas la reportaron: está oculta mientras se revisa.";
  if (d.estado === "retenida") return "En revisión antes de publicarse.";
  return null;
}

/* ── El libro (solo inserción): SIEMPRE con el cliente de la transacción del cambio de estado ── */
export type Veredicto = {
  mediaId: string; sha: string | null; uploader: string | null; capa: Capa; decision: "publicar" | "retener" | "rechazar" | "ocultar";
  puntaje?: number | null; motivo?: Motivo | null; modelo?: string | null; version?: string | null; staffId?: string | null;
  costo?: number; tokens?: { entrada: number; salida: number }; ms?: number | null;
};
export async function anotarVeredicto(c: Q, v: Veredicto) {
  await c.query(
    `insert into photo_reviews (media_id, sha256, uploader_id, city_id, capa, decision, puntaje, motivo, modelo, version, staff_id, cost_microusd, input_tokens, output_tokens, ms)
     values ($1::uuid, $2, $3::uuid, (select home_city_id from users where id = $3::uuid), $4, $5, $6, $7, $8, $9, $10::uuid, $11, $12, $13, $14)`,
    [v.mediaId, v.sha, v.uploader, v.capa, v.decision, v.puntaje ?? null, v.motivo ?? null, v.modelo ?? null, v.version ?? null, v.staffId ?? null,
      Math.max(0, Math.round(v.costo ?? 0)), Math.max(0, Math.round(v.tokens?.entrada ?? 0)), Math.max(0, Math.round(v.tokens?.salida ?? 0)), v.ms ?? null]);
}
const decisionDe = (d: Revision["d"]): Veredicto["decision"] => (d.estado === "visible" ? "publicar" : d.estado === "rechazada" ? "rechazar" : "retener");
/* Los veredictos de una revisión: el de la capa 1 (si miró y no fue la que decidió) y el de la capa que decidió, con lo que costó la capa 2. */
export function veredictosDe(r: Revision, base: { mediaId: string; sha: string; uploader: string }): Veredicto[] {
  const out: Veredicto[] = [];
  const c2 = r.c2;
  if (r.d.capa !== "c1" && r.d.capa !== "memoria" && r.d.puntaje !== null)
    out.push({ ...base, capa: "c1", decision: "retener", puntaje: r.d.puntaje, motivo: null, modelo: r.modeloC1 });
  out.push({ ...base, capa: r.d.capa, decision: decisionDe(r.d), puntaje: r.d.puntaje, motivo: r.d.motivo,
    modelo: r.d.capa === "c2" ? c2?.modelo ?? null : r.d.capa === "c1" ? r.modeloC1 : null,
    costo: r.d.capa === "c2" ? c2?.costo ?? 0 : 0, tokens: r.d.capa === "c2" ? c2?.tokens : undefined, ms: r.d.capa === "c2" ? c2?.ms ?? null : null });
  // Capa 2 consultada pero sin decidir (apagada no consulta): su costo queda en el libro igual.
  if (r.d.capa !== "c2" && c2 && c2.costo > 0) out.push({ ...base, capa: "c2", decision: "retener", motivo: "no_segura", modelo: c2.modelo, costo: c2.costo, tokens: c2.tokens, ms: c2.ms });
  return out;
}

/* ── Una subida que NO se publica: la maestra solo en la llave privada, la fila retenida o rechazada, el veredicto y el aviso ── */
/* `de`: de dónde es (lib/foto-propia.ts deDonde), la misma en toda foto que no se publica. `callada` (lib/retencion-subida.ts): la foto no queda a nombre de
   nadie (uploaded_by null: ni aviso, ni pantalla, ni Mis datos, ni topes) y quién la subió va en el libro y en su caso. owner_id sigue siendo su cuenta: su
   archivo sale con la purga. */
export async function guardarNoPublicada(x: { r: Revision; datos: Buffer; ancho: number; alto: number; sha: string; userId: string; sinC2: boolean; de: DeDonde; callada?: boolean }): Promise<void> {
  const { r } = x, llave = llaveRevision(r.id), rechazada = r.d.estado === "rechazada";
  await guardarObjeto(llave, x.datos, "image/jpeg");
  await tx(async (c) => {
    await c.query(
      `insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_nota, rev_llave, rev_intentos, rev_siguiente,
                          removed_reason, removed_note, ${COL_DE}, removed_at, rev_sin_c2, private)
       values ($1, 'user', $2, $3, $4, $5, $13::uuid, $6, $7, $8, now(), $9, $10, $11, $12, 0, case when $6 = 'review' then now() + interval '2 minutes' end,
               case when $6 = 'removed' then 'revision' end, case when $6 = 'removed' then $11 end, $15, $16::uuid, $17, $18, case when $6 = 'removed' then now() end, $14, $14)`,
      // F3 · Una de destino «privado» nunca lleva una dirección pública, tampoco retenida: si se aprueba, vuelve a privado/o/ (aVisible).
      [r.id, x.userId, x.sinC2 ? urlPrivada(r.id) : `/medios/n/${r.id}.jpg`, x.ancho, x.alto, rechazada ? "removed" : "review", x.datos.length, x.sha, r.d.capa, motivoVisible(r.d.motivo), notaDe(r.d), llave, x.callada ? null : x.userId, x.sinC2, ...valoresDe(x.de)]);
    for (const v of veredictosDe(r, { mediaId: r.id, sha: x.sha, uploader: x.userId })) await anotarVeredicto(c, v);
    // S-47 · Retenida por protección de menores: su copia aparte, antes de confirmar.
    if (rechazada && r.d.motivo === "menores") await conservar(c, r.id, { datos: x.datos });
  });
  if (!x.callada) await avisarFoto(x.userId, rechazada ? "foto_rechazada" : "foto_revision", r.id, r.d.motivo);
}

/* El aviso, con el motivo en el idioma de la persona. href: Mi cuenta › Avisos de moderación (ahí está «Pedir revisión»). */
async function avisarFoto(userId: string, tpl: "foto_rechazada" | "foto_revision" | "foto_aprobada" | "foto_oculta" | "foto_vuelve", mediaId: string, motivo: Motivo | null) {
  const m: Bi | null = motivo && motivo in MOTIVO_TEXTO ? MOTIVO_TEXTO[motivoVisible(motivo as MotivoRechazo)] : null;
  await avisar(userId, tpl, { motivo: m ?? "" }, { href: `/cuenta/moderacion?k=media&id=${mediaId}`, ref: ["media", mediaId], sinSms: true }).catch(() => undefined);
}

/* ── Publicar lo que estaba retenido u oculto (barrido, capa 2 después de la capa 3, o una persona). La maestra vuelve a n/ ANTES de que la fila
   sea visible (una fila visible nunca apunta a un archivo que no está); las filas que comparten el archivo (copias) vuelven con ella. ── */
type Fila = { id: string; url: string; uploaded_by: string | null; rev_llave: string; rev_capa: string | null; rev_motivo: string | null; sha256: string | null; owner_kind: string; owner_id: string; w: number | null; rev_sin_c2: boolean; private?: boolean };
async function filaRev(c: Q, id: string, bloquear = false): Promise<Fila | null> {
  if (!UUID.test(id)) return null;
  // S-47 · Lo retenido por protección de menores no se decide ni se publica por aquí (lo decide un Admin en su caso). Al bloquear, primero el candado de su
  // contenido (el mismo que toma quien retiene) y después la fila.
  if (bloquear) await candadoRetencion(c, id);
  return (await c.query<Fila>(`select id::text, url, uploaded_by::text, rev_llave, rev_capa, rev_motivo, sha256, owner_kind, owner_id, w, rev_sin_c2, private from media
                               where id = $1::uuid and rev_llave is not null and purged_at is null and status in ('review', 'removed') and not retencion_de_foto(id)${bloquear ? " for update" : ""}`, [id])).rows[0] ?? null;
}
const recontar = (c: Q, negocios: string[]) => negocios.length ? c.query(
  `update business_stats_cache s set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = s.business_id and status = 'visible'), updated_at = now()
    where s.business_id = any($1::text[])`, [negocios]) : Promise.resolve();
/* 23 dic (ADM-4) · Quien había pedido la revisión de esta foto ya la tiene publicada por otro camino (Medios marcados o la segunda opinión): su pedido abierto se cierra a su favor
   en la misma transacción. Quien publica avisa (foto_aprobada / foto_vuelve). */
async function cerrarPedidoDeRevision(c: Q, mediaId: string, staffId: string | null) {
  await (await import("./apelaciones")).cerrarApelacionesDe(c as PoolClient, "media", [mediaId], staffId, MOTIVO_VOLVIO.es);
}
async function aVisible(c: Q, f: Fila, v: Omit<Veredicto, "mediaId" | "sha" | "uploader">): Promise<void> {
  // F3 · Una de destino «privado» vuelve a SU llave privada (privado/o/), nunca a n/: sigue sin dirección pública.
  const p = f.private ? DE_URL_PRIVADA.exec(f.url) : null;
  const u = p ?? DE_URL.exec(f.url);
  if (!u || (f.private && !p)) throw new Error("revisión: la foto no tiene una dirección nuestra");
  if (await fotoRetenida(f.id, c)) throw new Error("revisión: esa foto está retenida y no se publica"); // S-47 · bajo el candado de filaRev, antes de escribir
  // La maestra vuelve primero (a n/, o a privado/o/ si es de destino privado; idempotente: mismo nombre, mismo contenido).
  if (p) await guardarObjeto(llavePrivada(p[1]!), await leerObjeto(f.rev_llave), "image/jpeg");
  else await guardarObjeto(`n/${u[1]}.jpg`, await leerObjeto(f.rev_llave), "image/jpeg");
  const filas = (await c.query<{ id: string; owner_kind: string; owner_id: string }>(
    `update media set status = 'visible', rev_at = now(), rev_capa = $3, rev_motivo = null, rev_nota = null, rev_llave = null, rev_siguiente = null,
            removed_reason = null, removed_note = null, removed_by = null, removed_at = null, var_widths = null, var_bytes = null, var_at = null
      where purged_at is null and rev_llave = $2 and (id = $1::uuid or (url = $4 and status = 'review' and rev_capa = 'c3')) and derechos_retenido('media', id::text) is null returning id::text, owner_kind, owner_id`,
    [f.id, f.rev_llave, v.capa, f.url])).rows;
  // Aprobada mientras la retiene un aviso de derechos: queda oculta solo por el aviso y vuelve cuando se suelte.
  await c.query(`update media set status = 'removed', removed_reason = 'admin', removed_note = 'Aviso de derechos de autor ' || derechos_retenido('media', id::text), removed_at = coalesce(removed_at, now()), rev_at = now(), rev_capa = $3, rev_motivo = null, rev_nota = null, rev_llave = null, rev_siguiente = null
      where purged_at is null and rev_llave = $2 and (id = $1::uuid or (url = $4 and status = 'review' and rev_capa = 'c3')) and derechos_retenido('media', id::text) is not null`, [f.id, f.rev_llave, v.capa, f.url]);
  await recontar(c, [...new Set(filas.filter((x) => x.owner_kind === "business").map((x) => x.owner_id))]);
  await anotarVeredicto(c, { ...v, mediaId: f.id, sha: f.sha256, uploader: f.uploaded_by });
  // Los reportes que la ocultaron (de cualquiera de las filas de ese archivo) quedan como «se mantiene» y su caso de «Medios marcados» se cierra con
  // este veredicto: si no, la capa 3 la volvería a ocultar con los mismos reportes.
  if (f.rev_capa === "c3") {
    const ids = filas.map((x) => x.id);
    await c.query(`update photo_reports set status = 'kept', decided_at = now(), decision_reason = $2 where media_id = any($1::uuid[]) and status = 'open'`, [ids, v.capa === "persona" ? "Una persona la revisó: está bien" : "La segunda opinión la revisó: está bien"]);
    await c.query(`update queue_items set status = 'decided', decision = 'mantener', reason = $2, decided_by = $3::uuid, decided_at = now() where queue = 'medios' and subject_kind = 'media' and subject_id = any($1::text[]) and status = 'open'`,
      [ids, "Revisión automática: la foto está bien", v.staffId ?? null]);
  }
}
async function aRechazada(c: Q, f: Fila, v: Omit<Veredicto, "mediaId" | "sha" | "uploader">, nota: string, datos?: Buffer): Promise<void> {
  const filas = (await c.query<{ id: string; uploaded_by: string | null }>(
    `update media set status = 'removed', removed_reason = 'revision', removed_note = $3, removed_by = $4::uuid, removed_at = now(), rev_at = now(), rev_capa = $5, rev_motivo = $6, rev_nota = $3, rev_siguiente = null
      where purged_at is null and rev_llave = $2 and (id = $1::uuid or (url = $7 and status = 'review' and rev_capa = 'c3')) returning id::text, uploaded_by::text`,
    [f.id, f.rev_llave, nota.slice(0, 300), v.staffId ?? null, v.capa, motivoVisible(v.motivo ?? null), f.url])).rows;
  await anotarVeredicto(c, { ...v, mediaId: f.id, sha: f.sha256, uploader: f.uploaded_by });
  if (f.rev_capa === "c3") await c.query(`update photo_reports set status = 'removed', decided_at = now(), decision_reason = $2 where media_id = any($1::uuid[]) and status = 'open'`, [filas.map((x) => x.id), nota.slice(0, 300)]);
  // S-47 · Por protección de menores: también las que comparten su archivo, cada una con quien la subió, y su copia aparte antes de confirmar.
  if (v.motivo === "menores") {
    for (const x of filas) if (x.id !== f.id) await anotarVeredicto(c, { capa: v.capa, decision: "rechazar", motivo: "menores", staffId: v.staffId, mediaId: x.id, sha: f.sha256, uploader: x.uploaded_by });
    for (const x of filas) await conservar(c as PoolClient, x.id, { datos });
  }
}
/* Después de publicar: se rehacen las variantes, la copia privada sale (el contenido ya está en n/) y se avisa. Nunca lanza.
   30 nov · La copia sale por sacarCopiaRevision: bajo su candado y solo si ninguna fila la volvió a nombrar entretanto (la capa 3 la pudo ocultar otra
   vez y escribir esa misma llave) y la maestra publicada está entera. Si no sale ahora, la saca el barrido de huérfanas. */
async function despuesDePublicar(f: Fila): Promise<void> {
  const p = f.private ? DE_URL_PRIVADA.exec(f.url) : null;
  if (p) {
    try { await guardarVariantesPrivadas(p[1]!, await leerObjeto(llavePrivada(p[1]!)), f.w ?? null); } catch { /* el barrido de privadas las completa */ }
    await sacarCopiaRevision(p[1]!).catch(() => undefined);
    if (f.uploaded_by) await avisarFoto(f.uploaded_by, "foto_aprobada", f.id, null);
    return;
  }
  const u = DE_URL.exec(f.url);
  if (!u) return;
  try {
    const maestra = await leerObjeto(`n/${u[1]}.jpg`);
    await guardarVariantes(u[1]!, maestra, f.w ?? null, [f.id, ...(f.id !== u[1] ? [u[1]!] : [])]);
  } catch { /* el barrido de variantes las completa */ }
  await sacarCopiaRevision(u[1]!).catch(() => undefined);
  if (f.uploaded_by) await avisarFoto(f.uploaded_by, f.rev_capa === "c3" ? "foto_vuelve" : "foto_aprobada", f.id, null);
}

/* ── Una retenida u oculta, otra vez por las capas (el barrido; la capa 3 en el momento). Devuelve qué pasó. ── */
export async function revisarRetenida(id: string, R?: ReglasFotos): Promise<"publicada" | "rechazada" | "retenida" | "nada"> {
  if (!mediosListos()) return "nada";
  const RR = R ?? (await reglasFotos());
  const f = await filaRev(db(), id);
  if (!f || f.rev_motivo === null && f.rev_capa === null) return "nada";
  const sigue = (await db().query(`select 1 from media where id = $1::uuid and status = 'review'`, [id])).rowCount;
  if (!sigue) return "nada";
  let datos: Buffer;
  try { datos = await leerObjeto(f.rev_llave); } catch { return "nada"; }
  const reportada = f.rev_capa === "c3";
  if (reportada) await quitarDeLoPublico(f, null).catch(() => undefined);   // por si el borrado de n/ no terminó cuando se ocultó
  // Una foto reportada va directo a la segunda opinión (ya pasó la capa 1 al subir; los reportes son información nueva: sin memoria ni confianza).
  const mem = reportada ? null : await memoriaConReportes(f.sha256 ?? "", f.uploaded_by);
  let puntaje: number | null = null;
  if (!reportada && !mem && RR.c1.on) puntaje = (await revisarImagen(datos, RR.c1.umbrales.duda)).desnudez;
  const dudosa = puntaje !== null && puntaje >= RR.c1.umbrales.duda && puntaje < RR.c1.umbrales.rechazo;
  const e: EntradaDecision = { memoria: mem, c1: { on: reportada ? false : RR.c1.on, puntaje }, umbrales: RR.c1.umbrales,
    confianza: dudosa && f.uploaded_by ? await confianza(f.uploaded_by, RR) : false, privada: f.rev_sin_c2 };
  if (reportada && (await contenidoRetenido(f.sha256 ?? ""))) e.memoria = { estado: "rechazada", motivo: "menores" }; // S-47 · también la reportada
  let d = decidir(e), c2: ResultadoSegunda | null = null;
  if (d.estado === "pedir_c2") {
    // Una foto de destino «privado» nunca va a la segunda opinión (tampoco desde el barrido ni la capa 3): queda retenida («privada»).
    c2 = RR.c2.on && !f.rev_sin_c2 ? await segundaOpinion({ mediaId: f.id, llave: f.rev_llave, privada: false, dueno: f.owner_kind, sinC2: f.rev_sin_c2 }, datos, { esperaMs: RR.c2.esperaMs }).catch(() => SIN_RESPUESTA) : null;
    d = decidir({ ...e, c2: f.rev_sin_c2 ? { estado: "privada" } : c2 ?? { estado: "apagada" } });
  }
  const r: Revision = { id: f.id, d: d as Revision["d"], c2, modeloC1: RR.c1.on && !reportada ? "nudenet" : null };
  const vs = veredictosDe(r, { mediaId: f.id, sha: f.sha256 ?? "", uploader: f.uploaded_by ?? "" }).map((v) => ({ ...v, sha: f.sha256, uploader: f.uploaded_by }));
  if (r.d.estado === "visible") {
    const ok = await tx(async (c) => {
      const g = await filaRev(c, f.id, true);
      if (!g || g.rev_llave !== f.rev_llave) return false;
      for (const v of vs.slice(0, -1)) await anotarVeredicto(c, v);
      const fin = vs[vs.length - 1]!;
      await aVisible(c, g, { capa: fin.capa, decision: "publicar", puntaje: fin.puntaje, motivo: fin.motivo ?? null, modelo: fin.modelo, costo: fin.costo, tokens: fin.tokens, ms: fin.ms });
      await cerrarPedidoDeRevision(c, f.id, null);
      return true;
    });
    if (ok) await despuesDePublicar(f);
    return ok ? "publicada" : "nada";
  }
  if (r.d.estado === "rechazada") {
    const nota = notaDe(r.d) ?? "No se publicó.";
    const motivo = r.d.motivo;
    const ok = await tx(async (c) => {
      const g = await filaRev(c, f.id, true);
      if (!g || g.rev_llave !== f.rev_llave) {
        // S-47 · La cuenta se borró mientras se miraba: por protección de menores se conserva igual, con los bytes ya leídos.
        if (motivo === "menores" && (await c.query(`select 1 from media where id = $1::uuid and purged_at is not null`, [f.id])).rowCount) {
          for (const v of vs) await anotarVeredicto(c, v);
          await conservar(c, f.id, { datos });
        }
        return false;
      }
      for (const v of vs.slice(0, -1)) await anotarVeredicto(c, v);
      const fin = vs[vs.length - 1]!;
      await aRechazada(c, g, { capa: fin.capa, decision: "rechazar", puntaje: fin.puntaje, motivo, modelo: fin.modelo, costo: fin.costo, tokens: fin.tokens, ms: fin.ms }, nota, datos);
      return true;
    });
    if (ok && f.uploaded_by) await avisarFoto(f.uploaded_by, "foto_rechazada", f.id, motivo);
    return ok ? "rechazada" : "nada";
  }
  // Sigue retenida. Sin gastar intentos si la capa 2 está apagada o sin presupuesto (vuelve a mirar en 10 min); si no, el siguiente intento más
  // tarde (2, 4, 8, 16… min) y nunca más que el tope de intentos (queda retenida, con «Pedir revisión»).
  // Retenida por la memoria (Seguridad · S-17: su contenido está oculto por reportes y sin decidir) tampoco gasta intentos: vuelve a mirar en 10 min.
  const espera = r.d.motivo === "apagada" || r.d.motivo === "sin_presupuesto" || r.d.capa === "memoria";
  await tx(async (c) => {
    await c.query(
      `update media set rev_motivo = case when rev_capa = 'c3' then rev_motivo else $2 end, rev_intentos = least(100, rev_intentos + $3),
              rev_siguiente = now() + case when $3 = 0 then interval '10 minutes' else make_interval(mins => least(720, 2 ^ least(rev_intentos + 1, 9))::int) end
        where id = $1::uuid and status = 'review'`, [f.id, r.d.motivo, espera ? 0 : 1]);
    if (!espera) for (const v of vs) await anotarVeredicto(c, v);
  });
  return "retenida";
}

/* ── El barrido (lib/barrido.ts, cada minuto): una tanda de retenidas que tocan, la más vieja primero; con la capa 2 apagada solo las que el modelo
   propio no pudo mirar. Suelta antes las reservas de la capa 2 que nunca volvieron. ── */
export const TANDA_REVISION = 10;
export async function barrerRevision(): Promise<{ publicadas: number; rechazadas: number; retenidas: number; ocultadas: number }> {
  const out = { publicadas: 0, rechazadas: 0, retenidas: 0, ocultadas: 0 };
  await db().query(`select foto2_soltar_reservas(10)`);
  if (!mediosListos()) return out;
  const R = await reglasFotos(), t0 = Date.now();
  // 27 nov (9t9, los barridos que no son de dinero, 2ª tanda) · Cada foto por su cuenta (lib/barrido-uno.ts): una que lanza ya no se traga
  // (antes .catch(() => "nada"): la tarea salía bien y la foto seguía primera en la tajada; con TANDA_REVISION así, ninguna otra se revisaba): las de
  // detrás siguen, por tandas sin repetir en la corrida lo ya visto (dentro del mismo tope de tiempo), y la tarea sale fallida diciendo cuál.
  const U = await import("./barrido-uno"), B = new U.Fallos("fotosRevision");
  await U.porTandas(B, TANDA_REVISION, async (vistos) => (Date.now() - t0 > 25_000 ? [] : (await db().query<{ id: string }>(
    `select id::text from media where status = 'review' and rev_llave is not null and purged_at is null and (rev_siguiente is null or rev_siguiente <= now())
        and rev_intentos < $1 and ($2 or rev_motivo = 'sin_servicio')
        -- Una de destino «privado» solo vuelve a mirarse si el modelo propio no la pudo mirar (su dudosa espera a una persona).
        and (not rev_sin_c2 or rev_motivo = 'sin_servicio')
        -- De una foto oculta por reportes se revisa la fila reportada; sus copias (mismo archivo) vuelven o salen con ella.
        and (rev_capa is distinct from 'c3' or exists (select 1 from photo_reports pr where pr.media_id = media.id))
        and not (id = any($3::uuid[]))
      order by rev_siguiente nulls first, media.id limit ${TANDA_REVISION}`, [R.c2.intentos, R.c2.on, vistos])).rows), (x) => x.id, async (x) => {
    if (Date.now() - t0 > 25_000) return;
    const r = await revisarRetenida(x.id, R);
    if (r === "publicada") out.publicadas++; else if (r === "rechazada") out.rechazadas++; else if (r === "retenida") out.retenidas++;
  });
  // Capa 3 de respaldo: una foto visible con N reportes abiertos que el reporte no alcanzó a ocultar (el aviso del reporte falló, o la regla se
  // encendió después). revisarReportes vuelve a contar como siempre (cuentas viejas, un dispositivo cuenta una vez).
  // La más reportada hace más tiempo primero (antes la tajada sin orden), por tandas sin repetir lo visto.
  if (R.c3.on) {
    await U.porTandas(B, TANDA_REVISION, async (vistos) => (Date.now() - t0 > 40_000 ? [] : (await db().query<{ id: string }>(
      `select pr.media_id::text as id from photo_reports pr join media m on m.id = pr.media_id
        where pr.status = 'open' and m.status = 'visible' and m.purged_at is null and not (pr.media_id = any($2::uuid[]))
        group by pr.media_id having count(*) >= $1 order by min(pr.created_at), pr.media_id limit ${TANDA_REVISION}`, [R.c3.reportes, vistos])).rows), (x) => `reportes ${x.id}`, async (x) => {
      if (Date.now() - t0 > 40_000) return;
      if ((await revisarReportes(x.id)) === "oculta") out.ocultadas++;
    }, { clave: (x) => x.id });
  }
  B.fin();
  return out;
}

/* ── Capa 3 · Reportes: N cuentas distintas (como autohide: no cuentan las de menos de edad_h horas, y las que comparten un dispositivo cuentan
   como una sola) → la foto se oculta sola y pasa a la capa 2 en el momento. Lo llama reportarFoto después de guardar el reporte. ── */
export async function revisarReportes(mediaId: string): Promise<"oculta" | "nada"> {
  if (!UUID.test(mediaId) || !mediosListos()) return "nada";
  const R = await reglasFotos();
  if (!R.c3.on) return "nada";
  const F = (await db().query<{ devs: string[] }>(
    `select array(select distinct s.device::text from sessions s where s.user_id = pr.reporter_user_id and s.device is not null) as devs
       from photo_reports pr join users u on u.id = pr.reporter_user_id
      where pr.media_id = $1::uuid and pr.status = 'open' and u.created_at <= now() - make_interval(hours => $2)`, [mediaId, R.c3.edadH])).rows;
  // Unión por dispositivo compartido: cada grupo de cuentas que comparte algún dispositivo cuenta como UNA persona.
  const padre = F.map((_, i) => i), raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i]!)));
  const visto = new Map<string, number>();
  F.forEach((x, i) => { for (const d of new Set(x.devs ?? [])) { const j = visto.get(d); if (j === undefined) visto.set(d, i); else padre[raiz(i)] = raiz(j); } });
  const personas = new Set(F.map((_, i) => raiz(i))).size;
  if (personas < R.c3.reportes) return "nada";
  const f = (await db().query<Fila & { var_widths: number[] | null; status: string }>(
    `select id::text, url, uploaded_by::text, rev_llave, rev_capa, rev_motivo, sha256, owner_kind, owner_id, w, var_widths, status, rev_sin_c2 from media where id = $1::uuid and purged_at is null`, [mediaId])).rows[0];
  const u = f ? DE_URL.exec(f.url) : null;
  if (!f || f.status !== "visible" || !u) return "nada";
  const uuid = u[1]!, llave = llaveRevision(uuid);
  // 1) La maestra se lee antes, fuera de la transacción (su contenido no cambia: el mismo nombre es el mismo archivo). 2) En UNA transacción, con el
  // candado de la copia (candadoCopia, primero y esperando: quien la está sacando suelta en un momento) y el de las filas de ese archivo (sin esperar
  // ninguna: una que otro tiene tomada es «nada» ahora y el barrido de la capa 3 la vuelve a mirar en un minuto): la copia privada se escribe SOLO si
  // siguen visibles, y todas dejan de verse con ella, la cuenta de fotos del negocio y el veredicto. Quien saque la copia después (sacarCopiaRevision)
  // la ve nombrada por sus filas. 3) Después, el archivo y sus variantes salen de n/ (quitarDeLoPublico, bajo el candado de sus filas).
  // 30 nov · Antes la copia se escribía sin candado: un borrado tardío de esa misma llave (despuesDePublicar) se la llevaba (revcopia9b A y B).
  if (!(await tamanoObjeto(`n/${uuid}.jpg`))) return "nada"; // Seguridad · S-84 · ya no está en su dirección pública: nadie la ve
  const datos = await leerObjeto(`n/${uuid}.jpg`);
  const hecho = await tx(async (c) => {
    await candadoCopia(c, uuid);
    // Las filas de ese archivo: la de su nombre (llave primaria) y sus copias (media_url_ajena_idx, su mismo predicado); cuántas son y las que se toman.
    const todas = (await c.query<{ n: number }>(
      `select (select count(*)::int from media where id = $1::uuid and url = $2 and status = 'visible' and purged_at is null)
            + (select count(*)::int from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0 and status = 'visible' and purged_at is null) as n`, [uuid, f.url])).rows[0]?.n ?? 0;
    const a = (await c.query<{ id: string }>(`select id::text from media where id = $1::uuid and url = $2 and status = 'visible' and purged_at is null for update skip locked`, [uuid, f.url])).rows;
    const b = (await c.query<{ id: string }>(
      `select id::text from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 and status = 'visible' and purged_at is null order by media.id for update skip locked`, [f.url])).rows;
    const ids = [...a, ...b].map((x) => x.id);
    if (ids.length < todas || !ids.includes(f.id)) return false;
    await guardarObjeto(llave, datos, "image/jpeg");
    const filas = (await c.query<{ id: string; owner_kind: string; owner_id: string }>(
      `update media set status = 'review', rev_at = now(), rev_capa = 'c3', rev_motivo = 'reportes', rev_nota = $3, rev_llave = $2, rev_intentos = 0, rev_siguiente = now(),
              var_widths = null, var_bytes = null, var_at = null
        where id = any($1::uuid[]) and status = 'visible' and purged_at is null returning id::text, owner_kind, owner_id`, [ids, llave, notaDe({ estado: "retenida", motivo: "reportes" })])).rows;
    await recontar(c, [...new Set(filas.filter((x) => x.owner_kind === "business").map((x) => x.owner_id))]);
    await anotarVeredicto(c, { mediaId: f.id, sha: f.sha256, uploader: f.uploaded_by, capa: "c3", decision: "ocultar", motivo: "reportes" });
    return true;
  });
  if (!hecho) return "nada";
  await quitarDeLoPublico(f, f.var_widths).catch(() => undefined);
  if (f.uploaded_by) await avisarFoto(f.uploaded_by, "foto_oculta", f.id, "reportes");
  await revisarRetenida(f.id, R).catch(() => undefined);
  return "oculta";
}
/* S-47 · Lo que el equipo retiene a mano: su copia de revisión, bajo el candado de la copia y antes de quitarla, para que quede como cualquier rechazada. */
export async function copiaDeRetenida(c: Q, uuid: string, datos: Buffer): Promise<string> {
  await candadoCopia(c, uuid);
  const llave = llaveRevision(uuid);
  await guardarObjeto(llave, datos, "image/jpeg");
  return llave;
}
export const quitarRetenida = (f: { url: string; w: number | null; var_widths: number[] | null }) => quitarDeLoPublico(f, f.var_widths);
/* La maestra y todas sus variantes salen de n/ (DELETE es idempotente: lo que ya no está, no falla) SOLO si, bajo el candado de las filas de ese archivo
   (la de su nombre y sus copias; sin esperar ninguna, como sacarOculta del barrido de huérfanas: aVisible puede tener una y querer otra, y esperar sería
   un interbloqueo), ninguna fila viva la necesita (sirveLoPublico: ni visible ni esperando la moderación de la Comunidad), alguna está oculta o rechazada
   por la revisión (rev_llave, en revisión o quitada) y su copia privada está entera (del tamaño de la maestra, si la maestra sigue). Una quitada sin
   rev_llave (por su dueño, por el equipo, «autor»…) NO la retiene: antes la dejaba servida (revisión de Fable de 8f52880, importante 1; revcopia9b I);
   quien la devuelva a visible pasa por prepararVuelta. Si no, «cambio» (alguien la publicó o la está tocando: lo público se queda) o «sin_copia» (no se
   borra la única que queda); lo que quede lo saca el barrido de huérfanas (sacarOculta).
   30 nov · Antes borraba sin mirar: si la segunda opinión (u otra persona) la volvía a publicar entre ocultarla y este borrado, la foto publicada
   quedaba sin su maestra y, con su copia de revisión ya fuera, sin ninguna (revcopia9b F). aVisible toma el candado de su fila ANTES de volver a escribir
   la maestra: o esto termina antes (y la vuelve a escribir de la copia privada) o la encuentra publicada y no saca nada. */
async function quitarDeLoPublico(f: Pick<Fila, "url" | "w">, hechos: number[] | null): Promise<"sacada" | "cambio" | "sin_copia"> {
  const u = DE_URL.exec(f.url);
  if (!u) return "cambio";
  const clave = `n/${u[1]}.jpg`;
  return tx(async (c) => {
    const todas = (await c.query<{ n: number }>(
      `select (select count(*)::int from media where id = $1::uuid) + (select count(*)::int from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0) as n`, [u[1], f.url])).rows[0]?.n ?? 0;
    type F = { url: string; status: string; rev_llave: string | null; purgada: boolean };
    const a = (await c.query<F>(`select url, status, rev_llave, purged_at is not null as purgada from media where id = $1::uuid for update skip locked`, [u[1]])).rows;
    const b = (await c.query<F>(`select url, status, rev_llave, purged_at is not null as purgada from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 for update skip locked`, [f.url])).rows;
    if (a.length + b.length < todas) return "cambio";
    const vivas = [...a, ...b].filter((r) => !r.purgada && r.url === f.url);
    const ocultas = vivas.filter((r) => r.rev_llave != null && (r.status === "review" || r.status === "removed"));
    if (!ocultas.length || vivas.some(sirveLoPublico)) return "cambio";
    const m = await tamanoObjeto(clave);
    for (const k of new Set(ocultas.map((r) => r.rev_llave!))) {
      const t = await tamanoObjeto(k);
      if (!t || (m !== null && t !== m)) return "sin_copia";
    }
    // s1 · El borde de Cloudflare también la suelta: anotada ANTES de borrar, pedida DESPUÉS (lib/borde.ts; guardián bordeSueltaLoBorrado).
    const borde = await encolarBorde([clave, ...clavesVariantes(clave, f.w, hechos)], "ocultar");
    await borrarObjeto(clave);
    for (const v of clavesVariantes(clave, f.w, hechos)) await borrarObjeto(v);
    purgarBordeYa(borde);
    return "sacada";
  });
}

/* ── Una persona del equipo decide la apelación de una foto de la revisión (lib/apelaciones.ts decidirApelacion, dentro de su transacción).
   lifted → se publica (memoria de contenido: si la vuelve a subir, entra directo); upheld → queda rechazada (memoria: se rechaza para cualquiera).
   Devuelve false si la foto no es de la revisión automática (la apelación sigue por el camino de antes). ── */
export async function decidirFotoPorPersona(c: Q, mediaId: string, staffId: string, accion: "lifted" | "upheld", motivo: string, enApelacion = false): Promise<boolean> {
  const f = await filaRev(c, mediaId, true);
  if (!f) return false;
  if (accion === "lifted") await aVisible(c, f, { capa: "persona", decision: "publicar", motivo: null, staffId });
  else {
    // S-47 · El motivo de verdad sale del libro (la fila guarda el que se ve).
    const real = f.rev_motivo === "reglas" ? await motivoDelEquipo(c, f.id) : f.rev_motivo;
    await aRechazada(c, f, { capa: "persona", decision: "rechazar", motivo: real && real in MOTIVO_TEXTO ? (real as Motivo) : "reglas", staffId }, `Se mantiene: ${motivo}`);
  }
  // Decidida desde Medios marcados (no desde su apelación, que la cierra decidirApelacion).
  if (accion === "lifted" && !enApelacion) await cerrarPedidoDeRevision(c, mediaId, staffId);
  return true;
}
/* S-47 · Por qué se rechazó, para el equipo: el último rechazo del libro (los de protección de menores se ven en su caso, no aquí). */
export async function motivoDelEquipo(c: Q, mediaId: string): Promise<string | null> {
  return (await c.query<{ motivo: string | null }>(`select motivo from photo_reviews where media_id = $1::uuid and decision = 'rechazar' and motivo is distinct from 'menores' order by id desc limit 1`, [mediaId])).rows[0]?.motivo ?? null;
}
/* Después de guardar la decisión de una persona: variantes y la copia privada fuera (si se publicó). Nunca lanza.
   30 nov · La copia sale por sacarCopiaRevision (bajo su candado, mirando otra vez la base): que la fila estuviera visible al leerla aquí no impide que
   la capa 3 la vuelva a ocultar y escriba esa misma llave antes del borrado. */
export async function despuesDePersona(mediaId: string): Promise<void> {
  if (!UUID.test(mediaId)) return;
  const f = (await db().query<Fila & { status: string }>(`select id::text, url, uploaded_by::text, rev_capa, owner_kind, owner_id, w, status, private from media where id = $1::uuid`, [mediaId]).catch(() => ({ rows: [] as (Fila & { status: string })[] }))).rows[0];
  if (!f || f.status !== "visible") return;
  const p = f.private ? DE_URL_PRIVADA.exec(f.url) : null;
  if (p) {
    try { await guardarVariantesPrivadas(p[1]!, await leerObjeto(llavePrivada(p[1]!)), f.w ?? null); } catch { /* el barrido de privadas */ }
    await sacarCopiaRevision(p[1]!).catch(() => undefined);
    return;
  }
  const u = DE_URL.exec(f.url);
  if (!u) return;
  try { await guardarVariantes(u[1]!, await leerObjeto(`n/${u[1]}.jpg`), f.w ?? null, [f.id, ...(f.id !== u[1] ? [u[1]!] : [])]); } catch { /* el barrido de variantes */ }
  await sacarCopiaRevision(u[1]!).catch(() => undefined);
}

/* ── Cifras para el Super Admin y el reporte diario (la pantalla es de R3): por capa, publicadas / retenidas / rechazadas / ocultas, el gasto de la
   capa 2 y cinco publicadas por los modelos, al azar, para que una persona las mire. Una pasada por el índice del día. ── */
export type CifrasRevision = {
  porCapa: { capa: Capa; publicadas: number; retenidas: number; rechazadas: number; ocultadas: number }[];
  gastoCapa2Usd: number; llamadasCapa2: number;
  muestra: { mediaId: string; capa: Capa; puntaje: number | null; at: string }[];
};
export async function cifrasRevisionFotos(desde: Date, hasta: Date): Promise<CifrasRevision> {
  const [a, m] = await Promise.all([
    db().query<{ capa: Capa; publicadas: number; retenidas: number; rechazadas: number; ocultadas: number; costo: string; llamadas: number }>(
      `select capa, count(*) filter (where decision = 'publicar')::int as publicadas, count(*) filter (where decision = 'retener')::int as retenidas,
              count(*) filter (where decision = 'rechazar')::int as rechazadas, count(*) filter (where decision = 'ocultar')::int as ocultadas,
              coalesce(sum(cost_microusd), 0)::text as costo, count(*) filter (where capa = 'c2' and modelo is not null)::int as llamadas
         from photo_reviews where created_at >= $1 and created_at < $2 group by capa order by capa`, [desde, hasta]),
    db().query<{ media_id: string; capa: Capa; puntaje: number | null; at: string }>(
      /* 21 nov (rev9u2 inestable en el CI 44908076139) · Las cinco se eligen entre las que SIGUEN publicadas y con dirección pública. Antes se sacaban
         cinco al azar de todas las «publicar» (también las de destino privado —la foto de una operación— y las que después se ocultaron) y quien
         las muestra descartaba las que no tenían dirección pública: «Para mirar» salía con menos de cinco, o vacío, habiendo fotos que mostrar. */
      `select r.media_id::text, r.capa, r.puntaje, r.created_at as at from photo_reviews r
         join media x on x.id = r.media_id and x.status = 'visible' and x.purged_at is null and not x.private and x.url like '/medios/n/%'
        where r.created_at >= $1 and r.created_at < $2 and r.decision = 'publicar' and r.capa in ('c1', 'c2', 'c4') order by random() limit 5`, [desde, hasta]),
  ]);
  return {
    porCapa: a.rows.map((x) => ({ capa: x.capa, publicadas: x.publicadas, retenidas: x.retenidas, rechazadas: x.rechazadas, ocultadas: x.ocultadas })),
    gastoCapa2Usd: a.rows.reduce((s, x) => s + Number(x.costo), 0) / 1_000_000,
    llamadasCapa2: a.rows.reduce((s, x) => s + x.llamadas, 0),
    muestra: m.rows.map((x) => ({ mediaId: x.media_id, capa: x.capa, puntaje: x.puntaje, at: new Date(x.at).toISOString() })),
  };
}
