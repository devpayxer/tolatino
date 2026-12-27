import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "../db";
import { ponerAcceso } from "../acceso-db";
import { ident, mapa, type FilaMapa } from "./mapa";
import { MENSAJES_DE } from "../mensajes-vecinos";

/* 9d · El borrado definitivo a los 30 días (D5; fase9-apertura.md §3.7, §1c «Borrar mi cuenta»; L188, L315, L680, L1126, L1320).
   «Si borras tu cuenta tienes 30 días para arrepentirte; después se borra todo. Los cobros quedan en Stripe como pide la ley.» A los 30 días pasa
   exactamente eso, POR EL MAPA (data_map), cuenta por cuenta, en una transacción:
   - borrar: la fila sale (guardados, seguidores, alertas, avisos, búsquedas, códigos de entrada por su teléfono…);
   - vaciar: la fila queda (el hilo, el pedido del negocio, las cifras) sin lo que la persona escribió o subió (reseñas, publicaciones, comentarios,
     mensajes, direcciones, sesiones, llaves, tokens de push, fotos);
   - seudonimizar: lo que la ley o el dinero piden guardar (pedidos, cobros, boletos, auditoría) queda ligado a la cuenta borrada: «Cuenta borrada»,
     sin nombre ni teléfono (el negocio ve «Cuenta borrada» en su panel);
   - sus negocios sin otro dueño quedan «sin reclamar» (L188) y su Pro termina; sus fotos salen del almacenamiento (Garage) después del commit
     (anotadas en media_deletions en la transacción; 0246); El Compa y Soporte se vacían con compa_purgar de 7i (soporte_purgar_casos,
     compa_purgar_conversaciones); las traducciones derivadas salen (L680);
   - users: teléfono vacío (el mismo número que vuelve es una cuenta nueva), status 'deleted'.
   Al final se comprueba con datos_purga_pendiente (lo que el mapa dice que se borra y todavía está) y purge_runs + purge_items lo anotan, tabla por
   tabla, sin el contenido. Lo corre el barrido (purgarVencidas) cada minuto. tl.purga = 'si' solo dentro de esta transacción. */

export type ResPurga = { cuenta: string; ok: boolean; filas: number; tablas: number; pendientes: number; negocios: number; fotos: number; fusionadas?: number };
type Q = Pick<PoolClient, "query">;

/* 28 nov (0238) · La marca de la purga completa: users.purged_at. La pone purgarCuenta en la MISMA transacción que anota la corrida completa
   (purge_runs.ok); una cuenta purgada conserva su delete_at y, sin la marca, el barrido de cada minuto leía TODAS las cuentas borradas de la historia y
   descartaba cada una contra purge_runs (medido con la carga: 100 000 purgadas y ninguna pendiente, p50 205 / p95 327 ms por vuelta, y crece con los
   años). Con ella el barrido lee solo las vencidas sin marca, por el índice parcial users_purga_pendiente_idx (0238). Las purgadas sin marca —las de
   antes de la 0238 y las que purgue la versión anterior de la app si vuelve a servir (no conoce la marca)— las marca esta función, por tandas de
   MARCA_TANDA en cada vuelta del barrido, con la fecha de su corrida completa: nunca una sentencia larga sobre users. Devuelve cuántas marcó.
   Guardián purgaConMarca. */
export const MARCA_TANDA = 1000;
export async function marcarPurgadas(tanda = MARCA_TANDA): Promise<number> {
  return (await db().query(
    `update users u set purged_at = x.at
       from (select v.id, (select max(p.finished_at) from purge_runs p where p.user_id = v.id and p.ok) as at from users v
              where v.delete_at is not null and v.delete_at <= now() and v.purged_at is null and v.status <> 'merged'
                and exists (select 1 from purge_runs p where p.user_id = v.id and p.ok)
              order by v.delete_at, v.id limit $1::int) x
      where u.id = x.id and u.purged_at is null`, [tanda])).rowCount ?? 0;
}

/* 22 dic (0556; decisión DE, 7) · Lo que está en curso. A los 30 días sale todo menos los datos de una operación aceptada que no ha terminado (operacion_viva:
   cada tipo con su tope): la base no cambia esas filas (purga_espera_vivo), la corrida queda incompleta y aquí se repite una vez al día (cuenta_con_vivo); al
   terminar, la siguiente vuelta la completa. Pasados vivo_tope_dias DESDE QUE SE PIDIÓ el borrado sale igual y los Admins reciben un aviso (una vez por
   cuenta) con cuántas seguían sin terminar, sin decir cuáles ni de quién. Una disputa abierta no detiene nada (DE, 6). Guardián parteQueSeVa. */
export async function avisarAlTope(cuenta: string): Promise<number> {
  const r = (await db().query<{ n: number; dias: number }>(`select vivo_al_tope($1::uuid) as n, cfg_int('vivo_tope_dias') as dias`, [cuenta])).rows[0]!;
  if (!r.n) return 0;
  const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id`)).rows;
  const { avisar } = await import("../avisos");
  let malos = equipo.length ? 0 : 1;
  for (const u of equipo) if ((await avisar(u.id, "purga_vivo_tope", { dias: String(r.dias), n: { es: r.n === 1 ? "1 operación" : `${r.n} operaciones`, en: r.n === 1 ? "1 operation" : `${r.n} operations` } },
    { href: `/admin/usuarios/${cuenta}?tab=privacidad`, ref: ["user", cuenta], unaVez: `purga_vivo_tope:${cuenta}` })) === false) malos++;
  if (malos) throw new Error(`purga_vivo_tope: el aviso al equipo no quedó (${malos})`);
  return r.n;
}

/* Las cuentas vencidas: el pedido + 30 días (la persona o el equipo) ya pasó, sin purga completa (sin la marca purged_at); una que falló espera una
   hora. Nunca alguien del equipo activo (se le quita el rol antes, en Sistema › Equipo). */
export async function purgarVencidas(max = 5): Promise<ResPurga[]> {
  // 27 nov (9t9, los barridos que no son de dinero, 2ª tanda) · Cada cuenta por su cuenta (lib/barrido-uno.ts): una purga que lanza (su transacción se
  // deshace y no deja purge_runs) no deja sin purgar a las de detrás; la tarea sale fallida diciendo cuál. Por tandas de `max` sin repetir en la corrida lo
  // ya visto (la que lanza vuelve a quedar primera y, con `max` así, ninguna otra se purgaba: D5 son 30 días), hasta `max` purgadas por corrida como antes.
  const U = await import("../barrido-uno"), B = new U.Fallos("datosPurga");
  // 28 nov · Primero, una tanda de las purgadas sin marca (si falla, se anota y la purga sigue). La consulta de abajo lee solo las vencidas SIN marca
  // (users_purga_pendiente_idx: su «where» es el de la 0238, palabra por palabra); «not exists … p.ok» queda para las purgadas sin marca que esta
  // tanda todavía no alcanzó.
  await B.uno("marca", () => marcarPurgadas());
  // 29 nov (0254) · Las fusionadas que la app anterior dejó sin purgar al purgar su cuenta (las señala la base; la tanda de arriba puede señalar más).
  await B.uno("fusionadas", () => purgarFusionadasSueltas());
  // 29 nov (0246) · Las fotos de purgas ya confirmadas que no salieron del almacén al terminar (el almacén no contestó, o el proceso se cayó entre el
  // commit y el borrado): su reintento, las más atrasadas primero. Si alguna sigue sin salir, la tarea sale fallida (Sistema › Tareas) y se reintenta.
  await B.uno("fotos", async () => { const r = await sacarAnotadas(null); if (r.fallidas) throw new Error(`${r.fallidas} foto(s) no salieron del almacén: se reintentan solas`); return r.hechas; });
  // 29 nov (0248) · La que pasa de purga_foto_alerta_intentos intentos avisa al equipo (una vez por foto) y su alerta se cierra sola cuando sale.
  await B.uno("fotosAlerta", () => alertarFotosAtascadas());
  // 19 dic (0489) · Las cuentas ya purgadas, con las reglas del mapa que cambiaron desde su purga (repasarPurgadas).
  await B.uno("repaso", () => repasarPurgadas());
  await B.uno("porPagar", () => avisarPorPagar());
  const out: ResPurga[] = [];
  await U.porTandas(B, max, async (vistos) => out.length >= max ? [] : (await db().query<{ id: string }>(
    `select u.id::text from users u
      where u.delete_at is not null and u.delete_at <= now() and u.purged_at is null and u.status <> 'merged'
        and not exists (select 1 from purge_runs p where p.user_id = u.id and (p.ok or p.finished_at > now() - interval '1 hour'))
        and not (exists (select 1 from purge_runs p where p.user_id = u.id and p.finished_at > now() - interval '1 day') and cuenta_con_vivo(u.id))
        and not (exists (select 1 from purge_runs p where p.user_id = u.id and p.finished_at > now() - interval '1 day') and cuenta_con_dinero(u.id)) -- S-115 (1174, 1343)
        and not derechos_retiene_cuenta(u.id) -- 24 dic (1227) · algo suyo lo guarda un aviso de derechos de autor con el caso abierto: espera a que se cierre
        and not exists (select 1 from staff_members s where s.user_id = u.id and s.status = 'active')
        and not (u.id = any($2::uuid[]))
      order by u.delete_at, u.id limit $1`, [max, vistos])).rows, (x) => `cuenta ${x.id}`, async (x) => {
    if (out.length >= max) return;
    // 9l · «Tu cuenta se borró» (L1547): después de la purga la cuenta ya no tiene teléfono; el aviso va al número de ANTES como SMS a un teléfono (cifrado
    // en phone_messages, que ahora se vacía a retener_sms_dias). Una vez: solo cuando esta corrida dejó la purga completa.
    const a = (await db().query<{ tel: string | null; city: string | null; lang: string }>(`select phone as tel, home_city_id as city, coalesce(lang, 'es') as lang from users where id = $1::uuid`, [x.id])).rows[0];
    await B.uno(`tope ${x.id}`, () => avisarAlTope(x.id)); // si el aviso falla, la tarea lo dice y la purga sigue
    const r = await purgarCuenta(x.id);
    out.push(r);
    if (r.ok && a?.tel) await (await import("../avisos")).avisarTelefono(a.tel, "cuenta_borrada", {}, { ref: ["user", x.id], city: a.city, en: a.lang === "en" }).catch(() => undefined);
    // 29 nov (0254) · `clave`: lo visto es la id (va a $2::uuid[]). Sin ella, lo visto era «cuenta <id>»: con una tanda llena y una cuenta que lanzó, la
    // tanda siguiente fallaba al leer («cuenta …» no es un uuid) y la vuelta entera salía con ese error. Guardián barridoUnoPorUno (porTandas con su clave).
  }, { clave: (x) => x.id });
  B.fin();
  return out;
}

/* S-115 (1343) · El dinero que se le va a pagar a quien borró su cuenta no guarda su teléfono para siempre: a los 14 días lo ve el equipo de dinero, una alerta por cuenta. Al pagarle se
   cierra sola; si no se le puede pagar, el equipo la cierra con su motivo y el teléfono sale en la siguiente vuelta. */
async function avisarPorPagar(): Promise<number> {
  const A = await import("../dinero-alertas"), { usd } = await import("../dinero-comun");
  const L = (await db().query<{ id: string; city: string | null; monto: number }>(
    `select x.id::text, x.city, x.monto from (select u.id, coalesce(u.home_city_id, (select b.city_id from driver_balances b where b.user_id = u.id limit 1), (select r.city_id from business_referrals r where r.promoter_user_id = u.id limit 1)) as city, cuenta_por_pagar(u.id)::int as monto from users u
      where u.delete_at is not null and u.delete_at <= now() - interval '14 days' and u.purged_at is null and u.status = 'deleted' and u.phone is not null and cuenta_por_pagar(u.id) > 0
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'por-pagar:' || u.id
          and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') <> 'resuelta_sola') order by u.delete_at limit 50) x`)).rows;
  for (const x of L) await A.alertarOReabrir("refund_stuck", `por-pagar:${x.id}`, { monto: x.monto, ciudad: x.city, detalle: {
    es: `Una cuenta que se borró tiene ${usd(x.monto)} por cobrar (entregas o un premio) desde hace más de 14 días. Guardamos solo su teléfono para pagarle. Págale, o cierra esta alerta con el motivo: al cerrarla, su teléfono se borra.`,
    en: `A deleted account has ${usd(x.monto)} still to be paid (deliveries or a reward) for over 14 days. We keep only the phone number to pay them. Pay them, or close this alert with the reason: closing it deletes the phone number.` } });
  const S = (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a where a.kind = 'refund_stuck' and a.subject_id like 'por-pagar:%' and alerta_dinero_abierta(a.id) and cuenta_por_pagar(uuid_o_nulo(substr(a.subject_id, 11))) = 0 order by a.id limit 50`)).rows;
  for (const x of S) await A.cerrarAlertaSola("refund_stuck", x.s, { es: "Ya no queda nada por pagarle", en: "Nothing is left to pay" });
  return L.length;
}

/* Una foto que la purga saca del almacén: la url de su fila ANTES de vaciarla (de ella sale la llave), su ancho, sus variantes y la copia de la revisión. */
export type FotoFuera = { url: string; w: number | null; var_widths: number[] | null; rev_llave: string | null };

/* 29 nov (0246; LAUNCH 9b «Fusión 0244: lo que dejó la tercera revisión de Fable») · Las fotos de la persona que la purga saca del almacenamiento (el
   archivo; la fila la vacía el mapa). Las del negocio no: el negocio sigue (sin reclamar) con sus fotos. Se leen DENTRO de la transacción de la purga,
   bajo su candado y con la cuenta todavía vencida, antes de vaciar sus filas (purgarUna); se anotan en media_deletions con su corrida y salen del
   almacén DESPUÉS del commit (sacarAnotadas › fotosFuera). Antes salían antes de la transacción: si la persona restauraba su cuenta entre la
   comprobación previa y el candado, perdía sus fotos (y las de sus fusionadas) sin purga. Guardián fotosDespuesDelCommit.
   22 dic (P-2, 0543) · La foto de un encargo vivo no sale: espera a que termine (su fila tampoco se vacía: media_encargo_purga) y la purga se repite. */
export async function fotosDe(c: Q, cuenta: string, donde: string | null): Promise<(FotoFuera & { id: string })[]> {
  return (await c.query<FotoFuera & { id: string }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — fragmentos de data_map: solo los escribe la semilla, validados por scripts/datos/mapa.mjs y mapa(); nombres por ident()
    `select x.id::text, x.url, x.w, x.var_widths, x.rev_llave from media x
      where x.purged_at is null and x.url not in ('borrada', 'privado/borrada') and x.url !~ '^https?://'
        and not (x.owner_kind = 'line' and exists (select 1 from operation_line_encargo_fotos_vivas(x.id)))
        and not retencion_espera(x.id) -- S-47 · espera a su copia aparte (el disparador de media dice lo mismo de su fila)
        and ((x.uploaded_by = $1::uuid and (${donde ?? "true"}))
          or (x.owner_kind = 'com_post' and x.owner_id = any (array(select p.id::text from com_posts p where p.author_user_id = $1::uuid)))
          or (x.owner_kind = 'user' and x.owner_id = $1::text))
      order by x.id`, [cuenta])).rows;
}

/* Las fotos fuera del almacenamiento, DESPUÉS del commit de su purga (o en el reintento del barrido). Lanza al primer fallo: quien llama
   (sacarAnotadas) lo anota en su fila y el barrido la reintenta. `anotarAncho`: guarda el ancho de la maestra leído aquí (media_deletions.w) ANTES de
   borrarla; si lanza, no se borra nada en este intento. */
export async function fotosFuera(F: FotoFuera[], anotarAncho?: (w: number) => Promise<void>): Promise<number> {
  if (!F.length) return 0;
  const { borrarObjeto, mediosListos } = await import("../medios");
  if (!mediosListos()) throw new Error("purga: el almacenamiento de fotos no está configurado (las fotos tienen que salir del almacén)");
  // Fotos a la medida: con la maestra salen sus variantes WebP (n/<uuid>.w<ancho>.webp), todas las que pueden existir. Primero la maestra y
  // después las variantes: si el barrido las está generando en ese momento, al terminar ve que la maestra ya no está y las saca él
  // (lib/fotos-variantes.ts guardarVariantes). Guardián fotosConVariantes.
  // 23 nov · La carrera con el barrido: si la fila no sabe el ancho de la maestra (w nulo) y el barrido está guardando sus variantes en este momento
  // (ya miró que la maestra sigue), la del ancho de la maestra no estaba en la lista y quedaba huérfana. Se lee el ancho ANTES de borrar la maestra
  // (anchoDeMaestra; sin maestra, null y quedan las fijas). Guardián almacenPrivadoSinQuinientos; prueba fot9uprivadas.
  // 29 nov (0248; LAUNCH 9b «Fusión 0246: lo que dejó la cuarta revisión de Fable», M1) · Y el reintento: si este intento borra la maestra y falla
  // antes de terminar con sus variantes, el siguiente ya no la encuentra y sin su ancho la variante de ese ancho quedaba en el almacén con la fila
  // hecha. El ancho leído se guarda en su fila (anotarAncho → media_deletions.w) ANTES de borrar la maestra; un almacén que no contesta al leerla
  // lanza (anchoDeMaestra) y no se borra nada. Guardián fotosDespuesDelCommit; prueba fusion9b.
  const { clavesVariantes, anchoDeMaestra } = await import("../fotos-variantes");
  // F3 · media.url puede ser /medios/<llave>, una llave privado/… o la ruta con permiso de una foto de destino privado (/api/medios/privada/<uuid> →
  // privado/o/<uuid>.jpg, con sus variantes privadas): llaveDeUrl da la llave de cada una.
  const { llaveDeUrl } = await import("../fotos-privadas");
  // s1 (0311) · Cloudflare guarda /medios/n/ un año: cada dirección pública (la maestra y TODAS sus variantes) queda anotada ANTES de borrar y se le
  // pide al borde que la suelte DESPUÉS (lib/borde.ts; el barrido reintenta). Lo privado no se anota (nunca se sirve por /medios/). Guardián bordeSueltaLoBorrado.
  const { encolarBorde, purgarBordeYa } = await import("../borde");
  for (const f of F) {
    const clave = llaveDeUrl(f.url);
    if (!clave) continue;
    const borde = await encolarBorde([clave, ...clavesVariantes(clave, f.w, f.var_widths)], "cuenta");
    if (f.w == null && clavesVariantes(clave).length) {
      f.w = await anchoDeMaestra(clave);
      if (f.w != null && anotarAncho) await anotarAncho(f.w);
    }
    await borrarObjeto(clave);
    for (const v of clavesVariantes(clave, f.w, f.var_widths)) await borrarObjeto(v);
    // Revisión automática (decisión AJ): una foto retenida, rechazada u oculta vive en la llave privada (privado/rev/<uuid>.jpg): sale también.
    // borde: privado — f.rev_llave es la copia de revisión, en privado/rev/ (llaveRevision): nunca se sirve por /medios/.
    if (f.rev_llave) await borrarObjeto(f.rev_llave);
    // La del ancho leído aquí (w nulo en la fila: la carrera con el barrido de variantes) se anota al final; las demás ya estaban (encolarBorde las reusa).
    purgarBordeYa([...borde, ...(f.w != null ? await encolarBorde(clavesVariantes(clave, f.w, f.var_widths), "cuenta") : [])]);
  }
  return F.length;
}

/* 29 nov (0246) · La cola de lo anotado (media_deletions): cada foto sale del almacén por su cuenta (fotosFuera); la que sale queda hecha (done_at, un
   estado: nada se borra), la que falla queda con su error y su próximo intento (5 min por intento, hasta 1 h) y el barrido de la purga la reintenta.
   `ids`: las que anotó una purga recién confirmada (purgarCuenta, en el acto); null: las que esperan su intento (el barrido), de FOTOS_TANDA en
   FOTOS_TANDA, las más atrasadas primero, por media_deletions_pendientes_idx. Un fallo de una foto no detiene a las demás.
   29 nov (0250; revisión de Fable de 415550c) · Un archivo que otra fila VIVA usa no sale (archivoEnUso): la fila de la purga queda hecha con shared_at
   (no se reintenta) y Privacidad la cuenta aparte. Pasaba: la foto de la galería del negocio copiada en una novedad (lib/novedades.ts: otra fila de
   media, 'post', con la MISMA url y uploaded_by de quien la publicó) entraba en fotosDe de esa persona y su purga borraba el archivo de la galería
   (otra cuenta, la fila del negocio viva). Se mira aquí, después del commit (la fila de la persona ya está vaciada: solo cuentan las demás), y no en la
   transacción: así vale también para lo que anotó antes una versión anterior. Prueba huerf9b (2b); guardián purgaNoSacaLoCompartido. */
export const FOTOS_TANDA = 200;
/* ¿Otra fila VIVA (sin purgar) usa este archivo? La de su nombre (la id del archivo, por su llave primaria) o una copia por url (media_url_ajena_idx,
   con su mismo predicado), como el barrido de huérfanas. `url` es la de la fila ANTES de vaciarla (media_deletions.url). */
const UUID_URL = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
export async function archivoEnUso(url: string): Promise<boolean> {
  const uuid = UUID_URL.exec(url)?.[0] ?? null;
  return (await db().query<{ x: boolean }>(
    `select exists (select 1 from media where id = $2::uuid and url = $1 and purged_at is null)
         or exists (select 1 from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 and purged_at is null) as x`, [url, uuid])).rows[0]?.x === true;
}
export async function sacarAnotadas(ids: string[] | null, tanda = FOTOS_TANDA): Promise<{ hechas: number; fallidas: number; compartidas: number }> {
  const L = ids
    ? (await db().query<FotoFuera & { cola: string }>(`select id::text as cola, url, w, var_widths, rev_llave from media_deletions where id = any ($1::bigint[]) and done_at is null order by id`, [ids])).rows
    : (await db().query<FotoFuera & { cola: string }>(`select id::text as cola, url, w, var_widths, rev_llave from media_deletions where done_at is null and next_at <= now() order by next_at, id limit $1::int`, [tanda])).rows;
  let hechas = 0, fallidas = 0, compartidas = 0;
  for (const f of L) {
    try {
      // 29 nov (0250) · Otra fila viva usa el archivo (una copia por url): no sale del almacén; la fila de la purga queda hecha y lo dice.
      if (await archivoEnUso(f.url)) {
        // 30 nov (revisión de Fable de 377d59e, 1) · Su copia de revisión no la usa la otra fila (esa usa el archivo público): sale por sacarCopiaRevision
        // (bajo su candado; solo si ninguna fila viva la nombra ni la muestra y lo último que se decidió de esa foto es rechazarla u ocultarla). Si no sale
        // ahora, el barrido de huérfanas la vuelve a mirar. Antes quedaba para siempre: contenido rechazado de una cuenta purgada.
        const rev = f.rev_llave ? /^privado\/rev\/([0-9a-f-]{36})\.jpg$/.exec(f.rev_llave) : null;
        if (rev) await (await import("../fotos-revision-copia")).sacarCopiaRevision(rev[1]!);
        await db().query(`update media_deletions set shared_at = now(), done_at = now(), last_error = null where id = $1::bigint and done_at is null`, [f.cola]);
        compartidas++;
        continue;
      }
      // 29 nov (0248, M1) · El ancho de la maestra queda en su fila antes de borrarla: el reintento lo tiene aunque la maestra ya no esté.
      await fotosFuera([f], async (w) => { await db().query(`update media_deletions set w = $2::int where id = $1::bigint and w is null and done_at is null`, [f.cola, w]); });
      await db().query(`update media_deletions set done_at = now(), last_error = null where id = $1::bigint and done_at is null`, [f.cola]);
      hechas++;
    } catch (e) {
      fallidas++;
      await db().query(`update media_deletions set attempts = least(attempts + 1, 30000), last_error = $2::text, next_at = now() + least(attempts + 1, 12) * interval '5 minutes'
                         where id = $1::bigint and done_at is null`, [f.cola, String((e as Error)?.message ?? e).slice(0, 300)]).catch(() => undefined);
    }
  }
  return { hechas, fallidas, compartidas };
}

/* 29 nov (0248; LAUNCH 9b «Fusión 0246: lo que dejó la cuarta revisión de Fable», M2) · Las fotos que no salen del almacén. La purga queda completa
   (purge_runs.ok, users.purged_at) aunque una foto anotada no haya salido todavía: lo que el mapa borra ya se borró y la foto se reintenta sola. Pero
   una que falla siempre se reintentaba sin fin (cada hora) y solo lo decía Sistema › Tareas. Ahora, en cada vuelta del barrido de la purga:
   (1) la foto que pasa de purga_foto_alerta_intentos intentos (Configuración › Retención; 10 de fábrica, unas 4 h 35 min de reintentos) se liga a la
       alerta ABIERTA de su corrida (media_deletion_alerts, una sola abierta por corrida: la crea si no hay). UNA alerta por corrida, no por foto (revisión
       de Fable de 0970db4): con el almacén caído y una cuenta de 800 fotos, un aviso por Admin y no 800 (ni otros 800 al volver);
   (2) la alerta abierta sin aviso avisa a cada Admin activo UNA vez (purga_fotos_atascadas: cuántas fotos, desde cuántos intentos y el CÓDIGO del último
       error: el texto del almacén puede traer la llave del objeto y solo lo ve Privacidad), con el enlace a Usuarios 360° › Privacidad de su cuenta;
       notified_at solo si el aviso quedó a TODOS: si a uno no le quedó, o no hay ningún Admin activo, lanza (el registro lo dice) y la vuelta siguiente lo
       reintenta sin repetirlo a quien ya lo tiene (unaVez por alerta). Las que se atascan después, con la alerta ya avisada, se le suman sin otro aviso;
   (3) la abierta sin ninguna foto pendiente se cierra sola (closed_at; sin aviso de cierre si nunca se pudo avisar);
   (4) la cerrada sin su aviso de cierre avisa una vez (purga_fotos_salieron) y anota close_notified_at, con la misma regla que (2).
   Por corrida (no por cuenta) para no sumar otra columna que apunte a una persona: la cuenta sale de su corrida. Las abiertas, por
   media_deletion_alerts_abierta_idx; las cerradas sin aviso, por media_deletion_alerts_cierre_idx; las fotos pendientes de cada una, por
   media_deletions_alerta_idx. Cada corrida y cada alerta por su cuenta (lib/barrido-uno.ts). Guardián fotosDespuesDelCommit.
   Corre SOLO dentro del barrido central (purgarVencidas, desde lib/barrido.ts, que toma su candado: nunca dos vueltas a la vez). Fuera de él, una vuelta
   podría ligar una foto a una alerta mientras otra la cierra (la llave foránea no las pone en fila) y esa foto quedaría sin aviso: no se llama desde otro
   sitio (revisión de Fable de 1c6c077). */
export const ALERTA_TANDA = 50;
const cuantasFotos = (n: number) => ({ es: n === 1 ? "1 foto" : `${n} fotos`, en: n === 1 ? "1 photo" : `${n} photos` });
/* Lo que el aviso dice del último error: solo su código («almacenamiento 503»), nunca el texto que contestó el almacén. */
export const codigoDeError = (e: string | null) => /^almacenamiento \d{3}\b/.exec(e ?? "")?.[0] ?? { es: "otro (míralo en Privacidad)", en: "other (see it in Privacy)" };
export async function alertarFotosAtascadas(tanda = ALERTA_TANDA): Promise<{ abiertas: number; cerradas: number }> {
  const U = await import("../barrido-uno"), B = new U.Fallos("fotosAlerta");
  // (1) Las atascadas sin alerta, a la abierta de su corrida (en una transacción por corrida: la alerta y sus fotos juntas).
  const C = (await db().query<{ run: string }>(
    `select distinct d.run_id::text as run from media_deletions d
      where d.done_at is null and d.alert_id is null and d.attempts >= cfg_int('purga_foto_alerta_intentos') order by 1 limit $1::int`, [tanda])).rows;
  await B.cada(C, (x) => `corrida ${x.run}`, (x) => tx(async (c) => {
    await c.query(`insert into media_deletion_alerts (run_id) values ($1::bigint) on conflict (run_id) where closed_at is null do nothing`, [x.run]);
    await c.query(`update media_deletions set alert_id = (select a.id from media_deletion_alerts a where a.run_id = $1::bigint and a.closed_at is null)
                    where run_id = $1::bigint and done_at is null and alert_id is null and attempts >= cfg_int('purga_foto_alerta_intentos')`, [x.run]);
  }));
  // (3) Las abiertas sin ninguna pendiente se cierran solas (la que nunca avisó, sin aviso de cierre). ANTES de leer las que hay que avisar (revisión
  // de Fable de 1c6c077): así una alerta cuya última foto salió no se avisa como «atascada» ya cerrada.
  await db().query(
    `update media_deletion_alerts a set closed_at = now(), close_notified_at = case when a.notified_at is null then now() end
      where a.closed_at is null and not exists (select 1 from media_deletions d where d.alert_id = a.id and d.done_at is null)`);
  // (2) Las abiertas sin aviso: un aviso por alerta a cada Admin.
  const A = (await db().query<{ id: string; cuenta: string; n: number; intentos: number; error: string | null }>(
    `select a.id::text, p.user_id::text as cuenta, count(d.id)::int as n, min(d.attempts)::int as intentos, (array_agg(d.last_error order by d.attempts desc, d.id))[1] as error
       from media_deletion_alerts a join purge_runs p on p.id = a.run_id join media_deletions d on d.alert_id = a.id and d.done_at is null
      where a.closed_at is null and a.notified_at is null group by a.id, p.user_id order by a.id limit $1::int`, [tanda])).rows;
  // (4) Las cerradas sin su aviso de cierre.
  const Z = (await db().query<{ id: string; cuenta: string; n: number }>(
    `select a.id::text, p.user_id::text as cuenta, (select count(*)::int from media_deletions d where d.alert_id = a.id) as n
       from media_deletion_alerts a join purge_runs p on p.id = a.run_id
      where a.closed_at is not null and a.close_notified_at is null order by a.id limit $1::int`, [tanda])).rows;
  let abiertas = 0, cerradas = 0;
  if (A.length || Z.length) {
    const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id`)).rows;
    const { avisar } = await import("../avisos");
    const aTodos = async (tpl: string, v: Record<string, string | { es: string; en: string }>, cuenta: string, ref: string, unaVez: string) => {
      if (!equipo.length) throw new Error(`${tpl}: no hay ningún Admin activo a quien avisar; la alerta queda sin aviso y se reintenta en la vuelta siguiente`);
      let malos = 0;
      for (const u of equipo) if ((await avisar(u.id, tpl, v, { href: `/admin/usuarios/${cuenta}?tab=privacidad`, ref: ["media_deletion_alert", ref], unaVez })) === false) malos++;
      if (malos) throw new Error(`${tpl}: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);
    };
    await B.cada(A, (x) => `avisar ${x.id}`, async (x) => {
      await aTodos("purga_fotos_atascadas", { fotos: cuantasFotos(x.n), intentos: String(x.intentos), error: codigoDeError(x.error) }, x.cuenta, x.id, `purga_fotos:${x.id}`);
      if ((await db().query(`update media_deletion_alerts set notified_at = now(), media_n = $2::int where id = $1::bigint and notified_at is null and closed_at is null`, [x.id, x.n])).rowCount) abiertas++;
    });
    await B.cada(Z, (x) => `cerrar ${x.id}`, async (x) => {
      await aTodos("purga_fotos_salieron", { fotos: cuantasFotos(x.n) }, x.cuenta, x.id, `purga_fotos_salieron:${x.id}`);
      if ((await db().query(`update media_deletion_alerts set close_notified_at = now() where id = $1::bigint and close_notified_at is null`, [x.id])).rowCount) cerradas++;
    });
  }
  B.fin();
  return { abiertas, cerradas };
}

/* Un paso del mapa, por partes de purga_lote filas (ctid) hasta terminar. Devuelve cuántas filas tocó. */
async function paso(c: PoolClient, f: FilaMapa, cuenta: string, tel: string | null, lote: number): Promise<number> {
  if (f.por_sql) return pasoPorPadre(c, f, cuenta, lote);
  const T = ident(f.tabla), K = ident(f.columna), donde = f.donde_sql ?? "true";
  const valor = f.rol === "telefono" ? tel : cuenta;
  if (valor == null) return 0;
  const tipo = f.rol === "telefono" ? "text" : "uuid";
  // Lo derivado (el último mensaje de una conversación) lo vacía la base: la app no escribe derivados.
  if (f.derivados) return (await c.query<{ n: number }>(`select datos_vaciar_derivados($1::uuid) as n`, [cuenta])).rows[0]!.n;
  let total = 0;
  for (;;) {
    const r = f.accion === "borrar"
      // nosemgrep: tolatino-sql-con-texto-interpolado — fragmentos de data_map: solo los escribe la semilla, validados por scripts/datos/mapa.mjs y mapa(); nombres por ident()
      ? await c.query(`delete from ${T} where ctid in (select ctid from ${T} where ${K} = $1::${tipo} and (${donde}) limit $2::int)`, [valor, lote])
      // nosemgrep: tolatino-sql-con-texto-interpolado — fragmentos de data_map: solo los escribe la semilla, validados por scripts/datos/mapa.mjs y mapa(); nombres por ident()
      : await c.query(`update ${T} set ${f.set_sql} where ctid in (select ctid from ${T} where ${K} = $1::${tipo} and (${donde}) and (${f.pendiente_sql ?? "true"}) limit $2::int)`, [valor, lote]);
    total += r.rowCount ?? 0;
    if ((r.rowCount ?? 0) < lote || !f.pendiente_sql && f.accion !== "borrar") break;
  }
  return total;
}

/* 19 dic (0490) · Una regla «por padre» (la tabla no tiene columna de persona; mapa.ts › POR_SQL): vacía lo que dice su set en las filas cuyo padre es
   de la cuenta, por partes de purga_lote filas (ctid), hasta que no quede nada pendiente. La fila se queda. */
async function pasoPorPadre(c: PoolClient, f: FilaMapa, cuenta: string, lote: number): Promise<number> {
  const T = ident(f.tabla);
  if (!f.por_sql || f.accion !== "vaciar" || !f.set_sql || !f.pendiente_sql) throw new Error(`purga: ${f.tabla}.${f.columna} no es una regla «por padre»`);
  let total = 0;
  for (;;) {
    // nosemgrep: tolatino-sql-con-texto-interpolado — fragmentos de data_map: solo los escribe la semilla, validados por scripts/datos/mapa.mjs y mapa() (POR_SQL); nombres por ident()
    const r = await c.query(`update ${T} set ${f.set_sql} where ctid in (select ctid from ${T} where (${f.por_sql}) and (${f.pendiente_sql}) limit $2::int)`, [cuenta, lote]);
    total += r.rowCount ?? 0;
    if ((r.rowCount ?? 0) < lote) break;
  }
  return total;
}

/* 19 dic (0489) · El repaso de las cuentas YA purgadas cuando cambia lo que una regla del mapa escribe (p. ej. las claves «quita:» de
   operations.details y service_requests.form). Esas cuentas tienen purged_at y su corrida completa, así que purgarCuenta no vuelve a pasar por ellas.
   Por regla (tabla.columna) se guarda en purga_repaso la huella de su set_sql y pendiente_sql; las que cambiaron (o no tienen fila) se repasan desde
   el principio, en orden de id, REPASO_TANDA cuentas por vuelta del barrido. Cada cuenta va en su transacción corta, con el mismo candado que la purga
   («purga:<id>»), tl.purga, acceso de sistema y lock_timeout de 2 s; aplica paso() (idempotente: solo filas suyas con algo pendiente, por user_id y
   ctid). Solo las reglas de persona que vacían o seudonimizan columnas: nunca las del teléfono, los derivados, fotos, El Compa, traducciones ni users
   (esas siguen su propio camino). Un candado que vence termina la vuelta: esa cuenta se repite en la siguiente. Al llegar al final, hecho_at. */
export const REPASO_TANDA = 50;
const REPASABLE = (f: FilaMapa) => f.rol === "persona" && (f.accion === "vaciar" || f.accion === "seudonimizar") && !!f.set_sql && !!f.pendiente_sql
  && !f.derivados && f.fn !== "fotos" && f.fn !== "compa" && f.fn !== "traducciones" && f.tabla !== "users";
export async function repasarPurgadas(tanda = REPASO_TANDA): Promise<number> {
  const M = (await mapa()).filter(REPASABLE);
  if (!M.length) return 0;
  const claves = M.map((f) => `${f.tabla}.${f.columna}`);
  // Las reglas que cambiaron vuelven a empezar (su huella nueva, sin avance).
  await db().query(
    `insert into purga_repaso (regla, version, desde, hecho_at)
     select d.tabla || '.' || d.columna, md5(coalesce(d.set_sql, '') || '|' || coalesce(d.pendiente_sql, '') || coalesce('|' || d.por_sql, '')), null, null from data_map d
      where d.tabla || '.' || d.columna = any($1::text[])
     on conflict (regla) do update set version = excluded.version, desde = null, hecho_at = null, updated_at = now()
      where purga_repaso.version is distinct from excluded.version`, [claves]);
  const P = (await db().query<{ regla: string; desde: string | null }>(
    `select regla, desde::text from purga_repaso where regla = any($1::text[]) and hecho_at is null`, [claves])).rows;
  if (!P.length) return 0;
  const enRepaso = new Set(P.map((x) => x.regla)), R = M.filter((f) => enRepaso.has(`${f.tabla}.${f.columna}`));
  // Todas las reglas en repaso avanzan juntas desde la más atrasada (paso() no toca lo que ya no tiene pendiente).
  const desde = P.some((x) => x.desde == null) ? null : P.map((x) => x.desde!).sort()[0]!;
  const U = (await db().query<{ id: string }>(
    `select u.id::text from users u where u.purged_at is not null and ($1::uuid is null or u.id > $1::uuid) order by u.id limit $2::int`, [desde, tanda])).rows;
  let hechas = 0;
  for (const u of U) {
    try {
      await tx(async (c) => {
        await c.query(`set local lock_timeout = '2s'`);
        await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`purga:${u.id}`]);
        await ponerAcceso(c, { sistema: "purga" });
        await c.query(`select set_config('tl.purga', 'si', true)`);
        const lote = (await c.query<{ n: number }>(`select cfg_int('purga_lote') as n`)).rows[0]!.n;
        for (const f of R) await paso(c, f, u.id, null, lote);
        await c.query(`update purga_repaso set desde = $2::uuid, updated_at = now() where regla = any($1::text[])`, [[...enRepaso], u.id]);
      });
      hechas++;
    } catch (e) {
      if ((e as { code?: string })?.code === "55P03") break; // el candado venció: la cuenta se repite en la siguiente vuelta
      throw e;
    }
  }
  if (U.length < tanda && hechas === U.length) await db().query(`update purga_repaso set hecho_at = now(), updated_at = now() where regla = any($1::text[]) and hecho_at is null`, [[...enRepaso]]);
  return hechas;
}

/* Sus negocios: si tiene otro dueño activo, solo sale ella; si no, el negocio queda sin dueño («sin reclamar», L188): nadie entra a su panel
   hasta que alguien lo reclame, y su Pro termina (no hay quién pague). */
async function negociosSinDueno(c: PoolClient, cuenta: string): Promise<number> {
  const B = (await c.query<{ id: string }>(
    `select m.business_id as id from business_members m
      where m.user_id = $1::uuid and m.kind = 'owner' and m.status = 'active'
        and not exists (select 1 from business_members o where o.business_id = m.business_id and o.kind = 'owner' and o.status = 'active' and o.user_id is distinct from $1::uuid)`, [cuenta])).rows;
  for (const b of B) {
    await c.query(`update subscriptions set status = 'ended', ended_at = coalesce(ended_at, now()), next_attempt_at = null, updated_at = now()
                    where business_id = $1 and status in ('trial', 'active', 'past_due', 'courtesy', 'canceling')`, [b.id]);
  }
  return B.length;
}

/* 29 nov (0244; LAUNCH 9b «Lo que se queda en la fusionada es contenido público vivo en una cuenta que ya no entra») · Con la cuenta se purgan sus
   cuentas fusionadas, en cadena (fusionadas_en, por users_fusionadas_idx): lo que se quedó en una fusionada (la reseña a su propio negocio, lo que
   apuntaba a la cuenta que quedó, lo que no se mueve: puntos, boletos, mensajes…) es de la misma persona y se borra con ella. Cada fusionada, por el
   MISMO camino que la cuenta (purgarUna: el mapa, sus fotos anotadas, su corrida y su marca), en la misma transacción y primero; una ya purgada no se
   repite. Lo que quede pendiente en una fusionada cuenta en la corrida de la cuenta: sin todo completo, ninguna lleva la marca de la cuenta y el
   barrido la repite. Guardián fusionSigueALaPersona.
   29 nov (0246) · Las fotos (de la cuenta y de sus fusionadas) ya no salen del almacén antes de la transacción: se leen bajo el candado, con la cuenta
   todavía vencida, se anotan con su corrida (media_deletions) y salen DESPUÉS del commit. Si alguien la restauró en el último momento, la transacción
   no hace nada y ninguna foto se pierde; si una foto no sale del almacén, queda anotada y el barrido la reintenta. Guardián fotosDespuesDelCommit. */
/* Los traspasos vivos en los que está la cuenta (o una fusionada en ella), como quien lo da o quien lo aceptó: se cierran con su cambio y su caso. Quedan el estado y las
   fechas; el teléfono sale de la fila. Devuelve a quién avisar: la otra persona. */
async function traspasosDe(c: PoolClient, cuenta: string): Promise<{ uid: string; negocio: string; nombre: string }[]> {
  await ponerAcceso(c, { sistema: "purga" });
  const V = (await c.query<{ id: string; negocio: string }>(
    `select t.id::text, t.business_id as negocio from negocio_traspasos t where t.status in ('offered', 'accepted')
        and (t.from_user = any (array(select $1::uuid union all select f.id from fusionadas_en($1::uuid) f)) or t.to_user = any (array(select $1::uuid union all select f.id from fusionadas_en($1::uuid) f))) order by t.id`, [cuenta])).rows;
  // Y los ofrecidos a su teléfono que nadie aceptó: vencen sin decirle a nadie que ahí había una cuenta (el dueño los ve como cualquier otro que venció).
  const tel = (await c.query<{ t: string | null }>(`select phone as t from users where id = $1::uuid`, [cuenta])).rows[0]?.t ?? null;
  const O = tel ? (await c.query<{ id: string; negocio: string }>(`select t.id::text, t.business_id as negocio from negocio_traspasos t where t.status = 'offered' and t.to_phone_hash = $1 order by t.id`, [(await import("../cifrado")).huella(tel)])).rows : [];
  if (!V.length && !O.length) return [];
  const { cerrarTraspaso, tomarTraspasos } = await import("../negocio-cambios");
  await tomarTraspasos(c, [...V, ...O].map((x) => x.negocio));
  await ponerAcceso(c, { sistema: "purga" });
  for (const t of O) if ((await c.query(`select 1 from negocio_traspasos where id = $1::bigint and status = 'offered'`, [t.id])).rowCount) await cerrarTraspaso(c, { id: t.id, estado: "expired", actor: { kind: "system", id: null }, razon: "vencio" });
  const out: { uid: string; negocio: string; nombre: string }[] = [];
  for (const t of V) {
    const x = await cerrarTraspaso(c, { id: t.id, estado: "canceled", actor: { kind: "system", id: null }, razon: "cuenta_borrada" });
    for (const u of x ? [x.de, x.a] : []) if (u && u !== cuenta) out.push({ uid: u, negocio: x!.negocio, nombre: x!.nombre });
  }
  await ponerAcceso(c, { sistema: "purga" });
  return out;
}
export async function purgarCuenta(cuenta: string): Promise<ResPurga> {
  const u = (await db().query<{ phone: string | null; city: string | null; delete_at: string | null; is_test: boolean }>(
    `select phone, home_city_id as city, delete_at, is_test from users where id = $1::uuid`, [cuenta])).rows[0];
  if (!u?.delete_at || new Date(u.delete_at).getTime() > Date.now()) throw new Error("purga: esa cuenta no está vencida");
  const M = await mapa();
  const inicio = new Date();
  let avisaTraspasos: { uid: string; negocio: string; nombre: string }[] = [];
  const { conTraspasos } = await import("../negocio-cambios");
  const vuelta = async () => {
  const r = await tx(async (c): Promise<ResPurga & { cola: string[] }> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`purga:${cuenta}`]);
    await ponerAcceso(c, { sistema: "purga" }); // E5 · la purga recorre también las tablas con RLS (papeles y antecedentes del repartidor)
    // Sus traspasos sin aplicar se cierran primero: sus candados (caso → cambio → negocio → traspaso) van antes que el de la cuenta. Si la cuenta ya no se purga, se deshace.
    await c.query("savepoint traspasos");
    const T = await traspasosDe(c, cuenta);
    // La cuenta sigue vencida (nadie la restauró en el último momento) y sin purga completa.
    const v = (await c.query(`select 1 from users where id = $1::uuid and delete_at <= now() and status <> 'merged'
                                and not exists (select 1 from purge_runs p where p.user_id = $1::uuid and p.ok) for update`, [cuenta])).rowCount;
    if (!v) { await c.query("rollback to savepoint traspasos"); return { cuenta, ok: false, filas: 0, tablas: 0, pendientes: 0, negocios: 0, fotos: 0, cola: [] }; }
    // Br-2 (1046) · Con un reporte de discriminación abierto (suyo o de una cuenta que se juntó con la suya) la cuenta espera: se borra en la pasada siguiente a cerrarlo.
    const espera = (await c.query<{ x: boolean }>(`select vivienda_reporto($1::uuid) or exists (select 1 from fusionadas_en($1::uuid) f where vivienda_reporto(f.id)) as x`, [cuenta])).rows[0]!.x;
    if (espera) { await c.query("rollback to savepoint traspasos"); return { cuenta, ok: false, filas: 0, tablas: 0, pendientes: 1, negocios: 0, fotos: 0, cola: [] }; }
    // 24 dic · Un aviso de derechos de autor pudo llegar entre elegirla y aquí: lo que guarda un caso abierto no se borra; el barrido la toma cuando se cierre.
    if ((await c.query<{ r: boolean }>(`select derechos_retiene_cuenta($1::uuid) as r`, [cuenta])).rows[0]?.r) { await c.query("rollback to savepoint traspasos"); return { cuenta, ok: false, filas: 0, tablas: 0, pendientes: 0, negocios: 0, fotos: 0, cola: [] }; }
    avisaTraspasos = T;
    await c.query(`select set_config('tl.purga', 'si', true)`);
    const lote = (await c.query<{ n: number }>(`select cfg_int('purga_lote') as n`)).rows[0]!.n;
    // Sus fusionadas sin purga completa, con candado, primero (fusionar ya no fusiona en una cuenta que se está borrando: ninguna llega a mitad).
    const F = (await c.query<{ id: string; city: string | null; is_test: boolean }>(
      `select x.id::text, x.home_city_id as city, x.is_test from users x
        where x.id = any (array(select f.id from fusionadas_en($1::uuid) f)) and x.purged_at is null
          and not exists (select 1 from purge_runs p where p.user_id = x.id and p.ok)
        order by x.id for update`, [cuenta])).rows;
    let otras = 0;
    const cola: string[] = [];
    for (const f of F) {
      const x = await purgarUna(c, M, lote, f.id, { phone: null, city: f.city, delete_at: null, is_test: f.is_test }, inicio);
      otras += x.pendientes; cola.push(...x.cola);
    }
    const x = await purgarUna(c, M, lote, cuenta, u, inicio, otras);
    return { ...x, fusionadas: F.length, cola: [...cola, ...x.cola] };
  });
  return r;
  };
  const r = await conTraspasos(vuelta);
  // La otra persona del traspaso que se cerró lo sabe, con la purga ya guardada.
  for (const x of avisaTraspasos) await (await import("../avisos")).avisar(x.uid, "traspaso_cerrado", { negocio: x.nombre }, { href: "/soporte", ref: ["business", x.negocio] }).catch(() => undefined);
  // 29 nov (0246) · Ya confirmada: sus fotos (y las de sus fusionadas) salen del almacén. La que no sale queda anotada con su error y el barrido la
  // reintenta (sacarAnotadas nunca deja una a medias en silencio); si ni siquiera se pudo leer la cola, todas esperan al barrido.
  const { cola, ...res } = r;
  if (cola.length) await sacarAnotadas(cola).catch((e) => console.error(`[purga] ${cuenta}: sus fotos esperan al barrido (${String((e as Error)?.message ?? e).slice(0, 200)})`));
  return res;
}

/* La purga de UNA cuenta (la vencida o una de sus fusionadas), dentro de la transacción de purgarCuenta (tl.purga ya encendida). `otras`: lo que quedó
   pendiente en sus fusionadas (cuenta como pendiente suyo: sin todo completo, la corrida no queda completa ni lleva la marca). Devuelve, además, las
   fotos que anotó (media_deletions: salen del almacén después del commit). */
async function purgarUna(c: PoolClient, M: FilaMapa[], lote: number, cuenta: string, u: { phone: string | null; city: string | null; delete_at: string | null; is_test: boolean },
  inicio: Date, otras = 0): Promise<ResPurga & { cola: string[] }> {
  await (await import("../retencion-legal")).datosAntesDePurgar(c, cuenta); // S-47 · lo retenido guarda sus datos antes de vaciar la cuenta
  // 29 nov (0246) · Sus fotos, leídas aquí (bajo el candado de la purga y antes de vaciar sus filas): salen del almacén después del commit.
  const fotosL = await fotosDe(c, cuenta, M.find((f) => f.tabla === "media" && f.rol === "persona")?.donde_sql ?? null);
  if (fotosL.length && !(await import("../medios")).mediosListos()) throw new Error("purga: el almacenamiento de fotos no está configurado (las fotos tienen que salir del almacén)");
  const fotos = fotosL.length;
  const items: { tabla: string; columna: string; accion: string; filas: number }[] = [];
  // 7i · El Compa y Soporte: lo que ya hace compa_purgar, para ESTA cuenta (sus casos y sus conversaciones cerradas; una abierta espera a
  // cerrarse —el barrido la cierra a las 24 h— y compa_purgar la vacía en la pasada siguiente, porque la cuenta ya venció).
  const sop = (await c.query<{ n: number }>(`select soporte_purgar_casos(coalesce((select array_agg(id) from support_cases where user_id = $1::uuid and purged_at is null), '{}')) as n`, [cuenta])).rows[0]!.n;
  const cpa = (await c.query<{ n: number }>(`select compa_purgar_conversaciones(coalesce((select array_agg(id) from compa_conversations where user_id = $1::uuid and purged_at is null and closed_at is not null), '{}')) as n`, [cuenta])).rows[0]!.n;
  const hecho = new Map<string, number>([["support_cases.user_id", sop], ["compa_conversations.user_id", cpa]]);
  const negocios = await negociosSinDueno(c, cuenta);
  // L680 · Las traducciones derivadas de lo que escribió. 28 nov (0235) · «= any (array(…))», no «in (…)»: dentro del «or», un «in (select …)» es un
  // subplan con hash y no entra en el índice (target_kind, target_id): leía todas las traducciones de cada tipo por cada cuenta. Guardián purgaYFusionConIndice.
  const tr = await c.query(
    `delete from ugc_translations t
      where (t.target_kind = 'com_post' and t.target_id = any (array(select p.id from com_posts p where p.author_user_id = $1::uuid)))
         or (t.target_kind = 'com_comment' and t.target_id = any (array(select x.id from com_comments x where x.author_user_id = $1::uuid)))
         or (t.target_kind in ('review', 'review_reply') and t.target_id = any (array(select r.id from reviews r where r.user_id = $1::uuid)))
         or (t.target_kind = 'post_comment' and t.target_id = any (array(select x.id from post_comments x where x.user_id = $1::uuid)))
         or (t.target_kind = 'chat_message' and t.target_id = any (array(select x.id from chat_messages x where x.sender_user_id = $1::uuid)))
         or (t.target_kind = 'dm_message' and t.target_id = any (array(${MENSAJES_DE})))`, [cuenta]); /* 9t · Mensajes (cliente ↔ negocio y entre vecinos) */
  items.push({ tabla: "ugc_translations", columna: "target_id", accion: "borrar", filas: tr.rowCount ?? 0 });
  // Las fotos de sus publicaciones y de su perfil (las que subió van por el mapa). Las de sus publicaciones, por el índice (owner_kind, owner_id).
  const fx = await c.query(
    `update media set status = 'removed', removed_reason = coalesce(removed_reason, 'Borrada con la cuenta (30 días)'), url = case when private then 'privado/borrada' else 'borrada' end, rev_llave = null, purged_at = now()
      where purged_at is null and ((owner_kind = 'com_post' and owner_id = any (array(select p.id::text from com_posts p where p.author_user_id = $1::uuid))) or (owner_kind = 'user' and owner_id = $1::text))`, [cuenta]);
  // Los avisos que esperan salir por push a sus teléfonos: sin el texto (cifrado) y sin salir.
  const po = await c.query(
    `update push_outbox set payload_enc = null, status = case when status in ('hecho', 'fallo') then status else 'fallo' end, last_error = coalesce(last_error, 'Cuenta borrada')
      where payload_enc is not null and notification_id in (select n.id from notifications n where n.user_id = $1::uuid)`, [cuenta]);
  items.push({ tabla: "push_outbox", columna: "notification_id", accion: "vaciar", filas: po.rowCount ?? 0 });
  let filas = (tr.rowCount ?? 0) + (fx.rowCount ?? 0) + (po.rowCount ?? 0);
  // El mapa, en su orden; lo derivado después de lo demás y la cuenta al final.
  // Lo de El Compa y Soporte ya lo hicieron sus funciones (arriba): su paso solo cuenta.
  // 28 nov · Lo derivado (el último texto de una conversación entre vecinos, dm_threads.last_text) va DESPUÉS de los mensajes: al vaciar sus
  // mensajes, dm_messages_despues vuelve a escribir el último texto ('' si el último era suyo); vaciado antes, quedaba '' y datos_purga_pendiente
  // lo contaba: la purga de quien escribió el último mensaje de una conversación nunca quedaba completa (medido con la carga). Guardián purgaCompleta.
  const pasos = M.filter((f) => f.rol !== "equipo" && f.accion !== "guardar" && f.fn !== "traducciones" && f.fn !== "compa" && !(f.accion === "seudonimizar" && !f.set_sql));
  for (const f of [...pasos.filter((x) => x.fn !== "usuario" && !x.derivados), ...pasos.filter((x) => x.derivados && x.fn !== "usuario"), ...pasos.filter((x) => x.fn === "usuario")]) {
    const n = await paso(c, f, cuenta, u.phone, lote);
    const antes = (hecho.get(`${f.tabla}.${f.columna}`) ?? 0) + (f.tabla === "media" ? fx.rowCount ?? 0 : 0);
    items.push({ tabla: f.tabla, columna: f.columna, accion: f.accion, filas: n + antes });
    filas += n + antes;
  }
  for (const f of M.filter((x) => x.fn === "compa" && x.rol === "persona" && x.accion !== "guardar")) {
    const n = hecho.get(`${f.tabla}.${f.columna}`) ?? 0;
    items.push({ tabla: f.tabla, columna: f.columna, accion: f.accion, filas: n });
    filas += n;
  }
  // 24 dic (KR) · Baneada por fraude o seguridad: si su teléfono ya salió, queda su huella (lib/huella-baneo.ts). Si espera un dinero, la vuelta que lo saque la deja.
  if (u.phone) await (await import("../huella-baneo")).guardarHuella(c, cuenta, u.phone);
  // 23 dic · Sus apelaciones abiertas se cierran sin decidir, con su caso de la cola (1160): nadie las espera ya. Con la cuenta ya marcada como borrada.
  await c.query(`select appeals_cerrar_de_cuenta($1::uuid)`, [cuenta]);
  // Lo seudonimizado sin nada que escribir (cobros, suscripciones): queda ligado a la cuenta borrada; se anota cuántas filas.
  for (const f of M.filter((x) => x.rol === "persona" && x.accion === "seudonimizar" && !x.set_sql)) {
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from ${ident(f.tabla)} where ${ident(f.columna)} = $1::uuid`, [cuenta])).rows[0]!.n;
    items.push({ tabla: f.tabla, columna: f.columna, accion: "seudonimizar", filas: n });
  }
  // Comprobación: lo que el mapa dice que se borra o se vacía y todavía está (con su teléfono de antes).
  // 19 dic (0490) · Y lo de las reglas «por padre» (datos_purga_pendiente_hijas).
  const pend = [...(await c.query<{ tabla: string; columna: string; n: string }>(`select tabla, columna, n::text from datos_purga_pendiente($1::uuid, $2::text)`, [cuenta, u.phone])).rows,
    ...(await c.query<{ tabla: string; columna: string; n: string }>(`select tabla, columna, n::text from datos_purga_pendiente_hijas($1::uuid)`, [cuenta])).rows];
  const pendientes = pend.reduce((a, x) => a + Number(x.n), 0) + otras;
  const run = (await c.query<{ id: string }>(
    `insert into purge_runs (user_id, city_id, delete_at, started_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test)
     values ($1::uuid, $2::text, $3::timestamptz, $4::timestamptz, $5::int, $6::int, $7::int, $8::int, $9::int, $10::boolean, $11::boolean) returning id::text`,
    [cuenta, u.city, u.delete_at, inicio.toISOString(), new Set(items.map((x) => x.tabla)).size, filas, pendientes, negocios, fotos, pendientes === 0, u.is_test])).rows[0]!;
  for (const it of items)
    await c.query(`insert into purge_items (run_id, tabla, columna, accion, filas) values ($1::bigint, $2::text, $3::text, $4::text, $5::int) on conflict do nothing`, [run.id, it.tabla, it.columna, it.accion, it.filas]);
  // 29 nov (0246) · Sus fotos, anotadas con su corrida en esta misma transacción: si se deshace, no queda nada anotado ni nada fuera del almacén.
  const cola = fotosL.length ? (await c.query<{ id: string }>(
    `insert into media_deletions (run_id, media_id, url, w, var_widths, rev_llave)
     select $1::bigint, x.id, x.url, x.w, x.var_widths, x.rev_llave from jsonb_to_recordset($2::jsonb) as x (id uuid, url text, w integer, var_widths smallint[], rev_llave text)
     order by x.id returning id::text`, [run.id, JSON.stringify(fotosL)])).rows.map((x) => x.id) : [];
  // 28 nov (0238) · La marca de la purga completa, en la misma transacción que su corrida: desde aquí el barrido ya no la lee. Solo si no quedó nada
  // (una incompleta sigue sin marca y el barrido la repite pasada una hora).
  if (pendientes === 0) await c.query(`update users set purged_at = now() where id = $1::uuid and purged_at is null`, [cuenta]);
  if (pendientes) console.error(`[purga] ${cuenta}: quedó ${pend.map((x) => `${x.tabla}.${x.columna} ${x.n}`).join(", ")}${otras ? ` y ${otras} en sus cuentas fusionadas` : ""}`);
  return { cuenta, ok: pendientes === 0, filas, tablas: new Set(items.map((x) => x.tabla)).size, pendientes, negocios, fotos, cola };
}

/* Lo que Usuarios 360° › Privacidad muestra de la purga de una cuenta: la corrida y cada tabla con sus filas. 29 nov (0246) · Y cuántas de sus fotos
   esperan todavía salir del almacén (anotadas y sin hecha: el barrido las reintenta). 29 nov (0248) · De TODAS sus corridas, no solo de la última (una
   corrida incompleta puede dejar una foto atascada y la siguiente salir limpia: el enlace del aviso llevaba a «0 esperan»; revisión de Fable de 0970db4),
   por purge_runs_user_id_purga_idx y media_deletions_corrida_idx: cuántas salieron, cuántas esperan y, de esas, las que ya están en una alerta al equipo
   (pasaron de purga_foto_alerta_intentos intentos: alertarFotosAtascadas), cuántas sin su aviso todavía, sus intentos y el texto completo del último
   error del almacén (el aviso lleva solo su código). 29 nov (0250) · Y las que se quedaron porque otra foto viva usa su archivo (shared_at). */
export async function purgaDe(cuenta: string) {
  const [r, f] = await Promise.all([
    db().query<{ id: string; at: string; ok: boolean; filas: number; tablas: number; pendientes: number; negocios: number; devolucion: boolean }>(
      `select p.id::text, to_char(p.finished_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, p.ok, p.rows_n as filas, p.tables_n as tablas, p.pending_n as pendientes,
              p.businesses_n as negocios, not p.ok and cuenta_con_dinero(p.user_id) as devolucion
         from purge_runs p where p.user_id = $1::uuid order by p.finished_at desc limit 1`, [cuenta]).then((x) => x.rows[0]),
    db().query<{ fotos: number; fotosEsperan: number; fotosAlerta: number; fotosSinAviso: number; fotosIntentos: number | null; fotosError: string | null; fotosCompartidas: number }>(
      `select (select coalesce(sum(q.media_n), 0)::int from purge_runs q where q.user_id = $1::uuid) as fotos, count(d.id)::int as "fotosEsperan",
              (select count(*)::int from purge_runs q2 join media_deletions d2 on d2.run_id = q2.id where q2.user_id = $1::uuid and d2.shared_at is not null) as "fotosCompartidas",
              (count(d.id) filter (where d.alert_id is not null))::int as "fotosAlerta", (count(d.id) filter (where a.id is not null and a.notified_at is null))::int as "fotosSinAviso",
              (max(d.attempts) filter (where d.alert_id is not null))::int as "fotosIntentos",
              (array_agg(d.last_error order by d.attempts desc, d.id) filter (where d.alert_id is not null))[1] as "fotosError"
         from purge_runs q join media_deletions d on d.run_id = q.id and d.done_at is null left join media_deletion_alerts a on a.id = d.alert_id
        where q.user_id = $1::uuid`, [cuenta]).then((x) => x.rows[0]!),
  ]);
  if (!r) return null;
  const items = (await db().query<{ tabla: string; columna: string; accion: string; filas: number }>(
    `select tabla, columna, accion, filas from purge_items where run_id = $1::bigint order by filas desc, tabla`, [r.id])).rows;
  return { ...r, ...f, items };
}

/* 29 nov (0254; LAUNCH 9b «Fusión 0246: lo que queda de la tercera revisión de Fable», M5) · Las fusionadas sin purgar de una cuenta ya purgada. Desde
   la 0244 la purga de una cuenta purga también sus fusionadas, en la misma transacción y primero (purgarCuenta). La app de antes no: si purga una cuenta
   durante el despliegue (o después de una vuelta atrás), le pone su marca (purged_at) sin purgar sus fusionadas, y purgarVencidas ya no la vuelve a leer.
   La base las señala en la misma transacción que la marca (users_purgada_fusionadas, 0254: root_purged_at en cada fusionada sin purgar de una cuenta
   que no es fusionada) y este barrido las encuentra por users_fusionada_sin_purgar_idx (solo las señaladas sin purgar: casi siempre ninguna; nunca lee
   users) y las purga como la purga normal: purgarFusionadasDe(la cuenta en que terminaron). Una por una (lib/barrido-uno.ts: una que lanza no detiene a
   las demás y la tarea sale fallida diciendo cuál), FUSIONADAS_TANDA por vuelta, sin repetir en la vuelta lo visto; una corrida incompleta espera una
   hora, como la purga. Corre dentro del barrido de la purga (purgarVencidas), con su candado. Guardián fusionSigueALaPersona. */
export const FUSIONADAS_TANDA = 5;
export async function purgarFusionadasSueltas(tanda = FUSIONADAS_TANDA): Promise<number> {
  const U = await import("../barrido-uno"), B = new U.Fallos("fusionadasSueltas");
  let hechas = 0;
  await U.porTandas(B, tanda, async (vistos) => hechas >= tanda ? [] : (await db().query<{ id: string; raiz: string }>(
    `select u.id::text, cuenta_que_queda(u.id)::text as raiz from users u
      where u.root_purged_at is not null and u.purged_at is null
        and not exists (select 1 from purge_runs p where p.user_id = u.id and (p.ok or p.finished_at > now() - interval '1 hour'))
        and not (u.id = any($2::uuid[]))
      order by u.root_purged_at, u.id limit $1::int`, [tanda, vistos])).rows, (x) => `fusionada ${x.id}`, async (x) => {
    if (hechas >= tanda) return;
    // En cadena (E en D, D en H) las dos salen con la misma raíz: la primera las purga a las dos y la segunda ya no tiene nada que hacer.
    if ((await db().query<{ p: boolean }>(`select purged_at is not null as p from users where id = $1::uuid`, [x.id])).rows[0]?.p) return;
    // Una incompleta queda como en la purga normal: su corrida sin ok (purgarUna lo dice en el registro) y se repite pasada una hora.
    const r = await purgarFusionadasDe(x.raiz);
    /* Revisión de Fable de 9440fc1 (M1): si no purgó ninguna (la raíz no pasó su comprobación o la fusionada no sale en fusionadas_en), la fusionada
       quedaría señalada para siempre, primera en cada vuelta y ocupando su cupo sin que nada lo diga. Así lanza: la tarea sale fallida y dice cuál
       (lib/barrido-uno.ts), y no cuenta en el cupo de la vuelta. */
    if (r.fusionadas === 0) throw new Error(`la fusionada ${x.id} está señalada (root_purged_at) y sin purgar, pero purgarFusionadasDe(${x.raiz}) no purgó ninguna: ¿la raíz no está purgada o ya no es su cuenta?`);
    hechas++;
  }, { clave: (x) => x.id });
  B.fin();
  return hechas;
}

/* La purga de las fusionadas sin purgar de una cuenta YA purgada (raiz): como purgarCuenta, pero sin purgar la raíz (ya lo está). En su transacción: el
   candado de la purga de la raíz (el mismo de purgarCuenta: nunca dos purgas de la misma persona a la vez), la raíz con candado y todavía purgada y sin
   fusionar (si no, no hace nada), y sus fusionadas sin purga completa con candado (fusionadas_en, en cadena, por users_fusionadas_idx), cada una por
   purgarUna (el mapa, sus fotos anotadas, su corrida y su marca). El orden de los candados es el de purgarCuenta (el de la purga, la raíz, las
   fusionadas por id). Sus fotos salen del almacén después del commit (sacarAnotadas), como en purgarCuenta. */
export async function purgarFusionadasDe(raiz: string): Promise<{ raiz: string; fusionadas: number; pendientes: number; fotos: number }> {
  const M = await mapa();
  const inicio = new Date();
  const r = await tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`purga:${raiz}`]);
    await ponerAcceso(c, { sistema: "purga" }); // E5 · también las tablas con RLS
    const v = (await c.query(`select 1 from users where id = $1::uuid and purged_at is not null and merged_into is null for update`, [raiz])).rowCount;
    if (!v) return { fusionadas: 0, pendientes: 0, fotos: 0, cola: [] as string[] };
    await c.query(`select set_config('tl.purga', 'si', true)`);
    const lote = (await c.query<{ n: number }>(`select cfg_int('purga_lote') as n`)).rows[0]!.n;
    const F = (await c.query<{ id: string; city: string | null; is_test: boolean }>(
      `select x.id::text, x.home_city_id as city, x.is_test from users x
        where x.id = any (array(select f.id from fusionadas_en($1::uuid) f)) and x.purged_at is null
          and not exists (select 1 from purge_runs p where p.user_id = x.id and p.ok)
        order by x.id for update`, [raiz])).rows;
    let pendientes = 0, fotos = 0;
    const cola: string[] = [];
    for (const f of F) {
      const x = await purgarUna(c, M, lote, f.id, { phone: null, city: f.city, delete_at: null, is_test: f.is_test }, inicio);
      pendientes += x.pendientes; fotos += x.fotos; cola.push(...x.cola);
    }
    return { fusionadas: F.length, pendientes, fotos, cola };
  });
  const { cola, ...res } = r;
  if (cola.length) await sacarAnotadas(cola).catch((e) => console.error(`[purga] fusionadas de ${raiz}: sus fotos esperan al barrido (${String((e as Error)?.message ?? e).slice(0, 200)})`));
  return { raiz, ...res };
}
