#!/usr/bin/env node
/* 14 dic (VELOCIDAD paso 3, «integrar con un comando») · Integra el trabajo de un encargo en la rama actual (o en el worktree de --en), paso a paso,
   parando en la primera roja y enseñando solo lo que falla (≤ 30 líneas por paso; lo completo, en el registro que nombra).
   Uso:
     node scripts/ci/integrar.mjs <rama-local | ruta-de-worktree> [--en <worktree-de-integración>] [--seco] [--registros <carpeta>]
   Pasos:
     1. merge --no-ff de la rama del encargo; no resuelve conflictos: si los hay, aborta el merge y los nombra.
     2. el reparto: cada prueba nueva de pruebas/e2e sin parte va a la de su requisito o a la más vacía (scripts/ci/repartir.mjs --nuevas, la lógica
        de pruebas/lib/reparto.cjs), y cada suite al revés nueva sin tiempo en pruebas/reparto-alreves.json se corre una vez y se escribe su tiempo
        (repartir.mjs --alreves con su línea «✓ <suite>  <n> ✓  <s> s»).
     3. tipos y 4. guardianes enteros: las mismas órdenes que --subir (PASOS_LOCALES de scripts/ci/subir.mjs).
     5. las pruebas de lo tocado: la selección y la ejecución de --dirigida (antesDeLanzar de subir.mjs, sin lanzar nada en el CI): las de punta a
        punta solo con un servidor de desarrollo de este árbol; si no, solo las al revés de lo tocado (y lo dice).
     6. un resumen de 5–10 líneas: qué pasó, qué falló y qué archivos cambió el paso 2 (sin commit: lo revisa y lo sube quien integra).
   --seco: solo dice qué haría (qué entra, si hay conflictos, qué pruebas nuevas y suites sin tiempo, qué pruebas de lo tocado), sin tocar nada.
   Cada paso tiene un tope de 10 min: al pasarlo se corta (todo su grupo de procesos) y se dice. Nunca hace commit, push ni pnpm install. */
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; }, flag = (k) => args.includes(k);
const TOPE_MS = 10 * 60_000, MAX_LINEAS = 30;
const SECO = flag("--seco");

// --en: corre la copia de esta herramienta que vive en ese worktree (sus guardianes, su reparto y su subir.mjs son los que cuentan).
if (opt("--en")) {
  const en = resolve(opt("--en"));
  if (!existsSync(join(en, ".git"))) { console.error(`✗ --en ${en}: no es un worktree de git`); process.exit(2); }
  if (realpathSync(en) !== realpathSync(RAIZ)) {
    const suya = join(en, "scripts/ci/integrar.mjs");
    if (!existsSync(suya)) { console.error(`✗ --en ${en}: ese worktree no tiene scripts/ci/integrar.mjs (está en una rama anterior a la herramienta)`); process.exit(2); }
    const resto = args.filter((a, i) => a !== "--en" && args[i - 1] !== "--en").map((a) => (existsSync(a) ? resolve(a) : a));
    const p = spawn(process.execPath, [suya, ...resto], { cwd: en, stdio: "inherit" });
    p.on("close", (c) => process.exit(c ?? 1));
    await new Promise(() => {});
  }
}

// El paso 5 corre en su propio proceso (así el tope puede cortar a todo su grupo, pruebas incluidas).
if (flag("--paso-pruebas")) {
  const [base, head] = [opt("--base"), opt("--head")];
  const SUBIR = await import("./subir.mjs");
  const archivos = git("diff", "--no-renames", "--name-only", "-z", base, head).split("\0").filter(Boolean);
  const io = SUBIR.ioLanzar(), antes = git("status", "--porcelain");
  io.limpio = () => git("status", "--porcelain") === antes; // el paso 2 deja el reparto cambiado sin commit: «limpio» = igual que antes de las pruebas
  const ok = await SUBIR.antesDeLanzar({ archivos, base, head, io, ci: null });
  process.exit(ok ? 0 : 1);
}

function git(...a) { return execFileSync("git", a, { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 }); }
const gitOk = (...a) => { try { return { ok: true, out: git(...a) }; } catch (e) { return { ok: false, out: `${e.stdout ?? ""}${e.stderr ?? ""}`, status: e.status }; } };

const objetivo = args.find((a, i) => !a.startsWith("--") && !["--en", "--registros", "--base", "--head"].includes(args[i - 1]));
if (!objetivo) { console.error("Uso: node scripts/ci/integrar.mjs <rama-local | ruta-de-worktree> [--en <worktree>] [--seco] [--registros <carpeta>]"); process.exit(2); }

const sello = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const REG = resolve(opt("--registros") ?? join(tmpdir(), "tolatino-integrar", sello));
mkdirSync(REG, { recursive: true });
const decir = (l = "") => console.log(l);
const resumen = [];

/** Lo que entra: una rama local o el HEAD de un worktree (que tiene que estar limpio: lo que no tiene commit no entra). */
function resolverObjetivo(x) {
  if (existsSync(x) && existsSync(join(x, ".git"))) {
    const sucio = execFileSync("git", ["status", "--porcelain"], { cwd: x, encoding: "utf8" }).trim();
    if (sucio) return { error: `el worktree ${x} tiene cambios sin commit (${sucio.split("\n").length}): lo que no tiene commit no entra; haz commit allí y repite` };
    const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: x, encoding: "utf8" }).trim();
    const rama = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: x, encoding: "utf8" }).trim();
    return { sha, etiqueta: rama === "HEAD" ? basename(x) : rama };
  }
  const r = gitOk("rev-parse", "--verify", "--quiet", `${x}^{commit}`);
  if (!r.ok) return { error: `no existe la rama (o el commit) «${x}» ni un worktree con esa ruta` };
  return { sha: r.out.trim(), etiqueta: x };
}

/** Corre una orden con tope; guarda todo en el registro del paso y devuelve { codigo, salida, cortado, registro }. */
function correr(nombre, cmd, cargs, { env = {}, tope = TOPE_MS } = {}) {
  const registro = join(REG, `${nombre}.log`);
  return new Promise((ok) => {
    const ini = Date.now();
    const p = spawn(cmd, cargs, { cwd: RAIZ, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true });
    let salida = "", cortado = false;
    const mira = (d) => { salida += d; if (salida.length > 8e6) salida = salida.slice(-4e6); };
    p.stdout.on("data", mira); p.stderr.on("data", mira);
    const reloj = setTimeout(() => {
      cortado = true;
      try { process.kill(-p.pid, "SIGTERM"); } catch { /* ya terminó */ }
      setTimeout(() => { try { process.kill(-p.pid, "SIGKILL"); } catch { /* ya terminó */ } }, 5000).unref();
    }, tope);
    p.on("close", (codigo) => {
      clearTimeout(reloj);
      writeFileSync(registro, salida);
      ok({ codigo: cortado ? null : codigo, salida, cortado, registro, seg: Math.round((Date.now() - ini) / 1000) });
    });
    p.on("error", (e) => { clearTimeout(reloj); writeFileSync(registro, String(e)); ok({ codigo: 127, salida: String(e), cortado: false, registro, seg: 0 }); });
  });
}

/** Enseña solo lo que falla de una salida (lo que casa con «filtro»), como mucho MAX_LINEAS, y dónde está lo demás. */
function ensenar(salida, filtro, registro) {
  const malas = salida.split("\n").filter((l) => filtro.test(l));
  const lineas = malas.length ? malas : salida.trim().split("\n").slice(-10);
  for (const l of lineas.slice(0, MAX_LINEAS)) decir(`    ${l.slice(0, 300)}`);
  if (lineas.length > MAX_LINEAS) decir(`    … ${lineas.length - MAX_LINEAS} línea(s) más`);
  decir(`    todo en ${registro}`);
}

function parar(paso, motivo) {
  resumen.push(`✗ ${paso}: ${motivo}`);
  // Revisión del 14 dic · Una roja después del merge deja el commit del merge puesto (y el reparto escrito, sin commit): se dice y se da la vuelta atrás,
  // que la decide quien integra (esta herramienta nunca deshace ni empuja sola).
  let ahora = ""; try { ahora = git("rev-parse", "HEAD").trim(); } catch { /* sin git: nada que decir */ }
  if (typeof base === "string" && base && ahora && ahora !== base)
    resumen.push(`! el merge quedó hecho (${ahora.slice(0, 12)}) con esta roja; para volver a como estaba: git reset --hard ${base.slice(0, 12)}`);
  final(1);
}
function final(codigo) {
  decir("\n── resumen ──");
  for (const l of resumen.slice(0, 10)) decir(l);
  decir(`registros: ${REG}`);
  process.exit(codigo);
}

// ── 1. merge ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
const obj = resolverObjetivo(objetivo);
if (obj.error) { console.error(`✗ ${obj.error}`); process.exit(2); }
const actual = git("rev-parse", "--abbrev-ref", "HEAD").trim(), base = git("rev-parse", "HEAD").trim();
decir(`${SECO ? "(seco) " : ""}integrar ${obj.etiqueta} (${obj.sha.slice(0, 12)}) en ${actual} (${base.slice(0, 12)}) · ${RAIZ}`);
const yaDentro = gitOk("merge-base", "--is-ancestor", obj.sha, base).ok;
let tocado = [], cabezaSeco = null;
if (yaDentro) {
  decir(`1. merge: ${obj.etiqueta} ya está integrada en ${actual}: nada que unir`);
  resumen.push(`= ${obj.etiqueta} ya estaba integrada en ${actual}: no se hizo nada`);
  final(0);
}
const fuera = git("status", "--porcelain").trim();
if (fuera && !SECO) parar("1. merge", `el árbol de ${actual} tiene cambios sin commit (${fuera.split("\n").length}): integra sobre un árbol limpio`);
const entran = git("diff", "--no-renames", "--name-only", "-z", `${base}...${obj.sha}`).split("\0").filter(Boolean);
if (SECO) {
  const mt = gitOk("merge-tree", "--write-tree", "--name-only", "--no-messages", base, obj.sha);
  const choques = mt.ok ? [] : mt.out.trim().split("\n").slice(1).filter(Boolean);
  cabezaSeco = mt.ok ? mt.out.trim().split("\n")[0] : obj.sha; // el árbol que dejaría el merge (sin conflictos), o la punta del encargo
  decir(`1. merge (seco): entrarían ${entran.length} archivo(s)${choques.length ? ` · CON CONFLICTOS en ${choques.length}: ${choques.slice(0, 10).join(" ")} (se abortaría)` : " · sin conflictos"}`);
  tocado = entran;
} else {
  const m = gitOk("merge", "--no-ff", "--no-edit", "-m", `Integrar ${obj.etiqueta}`, obj.sha);
  if (!m.ok) {
    const choques = gitOk("diff", "--name-only", "--diff-filter=U").out.trim().split("\n").filter(Boolean);
    gitOk("merge", "--abort");
    writeFileSync(join(REG, "1-merge.log"), m.out);
    decir(`1. merge: ✗ ${choques.length ? `conflictos en ${choques.length} archivo(s); merge abortado, el árbol queda como estaba:` : "el merge falló; abortado:"}`);
    for (const f of (choques.length ? choques : m.out.trim().split("\n")).slice(0, MAX_LINEAS)) decir(`    ${f}`);
    parar("1. merge", choques.length ? `conflictos en ${choques.join(" ").slice(0, 200)} (no se resuelven solos)` : "el merge falló");
  }
  tocado = git("diff", "--no-renames", "--name-only", "-z", base, "HEAD").split("\0").filter(Boolean);
  decir(`1. merge: ✓ ${tocado.length} archivo(s) · ${git("rev-parse", "--short", "HEAD").trim()}`);
  resumen.push(`✓ merge de ${obj.etiqueta}: ${tocado.length} archivo(s)`);
}

// ── 2. reparto ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const RP = createRequire(import.meta.url)("../../pruebas/lib/reparto.cjs");
const cambiadosPaso2 = [];
// En seco el merge no se hizo: lo que «existe» se mira en el árbol que dejaría (cabezaSeco), no en el disco.
const existe = (f) => (SECO ? gitOk("cat-file", "-e", `${cabezaSeco}:${f}`).ok : existsSync(join(RAIZ, f)));
{
  const asignadas = new Set((RP.leer(RAIZ)?.partes ?? []).flat());
  const e2eNuevas = tocado.filter((f) => /^pruebas\/e2e\/[^/_][^/]*\.cjs$/.test(f) && existe(f)).map((f) => basename(f, ".cjs")).filter((n) => !asignadas.has(n));
  if (e2eNuevas.length && SECO) decir(`2. reparto (seco): ${e2eNuevas.length} prueba(s) nueva(s) sin parte irían a la de su requisito o a la más vacía (repartir.mjs --nuevas): ${e2eNuevas.join(" ")}`);
  else if (e2eNuevas.length) {
    const r = await correr("2-reparto", process.execPath, ["scripts/ci/repartir.mjs", "--nuevas", ...(SECO ? ["--seco"] : [])]);
    decir(`2. reparto: ${r.salida.trim().split("\n").pop()}`);
    if (r.codigo !== 0) { ensenar(r.salida, /✗/, r.registro); parar("2. reparto", r.cortado ? "se pasó de 10 min y se cortó" : "repartir.mjs --nuevas falló"); }
    if (!SECO) cambiadosPaso2.push(RP.ARCHIVO);
  } else decir("2. reparto: ninguna prueba de punta a punta nueva sin parte");
  const conTiempo = RP.leerAlReves(RAIZ)?.seg ?? {};
  const suitesNuevas = tocado.filter((f) => /^pruebas\/alreves\/alreves[^/]*\.cjs$/.test(f) && existe(f)).map((f) => basename(f, ".cjs")).filter((n) => !(n in conTiempo));
  if (SECO && suitesNuevas.length) decir(`2. al revés (seco): se correría una vez y se mediría: ${suitesNuevas.join(" ")}`);
  else if (!suitesNuevas.length) decir("2. al revés: ninguna suite nueva sin tiempo");
  for (const s of SECO ? [] : suitesNuevas) {
    // Como el corredor: la pasada final de guardianes de la suite (pruebas/lib/alreves-fin.cjs) se cambia por la huella del árbol, que tiene que
    // quedar idéntica (los guardianes enteros corren en el paso 4). Así el tiempo medido es el mismo que el del carril «al revés» del CI.
    const ARBOL = createRequire(import.meta.url)("../../pruebas/lib/arbol.cjs");
    const huella = ARBOL.huella(RAIZ).digest;
    const r = await correr(`2-alreves-${s}`, process.execPath, [`pruebas/alreves/${s}.cjs`], { env: { ALREVES_CORREDOR: `${process.pid}:${huella}` } });
    const n = (r.salida.match(/^\s*✓/gm) ?? []).length, malas = (r.salida.match(/^\s*✗/gm) ?? []).length;
    if (r.codigo !== 0 || malas || !n || ARBOL.huella(RAIZ).digest !== huella) {
      decir(`2. al revés: ✗ ${s} ${r.cortado ? "se pasó de 10 min y se cortó" : `salió con ${r.codigo}${malas ? ` y ${malas} ✗` : ""}${n ? "" : ", sin ningún ✓"}${ARBOL.huella(RAIZ).digest !== huella ? " y dejó el árbol cambiado" : ""}`}`);
      ensenar(r.salida, /✗|NO$/, r.registro);
      parar("2. al revés", `${s} en rojo: no se mide una suite que no pasa`);
    }
    const linea = `✓ ${s.padEnd(16)} ${String(n).padStart(4)} ✓ ${String(r.seg).padStart(5)} s`;
    writeFileSync(join(REG, `2-alreves-${s}.linea`), linea + "\n");
    const w = await correr(`2-alreves-${s}-tiempo`, process.execPath, ["scripts/ci/repartir.mjs", "--alreves", "--duraciones", join(REG, `2-alreves-${s}.linea`)]);
    if (w.codigo !== 0) { ensenar(w.salida, /✗/, w.registro); parar("2. al revés", `no pude escribir el tiempo de ${s}`); }
    decir(`2. al revés: ✓ ${s}: ${n} ✓ en ${r.seg} s → ${RP.ARCHIVO_ALREVES}`);
    if (!cambiadosPaso2.includes(RP.ARCHIVO_ALREVES)) cambiadosPaso2.push(RP.ARCHIVO_ALREVES);
  }
  if (cambiadosPaso2.length) resumen.push(`✓ reparto: cambió ${cambiadosPaso2.join(" y ")} (sin commit)`);
}

// ── 3. tipos y 4. guardianes ───────────────────────────────────────────────────────────────────────────────────────────────
const { PASOS_LOCALES } = await import("./subir.mjs");
for (const [n, clave, filtro] of [["3. tipos", "tipos", /error TS\d+|ERR_|✗|Error:/], ["4. guardianes", "guardianes", /^\s+\[[A-Za-z0-9_]+\]|^✗|guardián desconocido|^\s+\[fragmentos\]/]]) {
  const [cmd, cargs] = PASOS_LOCALES[clave];
  if (SECO) { decir(`${n} (seco): ${basename(cmd)} ${cargs.join(" ")}`); continue; }
  const r = await correr(clave === "tipos" ? "3-tipos" : "4-guardianes", cmd, cargs);
  if (r.codigo === 0) { decir(`${n}: ✓ (${r.seg} s)`); resumen.push(`✓ ${n.slice(3)} (${r.seg} s)`); continue; }
  decir(`${n}: ✗ ${r.cortado ? "se pasó de 10 min y se cortó" : `salió con ${r.codigo}`} (${r.seg} s)`);
  ensenar(r.salida, filtro, r.registro);
  parar(n, r.cortado ? "se cortó al pasar 10 min" : `en rojo (${r.salida.split("\n").filter((l) => filtro.test(l)).length} línea(s) que fallan)`);
}

// ── 5. pruebas de lo tocado ────────────────────────────────────────────────────────────────────────────────────────────────
if (SECO) {
  const SUBIR = await import("./subir.mjs"), io = SUBIR.ioLanzar();
  const sel = SUBIR.seleccionDirecta({ archivos: tocado, catalogo: io.catalogo(cabezaSeco), buscar: io.buscar(cabezaSeco), migr: io.migr?.(cabezaSeco) ?? null });
  const r = SUBIR.recortarLocal(sel, io.duraciones("HEAD"), {});
  decir(`5. pruebas de lo tocado (seco, con los archivos que entrarían): ${r.correr.length} aquí${r.correr.length ? `: ${r.correr.map((t) => t.nombre).join(" ").slice(0, 400)}` : ""}${r.soloCI.length ? ` · ${r.soloCI.length} solo en el CI` : ""} · las de punta a punta, solo con un servidor de desarrollo de este árbol`);
  resumen.push(`(seco) no se tocó nada · ${entran.length} archivo(s) entrarían · ${r.correr.length} prueba(s) de lo tocado aquí`);
  final(0);
}
{
  const head = git("rev-parse", "HEAD").trim();
  const r = await correr("5-pruebas", process.execPath, [fileURLToPath(import.meta.url), "--paso-pruebas", "--base", base, "--head", head]);
  const sinNada = /NO HAY: pruebas locales/.test(r.salida), saltadas = r.salida.split("\n").filter((l) => /^SALTADO/.test(l));
  if (r.codigo === 0) {
    decir(`5. pruebas de lo tocado: ✓ ${sinNada ? "ninguna que correr aquí" : "en verde"} (${r.seg} s)`);
    for (const l of saltadas.slice(0, 5)) decir(`    ${l.slice(0, 300)}`);
    resumen.push(`✓ pruebas de lo tocado${sinNada ? ": ninguna aquí" : ""}${saltadas.length ? ` (${saltadas.length} aviso(s) SALTADO: las de punta a punta sin servidor quedan para el CI)` : ""}`);
  } else {
    decir(`5. pruebas de lo tocado: ✗ ${r.cortado ? "se pasó de 10 min y se cortó" : `salió con ${r.codigo}`} (${r.seg} s)`);
    ensenar(r.salida, /✗|FALTA|no se lanzó|SALTADO|Error/, r.registro);
    parar("5. pruebas de lo tocado", r.cortado ? "se cortó al pasar 10 min" : "en rojo");
  }
}
resumen.push(`→ listo para revisar y subir: ${git("rev-parse", "--short", "HEAD").trim()} en ${actual}${cambiadosPaso2.length ? ` + ${cambiadosPaso2.join(", ")} sin commit` : ""}`);
final(0);
