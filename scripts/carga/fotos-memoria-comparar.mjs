#!/usr/bin/env node
/* Fotos · memoria() a escala (30 nov, LAUNCH «Fotos: memoria() a escala») · Compara lib/fotos-revision.ts › memoria del árbol de trabajo contra la de un
   commit anterior (--ref): con los MISMOS veredictos, las filas que lee y la memoria que devuelve deben ser IDÉNTICAS para cualquier contenido y persona.
   Uso: DATABASE_URL=postgres://…@127.0.0.1:…/… node scripts/carga/fotos-memoria-comparar.mjs --ref <commit> [--semilla 1]
   Base: una local y desechable de pruebas (con la semilla del sandbox y sin veredictos de cuentas reales; si no, se niega). No escribe en el libro de
   verdad (photo_reviews es solo de inserción): en UNA transacción que se deshace al final crea su propio esquema (memoria_comparar) con una copia de
   photo_reviews («like … including all»: columnas, checks e índices, también el parcial de la memoria; sin llaves foráneas ni el disparador), la llena
   y las dos versiones leen esa copia (set local search_path).
   Contenidos (sha256): todos los de una y de dos filas (capa × decisión × quién la subió —A, B o nadie—: 72 tipos, 5 184 parejas, en los dos órdenes);
   miles al azar de 3 a 8 filas; cientos de 45 a 130 (el corte de las 50 más nuevas que cuentan: una persona justo antes y justo después del corte, entre
   filas que no cuentan); filas sin contenido (sha256 nulo); «» (así llega a memoria una foto sin sha256) y uno que nadie subió. Todo mezclado en el orden
   de inserción (los id de cada contenido quedan intercalados). Cada contenido se pregunta como A, como B, como alguien sin filas y sin persona (null).
   Para en la primera diferencia. Antes de comparar, se asegura de que la comparación ve una diferencia de verdad: la consulta vieja con «limit 49», sin la
   capa «persona» o con «order by id» (al revés) debe dar distinto en este juego de datos; si no, el juego no sirve y sale con error. */
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const pg = createRequire(join(RAIZ, "apps/web/package.json"))("pg");
const { cargarApp } = require("../../pruebas/lib/ts-servidor.cjs");
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const REF = opt("ref", null), SEMILLA = Number(opt("semilla", "1"));
if (!REF) { console.error("falta --ref <commit> (el código anterior contra el que se compara)"); process.exit(2); }
const URL = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)(:\d+)?\//.test(URL)) { console.error("DATABASE_URL tiene que ser una base local y desechable"); process.exit(2); }

// Lo que memoria no usa va de mentira; fotos-decision.ts (memoriaDe) es el real, del árbol o del commit.
const S = Object.fromEntries(["avisos", "db", "fotos-privadas", "fotos-variantes", "fotos-segunda-opinion", "fotos-revision-copia", "medios", "moderacion", "moderacion-img"]
  .map((m) => [`apps/web/lib/${m}.ts`, m === "db" ? { db: () => { throw new Error("memoria recibe el cliente"); }, tx: async () => { throw new Error("no se usa"); } } : {}]));
const RUTA = "apps/web/lib/fotos-revision.ts";
const nuevo = cargarApp(RUTA, S, {}), viejo = cargarApp(RUTA, S, { ref: REF });
const sqlDe = (m) => /`([^`]*from photo_reviews[^`]*)`/.exec(m.memoria.toString())?.[1] ?? "";
if (!sqlDe(nuevo) || !sqlDe(viejo)) { console.error("no encontré la consulta de memoria en una de las dos versiones"); process.exit(2); }
console.log(`viejo (${REF}):\n  ${sqlDe(viejo).replace(/\s+/g, " ").trim()}\nnuevo (árbol):\n  ${sqlDe(nuevo).replace(/\s+/g, " ").trim()}`);
if (sqlDe(viejo) === sqlDe(nuevo)) console.log("  (aviso: las dos versiones tienen la misma consulta)");

// ── Azar con semilla (la misma corrida da los mismos datos) ──
let x = SEMILLA >>> 0 || 1;
const azar = () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const de = (l) => l[Math.floor(azar() * l.length)];
const uuid = () => { const h = createHash("sha256").update(String(azar())).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const sha = (t) => createHash("sha256").update(t).digest("hex");

const A = uuid(), B = uuid(), NADIE = uuid(), EQUIPO = uuid();
const CAPAS = ["c1", "c2", "c3", "c4", "memoria", "persona"], DECISIONES = ["publicar", "retener", "rechazar", "ocultar"], QUIEN = [A, B, null];
const MOTIVOS = [null, "desnudez", "violencia", "documento", "captura", "menores", "reglas", "no_segura", "sin_servicio", "sin_presupuesto", "apagada", "privada", "reportes"];
const TIPOS = CAPAS.flatMap((capa) => DECISIONES.flatMap((decision) => QUIEN.map((quien) => ({ capa, decision, quien }))));
const cuenta = (t) => ["publicar", "rechazar"].includes(t.decision) && ["c1", "c2", "persona"].includes(t.capa);
const fila = (t) => ({ ...t, motivo: de(MOTIVOS) });

// ── Los contenidos: cada uno, sus filas de la más vieja a la más nueva ──
const contenidos = [];
let k = 0;
const nuevoContenido = (filas) => { contenidos.push({ sha: sha(`memoria-comparar-${SEMILLA}-${k++}`), filas }); };
for (const t of TIPOS) nuevoContenido([fila(t)]);
for (const t1 of TIPOS) for (const t2 of TIPOS) nuevoContenido([fila(t1), fila(t2)]);
for (let i = 0; i < 3000; i++) nuevoContenido(Array.from({ length: 3 + Math.floor(azar() * 6) }, () => fila(de(TIPOS))));
const queCuenta = TIPOS.filter(cuenta), queNo = TIPOS.filter((t) => !cuenta(t)), modelos = queCuenta.filter((t) => t.capa !== "persona"), personas = queCuenta.filter((t) => t.capa === "persona");
// El corte: una persona (o dos) a r filas que cuentan de la más nueva (r de 45 a 56), con filas que no cuentan en medio; y largos al azar.
for (let r = 45; r <= 56; r++) for (let j = 0; j < 12; j++) {
  const fs = [];
  if (j % 3 === 0) fs.push(fila(de(personas)));                         // otra persona, más vieja
  if (j % 2 === 0) for (let i = 0; i < 1 + Math.floor(azar() * 5); i++) fs.push(fila(de(modelos)));
  fs.push(fila(de(personas)));
  for (let i = 1; i < r; i++) { fs.push(fila(de(modelos))); if (azar() < 0.3) fs.push(fila(de(queNo))); }
  nuevoContenido(fs);
}
for (let i = 0; i < 300; i++) nuevoContenido(Array.from({ length: 45 + Math.floor(azar() * 86) }, () => fila(azar() < 0.25 ? de(queNo) : azar() < 0.06 ? de(personas) : de(modelos))));

// Todo mezclado en el orden de inserción, respetando el orden de cada contenido; más 500 filas sin contenido.
const todas = [];
for (const c of contenidos) { const ks = c.filas.map(() => azar()).sort((a, b) => a - b); c.filas.forEach((f, i) => todas.push({ ...f, sha: c.sha, k: ks[i] })); }
for (let i = 0; i < 500; i++) todas.push({ ...fila(de(TIPOS)), sha: null, k: azar() });
todas.sort((a, b) => a.k - b.k);

const cli = new pg.Client({ connectionString: URL });
await cli.connect();
let salida = 1;
try {
  /* Candado (antes de tocar nada): una base de pruebas (la semilla del sandbox, que nunca corre en producción, deja sus filas «pruebas/…» en
     schema_seeds) y un libro de verdad sin veredictos de cuentas reales (todos de cuentas de prueba: is_test o un teléfono 570-555). */
  const c0 = (await cli.query(
    `select exists (select 1 from schema_seeds where name like 'pruebas/%') as sandbox,
            (select count(*)::int from public.photo_reviews r join users u on u.id = r.uploader_id
              where not u.is_test and u.phone !~ '^\\+1570555[0-9]{4}$') as ajenas`)).rows[0];
  if (!c0.sandbox) throw new Error("esta base no tiene la semilla del sandbox: no se compara aquí (solo en una base desechable de pruebas)");
  if (c0.ajenas > 0) throw new Error(`public.photo_reviews tiene ${c0.ajenas} veredictos de cuentas que no son de prueba: no se compara aquí`);
  /* Todo en UNA transacción que se deshace al final (también si algo falla o el proceso muere): el esquema, la copia y sus filas no quedan nunca, y
     detrás de un intermediario en modo transacción todo va por la misma conexión. «photo_reviews» sin esquema es la copia (set local; las consultas
     se escriben como las de la app, así sql9u las prepara contra la base de pruebas) y, antes de escribir una sola fila, se comprueba que lo es:
     el libro de verdad es solo de inserción. */
  await cli.query("begin isolation level repeatable read");
  await cli.query("drop schema if exists memoria_comparar cascade");
  await cli.query("create schema memoria_comparar");
  await cli.query("set local search_path = memoria_comparar, public");
  await cli.query("create table photo_reviews (like public.photo_reviews including all)");
  const donde = (await cli.query(`select n.nspname as esquema from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.oid = 'photo_reviews'::regclass`)).rows[0]?.esquema;
  if (donde !== "memoria_comparar") throw new Error(`«photo_reviews» es ${donde}.photo_reviews y no la copia: no se escribe nada`);
  const idx = (await cli.query(`select indexdef from pg_indexes where schemaname = 'memoria_comparar' and tablename = 'photo_reviews' order by indexname`)).rows.map((r) => r.indexdef);
  console.log(`la copia: ${idx.length} índices${idx.some((d) => /capa = ANY/.test(d) && /publicar/.test(d)) ? ", con el parcial de la memoria" : " (SIN el parcial de la memoria: ¿falta migrar la 0262?)"}`);
  for (let i = 0; i < todas.length; i += 5000) {
    const l = todas.slice(i, i + 5000);
    await cli.query(
      `insert into photo_reviews (media_id, sha256, uploader_id, capa, decision, motivo, staff_id)
       select m, s, u, c, d, mo, st from unnest($1::uuid[], $2::text[], $3::uuid[], $4::text[], $5::text[], $6::text[], $7::uuid[]) with ordinality as t(m, s, u, c, d, mo, st, n) order by n`,
      [l.map(() => uuid()), l.map((f) => f.sha), l.map((f) => f.quien), l.map((f) => f.capa), l.map((f) => f.decision), l.map((f) => f.motivo), l.map((f) => (f.capa === "persona" ? EQUIPO : null))]);
  }
  await cli.query("analyze photo_reviews");
  const largos = contenidos.filter((c) => c.filas.filter(cuenta).length > 50).length;
  console.log(`veredictos: ${todas.length.toLocaleString("es-US")} (${contenidos.length.toLocaleString("es-US")} contenidos, ${largos} con más de 50 que cuentan, 500 sin contenido)`);

  const shas = [...contenidos.map((c) => c.sha), "", sha("nadie lo subió")], gente = [A, B, NADIE, null];
  // La consulta de memoria pasa tal cual (o con el defecto que se inyecta a propósito): no es una consulta nueva de esta herramienta.
  const enviar = cli.query.bind(cli);
  const leyendo = (cambio = (t) => t) => { const o = { filas: null, query: async (t, v) => { const r = await enviar(cambio(t), v); o.filas = r.rows; return r; } }; return o; };

  // ¿La comparación ve una diferencia cuando la hay? La vieja contra sí misma con un defecto inyectado.
  for (const [que, cambio] of [["limit 49", (t) => t.replace("limit 50", "limit 49")], ["sin la capa «persona»", (t) => t.replace("'c2', 'persona')", "'c2')")], ["order by id (al revés)", (t) => t.replace("order by id desc", "order by id")]]) {
    let vista = false;
    for (const s of shas) {
      for (const u of gente) {
        const a = leyendo(), b = leyendo(cambio);
        const ma = await viejo.memoria(s, u, a), mb = await viejo.memoria(s, u, b);
        if (JSON.stringify(ma) !== JSON.stringify(mb)) { vista = true; break; }
      }
      if (vista) break;
    }
    if (!vista) throw new Error(`el juego de datos no distingue la consulta con «${que}»: no sirve para comparar`);
    console.log(`  la comparación ve el defecto «${que}» (la memoria cambia)`);
  }

  let n = 0; const resultados = new Map();
  for (const s of shas) for (const u of gente) {
    const a = leyendo(), b = leyendo();
    const ma = await viejo.memoria(s, u, a), mb = await nuevo.memoria(s, u, b);
    const fa = JSON.stringify(a.filas), fb = JSON.stringify(b.filas), ja = JSON.stringify(ma), jb = JSON.stringify(mb);
    if (fa !== fb || ja !== jb) {
      console.log(`DIFERENTE · contenido ${s || "«»"} · persona ${u}\n  viejo: ${ja} · ${a.filas?.length} filas\n  nuevo: ${jb} · ${b.filas?.length} filas`);
      throw new Error("la memoria nueva no da lo mismo que la vieja");
    }
    n++;
    const clave = mb === null ? "sin memoria" : mb.estado === "rechazada" ? `rechazada (${mb.motivo})` : mb.estado;
    resultados.set(clave, (resultados.get(clave) ?? 0) + 1);
  }
  const plan = (await enviar("explain " + sqlDe(nuevo), [contenidos.at(-1).sha, A])).rows.map((r) => r["QUERY PLAN"]).join(" ");
  const usado = /Index Scan using (\S+)/.exec(plan)?.[1] ?? null;
  const parcial = usado ? (await cli.query(`select indexdef from pg_indexes where schemaname = 'memoria_comparar' and indexname = $1`, [usado])).rows[0]?.indexdef ?? "" : "";
  console.log(`IDÉNTICO: ${n.toLocaleString("es-US")} preguntas (${shas.length.toLocaleString("es-US")} contenidos × 4 personas), las mismas filas y la misma memoria`);
  console.log(`  memorias: ${[...resultados].sort((p, q) => q[1] - p[1]).map(([c, v]) => `${c} ${v.toLocaleString("es-US")}`).join(" · ")}`);
  console.log(`  plan de la nueva (en la copia): ${usado ? `Index Scan using ${usado}${/capa = ANY/.test(parcial) && /publicar/.test(parcial) ? " (el parcial de la memoria)" : " (NO es el parcial de la memoria)"}` : plan.slice(0, 160)}`);
  salida = 0;
} catch (e) {
  console.error(String(e?.message ?? e));
} finally {
  await cli.query("rollback").catch(() => undefined);   // se deshace todo: el esquema y la copia no quedan
  await cli.end();
}
process.exit(salida);
