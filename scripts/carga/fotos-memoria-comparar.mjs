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
   capa «persona» o con «order by id» (al revés) debe dar distinto en este juego de datos; si no, el juego no sirve y sale con error.
   --cambio persona (30 nov, 0263, LAUNCH «Fotos: la aprobación de una persona se pierde detrás de 50 veredictos de modelos»): el cambio que SÍ cambia el
   resultado, a propósito, en un solo caso. Lo de una persona se lee sin ventana; la de 50 queda para los modelos. Prueba que solo cambia ese caso:
   - la nueva da EXACTAMENTE lo que da un oráculo escrito aquí aparte (de las filas de la copia, por id): las filas que lee (los modelos de la ventana de
     las 50 más nuevas que cuentan y la última decisión de una persona de toda la historia, con «mio» = alguna persona lo aprobó para quien pregunta) y la
     memoria que devuelve (la persona manda; sin persona, cualquier rechazo de un modelo de la ventana; la aprobación de la capa 2 solo para quien subió);
   - donde ninguna decisión de una persona queda fuera de la ventana vieja (las 50 más nuevas que cuentan), la vieja y la nueva dan la MISMA memoria;
   - donde alguna queda fuera («persona detrás de ≥ 50 modelos»), la nueva dice lo de la persona (el oráculo) y se cuentan los que cambian (al menos
     uno a «aprobada» y uno a «rechazada»: si no, el juego no tiene el caso y sale con error);
   - antes, que la comparación ve una diferencia de verdad: la NUEVA con «limit 49», con la persona más vieja en vez de la más nueva, con la persona solo
     dentro de la ventana (el defecto de antes), con «mio» sin mirar quién lo subió o sin descartar las de una persona de la ventana, debe apartarse del
     oráculo en este juego; y el plan de la nueva en la copia va por los tres índices parciales (el de la 0262 y los dos de la 0263). */
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const pg = createRequire(join(RAIZ, "apps/web/package.json"))("pg");
const { cargarApp } = require("../../pruebas/lib/ts-servidor.cjs");
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const REF = opt("ref", null), SEMILLA = Number(opt("semilla", "1")), CAMBIO = opt("cambio", null);
if (CAMBIO !== null && CAMBIO !== "persona") { console.error("--cambio: el único cambio de resultado que esta herramienta conoce es «persona» (0263)"); process.exit(2); }
if (!REF) { console.error("falta --ref <commit> (el código anterior contra el que se compara)"); process.exit(2); }
// 5 dic (9w-12e) · La URL, por la regla de las pruebas (base-explicita.cjs › urlDeLaBase): en un worktree, solo la de SU base.
const BASE = require("../../pruebas/lib/base-explicita.cjs");
let URL = "";
try { URL = BASE.urlDeLaBase(process.env, BASE.esWorktree(RAIZ)); } catch (e) { console.error(e.message); process.exit(2); }
if (!/@(127\.0\.0\.1|localhost)(:\d+)?\//.test(URL)) { console.error("DATABASE_URL tiene que ser una base local y desechable"); process.exit(2); }

// Lo que memoria no usa va de mentira; fotos-decision.ts (memoriaDe) es el real, del árbol o del commit.
const S = Object.fromEntries(["avisos", "db", "fotos-privadas", "fotos-variantes", "fotos-segunda-opinion", "fotos-revision-copia", "medios", "moderacion", "moderacion-img"]
  .map((m) => [`apps/web/lib/${m}.ts`, m === "db" ? { db: () => { throw new Error("memoria recibe el cliente"); }, tx: async () => { throw new Error("no se usa"); } } : {}]));
const RUTA = "apps/web/lib/fotos-revision.ts";
// 30 nov (0263) · Cómo se reconocen en la copia (sus nombres los pone «like … including all») los tres índices de la memoria, por su definición.
const WHERE_PERSONA = "WHERE ((sha256 IS NOT NULL) AND (capa = 'persona'::text) AND (decision = ANY (ARRAY['publicar'::text, 'rechazar'::text])))";
const indiceDe = (d) => d.includes(WHERE_PERSONA) ? (/\(sha256, uploader_id\)/.test(d) ? "photo_reviews_memoria_persona_quien_idx (0263)" : /\(sha256, id DESC\)/.test(d) ? "photo_reviews_memoria_persona_idx (0263)" : "otro")
  : /\(sha256, id DESC\)/.test(d) && d.includes("(sha256 IS NOT NULL) AND (decision = ANY (ARRAY['publicar'::text, 'rechazar'::text])) AND (capa = ANY (ARRAY['c1'::text, 'c2'::text, 'persona'::text]))") ? "photo_reviews_memoria_idx (0262)" : "otro";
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
// 30 nov (0263) · Lo de una persona detrás de la ventana, a propósito: una o dos decisiones de personas (aprobó para A, para B o para nadie; rechazó; las
// dos en un orden y en el otro) y después de 48 a 130 veredictos de modelos que cuentan (todos rechazos, todos aprobaciones —también de la capa 2 para A—
// o mezclados), con filas que no cuentan en medio.
const P = (decision, quien, motivo = null) => ({ capa: "persona", decision, quien, motivo });
const ANTES = [[P("publicar", A)], [P("publicar", B)], [P("publicar", null)], [P("rechazar", B, "documento")], [P("rechazar", A, null)],
  [P("publicar", A), P("rechazar", B, "violencia")], [P("rechazar", B, "captura"), P("publicar", A)], [P("publicar", A), P("publicar", B)], [P("publicar", B), P("publicar", A)]];
const DESPUES = [(i) => ({ capa: i % 2 ? "c2" : "c1", decision: "rechazar", quien: de(QUIEN), motivo: de(MOTIVOS) }),
  (i) => ({ capa: i % 2 ? "c2" : "c1", decision: "publicar", quien: i % 3 ? A : de(QUIEN), motivo: null }), () => fila(de(modelos))];
for (const r of [48, 49, 50, 51, 52, 60, 130]) for (const antes of ANTES) for (const despues of DESPUES) {
  const fs = [...antes];
  for (let i = 0; i < r; i++) { fs.push(despues(i)); if (azar() < 0.2) fs.push(fila(de(queNo))); }
  nuevoContenido(fs);
}
// Y el corte de los modelos SIN ninguna persona: lo único que decide (un rechazo, o la aprobación de la capa 2 para A) es el veredicto que cuenta más
// viejo, con 48 a 52 aprobaciones de la capa 1 después (con la ventana de 50 de los modelos, cuenta hasta que es el 50.º).
for (const r of [48, 49, 50, 51, 52]) for (const primero of [{ capa: "c1", decision: "rechazar", quien: B, motivo: "violencia" }, { capa: "c2", decision: "rechazar", quien: null, motivo: null },
  { capa: "c2", decision: "publicar", quien: A, motivo: null }]) {
  const fs = [primero];
  for (let i = 1; i < r; i++) { fs.push({ capa: "c1", decision: "publicar", quien: de(QUIEN), motivo: null }); if (azar() < 0.2) fs.push(fila(de(queNo))); }
  nuevoContenido(fs);
}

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
  console.log(`la copia: ${idx.length} índices${idx.some((d) => /capa = ANY/.test(d) && /publicar/.test(d)) ? ", con el parcial de la memoria" : " (SIN el parcial de la memoria: ¿falta migrar la 0262?)"}${
    CAMBIO === "persona" ? (idx.filter((d) => d.includes(WHERE_PERSONA)).length === 2 ? " y los dos de una persona" : " (SIN los dos parciales de una persona: ¿falta migrar la 0263?)") : ""}`);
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

  if (CAMBIO === null) {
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
  } else {
    /* ── --cambio persona (0263) ── El oráculo, aparte de memoriaDe y de la consulta: de las filas de la copia, en el orden en que entraron (id). */
    const MOTIVOS_OK = Object.keys(cargarApp("apps/web/lib/fotos-decision.ts", {}, {}).MOTIVO_TEXTO);
    const porSha = new Map();
    const copia = (await cli.query(`select id::text as id, sha256, uploader_id::text as quien, capa, decision, motivo from photo_reviews where sha256 is not null`)).rows;
    for (const f of copia.map((x) => ({ ...x, id: Number(x.id) })).sort((p, q) => p.id - q.id)) (porSha.get(f.sha256) ?? porSha.set(f.sha256, []).get(f.sha256)).push(f);
    const motivoDe = (m) => (m && MOTIVOS_OK.includes(m) ? m : "reglas");
    const oraculo = (s, u) => {
      const C = (porSha.get(s) ?? []).filter(cuenta), ventana = C.slice(-50).reverse(), mio = (f) => u !== null && f.quien === u;
      const modelosV = ventana.filter((f) => f.capa !== "persona"), Ps = C.filter((f) => f.capa === "persona"), ult = Ps.at(-1) ?? null;
      const aprobo = Ps.some((f) => f.decision === "publicar" && mio(f)), r = modelosV.find((f) => f.decision === "rechazar");
      const filas = [...modelosV.map((f) => ({ id: f.id, decision: f.decision, capa: f.capa, mio: mio(f), motivo: f.motivo })),
        ...(ult ? [{ id: ult.id, decision: ult.decision, capa: "persona", mio: aprobo, motivo: ult.motivo }] : [])].sort((p, q) => q.id - p.id);
      const memoria = ult ? (ult.decision === "rechazar" ? { estado: "rechazada", motivo: motivoDe(ult.motivo) } : aprobo ? { estado: "aprobada" } : null)
        : r ? { estado: "rechazada", motivo: motivoDe(r.motivo) } : modelosV.some((f) => f.decision === "publicar" && f.capa === "c2" && mio(f)) ? { estado: "aprobada" } : null;
      return { filas, memoria, fuera: Ps.some((f) => !ventana.includes(f)) };
    };
    const filasDe = (o) => (o.filas ?? []).map((x) => ({ id: Number(x.id), decision: x.decision, capa: x.capa, mio: x.mio, motivo: x.motivo }));
    const clave = (m) => (m === null ? "sin memoria" : m.estado === "rechazada" ? `rechazada (${m.motivo})` : m.estado);

    // ¿La comparación ve una diferencia cuando la hay? La NUEVA con un defecto inyectado debe apartarse del oráculo en este juego.
    const DEFECTOS = [
      ["limit 49 en la ventana", (t) => t.replace("limit 50", "limit 49")],
      ["la persona más vieja en vez de la más nueva", (t) => t.replace("order by sha256, id desc limit 1)", "order by sha256, id limit 1)")],
      ["la persona solo dentro de la ventana (el defecto de antes)", (t) => t.replace("order by sha256, id desc limit 1)", "and id >= (select coalesce(min(m.id), 0) from modelos m) order by sha256, id desc limit 1)")],
      ["«mio» de la persona sin mirar quién lo subió", (t) => t.replace("and uploader_id = $2::uuid and decision = 'publicar')", "and decision = 'publicar')")],
      ["sin descartar las de una persona de la ventana", (t) => t.replace("from modelos where capa <> 'persona'", "from modelos")],
    ];
    for (const [que, cambio] of DEFECTOS) {
      if (cambio(sqlDe(nuevo)) === sqlDe(nuevo)) throw new Error(`no se pudo inyectar el defecto «${que}»: la consulta nueva ya no tiene ese texto`);
      let vista = false;
      for (const s of shas) {
        for (const u of gente) if (JSON.stringify(await nuevo.memoria(s, u, leyendo(cambio))) !== JSON.stringify(oraculo(s, u).memoria)) { vista = true; break; }
        if (vista) break;
      }
      if (!vista) throw new Error(`el juego de datos no distingue la nueva con «${que}»: no sirve para comparar`);
      console.log(`  la comparación ve el defecto «${que}» (la memoria se aparta del oráculo)`);
    }

    let n = 0, fuera = 0, maxFilas = 0; const resultados = new Map(), cambios = new Map();
    for (const s of shas) for (const u of gente) {
      const a = leyendo(), b = leyendo();
      const ma = await viejo.memoria(s, u, a), mb = await nuevo.memoria(s, u, b), o = oraculo(s, u);
      const fb = JSON.stringify(filasDe(b)), fo = JSON.stringify(o.filas), ja = JSON.stringify(ma), jb = JSON.stringify(mb), jo = JSON.stringify(o.memoria);
      if (fb !== fo || jb !== jo) {
        console.log(`DIFERENTE DEL ORÁCULO · contenido ${s || "«»"} · persona ${u}\n  nueva: ${jb} · ${fb.slice(0, 300)}\n  oráculo: ${jo} · ${fo.slice(0, 300)}`);
        throw new Error("la memoria nueva no lee o no da lo que debe");
      }
      if (!o.fuera && ja !== jb) {
        console.log(`CAMBIÓ FUERA DEL CASO · contenido ${s || "«»"} · persona ${u}\n  vieja: ${ja}\n  nueva: ${jb}`);
        throw new Error("la memoria cambió donde ninguna decisión de una persona queda detrás de la ventana");
      }
      if (o.fuera) { fuera++; if (ja !== jb) cambios.set(`${clave(ma)} → ${clave(mb)}`, (cambios.get(`${clave(ma)} → ${clave(mb)}`) ?? 0) + 1); }
      n++; maxFilas = Math.max(maxFilas, b.filas?.length ?? 0);
      resultados.set(clave(mb), (resultados.get(clave(mb)) ?? 0) + 1);
    }
    const nCambios = [...cambios.values()].reduce((p, q) => p + q, 0), ks = [...cambios.keys()];
    if (!ks.some((k) => k.endsWith("→ aprobada")) || !ks.some((k) => /→ rechazada/.test(k)))
      throw new Error(`el juego de datos no tiene los dos lados del caso (una persona que aprobó y una que rechazó detrás de la ventana): ${ks.join(" · ") || "ningún cambio"}`);
    const plan = (await enviar("explain " + sqlDe(nuevo), [contenidos.at(-1).sha, A])).rows.map((r) => r["QUERY PLAN"]).join("\n");
    const usados = [];
    for (const nombre of new Set([...plan.matchAll(/Index (?:Only )?Scan using (\S+)/g)].map((m) => m[1])))
      usados.push(indiceDe((await cli.query(`select indexdef from pg_indexes where schemaname = 'memoria_comparar' and indexname = $1`, [nombre])).rows[0]?.indexdef ?? ""));
    const faltan = ["photo_reviews_memoria_idx (0262)", "photo_reviews_memoria_persona_idx (0263)", "photo_reviews_memoria_persona_quien_idx (0263)"].filter((x) => !usados.includes(x));
    if (faltan.length || /Seq Scan|photo_reviews_pkey/.test(plan)) throw new Error(`el plan de la nueva (en la copia) no va por sus índices: usa ${usados.join(", ") || "ninguno"}${faltan.length ? `; faltan ${faltan.join(", ")}` : ""}\n${plan}`);
    console.log(`SOLO CAMBIA EL CASO: ${n.toLocaleString("es-US")} preguntas (${shas.length.toLocaleString("es-US")} contenidos × 4 personas): la nueva lee y da lo que dice el oráculo en todas (a lo sumo ${maxFilas} filas)`);
    console.log(`  idéntica a la vieja en las ${(n - fuera).toLocaleString("es-US")} sin una decisión de una persona detrás de la ventana`);
    console.log(`  con alguna detrás de la ventana: ${fuera.toLocaleString("es-US")}; la nueva dice lo de la persona en todas y cambia en ${nCambios.toLocaleString("es-US")}: ${[...cambios].sort((p, q) => q[1] - p[1]).map(([c, v]) => `${c} ${v.toLocaleString("es-US")}`).join(" · ")}`);
    console.log(`  memorias de la nueva: ${[...resultados].sort((p, q) => q[1] - p[1]).map(([c, v]) => `${c} ${v.toLocaleString("es-US")}`).join(" · ")}`);
    console.log(`  plan de la nueva (en la copia): ${usados.join(" · ")}`);
  }
  salida = 0;
} catch (e) {
  console.error(String(e?.message ?? e));
} finally {
  await cli.query("rollback").catch(() => undefined);   // se deshace todo: el esquema y la copia no quedan
  await cli.end();
}
process.exit(salida);
