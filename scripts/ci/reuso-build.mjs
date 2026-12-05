#!/usr/bin/env node
/* 5 dic · Decisión BF (revisión del proceso 2, punto 5) · El build de la web se reusa si nada de lo que el build lee cambió.
   «web · build una vez para todos los grupos» construye la web (3,5 min, el ~18 % de una corrida de 20) aunque el push solo cambie herramientas o
   pruebas. Ahora el trabajo «web» calcula la HUELLA de todo lo que el build lee y, si otra corrida reciente ya construyó en verde esa misma huella,
   baja SU artefacto «web» (el que esa corrida probó), comprueba que trae la misma huella y que no sirve mapas de fuente (lo mismo que se mira tras
   construir) y lo sube como el «web» de esta corrida: todo lo que viene después (al revés, todas las fases, dispositivos) prueba lo mismo de siempre.
   La huella (huellaBuild): sha256 de
   - cada archivo del árbol de git (modo, blob y ruta) MENOS los de FUERA_DEL_BUILD, una lista cerrada de lo que el build no lee (pruebas, guardianes,
     las herramientas del CI, los documentos salvo docs/LAUNCH-CHECKLIST.md, que viaja con el build por outputFileTracingIncludes, y .github);
     todo lo demás entra (apps/ entero —la web importa de apps/mobile—, packages/, scripts/ salvo scripts/ci —la web importa scripts/ayuda y el
     build corre scripts/mapas-privados.mjs—, infra/, services/, el lockfile, package.json, .npmrc, tsconfig.base.json…): ante la duda, entra;
   - el texto del trabajo «web» de ci.yml (cómo se construye: pnpm, Node, los pasos);
   - la imagen de la máquina (ImageOS e ImageVersion de GitHub: el Node 22.x que pone setup-node sale de ella); sin ellas no hay huella.
   Reusa SOLO si todo esto se cumple (cualquier duda o error de la API = no reusa = construye):
   - esta corrida es un push o a mano (nunca pull_request ni programada: la programada construye siempre) y no es una confirmación (confirmar=si,
     la de producción, construye siempre);
   - la otra es una corrida de .github/workflows/ci.yml de ESTE repo (repository y head_repository: nunca un fork), de push o a mano, de su primer
     intento, empezada hace menos de VENTANA_BUILD_H horas (el artefacto «web» dura 1 día) y que no es esta misma (puede estar aún en curso: su
     «web» ya terminó);
   - su trabajo «web» del primer intento terminó en verde, construyó ÉL (su paso «build: aquí · huella <h>», con la misma huella, y el paso del build
     en verde): un reuso nunca encadena otro, así un artefacto no vive más de un día;
   - su artefacto «web» existe, es uno solo y no venció.
   Y en el trabajo, después de bajarlo: huella.txt del artefacto = esta huella, y la misma comprobación de mapas de fuente. Guardián reusoDelBuild; al
   revés: alrevesReusoBuild.
   Uso:
     node scripts/ci/reuso-build.mjs --build      (en el trabajo «web» de ci.yml) lee GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_RUN_ID, ImageOS e ImageVersion (las pone el runner), CONFIRMAR y GH_TOKEN
                                                  del entorno, calcula la huella y dice si reusa; lo escribe en $GITHUB_OUTPUT (huella=<sha256 o vacío>,
                                                  reusa=<id de la corrida o vacío>) UNA vez y al final
     node scripts/ci/reuso-build.mjs --huella [--imagen ubuntu24/20261201.1]
                                                  la huella de este árbol (HEAD), sin red
     node scripts/ci/reuso-build.mjs --buscar <huella> [--repo dueño/nombre]
                                                  qué corrida reusaría esa huella, contra la API de verdad (gh api), como una dirigida; sin escribir nada
     node scripts/ci/reuso-build.mjs --casos      los casos puros (sin red) */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const no = (motivo) => ({ ok: false, motivo });
const nombre = (j) => String(j?.name ?? "");

export const VENTANA_BUILD_H = 20;
export const TOPE_CANDIDATAS_BUILD = 10;
export const EVENTOS_BUILD = Object.freeze(["push", "workflow_dispatch"]);
// Lo que el build de la web NO lee (lista cerrada; todo lo demás entra en la huella). Un prefijo con «/» final es una carpeta.
export const FUERA_DEL_BUILD = Object.freeze(["pruebas/", "guardianes/", "scripts/ci/", "docs/", ".github/", ".claude/", "semgrep/", "CLAUDE.md", "README.md"]);
// Lo que sí entra aunque esté en una carpeta de fuera: la web lo lleva dentro (next.config.ts, outputFileTracingIncludes).
export const DENTRO_DEL_BUILD = Object.freeze(["docs/LAUNCH-CHECKLIST.md"]);
// El paso del trabajo «web» que dice cómo salió el build (ci.yml lo escribe en su NOMBRE: la API enseña los nombres de los pasos).
export const PASO_BUILD = /^build: (aquí|reusa la corrida (\d+)) · huella ([0-9a-f]{64})$/;
export const PASO_PNPM_BUILD = "Run pnpm --filter @tolatino/web build";
const SHA256 = /^[0-9a-f]{64}$/;

/** ¿La ruta entra en la huella del build? */
export function entraAlBuild(ruta) {
  const r = String(ruta ?? "");
  if (!r || DENTRO_DEL_BUILD.includes(r)) return !!r;
  return !FUERA_DEL_BUILD.some((x) => (x.endsWith("/") ? r.startsWith(x) : r === x));
}

/** El texto del trabajo «web» de ci.yml (desde «  web:» hasta el trabajo siguiente), o "" si no está. */
export function trabajoWeb(yml) {
  return /\n {2}web:\n[\s\S]*?(?=\n {2}[a-z]+:\n|$)/.exec(String(yml ?? ""))?.[0] ?? "";
}

/** La huella del build. entradas: [{ modo, blob, ruta }] (git ls-tree -r); web: el texto del trabajo «web»; imagen: "ImageOS/ImageVersion".
    Lanza si falta algo (sin huella no hay reuso). */
export function huellaBuild({ entradas, web, imagen }) {
  if (!Array.isArray(entradas) || !entradas.length) throw new Error("sin los archivos del árbol");
  if (!String(web ?? "").includes("\n  web:\n")) throw new Error("sin el trabajo «web» de ci.yml");
  if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(String(imagen ?? ""))) throw new Error("sin la imagen de la máquina (ImageOS/ImageVersion)");
  const h = createHash("sha256");
  h.update(`tolatino · build de la web · huella 1\nimagen ${imagen}\ntrabajo ${createHash("sha256").update(web).digest("hex")}\n`);
  const dentro = entradas.filter((e) => entraAlBuild(e?.ruta)).sort((a, b) => (a.ruta < b.ruta ? -1 : a.ruta > b.ruta ? 1 : 0));
  for (const e of dentro) {
    if (!/^[0-7]{6}$/.test(e.modo ?? "") || !/^[0-9a-f]{40}$/.test(e.blob ?? "")) throw new Error(`entrada rara en el árbol: ${String(e.ruta).slice(0, 80)}`);
    h.update(`${e.modo} ${e.blob}\t${e.ruta}\n`);
  }
  return h.digest("hex");
}

/** El build que declara una corrida en su trabajo «web» (de los pasos): { como: "aquí"|"reusa", corrida, huella, construyo } o null. */
export function buildDe(trabajos) {
  const web = (Array.isArray(trabajos) ? trabajos : []).filter((j) => /^web · /.test(nombre(j)));
  if (web.length !== 1) return null;
  const pasos = Array.isArray(web[0]?.steps) ? web[0].steps : [];
  const m = pasos.map((s) => PASO_BUILD.exec(String(s?.name ?? ""))).filter(Boolean);
  if (m.length !== 1) return null;
  const pb = pasos.filter((s) => String(s?.name ?? "") === PASO_PNPM_BUILD);
  return { como: m[0][1] === "aquí" ? "aquí" : "reusa", corrida: m[0][2] ?? null, huella: m[0][3], trabajo: web[0], construyo: pb.length === 1 && pb[0]?.conclusion === "success" };
}

/** ¿La corrida r (como la da la API), con los trabajos de su PRIMER intento y sus artefactos «web», deja reusar su build para la huella `huella`? */
export function buildReusable(r, trabajos, artefactos, { huella, repo, corridaActual = null, ahora = Date.now() } = {}) {
  try {
    if (!r || typeof r !== "object") return no("corrida vacía");
    if (!SHA256.test(huella ?? "")) return no("sin la huella de este build");
    if (corridaActual !== null && String(r.id) === String(corridaActual)) return no("es esta misma corrida");
    if (r.path !== ".github/workflows/ci.yml") return no(`flujo ${r.path}`);
    if (!repo || r.repository?.full_name !== repo || r.head_repository?.full_name !== repo) return no("de otro repositorio (o de un fork)");
    if (!EVENTOS_BUILD.includes(r.event)) return no(`evento ${r.event} (solo push o a mano)`);
    if (r.run_attempt !== 1) return no(`intento ${r.run_attempt} (solo el primero)`);
    const t0 = Date.parse(r.run_started_at ?? r.created_at ?? "");
    if (!(Number.isFinite(t0) && ahora - t0 >= 0 && ahora - t0 <= VENTANA_BUILD_H * 3_600_000)) return no(`empezó hace más de ${VENTANA_BUILD_H} h (o sin hora)`);
    const b = buildDe(trabajos);
    if (!b) return no("su trabajo «web» no dice su build (o no hay uno solo)");
    if (b.trabajo?.status !== "completed" || b.trabajo?.conclusion !== "success") return no(`su «web» terminó ${b.trabajo?.status}/${b.trabajo?.conclusion}`);
    if (b.como !== "aquí" || !b.construyo) return no("su build no lo construyó ella (un reuso no encadena otro)");
    if (b.huella !== huella) return no(`otra huella (${b.huella.slice(0, 12)})`);
    const a = (Array.isArray(artefactos) ? artefactos : []).filter((x) => x?.name === "web");
    if (a.length !== 1) return no(`${a.length} artefactos «web» (tiene que haber uno)`);
    if (a[0].expired !== false || !(Number(a[0].size_in_bytes) > 0)) return no("su artefacto «web» venció o está vacío");
    return { ok: true };
  } catch (e) {
    return no(`error: ${String(e?.message ?? e).split("\n")[0].slice(0, 160)}`);
  }
}

/** ¿Este trabajo «web» reusa un build? api: { corridas() → corridas de ci.yml (la API, sin filtrar), trabajos1(id), artefactos(id) }. Cualquier error = no. */
export function buscarBuild({ evento, confirmar = "no", huella, repo, corridaActual = null, api, ahora = Date.now() }) {
  try {
    if (!EVENTOS_BUILD.includes(evento)) return no(`evento ${evento || "(vacío)"}: el build se reusa solo en un push o a mano`);
    if (confirmar === "si") return no("confirmar=si: la confirmación de producción construye siempre");
    if (!SHA256.test(huella ?? "")) return no("sin huella");
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) return no("sin repo");
    if (!api) return no("sin acceso a la API de GitHub");
    const lista = api.corridas();
    if (!Array.isArray(lista)) return no("la API respondió algo que no es una lista de corridas");
    const motivos = [];
    for (const r of lista.filter((x) => String(x?.id) !== String(corridaActual)).slice(0, TOPE_CANDIDATAS_BUILD)) {
      let c;
      try { c = buildReusable(r, api.trabajos1(r.id), api.artefactos(r.id), { huella, repo, corridaActual, ahora }); } catch (e) { c = no(`la API falló (${String(e?.message ?? e).split("\n")[0].slice(0, 80)})`); }
      if (c.ok) return { ok: true, corrida: String(r.id), evento: r.event, rama: r.head_branch, motivos };
      motivos.push(`${r?.id}: ${c.motivo}`);
    }
    return no(motivos.join(" · ") || "ninguna corrida reciente de ci.yml");
  } catch (e) {
    return no(`la API falló (${String(e?.message ?? e).split("\n")[0].slice(0, 160)})`);
  }
}

/** La API de verdad para el reuso del build (gh api, GH_TOKEN en el CI; solo lectura): las corridas recientes de ci.yml (cualquier estado: una aún
    en curso ya pudo terminar su «web»), los trabajos de su primer intento y sus artefactos «web». */
export function apiBuild({ repo }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) return null;
  const pide = (ruta) => JSON.parse(execFileSync("gh", ["api", "-H", "Accept: application/vnd.github+json", ruta], { encoding: "utf8", timeout: 30000, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }));
  const id1 = (id) => { if (!/^\d+$/.test(String(id))) throw new Error("corrida rara"); return id; };
  return {
    corridas: () => pide(`repos/${repo}/actions/workflows/ci.yml/runs?exclude_pull_requests=true&per_page=${TOPE_CANDIDATAS_BUILD + 1}`).workflow_runs,
    trabajos1: (id) => {
      id1(id);
      const d = pide(`repos/${repo}/actions/runs/${id}/attempts/1/jobs?per_page=100`);
      if (!Array.isArray(d?.jobs) || d.total_count !== d.jobs.length) throw new Error(`lista de trabajos incompleta (${d?.jobs?.length} de ${d?.total_count})`);
      return d.jobs;
    },
    artefactos: (id) => { id1(id); const d = pide(`repos/${repo}/actions/runs/${id}/artifacts?name=web&per_page=10`); if (!Array.isArray(d?.artifacts)) throw new Error("sin la lista de artefactos"); return d.artifacts; },
  };
}

/** La huella del build de ESTE árbol (HEAD), con el trabajo «web» de ci.yml y la imagen de la máquina del entorno. */
export function huellaDeAqui(e = process.env) {
  const git = (...a) => execFileSync("git", a, { encoding: "utf8", timeout: 60000, maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  const entradas = git("ls-tree", "-r", "-z", "--full-tree", "HEAD").split("\0").filter(Boolean).map((l) => { const m = /^(\d{6}) \w+ ([0-9a-f]{40})\t(.+)$/s.exec(l); if (!m) throw new Error(`línea rara de git ls-tree: ${l.slice(0, 80)}`); return { modo: m[1], blob: m[2], ruta: m[3] }; });
  return huellaBuild({ entradas, web: trabajoWeb(readFileSync(".github/workflows/ci.yml", "utf8")), imagen: `${e.ImageOS ?? ""}/${e.ImageVersion ?? ""}` });
}

function casos() {
  let bien = 0, total = 0;
  const ok = (c, que) => { total++; if (c) bien++; console.log(`  ${c ? "✓" : "✗"} ${que}`); };
  const E = (ruta, blob = "1".repeat(40)) => ({ modo: "100644", blob, ruta }), WEB = "\n  web:\n    steps: []\n", IMG = "ubuntu24/20261201.1";
  const arb = [E("apps/web/app/page.tsx"), E("pruebas/e2e/x.cjs"), E("scripts/ci/subir.mjs"), E("docs/LAUNCH-CHECKLIST.md"), E("docs/zz-nota.md")];
  const H = (a = arb, x = {}) => huellaBuild({ entradas: a, web: WEB, imagen: IMG, ...x }), h0 = H(), otro = (r) => arb.map((e) => (e.ruta === r ? E(r, "2".repeat(40)) : e));
  ok(/^[0-9a-f]{64}$/.test(h0) && H() === h0, "la huella es un sha256 y siempre la misma para el mismo árbol");
  ok(H(otro("pruebas/e2e/x.cjs")) === h0 && H(otro("scripts/ci/subir.mjs")) === h0 && H(otro("docs/zz-nota.md")) === h0, "cambiar pruebas, herramientas del CI o documentos no cambia la huella");
  ok(H(otro("apps/web/app/page.tsx")) !== h0 && H(otro("docs/LAUNCH-CHECKLIST.md")) !== h0, "cambiar la web o la LAUNCH (viaja con el build) cambia la huella");
  ok(H(arb, { imagen: "ubuntu24/20261208.1" }) !== h0 && H(arb, { web: WEB + "      - run: x\n" }) !== h0, "otra imagen de la máquina u otro trabajo «web» cambian la huella");
  const RP = "dueno/repo", AHORA = Date.parse("2026-12-05T12:00:00Z");
  const web = (paso = `build: aquí · huella ${h0}`, c = "success", pb = "success") => [{ name: "web · build una vez para todos los grupos", status: "completed", conclusion: c, steps: [{ name: paso }, { name: PASO_PNPM_BUILD, conclusion: pb }] }];
  const art = [{ name: "web", expired: false, size_in_bytes: 10 }];
  const run = (x = {}) => ({ id: 40, path: ".github/workflows/ci.yml", repository: { full_name: RP }, head_repository: { full_name: RP }, event: "workflow_dispatch", head_branch: "claude/x", run_attempt: 1, run_started_at: "2026-12-05T10:00:00Z", ...x });
  const R = (r = run(), t = web(), a = art, x = {}) => buildReusable(r, t, a, { huella: h0, repo: RP, corridaActual: 99, ahora: AHORA, ...x });
  ok(R().ok, "una corrida con el «web» en verde que construyó la misma huella → reusa");
  ok(!R(run(), web(`build: reusa la corrida 7 · huella ${h0}`, "success", "skipped")).ok, "una que a su vez reusó → no (un reuso no encadena otro)");
  ok(!R(run(), web(undefined, "failure")).ok && !R(run(), web(undefined, "success", "skipped")).ok, "su «web» rojo, o sin el build en verde → no");
  ok(!R(run(), web(), art, { huella: "d".repeat(64) }).ok, "otra huella → no");
  ok(!R(run(), web(), [{ ...art[0], expired: true }]).ok && !R(run(), web(), []).ok, "el artefacto vencido o sin artefacto → no");
  ok(!R(run({ event: "pull_request" })).ok && !R(run({ event: "schedule" })).ok && !R(run({ run_attempt: 2 })).ok && !R(run({ head_repository: { full_name: "x/y" } })).ok, "pull_request, programada, segundo intento o fork → no");
  ok(!R(run({ run_started_at: "2026-12-04T12:00:00Z" })).ok && !R(run({ id: 99 })).ok, `de hace más de ${VENTANA_BUILD_H} h, o esta misma → no`);
  const api = (t = { 40: web() }) => ({ corridas: () => [run()], trabajos1: (id) => { if (!(id in t)) throw new Error("HTTP 502"); return t[id]; }, artefactos: () => art });
  const B = (x = {}) => buscarBuild({ evento: "workflow_dispatch", huella: h0, repo: RP, corridaActual: 99, api: api(), ahora: AHORA, ...x });
  ok(B().ok && B({ evento: "push" }).corrida === "40", "una dirigida o un push con un build reciente de la misma huella → reusa la 40");
  ok(!B({ evento: "schedule" }).ok && !B({ evento: "pull_request" }).ok && !B({ confirmar: "si" }).ok, "programada, pull_request o confirmar=si → construye");
  ok(!B({ api: api({}) }).ok && !B({ api: null }).ok && !B({ api: { corridas: () => { throw new Error("HTTP 502"); } } }).ok, "la API falla o no hay API → construye");
  console.log(`\n${bien}/${total} casos del reuso del build`);
  return bien === total ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] ?? "" : null; };
  if (process.argv.includes("--casos")) process.exit(casos());
  else if (process.argv.includes("--huella")) {
    const im = (arg("--imagen") || "local/local").split("/");
    console.log(huellaDeAqui({ ImageOS: im[0], ImageVersion: im[1] }));
  } else if (arg("--buscar") !== null) {
    const repo = arg("--repo") || "devpayxer/tolatino";
    const r = buscarBuild({ evento: "workflow_dispatch", huella: arg("--buscar"), repo, api: apiBuild({ repo }) });
    console.log(r.ok ? `reusa: corrida ${r.corrida} (${r.evento}, ${r.rama})` : `no reusa: ${r.motivo}`);
    for (const m of r.motivos ?? []) console.log(`  descartada ${m}`);
    process.exit(r.ok ? 0 : 1);
  } else if (process.argv.includes("--build")) {
    const e = process.env;
    let huella = "", r;
    try { huella = huellaDeAqui(e); r = buscarBuild({ evento: e.GITHUB_EVENT_NAME, confirmar: e.CONFIRMAR || "no", huella, repo: e.GITHUB_REPOSITORY, corridaActual: e.GITHUB_RUN_ID || null, api: e.GH_TOKEN ? apiBuild({ repo: e.GITHUB_REPOSITORY }) : null }); }
    catch (err) { r = no(`error: ${String(err?.message ?? err).split("\n")[0].slice(0, 200)}`); }
    const reusa = r.ok && /^\d+$/.test(r.corrida) && /^[0-9a-f]{64}$/.test(huella) ? r.corrida : "";
    console.log(reusa ? `build: REUSA el de la corrida ${reusa} (${r.evento}, ${r.rama}) · misma huella ${huella}` : `build: aquí · ${r.motivo} · huella ${huella || "(sin huella)"}`);
    for (const m of r.motivos ?? []) console.log(`  descartada ${m}`);
    if (e.GITHUB_OUTPUT) appendFileSync(e.GITHUB_OUTPUT, `huella=${huella}\nreusa=${reusa}\n`);
  } else {
    console.log("Uso: node scripts/ci/reuso-build.mjs --build | --huella [--imagen os/version] | --buscar <huella> [--repo dueño/nombre] | --casos");
    process.exit(2);
  }
}
