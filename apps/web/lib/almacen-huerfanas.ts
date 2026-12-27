import "server-only";
import { conciliar } from "./archivo-publico";
import { valores } from "./config";
import { qAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { Fallos } from "./barrido-uno";
import { encolarBorde, purgarBordeYa } from "./borde";
import { llaveDeUrl, llavePrivada, urlPrivada } from "./fotos-privadas";
import { sacarCopiaRevision, sirveLoPublico } from "./fotos-revision-copia";
import { borrarObjeto, esCopiaAparte, listarObjetos, mediosListos, tamanoObjeto } from "./medios";

/* 29 nov (LAUNCH 9b «Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves está completa, no comprobando el almacén»; 0250) ·
   El barrido de huérfanas: lee el almacén de fotos por prefijo (ListObjectsV2: lib/medios.ts › listarObjetos) y decide cada archivo por sus filas.
   Cierra lo que una fila no puede ver: (a) las filas que el código de la 0246 dio por hechas con la variante del ancho todavía en el almacén (solo el
   sandbox) y (b) las variantes que guardarVariantes guarda en la carrera con la purga y no logra sacar (su borrado va con .catch). Por cada archivo:
   - más nuevo que huerfanas_margen_min (Configuración › Retención, una hora como mínimo) → no se toca: puede estar a mitad de una subida;
   - su foto viva (una fila de media SIN purgar que apunta a ese archivo: la fila de su nombre o una copia —«Repetir evento», la foto de la galería en
     una novedad— que comparte su url) → se queda. En n/, una fila retenida u oculta por la revisión automática (rev_llave, en revisión o quitada:
     fotos-revision.ts, su maestra vive solo en la llave privada) NO hace viva su copia pública: si todas las vivas están así, el archivo público
     sobra (su borrado al ocultarla va con .catch) y sigue descargable → sale (sacarOculta, bajo el candado de sus filas y solo si su copia privada
     está; si no hay copia privada, no se borra la única que queda: «sin explicar» y aviso) (revisión de Fable de 415550c);
   - su fila de media_deletions todavía espera → no se toca: la saca su purga (purgar.ts › sacarAnotadas, con sus intentos y su alerta);
   - su foto borrada o purgada (la fila de su nombre con purged_at, o su fila de media_deletions hecha) y ninguna viva → sale del almacén y se anota
     en media_orphans (la llave: un uuid, sin datos de la persona); cuenta en Sistema › Salud;
   - en privado/rev/, la copia de revisión de una foto que ya se publicó (una fila viva visible con su dirección y ninguna que la nombre: su borrado al
     publicar falló) → sobra y sale («revision_sobra»), por sacarCopiaRevision (lib/fotos-revision-copia.ts): bajo el candado de la copia, el que la
     capa 3 toma antes de escribirla (si lo tiene otro, «cambio»: se mira en la pasada siguiente), mirando otra vez sus filas y solo si la maestra
     publicada está entera (del tamaño de la copia; si no, la copia es la única que queda: «sin explicar», «revision_sin_maestra», con aviso). Toda copia
     de revisión que este barrido saca (también la de una foto purgada) pasa por ahí: sin ese candado, la capa 3 podía escribirla justo después de que
     el barrido la diera por sobrante y antes de nombrarla en sus filas, y después sacar la pública (30 nov; LAUNCH 9b «Barrido de huérfanas: lo que
     queda «sin explicar» con su fila viva»);
   - ninguna fila que lo explique (sin fila, una fila viva que apunta a OTRO archivo, o un nombre que no es de una foto) → NO se borra: borrar lo
     desconocido no tiene vuelta atrás. Se anota y se avisa a los Admins UNA vez por pasada (almacen_sin_explicar, con cuántos).
   Por tandas: cada página de hasta 1000 llaves se decide con cuatro consultas por arrays contra índices (media por su llave primaria, las copias por
   media_url_ajena_idx, media_deletions por media_id y por url: 0250), nunca una tabla entera ni una consulta por archivo. Hasta huerfanas_tope_vuelta
   archivos y PRESUPUESTO_MS por vuelta; el cursor (el prefijo y la última llave decidida: start-after) queda en la pasada abierta
   (media_orphan_passes) y la vuelta siguiente sigue desde ahí. Al terminar el último prefijo la pasada se cierra (lo sin explicar que no volvió a ver
   ya no está) y una vuelta posterior empieza otra (como mucho una cada PASADA_CADA_MIN). Corre SOLO dentro del barrido central (lib/barrido.ts, con
   su candado: nunca dos vueltas a la vez).
   Un archivo que el almacén no deja sacar queda «por sacar» con su error, la tarea sale fallida (Sistema › Salud) y se reintenta al volver a verlo.
   Guardián almacenSinHuerfanas; pruebas huerf9b (las ramas, el cursor y el almacén de verdad) y datos9d (Sistema › Salud, 390 y 1360). */

/* Los prefijos de las fotos, en el orden en que se recorren (lib/fotos-variantes.ts: n/ y sus variantes; lib/fotos-privadas.ts: privado/o/ de destino
   privado y las rutas privado/a/ ayuda, privado/m/ Mensajes, privado/e/ entrega, privado/r/ reclamo; lib/fotos-revision.ts: privado/rev/ la copia de
   la revisión; lib/carta-foto.ts: privado/carta/, C-6, con su fila en menu_reading_photos y no en media). Lo demás del almacén (v/ videos, privado/exportes/, privado/apk/…) tiene su propia vida y no se mira aquí. */
// La carpeta de destino privado sale de SU llave (lib/fotos-privadas.ts › llavePrivada: nadie más escribe esa carpeta; guardián fotosPrivadasConPermiso).
const PRIVADA_O = llavePrivada("").replace(/\.jpg$/, "");
export const PREFIJOS: readonly string[] = ["n/", PRIVADA_O, "privado/a/", "privado/m/", "privado/e/", "privado/r/", "privado/rev/", "privado/carta/"];
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const FOTO = new RegExp(`^(n|privado/[oamer]|privado/rev|privado/carta)/(${UUID})(?:\\.jpg|\\.w[1-9][0-9]{0,4}\\.webp)$`);
// Una vuelta no pasa de esto aunque le quede tope (el barrido central corre cada minuto con muchas tareas).
export const PRESUPUESTO_MS = 20_000;

/* Lo que se sabe de una fila (media o media_deletions) para decidir. */
export type FilaFoto = { id: string; url: string; purgada: boolean; rev_llave: string | null; status: string };
export type FilaCola = { media_id: string | null; url: string; rev_llave: string | null; hecha: boolean };
export type Decision =
  | { d: "nueva" } | { d: "viva" } | { d: "sale" } | { d: "en_purga" } | { d: "oculta" }
  | { d: "sacar"; motivo: "purgada" | "cola_hecha" } | { d: "sobra" }
  | { d: "sin_explicar"; motivo: "sin_fila" | "otra_llave" | "no_es_foto" | "oculta_sin_copia" | "revision_sin_maestra" | "revision_sin_publicar" };

/* La fila dice que su archivo NO va en lo público: retenida u oculta por la revisión automática (su maestra, solo en rev_llave). */
export const ocultaPorRevision = (r: Pick<FilaFoto, "rev_llave" | "status">) => r.rev_llave != null && (r.status === "review" || r.status === "removed");

/* La maestra de un archivo de foto (su variante y su copia de la revisión salen de ella) y las urls con que una fila puede apuntarle. */
export function deLaFoto(clave: string): { fam: string; uuid: string; maestra: string; urls: string[] } | null {
  const m = FOTO.exec(clave);
  if (!m) return null;
  const fam = m[1]!, uuid = m[2]!, maestra = `${fam}/${uuid}.jpg`;
  // privado/rev/: la fila de la foto retenida conserva su url (pública, o la de destino privado) y la copia está en rev_llave.
  const urls = fam === "n" ? [`/medios/n/${uuid}.jpg`]
    : fam === "privado/o" ? [urlPrivada(uuid), maestra]
    : fam === "privado/rev" ? [`/medios/n/${uuid}.jpg`, urlPrivada(uuid)]
    : [maestra];
  return { fam, uuid, maestra, urls };
}

/* PURA: la decisión de un archivo con sus filas (la de su nombre, las copias que comparten su url y sus filas de media_deletions). */
export function decidir(o: { clave: string; fecha: Date }, ahora: number, margenMs: number, filas: FilaFoto[], cola: FilaCola[]): Decision {
  if (ahora - o.fecha.getTime() < margenMs) return { d: "nueva" };
  const f = deLaFoto(o.clave);
  if (!f) return { d: "sin_explicar", motivo: "no_es_foto" };
  const apunta = (r: FilaFoto) => (f.fam === "privado/rev" ? r.rev_llave === f.maestra : llaveDeUrl(r.url) === f.maestra);
  const suyas = filas.filter((r) => r.id === f.uuid || apunta(r));
  // En n/, solo una fila que necesita el archivo público (sirveLoPublico: visible, o esperando la moderación de la Comunidad) lo hace vivo: una retenida u
  // oculta por la revisión no (su maestra vive en la copia de revisión), ni una quitada sin rev_llave si otra de la foto está oculta o rechazada (30 nov,
  // revisión de Fable de 8f52880, importante 1: antes la dejaba servida para siempre). Si las vivas están todas quitadas sin rev_llave, se queda.
  const vivas = suyas.filter((r) => !r.purgada && apunta(r));
  if (vivas.some((r) => f.fam !== "n" || sirveLoPublico(r)) || (f.fam === "n" && vivas.length > 0 && !vivas.some(ocultaPorRevision))) return { d: "viva" };
  const deLaCola = cola.filter((d) => d.media_id === f.uuid || llaveDeUrl(d.url) === f.maestra || d.rev_llave === f.maestra);
  if (deLaCola.some((d) => !d.hecha)) return { d: "en_purga" };
  // En n/: ninguna fila viva lo necesita y alguna está retenida, oculta o rechazada: lo público sobra (lo saca sacarOculta, con sus comprobaciones).
  if (f.fam === "n" && vivas.some(ocultaPorRevision)) return { d: "oculta" };
  // En privado/rev/: ninguna fila viva la nombra y queda alguna fila viva de la foto (la de su nombre o una copia): lo decide sacarCopiaRevision, bajo su
  // candado y con sus comprobaciones (publicada con su maestra entera: sobra y sale; nadie la ve: se guarda por si se restaura, salvo que lo último que
  // se decidió de la foto sea rechazarla u ocultarla; 30 nov, revisión de Fable de 377d59e).
  if (f.fam === "privado/rev" && o.clave === f.maestra && filas.some((r) => !r.purgada && (r.id === f.uuid || f.urls.includes(r.url)))) return { d: "sobra" };
  if (suyas.some((r) => r.purgada)) return { d: "sacar", motivo: "purgada" };
  if (deLaCola.some((d) => d.hecha)) return { d: "sacar", motivo: "cola_hecha" };
  return { d: "sin_explicar", motivo: suyas.length ? "otra_llave" : "sin_fila" };
}

/* La copia pública (n/) de una foto retenida u oculta por la revisión automática: sale SOLO bajo el candado de sus filas (la de su nombre y las copias
   que comparten su url), si ninguna viva lo necesita (sirveLoPublico; una quitada sin rev_llave no lo retiene: 30 nov, revisión de Fable de 8f52880,
   importante 1), alguna está oculta (ocultaPorRevision) y su copia privada (rev_llave) está en el almacén ENTERA. Publicarla
   (fotos-revision.ts › aVisible) toma el candado de su fila ANTES de volver a escribir la maestra pública: o terminó antes (y aquí ya no está oculta:
   «cambio», no se saca), o la toma después (y la vuelve a escribir de la copia privada, que aquí no se toca).
   Revisión de Fable de 6cb921f · (1) Los candados con «skip locked»: aVisible puede tener la COPIA (filaRev de esa fila) y querer la original con su
   update, mientras esto tomaba la original y esperaba la copia: un interbloqueo. Ahora una fila que otro tiene tomada no se espera: alguien la está
   tocando, «cambio», y se mira en la pasada siguiente. (2) La copia privada no basta con que exista: su tamaño (HEAD) tiene que ser el de la maestra
   (la del archivo que se saca si es la maestra; el de su fila, bytes, si es una variante); 0 bytes, distinto o sin saberlo es «sin_copia» (sin explicar,
   con aviso): no se borra la única que queda. La maestra y cada variante pasan por aquí por su cuenta. */
type FilaOculta = FilaFoto & { bytes: number | null };
export async function sacarOculta(clave: string, f: { uuid: string; urls: string[]; maestra: string }, bytes: number): Promise<"sacada" | "cambio" | "sin_copia"> {
  const url = f.urls[0]!;
  return tx(async (c) => {
    // Las filas de esa url, sin candado (cuántas son) y con candado sin esperar (las que no tiene nadie más).
    const todas = (await c.query<{ n: number }>(
      `select (select count(*)::int from media where id = $1::uuid) + (select count(*)::int from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0) as n`, [f.uuid, url])).rows[0]?.n ?? 0;
    const a = (await c.query<FilaOculta>(`select id::text, url, purged_at is not null as purgada, rev_llave, status, bytes from media where id = $1::uuid for update skip locked`, [f.uuid])).rows;
    const b = (await c.query<FilaOculta>(
      `select id::text, url, purged_at is not null as purgada, rev_llave, status, bytes from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 for update skip locked`, [url])).rows;
    if (a.length + b.length < todas) return "cambio";
    const vivas = [...a, ...b].filter((r) => !r.purgada && r.url === url), ocultas = vivas.filter(ocultaPorRevision);
    if (!ocultas.length || vivas.some(sirveLoPublico)) return "cambio";
    for (const k of new Set(ocultas.map((r) => r.rev_llave!))) {
      const t = await tamanoObjeto(k), esperado = clave === f.maestra ? bytes : ocultas.find((r) => r.rev_llave === k && r.bytes != null)?.bytes ?? null;
      if (!t || esperado == null || t !== esperado) return "sin_copia";
    }
    // s1 · Y del borde de Cloudflare (lib/borde.ts): anotada antes de borrar, pedida después.
    const borde = await encolarBorde([clave], "ocultar");
    await borrarObjeto(clave);
    purgarBordeYa(borde);
    return "sacada";
  });
}

/* Las filas de una página de archivos, por tandas contra índices: media por su llave primaria (la id del nombre), las copias públicas por su url
   (media_url_ajena_idx: solo las filas cuya url no lleva su propia id) y media_deletions por media_id y por url (0250). Cuatro consultas por página. */
export async function filasDe(claves: string[]): Promise<{ filas: FilaFoto[]; cola: FilaCola[] }> {
  const fs = claves.map(deLaFoto).filter((x): x is NonNullable<ReturnType<typeof deLaFoto>> => !!x);
  if (!fs.length) return { filas: [], cola: [] };
  const uuids = [...new Set(fs.map((x) => x.uuid))], urls = [...new Set(fs.flatMap((x) => x.urls))], publicas = urls.filter((u) => u.startsWith("/medios/"));
  // Una detrás de otra (son lecturas por índice de milisegundos): el barrido no toma cuatro conexiones del pool cada minuto.
  const a = await db().query<FilaFoto>(`select id::text, url, purged_at is not null as purgada, rev_llave, status from media where id = any ($1::uuid[])`, [uuids]);
  const b = await db().query<FilaFoto>(`select id::text, url, purged_at is not null as purgada, rev_llave, status from media where url = any ($1::text[]) and url like '/medios/%' and strpos(url, id::text) = 0`, [publicas]);
  const c = await db().query<FilaCola>(`select media_id::text, url, rev_llave, done_at is not null as hecha from media_deletions where media_id = any ($1::uuid[]) and media_id is not null`, [uuids]);
  const d = await db().query<FilaCola>(`select media_id::text, url, rev_llave, done_at is not null as hecha from media_deletions where url = any ($1::text[])`, [urls]);
  // C-6 · Las fotos de una carta no están en media: su fila (menu_reading_photos) dice si el archivo hace falta o ya se borró. Solo si la página trae alguna.
  const cartas = fs.filter((x) => x.fam === "privado/carta").map((x) => x.uuid);
  const e = cartas.length ? (await qAcceso<FilaFoto>({ sistema: "barrido-huerfanas" }, `select id::text, object_key as url, purged_at is not null as purgada, null::text as rev_llave, 'visible' as status from menu_reading_photos where id = any ($1::uuid[])`, [cartas])).rows : [];
  return { filas: [...a.rows, ...b.rows, ...e], cola: [...c.rows, ...d.rows] };
}

/* Lo que dijo sacarCopiaRevision, en lo que el barrido anota: «ocupada» (otro tiene su candado), «en_uso» (una fila la volvió a nombrar) y «no_esta» son
   «cambio» (se mira en la pasada siguiente); «sin_maestra» (la copia es la única que queda) y «sin_publicar» (nadie ve la foto ahora: quitada por su dueño o
   por el equipo; se guarda por si se restaura) son «sin explicar», cada una con su motivo: no se borra. */
const copiaDecidida = (r: Awaited<ReturnType<typeof sacarCopiaRevision>>) =>
  r === "sacada" ? ("sacada" as const) : r === "sin_maestra" || r === "sin_publicar" ? r : ("cambio" as const);

type Pasada = { id: string; prefix: string; after_key: string | null };
/* Una pasada nueva empieza como mucho cada PASADA_CADA_MIN desde que empezó la anterior: con un almacén chico (el sandbox) una pasada entera cabe en una
   vuelta y, sin esto, quedaría una fila de media_orphan_passes por minuto (y lo sin explicar se volvería a mirar cada minuto). Con un almacén grande
   una pasada dura días y esto no frena nada. */
export const PASADA_CADA_MIN = 60;
/* La pasada abierta (una sola: media_orphan_passes_abierta_idx); si no hay, empieza una en el primer prefijo, salvo que la última haya empezado hace
   menos de PASADA_CADA_MIN (null: esta vuelta no recorre nada). Las horas, de la base (now()), como las de la pasada. */
async function pasadaAbierta(primero: string): Promise<Pasada | null> {
  const leer = async () => (await db().query<Pasada>(`select id::text, prefix, after_key from media_orphan_passes where finished_at is null`)).rows[0];
  const p = await leer();
  if (p) return p;
  await db().query(
    `insert into media_orphan_passes (prefix) select $1
      where not exists (select 1 from (select started_at from media_orphan_passes order by id desc limit 1) q where q.started_at > now() - make_interval(mins => $2::int))
     on conflict ((true)) where finished_at is null do nothing`, [primero, PASADA_CADA_MIN]);
  return (await leer()) ?? null;
}

export type ResHuerfanas = { vistos: number; vivos: number; nuevos: number; enPurga: number; sacados: number; sinExplicar: number; fallidos: number; pasada: string | null; termino: boolean };
/* Para la prueba: los prefijos (los de una corrida), el reloj (la edad de los archivos), el tope y el margen sin pasar por Configuración. */
export type OpcionesHuerfanas = { prefijos?: readonly string[]; ahora?: number; tope?: number; margenMin?: number };

/* Una vuelta del barrido (cada minuto, desde lib/barrido.ts). */
export async function barrerHuerfanas(o: OpcionesHuerfanas = {}): Promise<ResHuerfanas> {
  const out: ResHuerfanas = { vistos: 0, vivos: 0, nuevos: 0, enPurga: 0, sacados: 0, sinExplicar: 0, fallidos: 0, pasada: null, termino: false };
  if (!mediosListos()) return out;
  const t0 = Date.now(), ahora = o.ahora ?? Date.now(), PRE: readonly string[] = (o.prefijos ?? PREFIJOS).filter((p) => !esCopiaAparte(p)); // S-47 · lo conservado aparte no se recorre
  const cfg = o.tope != null && o.margenMin != null ? null : await valores("huerfanas_tope_vuelta", "huerfanas_margen_min");
  const tope = o.tope ?? cfg!.huerfanas_tope_vuelta, margenMs = (o.margenMin ?? cfg!.huerfanas_margen_min) * 60_000;
  const B = new Fallos("almacenHuerfanas");
  let p = await pasadaAbierta(PRE[0]!);
  // Una pasada que empezó con otros prefijos (otra versión de esta lista): sigue por el primero de la lista de ahora.
  if (p && !PRE.includes(p.prefix)) p = { ...p, prefix: PRE[0]!, after_key: null };
  out.pasada = p?.id ?? null;
  while (p && out.vistos < tope && Date.now() - t0 < PRESUPUESTO_MS) {
    const L = await listarObjetos({ prefijo: p.prefix, despuesDe: p.after_key, max: Math.min(1000, tope - out.vistos) });
    const { filas, cola } = await filasDe(L.objetos.map((x) => x.clave));
    const porUuid = new Map<string, FilaFoto[]>(), porUrl = new Map<string, FilaFoto[]>();
    for (const r of filas) { porUuid.set(r.id, [...(porUuid.get(r.id) ?? []), r]); porUrl.set(r.url, [...(porUrl.get(r.url) ?? []), r]); }
    const yaAnotadas = new Map((await db().query<{ key: string; state: string }>(`select key, state from media_orphans where key = any ($1::text[])`, [L.objetos.map((x) => x.clave)])).rows.map((x) => [x.key, x.state]));
    const maestras = [...new Set(L.objetos.map((x) => deLaFoto(x.clave)).filter((x) => x?.fam === "n").map((x) => x!.maestra))];
    const usos = new Map(maestras.length ? (await db().query<{ k: string; u: string }>(`select k, archivo_en_uso(k) as u from unnest ($1::text[]) k`, [maestras])).rows.map((x) => [x.k, x.u]) : []);
    const n = { vistos: 0, vivos: 0, nuevos: 0, enPurga: 0, sacados: 0, bytes: 0, sinExplicar: 0, fallidos: 0 };
    const explicadas: string[] = [], vistasSin: string[] = [], sin: { k: string; r: string; b: number; f: Date }[] = [];
    let ultima: string | null = null, hechos = 0;
    for (const x of L.objetos) {
      if (Date.now() - t0 > PRESUPUESTO_MS) break;
      const f = deLaFoto(x.clave);
      const suyas = f ? [...new Map([...(porUuid.get(f.uuid) ?? []), ...f.urls.flatMap((u) => porUrl.get(u) ?? [])].map((r) => [r.id, r])).values()] : [];
      const suya = decidir(x, ahora, margenMs, suyas, f ? cola.filter((d) => d.media_id === f.uuid || f.urls.includes(d.url)) : []);
      // Seguridad · S-84 · Su fila vive, pero nada visible la usa (archivo_en_uso, 1127): «sale» a su copia privada, por conciliar.
      const dec: Decision = suya.d === "viva" && f?.fam === "n" && usos.get(f.maestra) === "sobra" ? { d: "sale" } : suya;
      const antes = yaAnotadas.get(x.clave);
      n.vistos++;
      if (dec.d === "nueva") { n.nuevos++; if (antes === "sin_explicar") vistasSin.push(x.clave); }
      else if (dec.d === "viva" || dec.d === "en_purga") { if (dec.d === "viva") n.vivos++; else n.enPurga++; if (antes === "sin_explicar") explicadas.push(x.clave); }
      else if (dec.d === "sin_explicar") { sin.push({ k: x.clave, r: dec.motivo, b: x.bytes, f: x.fecha }); if (antes !== "sin_explicar") n.sinExplicar++; }
      else {
        // Sale del almacén y queda anotada en el acto (una por una: si el proceso se corta, lo hecho ya está anotado). El almacén que no deja: «por sacar».
        // «oculta»: la copia pública de una foto retenida u oculta, por sacarOculta (bajo el candado de sus filas; puede volver «cambio» o «sin_copia»).
        // La copia de revisión (privado/rev/<uuid>.jpg, «sobra» o de una foto purgada), por sacarCopiaRevision (bajo el candado de la copia).
        let codigo = "otro error";
        let r = await B.uno(x.clave, async () => {
          try {
            if (dec.d === "sale") { const v = await conciliar(f!.maestra, x.clave); return v === "sale" ? "sacada" as const : v === "sin_copia" ? "sin_copia" as const : "cambio" as const; }
            if (dec.d === "oculta") return await sacarOculta(x.clave, f!, x.bytes);
            if (f!.fam === "privado/rev" && x.clave === f!.maestra) return copiaDecidida(await sacarCopiaRevision(f!.uuid, { sinFilaViva: dec.d === "sacar" }));
            if (dec.d === "sobra") return "sin_publicar" as const;
            // s1 · Un archivo público (n/) sale también del borde de Cloudflare (lib/borde.ts; lo privado no se anota).
            const borde = await encolarBorde([x.clave], "huerfana");
            await borrarObjeto(x.clave);
            purgarBordeYa(borde);
            return "sacada" as const;
          } catch (e) { codigo = /^almacenamiento \d{3}\b/.exec(String((e as Error)?.message ?? e))?.[0] ?? codigo; throw e; }
        });
        // Seguridad · S-84 · La copia de una foto que no está en su dirección: si algo visible la usa, vuelve; si no, es la que se guarda.
        if (r === "sin_maestra") { const v = await B.uno(x.clave, () => conciliar(`n/${f!.uuid}.jpg`)); if (v === "ya_fuera") r = "sin_publicar"; else if (v === "vuelve") r = "cambio"; }
        if (r === "cambio") { n.vivos++; if (antes === "sin_explicar") explicadas.push(x.clave); ultima = x.clave; hechos++; continue; }
        const sinCopia = r === "sin_copia" ? "oculta_sin_copia" : r === "sin_maestra" ? "revision_sin_maestra" : r === "sin_publicar" ? "revision_sin_publicar" : null;
        // 30 nov (revisión de Fable de 377d59e, 4) · «revision_sin_publicar» (la copia de una foto que nadie ve ahora, guardada por si se restaura) es un
        // estado normal: queda anotada con su motivo pero no cuenta como sin explicar ni avisa a los Admins.
        if (sinCopia) { sin.push({ k: x.clave, r: sinCopia, b: x.bytes, f: x.fecha }); if (antes !== "sin_explicar" && sinCopia !== "revision_sin_publicar") n.sinExplicar++; ultima = x.clave; hechos++; continue; }
        const ok = r === "sacada";
        if (ok) { n.sacados++; n.bytes += x.bytes; } else n.fallidos++;
        await db().query(
          `insert into media_orphans (key, state, reason, bytes, object_at, first_pass_id, last_pass_id, removed_at, last_error)
           values ($1, $2, $3, $4, $5, $6, $6, case when $2 = 'sacada' then now() end, $7)
           on conflict (key) do update set state = excluded.state, reason = excluded.reason, bytes = excluded.bytes, object_at = excluded.object_at, last_pass_id = excluded.last_pass_id,
             last_seen_at = now(), removed_at = excluded.removed_at, resolved_at = null, last_error = excluded.last_error`,
          // Del error, solo su código («almacenamiento 503»): el texto del almacén puede traer la llave y más.
          [x.clave, ok ? "sacada" : "por_sacar", dec.d === "oculta" || dec.d === "sale" ? "oculta" : dec.d === "sobra" ? "revision_sobra" : dec.motivo, x.bytes, x.fecha, p.id, ok ? null : `${codigo}: se reintenta al volver a verlo`]);
      }
      ultima = x.clave; hechos++;
    }
    // Lo que no se borra se anota en tanda: las sin explicar (nuevas o vistas otra vez), las que ya tienen su fila y las demasiado nuevas que ya estaban.
    if (sin.length) await db().query(
      `insert into media_orphans (key, state, reason, bytes, object_at, first_pass_id, last_pass_id)
       select x.k, 'sin_explicar', x.r, x.b, x.f, $1, $1 from unnest ($2::text[], $3::text[], $4::bigint[], $5::timestamptz[]) as x (k, r, b, f)
       on conflict (key) do update set state = 'sin_explicar', reason = excluded.reason, bytes = excluded.bytes, object_at = excluded.object_at, last_pass_id = excluded.last_pass_id,
         last_seen_at = now(), removed_at = null, resolved_at = null, last_error = null`,
      [p.id, sin.map((x) => x.k), sin.map((x) => x.r), sin.map((x) => x.b), sin.map((x) => x.f.toISOString())]);
    if (explicadas.length) await db().query(`update media_orphans set state = 'explicada', resolved_at = now(), last_seen_at = now(), last_pass_id = $1 where key = any ($2::text[]) and state = 'sin_explicar'`, [p.id, explicadas]);
    if (vistasSin.length) await db().query(`update media_orphans set last_seen_at = now(), last_pass_id = $1 where key = any ($2::text[]) and state = 'sin_explicar'`, [p.id, vistasSin]);
    // El cursor: la última llave decidida; el prefijo que se acabó pasa al siguiente y el último cierra la pasada.
    // (Una página vacía que dice «hay más» —un almacén raro— cuenta como el fin del prefijo: nunca se pide la misma página sin fin.)
    const acabo = (hechos === L.objetos.length && !L.truncada) || !L.objetos.length, i = PRE.indexOf(p.prefix), siguiente = acabo ? PRE[i + 1] ?? null : p.prefix, termina = acabo && siguiente === null;
    const sig: Pasada = { id: p.id, prefix: siguiente ?? p.prefix, after_key: acabo ? null : ultima ?? p.after_key };
    await db().query(
      `update media_orphan_passes set prefix = $2, after_key = $3, seen_n = seen_n + $4, live_n = live_n + $5, recent_n = recent_n + $6, pending_n = pending_n + $7,
              removed_n = removed_n + $8, removed_bytes = removed_bytes + $9, unexplained_n = unexplained_n + $10, failed_n = failed_n + $11, finished_at = case when $12 then now() end
        where id = $1 and finished_at is null`,
      [p.id, sig.prefix, sig.after_key, n.vistos, n.vivos, n.nuevos, n.enPurga, n.sacados, n.bytes, n.sinExplicar, n.fallidos, termina]);
    out.vistos += n.vistos; out.vivos += n.vivos; out.nuevos += n.nuevos; out.enPurga += n.enPurga; out.sacados += n.sacados; out.sinExplicar += n.sinExplicar; out.fallidos += n.fallidos;
    if (termina) {
      // Lo sin explicar (o por sacar) que esta pasada entera no volvió a ver ya no está en el almacén.
      await db().query(`update media_orphans set state = 'ya_no_esta', resolved_at = now() where state = 'sin_explicar' and last_pass_id < $1`, [p.id]);
      await db().query(`update media_orphans set state = 'ya_no_esta', resolved_at = now() where state = 'por_sacar' and last_pass_id < $1`, [p.id]);
      out.termino = true;
      break;
    }
    p = sig;
    if (hechos < L.objetos.length) break; // el presupuesto de tiempo
  }
  if (out.pasada) await db().query(`update media_orphan_passes set run_at = now(), run_seen_n = $2, run_removed_n = $3, run_unexplained_n = $4, run_ms = $5 where id = $1`,
    [out.pasada, out.vistos, out.sacados, out.sinExplicar, Date.now() - t0]);
  // El aviso se reintenta en cada vuelta, también en las que esperan a la pasada siguiente.
  await B.uno("aviso", () => avisarSinExplicar());
  B.fin();
  return out;
}

const cuantos = (n: number) => ({ es: n === 1 ? "1 archivo" : `${n} archivos`, en: n === 1 ? "1 file" : `${n} files` });
/* El aviso a los Admins: UNA vez por pasada con algo sin explicar (almacen_sin_explicar, con cuántos y el enlace a Sistema › Salud), por
   media_orphan_passes_aviso_idx. alert_at solo si quedó a TODOS los Admins activos; sin ninguno, o si a uno no le quedó, lanza (la tarea sale fallida)
   y la vuelta siguiente lo reintenta sin repetirlo a quien ya lo tiene (unaVez por pasada). Lo que se suma después en la misma pasada no avisa otra vez:
   lo dice Sistema › Salud. */
export async function avisarSinExplicar(): Promise<number> {
  const P = (await db().query<{ id: string; n: number }>(`select p.id::text, p.unexplained_n as n from media_orphan_passes p where p.unexplained_n > 0 and p.alert_at is null order by p.id limit 10`)).rows;
  if (!P.length) return 0;
  const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id`)).rows;
  if (!equipo.length) throw new Error("almacen_sin_explicar: no hay ningún Admin activo a quien avisar; se reintenta en la vuelta siguiente");
  const { avisar } = await import("./avisos");
  let avisadas = 0;
  for (const x of P) {
    let malos = 0;
    for (const u of equipo) if ((await avisar(u.id, "almacen_sin_explicar", { archivos: cuantos(x.n) }, { href: "/admin/sistema/salud", ref: ["media_orphan_pass", x.id], unaVez: `almacen_sin_explicar:${x.id}` })) === false) malos++;
    if (malos) throw new Error(`almacen_sin_explicar: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);
    if ((await db().query(`update media_orphan_passes set alert_at = now(), alert_n = $2 where id = $1::bigint and alert_at is null`, [x.id, x.n])).rowCount) avisadas++;
  }
  return avisadas;
}

/* Sistema › Salud: cuántos sacó (todas las pasadas y la última completa), cuántos quedan sin explicar o por sacar, la última vuelta y las últimas
   sin explicar (su llave: un uuid del almacén, sin datos de la persona). Unas pocas filas: sumas de media_orphan_passes y las sin explicar por su
   índice parcial; nunca media_orphans entera. */
export type HuerfanasAdmin = {
  sacados: number; sacadosBytes: number; sinExplicar: number; guardadas: number; porSacar: number; proxima: string | null;
  ultima: { at: string; vistos: number; sacados: number; sinExplicar: number; ms: number; prefijo: string; despuesDe: string | null; pasada: string; desde: string; vistosPasada: number; avisada: string | null } | null;
  pasadaCompleta: { fin: string; vistos: number; sacados: number; sinExplicar: number } | null;
  ultimas: { key: string; reason: string; at: string; bytes: number | null }[];
};
export async function huerfanasAdmin(): Promise<HuerfanasAdmin> {
  const ISO = (c: string) => `to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
  const [s, u, c, l, q] = await Promise.all([
    db().query<{ sacados: number; bytes: number }>(`select coalesce(sum(removed_n), 0)::int as sacados, coalesce(sum(removed_bytes), 0)::float8 as bytes from media_orphan_passes`),
    db().query<{ at: string; vistos: number; sacados: number; sin: number; ms: number; prefijo: string; despues: string | null; pasada: string; desde: string; vistos_p: number; avisada: string | null }>(
      `select ${ISO("run_at")} as at, run_seen_n as vistos, run_removed_n as sacados, run_unexplained_n as sin, run_ms as ms, prefix as prefijo, after_key as despues, id::text as pasada,
              ${ISO("started_at")} as desde, seen_n as vistos_p, ${ISO("alert_at")} as avisada
         from media_orphan_passes where run_at is not null order by id desc limit 1`),
    db().query<{ fin: string; vistos: number; sacados: number; sin: number }>(
      `select ${ISO("finished_at")} as fin, seen_n as vistos, removed_n as sacados, unexplained_n as sin from media_orphan_passes where finished_at is not null order by id desc limit 1`),
    db().query<{ key: string; reason: string; at: string; bytes: number | null }>(
      `select key, reason, ${ISO("seen_at")} as at, bytes::float8 as bytes from media_orphans where state = 'sin_explicar' order by seen_at desc, id limit 10`),
    db().query<{ sin: number; guardadas: number; por: number; proxima: string | null }>(
      `select (select count(*)::int from media_orphans where state = 'sin_explicar' and reason <> 'revision_sin_publicar') as sin,
              (select count(*)::int from media_orphans where state = 'sin_explicar' and reason = 'revision_sin_publicar') as guardadas,
              (select count(*)::int from media_orphans where state = 'por_sacar') as por,
              case when not exists (select 1 from media_orphan_passes where finished_at is null)
                   then (select ${ISO(`(started_at + make_interval(mins => ${PASADA_CADA_MIN}))`)} from media_orphan_passes order by id desc limit 1) end as proxima`),
  ]);
  const x = u.rows[0], y = c.rows[0];
  return {
    sacados: s.rows[0]?.sacados ?? 0, sacadosBytes: s.rows[0]?.bytes ?? 0, sinExplicar: q.rows[0]?.sin ?? 0, guardadas: q.rows[0]?.guardadas ?? 0, porSacar: q.rows[0]?.por ?? 0, proxima: q.rows[0]?.proxima ?? null,
    ultima: x ? { at: x.at, vistos: x.vistos, sacados: x.sacados, sinExplicar: x.sin, ms: x.ms, prefijo: x.prefijo, despuesDe: x.despues, pasada: x.pasada, desde: x.desde, vistosPasada: x.vistos_p, avisada: x.avisada } : null,
    pasadaCompleta: y ? { fin: y.fin, vistos: y.vistos, sacados: y.sacados, sinExplicar: y.sin } : null,
    ultimas: l.rows,
  };
}
