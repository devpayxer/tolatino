#!/usr/bin/env node
// ESTADO.md: lo que hay que saber al arrancar una sesión (docs/VELOCIDAD.md, paso 2). Se genera solo, no se sube (.gitignore) y no pasa de 100 líneas.
// Cada consulta externa lleva su propio tope (≤ 10 s) y el total, 25 s; si una falla, su línea dice «no se pudo ver (motivo)» y el resto sigue.
// Siempre termina con código 0: un aviso nunca bloquea el arranque de la sesión.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, basename } from "node:path";

// Números de migración que NO se usan para lo siguiente: 0426 y 0445 están reservadas; 0428 y 0400–0409 quedaron sin usar a propósito.
export const MIGRACIONES_SALTADAS = new Set([426, 445, 428, ...Array.from({ length: 10 }, (_, i) => 400 + i)]);
export const MAX_LINEAS = 100;
const REPO_CI = "devpayxer/tolatino", RAMA_TRABAJO = "claude/vibrant-franklin-krutwa", URL_SALUD = "https://pruebas.tolatino.com/api/salud";

/** Pura: dado el listado de números de migración existentes, devuelve { ultima, siguiente } (la siguiente libre, saltando las reservadas/no usadas). */
export function siguienteMigracion(numeros, saltadas = MIGRACIONES_SALTADAS) {
  const ns = numeros.filter((n) => Number.isInteger(n));
  const ultima = ns.length ? Math.max(...ns) : 0;
  const usados = new Set(ns);
  let s = ultima + 1;
  while (saltadas.has(s) || usados.has(s)) s++;
  return { ultima, siguiente: s };
}
const pad = (n) => String(n).padStart(4, "0");

/** Pura: recorta a MAX_LINEAS dejando siempre la última línea (Retomar). */
export function recortar(lineas, max = MAX_LINEAS) {
  if (lineas.length <= max) return lineas;
  return [...lineas.slice(0, max - 2), `(se omitieron ${lineas.length - max + 1} líneas por el tope de ${max})`, lineas[lineas.length - 1]];
}

/** Pura: arma las líneas del informe a partir de los datos ya reunidos (cada valor: texto, o { error } si no se pudo ver). */
export function armar(d) {
  const L = [];
  const v = (x) => (x && typeof x === "object" && "error" in x ? `no se pudo ver (${x.error})` : x);
  L.push("# Estado de la sesión", "", `Hora UTC: ${d.hora}`, "", "## Git");
  L.push(`- Rama: ${v(d.rama)}`, `- Sin commit: ${v(d.sinCommit)}`, `- Sobre origin/main: ${v(d.sobreMain)}`);
  for (const l of d.sobreMainLista ?? []) L.push(`  - ${l}`);
  L.push("", "## Remotas");
  L.push(`- origin/main: ${v(d.main)}`, `- origin/pruebas: ${v(d.pruebas)}`, `- ${RAMA_TRABAJO}: ${v(d.trabajo)}`);
  if (d.mainVsPruebas) L.push(`- ${d.mainVsPruebas}`);
  L.push("", "## Servido en el sandbox", `- ${v(d.servido)}`);
  L.push("", "## CI");
  for (const l of d.ci ?? []) L.push(`- ${l}`);
  L.push("", "## En esta máquina");
  for (const l of d.procesos ?? []) L.push(`- ${l}`);
  L.push("", "## Worktrees");
  for (const l of d.worktrees ?? []) L.push(`- ${l}`);
  L.push("", "## Otros", `- Migraciones: ${v(d.migraciones)}`, `- Pendientes: ${v(d.pendientes)}`, `- Disco libre en /: ${v(d.disco)}`);
  L.push("", "Retomar: docs/PROGRESS.md (lo último) y docs/VELOCIDAD.md (tareas en orden).");
  return recortar(L);
}

// ---- Recolección (lo impuro) ----
const T0 = Date.now(), PRESUPUESTO = 25000;
const motivo = (e) => String(e?.code === "ETIMEDOUT" || e?.killed ? "tiempo agotado" : (e?.stderr?.toString().trim().split("\n").pop() || e?.message || "falló")).slice(0, 60);
function sh(cmd, args, { timeout = 10000, cwd, ok = [0] } = {}) {
  const resto = PRESUPUESTO - (Date.now() - T0);
  if (resto < 500) throw new Error("sin tiempo");
  try { return execFileSync(cmd, args, { encoding: "utf8", timeout: Math.min(timeout, resto), cwd, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }); }
  catch (e) { if (ok.includes(e.status)) return String(e.stdout ?? ""); throw e; }
}
const intenta = (f) => { try { return f(); } catch (e) { return { error: motivo(e) }; } };
const corto = (s) => String(s ?? "").slice(0, 7);

function main() {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const git = (...a) => sh("git", a, { cwd: raiz });
  const d = { hora: new Date().toISOString().replace(/\.\d+Z$/, "Z") };

  const head = intenta(() => git("rev-parse", "HEAD").trim());
  d.rama = intenta(() => `${git("rev-parse", "--abbrev-ref", "HEAD").trim()} @ ${corto(head)}`);
  d.sinCommit = intenta(() => `${git("status", "--porcelain").split("\n").filter(Boolean).length} archivos`);

  const remotas = intenta(() => {
    const m = {};
    for (const l of git("ls-remote", "origin", "main", "pruebas", RAMA_TRABAJO).split("\n")) { const [sha, ref] = l.split(/\s+/); if (ref) m[ref.replace("refs/heads/", "")] = sha; }
    return m;
  });
  const sha = (r) => (remotas.error ? remotas : remotas[r] ? corto(remotas[r]) : { error: "no existe en origin" });
  d.main = sha("main"); d.pruebas = sha("pruebas"); d.trabajo = sha(RAMA_TRABAJO);
  if (!remotas.error && remotas.main && remotas.pruebas) d.mainVsPruebas = remotas.main === remotas.pruebas ? "main y pruebas están en el mismo commit" : "main y pruebas DIFIEREN (pruebas aún no recibe main, o al revés)";
  // Sin fetch: solo se puede contar contra origin/main si ese commit ya está en el repo local.
  d.sobreMain = intenta(() => {
    if (remotas.error || !remotas.main) throw new Error("origin/main desconocido");
    try { git("cat-file", "-e", `${remotas.main}^{commit}`); } catch { throw new Error("origin/main no está en el repo local (sin fetch)"); }
    const lista = git("log", "--oneline", `${remotas.main}..HEAD`).split("\n").filter(Boolean);
    d.sobreMainLista = lista.slice(0, 5);
    return `${lista.length} commits de HEAD que no están en origin/main`;
  });

  d.servido = intenta(() => {
    const j = JSON.parse(sh("curl", ["-fsS", "--max-time", "8", URL_SALUD], { timeout: 10000 }));
    const c = j.commit ?? j?.version?.commit, m = j?.base?.migraciones;
    if (!c) throw new Error("la respuesta no trae commit");
    const cmp = remotas.error || !remotas.pruebas ? "no se pudo comparar con origin/pruebas" : String(c).startsWith(remotas.pruebas.slice(0, 7)) || remotas.pruebas.startsWith(String(c)) ? "coincide con origin/pruebas" : `NO coincide con origin/pruebas (${corto(remotas.pruebas)})`;
    return `commit ${corto(c)}${m !== undefined ? `, migraciones ${typeof m === "object" ? JSON.stringify(m) : m}` : ""}; ${cmp}`;
  });

  d.ci = [];
  const runs = intenta(() => JSON.parse(sh("gh", ["api", `repos/${REPO_CI}/actions/runs?per_page=15`], { timeout: 10000 })).workflow_runs ?? []);
  if (runs.error) d.ci.push(`no se pudo ver (${runs.error})`);
  else {
    const fmt = (r) => r ? `${r.name}: ${r.status === "completed" ? r.conclusion : r.status}, ${String(r.created_at).replace(/:\d\dZ$/, "Z")}, ${corto(r.head_sha)}` : "ninguna entre las últimas 15";
    d.ci.push(`Último push a main: ${fmt(runs.find((r) => r.event === "push" && r.head_branch === "main"))}`);
    d.ci.push(`Última nocturna (schedule): ${fmt(runs.find((r) => r.event === "schedule"))}`);
    d.ci.push(`En curso ahora: ${runs.filter((r) => r.status === "in_progress").length} in_progress, ${runs.filter((r) => r.status === "queued").length} queued (de las últimas 15)`);
  }

  d.procesos = [];
  for (const [nombre, patron] of [["subir.mjs", "subir\\.mjs"], ["playwright", "playwright"], ["next dev", "next dev"]]) {
    d.procesos.push(`${nombre}: ${intenta(() => {
      const out = sh("pgrep", ["-fa", patron], { timeout: 3000, ok: [0, 1] }).split("\n").filter((l) => l && !/pgrep|estado\.mjs/.test(l));
      return out.length ? `${out.length} (pid ${out.slice(0, 3).map((l) => l.split(" ")[0]).join(", ")})` : "0";
    })}`);
  }

  d.worktrees = [];
  const wt = intenta(() => {
    const bloques = git("worktree", "list", "--porcelain").split("\n\n").filter(Boolean).map((b) => Object.fromEntries(b.split("\n").map((l) => { const i = l.indexOf(" "); return i < 0 ? [l, true] : [l.slice(0, i), l.slice(i + 1)]; })));
    const enMain = (h) => { try { git("merge-base", "--is-ancestor", h, remotas.main ?? "origin/main"); return "sí"; } catch (e) { return e.status === 1 ? "no" : "?"; } };
    const agentes = []; const resto = [];
    for (const b of bloques) (/\.claude\/worktrees\/agent-/.test(b.worktree) ? agentes : resto).push({ ...b, enMain: b.HEAD ? enMain(b.HEAD) : "?" });
    const out = resto.map((b) => `${basename(b.worktree)}: ${String(b.branch ?? (b.detached ? "(suelto)" : "?")).replace("refs/heads/", "")} @ ${corto(b.HEAD)}, en main: ${b.enMain}`);
    if (agentes.length) out.push(`${agentes.length} worktrees de agentes (.claude/worktrees/agent-*), ${agentes.filter((b) => b.enMain === "sí").length} ya en main`);
    return out;
  });
  if (wt.error) d.worktrees.push(`no se pudo ver (${wt.error})`); else d.worktrees.push(...wt.slice(0, 20), ...(wt.length > 20 ? [`(y ${wt.length - 20} más)`] : []));

  d.migraciones = intenta(() => {
    const ns = readdirSync(join(raiz, "packages/db/migrations")).map((f) => /^(\d{4})_/.exec(f)?.[1]).filter(Boolean).map(Number);
    const { ultima, siguiente } = siguienteMigracion(ns);
    return `última ${pad(ultima)}, siguiente libre ${pad(siguiente)} (se saltan 0426, 0445, 0428 y 0400-0409)`;
  });
  d.pendientes = intenta(() => {
    const cuenta = (f, re) => (existsSync(join(raiz, f)) ? readFileSync(join(raiz, f), "utf8").split("\n").filter((l) => re.test(l)).length : 0);
    return `${cuenta("docs/LAUNCH-CHECKLIST.md", /^\s*- \[ \] /)} en LAUNCH-CHECKLIST, ${cuenta("docs/DESPUES-DE-ABRIR.md", /^\s*- \*\*DA-/)} en DESPUES-DE-ABRIR`;
  });
  d.disco = intenta(() => `${Number(sh("df", ["-Pm", "/"], { timeout: 3000 }).split("\n")[1].trim().split(/\s+/)[3]) / 1000} GB`.replace(/(\.\d)\d+/, "$1"));

  const texto = armar(d).join("\n") + "\n";
  try { writeFileSync(join(raiz, "ESTADO.md"), texto); } catch (e) { process.stderr.write(`no se pudo escribir ESTADO.md (${motivo(e)})\n`); }
  process.stdout.write(texto);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { main(); } catch (e) { process.stdout.write(`estado: no se pudo armar (${motivo(e)})\n`); }
  process.exit(0);
}
