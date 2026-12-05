#!/usr/bin/env node
/* 4 dic · Decisión BE · Un push a main cuyo ÁRBOL ya pasó entero en el CI no repite los carriles largos (punta a punta, al revés, dispositivos).
   `subir.mjs --dirigida` lanza una corrida COMPLETA (alcance=todo, sin «solo») en la rama de trabajo y `--subir` exige esa corrida verde del mismo
   árbol: el push a main que sigue trae el mismo árbol, y volver a correr las ~250 pruebas sobre el mismo código no dice nada nuevo. Este script
   corre en el trabajo «cambios» de .github/workflows/ci.yml y dice si ESTA corrida puede reusar los carriles largos de otra.
   Reusa SOLO si todo esto se cumple (cualquier duda o error de la API o de git = no reusa = corrida entera):
   - esta corrida es un push a refs/heads/main (nunca programada, a mano ni pull_request) que no es de solo documentos;
   - la otra es una corrida de .github/workflows/ci.yml de ESTE repo (repository y head_repository: nunca un fork), de evento workflow_dispatch o
     push (nunca pull_request ni schedule), terminada en success en su PRIMER intento (run_attempt 1), empezada hace menos de VENTANA_H horas y que
     no es esta misma;
   - el árbol de su commit es el MISMO que el de github.sha: lo dice la API (head_commit.tree_id) Y lo confirma git (rev-parse <sha>^{tree}, trayendo
     el commit si hace falta);
   - sus entradas son las de una corrida entera: el paso «entradas: …» de su trabajo «alcance» dice alcance=todo, «solo» vacío, aprobar=no y
     medir=no (ENTRADAS_ENTERAS de scripts/ci/corrida.mjs, como la puerta de producción);
   - los trabajos de ESE primer intento (attempts/1/jobs, la lista completa) son los de una pasada completa en verde (trabajosCompletos de
     corrida.mjs: alcance, la verificación, seguridad, web, «la tubería», los 9 dispositivos y TODAS las partes de «al revés» y de «todas las
     fases» en verde; solo confirmación y anchos pueden quedar saltados);
   - y no reusó a su vez (su trabajo «alcance» no trae el paso «reuso: corrida …»): un reuso nunca encadena otro.
   Lo que no cambia: tipos, build, guardianes, seguridad, contratos, base real y web corren siempre; el despliegue a pruebas tampoco; la
   puerta de producción (corrida.mjs --produccion) no acepta una corrida que reusó (le faltan los carriles). Guardián reusoDeCorrida; al revés:
   alrevesReuso.
   5 dic · Decisión BF (revisión del proceso 2, punto 6) · Con el reuso, «verificación · imágenes y producción como código» tampoco se repite (era
   el camino crítico de esos push a main: 6,6 de 7,3 min en 47493350956): la corrida reusada la pasó en verde sobre el MISMO árbol (trabajosCompletos
   exige su «verificación · imágenes» en verde), y la compuerta «verificar» la perdona solo con un reuso de verdad en un push.
   Uso:
     node scripts/ci/reuso.mjs              lee EVENTO, REF, SHA, REPO, CORRIDA, ALCANCE y GH_TOKEN del entorno, dice si reusa y lo escribe en
                                            $GITHUB_OUTPUT (reusa=<id de la corrida o vacío>, arbol=<árbol de SHA>), UNA vez y al final
     node scripts/ci/reuso.mjs --buscar <sha> [--repo dueño/nombre]
                                            lo mismo contra la API de verdad (gh api) y el git local, como si fuera un push a main de <sha>; sin escribir nada
     node scripts/ci/reuso.mjs --casos      los casos puros (sin red); los corre el guardián reusoDeCorrida */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ENTRADAS_ENTERAS, trabajosCompletos } from "./corrida.mjs";

const SHA40 = /^[0-9a-f]{40}$/;
// Cuánto vale una corrida para reusarla: la dirigida completa y el --subir que la sigue van en la misma hora; una de hace días se repite entera.
export const VENTANA_H = 24;
export const EVENTOS_REUSABLES = Object.freeze(["workflow_dispatch", "push"]);
// Cuántas candidatas con el mismo árbol (según la API) se miran a fondo como mucho.
export const TOPE_CANDIDATAS = 5;
// El paso del trabajo «alcance» que dice que una corrida reusó (ci.yml lo escribe en su NOMBRE: la API enseña los nombres de los pasos).
export const PASO_REUSO = /^reuso: corrida (\d+) · árbol ([0-9a-f]{40})$/;
const no = (motivo) => ({ ok: false, motivo });
const nombre = (j) => String(j?.name ?? "");

/** El reuso que declara una corrida (de los pasos de su trabajo «alcance»): { corrida, arbol } o null. */
export function reusoDe(trabajos) {
  for (const j of Array.isArray(trabajos) ? trabajos : []) {
    if (!/^alcance \(/.test(nombre(j))) continue;
    for (const s of Array.isArray(j?.steps) ? j.steps : []) { const m = PASO_REUSO.exec(String(s?.name ?? "")); if (m) return { corrida: m[1], arbol: m[2] }; }
  }
  return null;
}

/** Lo que se mira de la corrida sola, sin red: flujo, repo, evento, primer intento, verde, el árbol según la API, la hora. */
export function corridaCandidata(r, { arbol, repo, corridaActual = null, ahora = Date.now() } = {}) {
  try {
    if (!r || typeof r !== "object") return no("corrida vacía");
    if (!SHA40.test(arbol ?? "")) return no("sin el árbol de este commit");
    if (corridaActual !== null && String(r.id) === String(corridaActual)) return no("es esta misma corrida");
    if (r.path !== ".github/workflows/ci.yml") return no(`flujo ${r.path}`);
    if (!repo || r.repository?.full_name !== repo || r.head_repository?.full_name !== repo) return no("de otro repositorio (o de un fork)");
    if (!EVENTOS_REUSABLES.includes(r.event)) return no(`evento ${r.event} (solo push o a mano; nunca pull_request ni programada)`);
    if (r.run_attempt !== 1) return no(`intento ${r.run_attempt} (solo vale el primero)`);
    if (r.status !== "completed" || r.conclusion !== "success") return no(`terminó ${r.status}/${r.conclusion}`);
    if (!SHA40.test(r.head_sha ?? "")) return no("sin el commit de la corrida");
    if (r.head_commit?.tree_id !== arbol) return no(`otro árbol según la API (${String(r.head_commit?.tree_id).slice(0, 12)})`);
    const t0 = Date.parse(r.run_started_at ?? r.created_at ?? "");
    if (!(Number.isFinite(t0) && ahora - t0 >= 0 && ahora - t0 <= VENTANA_H * 3_600_000)) return no(`empezó hace más de ${VENTANA_H} h (o sin hora)`);
    return { ok: true };
  } catch (e) {
    return no(`error: ${String(e?.message ?? e).split("\n")[0].slice(0, 160)}`);
  }
}

/** ¿La corrida r (como la da la API) y los trabajos de su PRIMER intento dejan reusar sus carriles largos para el árbol `arbol`?
    arbolDeRun: el árbol de r.head_sha según git (no según la API). ahora: ms. */
export function corridaReusable(r, trabajos, { arbol, arbolDeRun, repo, corridaActual = null, ahora = Date.now() } = {}) {
  try {
    const c = corridaCandidata(r, { arbol, repo, corridaActual, ahora });
    if (!c.ok) return c;
    if (arbolDeRun !== arbol) return no(`otro árbol según git (${String(arbolDeRun).slice(0, 12)})`);
    if (!Array.isArray(trabajos) || !trabajos.length) return no("sin los trabajos de su primer intento");
    const al = trabajos.filter((j) => /^alcance \(/.test(nombre(j)));
    const entradas = al.flatMap((j) => (Array.isArray(j?.steps) ? j.steps : []).map((s) => String(s?.name ?? ""))).filter((s) => s.startsWith("entradas: "));
    if (al.length !== 1 || entradas.length !== 1 || !ENTRADAS_ENTERAS.test(entradas[0])) return no(`no es una corrida entera (${entradas[0] ?? "sin el paso de las entradas"})`);
    if (reusoDe(trabajos)) return no("reusó a su vez otra corrida (un reuso no encadena otro)");
    const t = trabajosCompletos(trabajos);
    if (!t.ok) return no(`no es una pasada completa en verde: ${t.motivo}`);
    return { ok: true };
  } catch (e) {
    return no(`error: ${String(e?.message ?? e).split("\n")[0].slice(0, 160)}`);
  }
}

/** ¿Esta corrida (evento, ref, sha) reusa otra? api: { corridas() → lista de corridas de ci.yml (la API, sin filtrar), trabajos1(id) → los trabajos
    del intento 1, lista completa }. arbolDe(sha) → el árbol según git (trae el commit si hace falta; si no puede, lanza). Cualquier error = no. */
export function buscarReuso({ evento, ref, sha, alcance = "todo", repo, corridaActual = null, api, arbolDe, ahora = Date.now() }) {
  try {
    if (evento !== "push") return no(`evento ${evento || "(vacío)"}: el reuso solo es de un push a main`);
    if (ref !== "refs/heads/main") return no(`rama ${ref || "(vacía)"}: el reuso solo es de un push a main`);
    if (alcance !== "todo") return no(`alcance ${alcance || "(vacío)"}: no hay carriles largos que reusar`);
    if (!SHA40.test(sha ?? "")) return no("sin commit");
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) return no("sin repo");
    if (!api || typeof arbolDe !== "function") return no("sin acceso a la API de GitHub o a git");
    const arbol = arbolDe(sha);
    if (!SHA40.test(arbol ?? "")) return no("git no dio el árbol de este commit");
    const lista = api.corridas();
    if (!Array.isArray(lista)) return no("la API respondió algo que no es una lista de corridas");
    const motivos = [];
    // Lo barato primero (sin red) y ANTES del tope: una corrida que no vale por evento, intento, conclusión, repo u hora no ocupa un lugar
    // del tope (si no, unas pull_request o programadas recientes del mismo árbol desplazaban a la buena; revisión de BE, 4 dic).
    const candidatas = [];
    for (const r of lista.filter((x) => x?.head_commit?.tree_id === arbol && String(x?.id) !== String(corridaActual))) {
      const previa = corridaCandidata(r, { arbol, repo, corridaActual, ahora });
      if (!previa.ok) { motivos.push(`${r?.id}: ${previa.motivo}`); continue; }
      if (candidatas.length < TOPE_CANDIDATAS) candidatas.push(r);
    }
    for (const r of candidatas) {
      let arbolDeRun = "";
      try { arbolDeRun = arbolDe(r.head_sha); } catch (e) { motivos.push(`${r.id}: git no pudo leer su commit (${String(e?.message ?? e).split("\n")[0].slice(0, 80)})`); continue; }
      const c = corridaReusable(r, api.trabajos1(r.id), { arbol, arbolDeRun, repo, corridaActual, ahora });
      if (c.ok) return { ok: true, corrida: String(r.id), arbol, evento: r.event, rama: r.head_branch, motivos };
      motivos.push(`${r.id}: ${c.motivo}`);
    }
    return { ...no(motivos.join(" · ") || "ninguna corrida reciente de ci.yml con el mismo árbol"), arbol };
  } catch (e) {
    return no(`la API o git fallaron (${String(e?.message ?? e).split("\n")[0].slice(0, 160)})`);
  }
}

/** La API de verdad (gh api, GH_TOKEN en el CI; solo lectura). */
export function apiReuso({ repo }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) return null;
  const pide = (ruta) => JSON.parse(execFileSync("gh", ["api", "-H", "Accept: application/vnd.github+json", ruta], { encoding: "utf8", timeout: 30000, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }));
  return {
    corridas: () => pide(`repos/${repo}/actions/workflows/ci.yml/runs?status=success&per_page=100`).workflow_runs,
    trabajos1: (id) => {
      if (!/^\d+$/.test(String(id))) throw new Error("corrida rara");
      const d = pide(`repos/${repo}/actions/runs/${id}/attempts/1/jobs?per_page=100`);
      if (!Array.isArray(d?.jobs) || d.total_count !== d.jobs.length) throw new Error(`lista de trabajos incompleta (${d?.jobs?.length} de ${d?.total_count})`);
      return d.jobs;
    },
  };
}

/** El árbol de un commit según git; si no está (el checkout del CI es de un commit), lo trae de origin sin historia. */
export function arbolGit(sha) {
  if (!SHA40.test(sha ?? "")) throw new Error("commit raro");
  const g = (...a) => execFileSync("git", a, { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] }).trim();
  try { return g("rev-parse", "--verify", "-q", `${sha}^{tree}`); } catch { g("fetch", "--no-tags", "--depth=1", "origin", sha); return g("rev-parse", "--verify", "-q", `${sha}^{tree}`); }
}

function casos() {
  let bien = 0, total = 0;
  const ok = (c, que) => { total++; if (c) bien++; console.log(`  ${c ? "✓" : "✗"} ${que}`); };
  const s = (c) => c.repeat(40), RP = "dueno/repo", T = s("a"), AHORA = Date.parse("2026-12-04T12:00:00Z");
  const J = (name, conclusion = "success", extra = {}) => ({ name, status: "completed", conclusion, ...extra });
  const DSP = ["iphone-se", "iphone-15", "iphone-15-pro-max", "pixel", "galaxy", "ipad", "escritorio-1024", "escritorio-1280", "escritorio-1440"];
  const ent = (e = "entradas: alcance=todo · solo=«» · aprobar=no · medir=no", mas = []) => [{ name: "Run actions/checkout@v4" }, { name: e }, ...mas];
  const trabajos = ({ e, mas, n = 12, quita = null, rojo = null } = {}) => [J("alcance (todo o solo documentos)", "success", { steps: ent(e, mas) }), J("verificación · señal rápida (x)"), J("verificación · contratos (x)"), J("verificación · imágenes y x"), J("verificación · base real (x)"),
    J("tipos · build · guardianes"), J("seguridad · Semgrep"), J("web · build"), ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => J(`punta a punta · al revés · ${i}/8`)),
    ...Array.from({ length: n }, (_, i) => J(`punta a punta · todas las fases · ${i + 1}/${n}`)), ...DSP.map((d) => J(`dispositivo · ${d}`)),
    J("confirmación · ${{ matrix.nombre }}", "skipped"), J("punta a punta · ancho ${{ matrix.id }}", "skipped"), J("la tubería (x)")]
    .filter((j) => !(quita && quita.test(j.name))).map((j) => (rojo && rojo.test(j.name) ? { ...j, conclusion: rojo.c ?? "failure" } : j));
  const run = (x = {}) => ({ id: 40, path: ".github/workflows/ci.yml", repository: { full_name: RP }, head_repository: { full_name: RP }, event: "workflow_dispatch", head_branch: "claude/x", head_sha: s("1"),
    head_commit: { id: s("1"), tree_id: T }, status: "completed", conclusion: "success", run_attempt: 1, run_started_at: "2026-12-04T11:00:00Z", ...x });
  const R = (r = run(), t = trabajos(), x = {}) => corridaReusable(r, t, { arbol: T, arbolDeRun: T, repo: RP, corridaActual: 99, ahora: AHORA, ...x });
  const NO = (v, re) => !v.ok && re.test(v.motivo);
  ok(R().ok, "una dirigida completa (alcance=todo, sin «solo»), verde en su primer intento y con el mismo árbol → reusa");
  ok(R(run({ event: "push", head_branch: "main" })).ok, "un push a main completo con el mismo árbol (un revert, un rebase sin cambios) → reusa");
  ok(R(run(), trabajos({ n: 8 })).ok && R(run(), trabajos({ n: 4 })).ok, "la punta a punta en otra cantidad de partes, todas en verde → reusa");
  ok(NO(R(run(), trabajos(), { arbolDeRun: s("b") }), /otro árbol según git/) && NO(R(run({ head_commit: { tree_id: s("b") } })), /otro árbol según la API/), "otro árbol (según git o según la API) → no");
  ok(NO(R(run({ run_attempt: 2 })), /intento 2/), "verde en el segundo intento → no (solo el primero)");
  ok(NO(R(run(), trabajos({ e: "entradas: alcance=regresion · solo=«evt6c adm7i» · aprobar=no · medir=no" })), /no es una corrida entera/), "una dirigida con «solo» → no");
  ok(NO(R(run(), trabajos({ e: "entradas: alcance=todo · solo=«evt6c» · aprobar=no · medir=no" })), /no es una corrida entera/) && NO(R(run(), trabajos({ e: "entradas: alcance=todo · solo=«» · aprobar=si · medir=no" })), /no es una corrida entera/)
    && NO(R(run(), trabajos({ e: "entradas: alcance=pantallas · solo=«» · aprobar=no · medir=no" })), /no es una corrida entera/), "alcance=todo con «solo», aprobar=si o alcance=pantallas → no");
  ok(NO(R(run({ event: "pull_request" })), /evento pull_request/) && NO(R(run({ event: "schedule" })), /evento schedule/), "una corrida de pull_request o programada → no");
  ok(NO(R(run({ conclusion: "failure" })), /terminó/) && NO(R(run({ conclusion: "cancelled" })), /terminó/) && NO(R(run({ status: "in_progress", conclusion: null })), /terminó/), "roja, cancelada o sin terminar → no");
  ok(NO(R(run({ head_repository: { full_name: "otro/fork" } })), /otro repositorio/) && NO(R(run({ repository: { full_name: "otro/repo" } })), /otro repositorio/) && NO(R(run({ path: ".github/workflows/otro.yml" })), /flujo/), "de un fork, de otro repo o de otro flujo → no");
  ok(NO(R(run({ id: 99 })), /esta misma corrida/), "esta misma corrida → no");
  ok(NO(R(run({ run_started_at: "2026-12-03T11:00:00Z" })), /más de 24 h/) && NO(R(run({ run_started_at: "", created_at: "" })), /sin hora/), `de hace más de ${VENTANA_H} h, o sin hora → no`);
  ok(NO(R(run(), trabajos({ quita: /^dispositivo · galaxy$/ })), /pasada completa/) && NO(R(run(), trabajos({ quita: /todas las fases · 12\/12$/ })), /pasada completa/) && NO(R(run(), trabajos({ quita: /al revés · 3\/8$/ })), /pasada completa/),
    "le falta un dispositivo, una parte de «todas las fases» o una de «al revés» → no");
  ok(NO(R(run(), trabajos({ rojo: Object.assign(/^dispositivo · pixel$/, { c: "skipped" }) })), /pasada completa/) && NO(R(run(), trabajos({ rojo: /^punta a punta · todas las fases · 2\/12$/ })), /pasada completa/), "un carril largo saltado o rojo (aunque la corrida diga success) → no");
  ok(NO(R(run(), trabajos({ mas: [{ name: `reuso: corrida 12 · árbol ${T}` }], rojo: Object.assign(/^(punta a punta|dispositivo) /, { c: "skipped" }) })), /reusó|pasada completa/)
    && NO(R(run(), trabajos({ mas: [{ name: `reuso: corrida 12 · árbol ${T}` }] })), /reusó a su vez/), "una corrida que reusó otra → no (el reuso no encadena)");
  ok(NO(R(run(), []), /sin los trabajos/) && NO(R(run(), trabajos().filter((j) => !/^alcance/.test(j.name))), /no es una corrida entera/) && NO(R(null), /vacía/), "sin trabajos, sin el paso de las entradas o sin corrida → no");
  ok(reusoDe(trabajos({ mas: [{ name: `reuso: corrida 12 · árbol ${T}` }] }))?.corrida === "12" && reusoDe(trabajos({ mas: [{ name: "reuso: no" }] })) === null, "reusoDe lee el paso «reuso: corrida N · árbol T» del trabajo «alcance»");
  // buscarReuso: el cableado, con una API y un git de mentira.
  const arboles = { [s("9")]: T, [s("1")]: T, [s("2")]: s("b") };
  const git = (x) => { if (!(x in arboles)) throw new Error("no está"); return arboles[x]; };
  const mundo = (corridas, t = {}) => ({ corridas: () => corridas, trabajos1: (id) => { if (!(id in t)) throw new Error("la API falló"); return t[id]; } });
  const B = (corridas, t = { 40: trabajos() }, x = {}) => buscarReuso({ evento: "push", ref: "refs/heads/main", sha: s("9"), repo: RP, corridaActual: 99, api: mundo(corridas, t), arbolDe: git, ahora: AHORA, ...x });
  let b = B([run()]);
  ok(b.ok && b.corrida === "40" && b.arbol === T, `push a main con una dirigida completa del mismo árbol → reusa la 40 (${b.ok ? "sí" : b.motivo})`);
  b = B([run({ id: 41, run_attempt: 2 }), run({ id: 42, event: "pull_request" }), run()], { 40: trabajos(), 41: trabajos(), 42: trabajos() });
  ok(b.ok && b.corrida === "40", "salta las que no valen (segundo intento, pull_request) y encuentra la que sí");
  ok(!B([run()], {}).ok && /la API falló/.test(B([run()], {}).motivo), "la API falla al leer sus trabajos → no reusa");
  ok(!B([run({ head_sha: s("3") })]).ok && /git no pudo/.test(B([run({ head_sha: s("3") })]).motivo), "git no puede leer el commit de la candidata → no reusa");
  ok(!B([run({ head_sha: s("2") })]).ok, "la API dice el mismo árbol y git dice otro → no reusa");
  ok(!B([run()], undefined, { evento: "schedule" }).ok && !B([run()], undefined, { evento: "workflow_dispatch" }).ok && !B([run()], undefined, { evento: "pull_request" }).ok, "esta corrida es programada, a mano o de pull_request → no reusa");
  ok(!B([run()], undefined, { ref: "refs/heads/pruebas" }).ok && !B([run()], undefined, { alcance: "documentos" }).ok, "push a otra rama, o de solo documentos → no reusa");
  ok(!buscarReuso({ evento: "push", ref: "refs/heads/main", sha: s("9"), repo: RP, api: { corridas: () => { throw new Error("HTTP 502"); } }, arbolDe: git, ahora: AHORA }).ok, "la API falla al listar → no reusa");
  ok(!buscarReuso({ evento: "push", ref: "refs/heads/main", sha: s("9"), repo: RP, api: { corridas: () => ({ message: "Bad credentials" }) }, arbolDe: git, ahora: AHORA }).ok, "la API responde algo que no es una lista → no reusa");
  ok(!buscarReuso({ evento: "push", ref: "refs/heads/main", sha: s("9"), repo: RP, api: null, arbolDe: git, ahora: AHORA }).ok && !B([run()], undefined, { sha: "HEAD" }).ok, "sin API o con un commit raro → no reusa");
  ok(!B([run({ id: 99 })], { 99: trabajos() }).ok, "la única candidata es esta misma corrida → no reusa");
  ok(!B([]).ok && !B([run({ head_commit: { tree_id: s("c") } })]).ok, "ninguna corrida con el mismo árbol → no reusa");
  console.log(`\n${bien}/${total} casos de reuso`);
  return bien === total ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] ?? "" : null; };
  if (process.argv.includes("--casos")) process.exit(casos());
  else if (arg("--buscar") !== null) {
    const repo = arg("--repo") || "devpayxer/tolatino";
    const r = buscarReuso({ evento: "push", ref: "refs/heads/main", sha: arg("--buscar"), repo, api: apiReuso({ repo }), arbolDe: arbolGit });
    console.log(r.ok ? `reusa: corrida ${r.corrida} (${r.evento}, ${r.rama}) · mismo árbol ${r.arbol}` : `no reusa: ${r.motivo}`);
    for (const m of r.motivos ?? []) console.log(`  descartada ${m}`);
    process.exit(r.ok ? 0 : 1);
  } else {
    let r;
    const e = process.env;
    try { r = buscarReuso({ evento: e.EVENTO, ref: e.REF, sha: e.SHA, alcance: e.ALCANCE, repo: e.REPO, corridaActual: e.CORRIDA || null, api: e.GH_TOKEN ? apiReuso({ repo: e.REPO }) : null, arbolDe: arbolGit }); }
    catch (err) { r = no(`error: ${err?.message ?? err}`); }
    const reusa = r.ok && /^\d+$/.test(r.corrida) && SHA40.test(r.arbol ?? "") ? r.corrida : "", arbol = reusa ? r.arbol : "";
    console.log(reusa ? `reuso: SÍ · corrida ${reusa} (${r.evento}, ${r.rama}) · mismo árbol ${arbol}: los carriles largos no se repiten` : `reuso: no · ${r.motivo} · corrida entera`);
    for (const m of r.motivos ?? []) console.log(`  descartada ${m}`);
    if (e.GITHUB_OUTPUT) appendFileSync(e.GITHUB_OUTPUT, `reusa=${reusa}\narbol=${arbol}\n`);
  }
}
