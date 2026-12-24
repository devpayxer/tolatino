// 23 dic · Guardián puertaDeApertura: nada llega a producción con una casilla abierta en docs/LAUNCH-CHECKLIST.md (fase9-apertura.md §3.8). La puerta está
// conectada en dos sitios y cada uno falla cerrado:
//   (1) el CI (ci.yml, «rapida», el único trabajo que no se salta ni por documentos ni por reuso): en una corrida para «produccion» los guardianes van con
//       TOLATINO_FASE=9 (launchConDestino, sinEnConstruccion, legalRevisado). Y al correr ahí: sin la variable o con otro valor, rojo;
//   (2) cada máquina de producción (infra/produccion/tolatino-sync): cuenta las casillas del commit exacto que va a desplegar. Aquí se corre esa función
//       de verdad con la tabla pruebas/infra/casillas.json, la misma que pasa la regla de node. Sin excepciones. Además: el commit comprobado es el que se
//       despliega (se resuelve una vez por vuelta) y Seguridad · S-49.
// Al revés: pruebas/alreves/alrevesPuertaApertura.cjs. Prueba: pruebas/infra/sync.test.sh.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { casillasAbiertas } from "../../scripts/ci/casillas.mjs";
const G = "puertaDeApertura";
export const NOMBRE = G;
const Y = ".github/workflows/ci.yml", S = "infra/produccion/tolatino-sync", T = "pruebas/infra/sync.test.sh";
const N = "scripts/ci/casillas.mjs", C = "pruebas/infra/casillas.json", CI = "infra/produccion/cloud-init.yml", PV = "scripts/produccion/proveedor.sh", PR = "scripts/produccion/promover.sh";
const sinAlmohadilla = (t) => t.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
const veces = (t, x) => t.split(x).length - 1;

export function puertaDeApertura({ readFileSync, existsSync, falla }) {
  for (const f of [Y, S, T, N, C, CI, PV, PR, "package.json", "docs/LAUNCH-CHECKLIST.md"]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");

  // ── (1) el CI ──
  const y = sinAlmohadilla(readFileSync(Y, "utf8")), r = /\n  rapida:\n[\s\S]*?(?=\n  [a-z]+:\n|$)/.exec(y)?.[0] ?? "";
  const PASO = `      - run: pnpm guardianes\n        env: { TOLATINO_FASE: "\${{ (github.ref == 'refs/heads/produccion' || github.base_ref == 'produccion') && '9' || '' }}" }\n`;
  // Justo después viene otro paso, el trabajo siguiente o el final: ni un «if», ni un «continue-on-error», ni un «shell» colgado de este.
  const tras = r.slice(r.indexOf(PASO) + PASO.length);
  if (veces(r, PASO) !== 1 || !/^(\s*$|      - )/.test(tras.split("\n")[0] ?? "")) falla(G, Y, 0, "«rapida» corre «pnpm guardianes» con TOLATINO_FASE=9 en toda corrida para produccion (la rama o un pull request hacia ella), sin condición ni continue-on-error");
  if (veces(y, "TOLATINO_FASE") !== 1) falla(G, Y, 0, "TOLATINO_FASE se pone en un solo sitio de ci.yml (el paso de los guardianes)");
  if (/^    (if|continue-on-error):/m.test(r) || /continue-on-error/.test(r)) falla(G, Y, 0, "«rapida» no lleva condición ni continue-on-error: la puerta corre siempre");
  let g = ""; try { g = JSON.parse(readFileSync("package.json", "utf8")).scripts?.guardianes; } catch { /* queda vacío */ }
  if (g !== "node guardianes/run.mjs") falla(G, "package.json", 0, "«pnpm guardianes» es «node guardianes/run.mjs», sin nada que se trague su fallo");
  // Al correr: GITHUB_* lo pone el runner y ningún «env» del flujo lo cambia. Solo en «rapida»: «al revés» corre los guardianes sin la fase a propósito.
  const e = process.env;
  if (e.GITHUB_ACTIONS === "true" && e.GITHUB_JOB === "rapida" && (e.GITHUB_REF === "refs/heads/produccion" || e.GITHUB_BASE_REF === "produccion") && e.TOLATINO_FASE !== "9")
    falla(G, Y, 0, `una corrida para produccion va con TOLATINO_FASE=9 (llegó «${e.TOLATINO_FASE ?? ""}»)`);

  // ── (2) el servidor ──
  const s = sinAlmohadilla(readFileSync(S, "utf8")), fn = (n) => new RegExp(`\\n${n}\\(\\) \\{\\n[\\s\\S]*?\\n\\}\\n`).exec(s)?.[0] ?? "";
  const LLAMADA = `    PUERTA=$(puerta_apertura "$REMOTE"); case $? in
      0) ;;
      *) RECHAZO="\${RECHAZO:-\${PUERTA:-puerta de apertura: no corrió}}" ;;
    esac
  fi
  if [ -n "$RECHAZO" ]; then
`;
  const iB = s.indexOf('\n  if [ -z "$RECHAZO" ] && [ "$BR" = produccion ]; then\n'), iL = s.indexOf(LLAMADA), iD = s.indexOf("bash infra/produccion/deploy.sh >>");
  if (iB < 0 || iL < iB || iD < iL || veces(s, "bash infra/produccion/deploy.sh >>") !== 1 || /\n  (fi|else|elif)\b/.test(s.slice(iB + 1, iL)) || veces(s, 'RECHAZO=""') !== 1)
    falla(G, S, 0, "en produccion, cada commit nuevo pasa por puerta_apertura antes de desplegar, y con casillas abiertas o sin poder contarlas queda RECHAZADO, sin excepciones");
  if (veces(s, "puerta_apertura() {") !== 1 || veces(s, "ok_del_fundador() {") !== 1) falla(G, S, 0, "puerta_apertura y ok_del_fundador se definen una sola vez");

  // La función de verdad, con un git de mentira que da cada lista: las dos reglas (bash y scripts/ci/casillas.mjs) contra la misma tabla.
  const p = fn("puerta_apertura"), X = "- [x] **→ 9a** · hecho.\n", tabla = JSON.parse(readFileSync(C, "utf8")), real = readFileSync("docs/LAUNCH-CHECKLIST.md", "utf8");
  if (tabla.length < 37) falla(G, C, 0, `la tabla de casillas no pierde casos (tiene ${tabla.length}, nació con 37)`);
  for (const c of tabla) { const n = casillasAbiertas(c.texto).length; if (n !== c.abiertas) falla(G, N, 0, `casillasAbiertas con ${JSON.stringify(c.texto)}: ${n} abiertas, son ${c.abiertas}`); }
  // Cada fila va detrás de una hecha (sin ninguna hecha, cero abiertas no se da por bueno) salvo la del BOM, que solo existe al principio.
  const CASOS = [...tabla.map((c) => [JSON.stringify(c.texto), c.texto.startsWith("\ufeff") ? c.texto + "\n" + X : X + c.texto, c.abiertas]), ["la LAUNCH de verdad", real, casillasAbiertas(real).length],
    ["una lista vacía", "", "no"], ["una lista sin casillas", "# Lista\n", "no"], ["sin el archivo", null, "no"], ["sin poder contar (grep falla)", X, "no", "grep"], ["sin poder leer (sed falla)", X, "no", "sed"]];
  const d = mkdtempSync(join(tmpdir(), "puerta-"));
  try {
    CASOS.forEach(([, l], i) => { if (l !== null) writeFileSync(join(d, String(i)), l); });
    const guion = `git() { [ "$1 $2" = "show abc:docs/LAUNCH-CHECKLIST.md" ] && command cat "$D/$I" 2>/dev/null; }\n${p}\n`
      + CASOS.map(([, , , roto], i) => `( I=${i}; ${roto ? `${roto}() { return 127; }; ` : ""}o=$(puerta_apertura abc); r=$?; printf '%s|%s\\n' "$r" "$o" )`).join("\n");
    const sale = p ? String(spawnSync("bash", ["-c", guion], { encoding: "utf8", timeout: 30000, env: { PATH: e.PATH, D: d } }).stdout ?? "").trim().split("\n") : [];
    CASOS.forEach(([que, , bien], i) => {
      const [r, o = ""] = (sale[i] ?? "nada").split("|"), dijo = r === "0" ? 0 : r === "1" ? Number(/: (\d+) casilla/.exec(o)?.[1]) : r === "2" ? "no" : r;
      if (dijo !== bien) falla(G, S, 0, `puerta_apertura con ${que}: tiene que responder ${bien} (respondió «${dijo}»)`);
    });
  } finally { rmSync(d, { recursive: true, force: true }); }

  // Lo comprobado es lo desplegado: el commit se resuelve una vez y nada se mueve a una referencia que cambia.
  const LEE = '\nREMOTE=$(git rev-parse "origin/$BR^{commit}")\n', des = s.slice(s.indexOf(LEE) + LEE.length);
  if (veces(s, LEE) !== 1 || (s.match(/\bREMOTE=/g) ?? []).length !== 1) falla(G, S, 0, "el commit de la vuelta (REMOTE) se resuelve una sola vez");
  if (/origin\/\$\{?BR|FETCH_HEAD|@\{u/.test(des)) falla(G, S, 0, "después de resolver REMOTE nada vuelve a mirar la rama: lo comprobado es lo desplegado");
  const mueve = s.split("\n").filter((l) => /\b(git|"\$\{GIT\[@\]\}")\b[^|;]*\s(reset|checkout|switch|merge|pull|rebase|restore|read-tree|update-ref|symbolic-ref|worktree)\s/.test(l.replace(/no_se_pudo_bajar "[^"]*"/, "")));
  if (mueve.length !== 2 || !mueve[0].includes('git -C "$nuevo" checkout -q -B "$BR" "$base"') || !mueve[1].includes('ERR=$(git reset -q --hard "$REMOTE" 2>&1)'))
    falla(G, S, 0, "ningún reset, checkout ni otra orden que mueva el árbol va a una referencia que cambia: solo «reset --hard \"$REMOTE\"» (y el clon de rescate, a lo ya desplegado)");
  if (!s.includes('{ [ -z "$DESPLEGADO" ] || ! git merge-base --is-ancestor "$DESPLEGADO" "$REMOTE" 2>/dev/null; }; then')) falla(G, S, 0, "tras más de 90 días sin desplegar se baja la historia entera antes de decir que la reescribieron");
  if (!s.includes('\n  [ -f "$d/.git/shallow" ] || { desde=(); pocos=(); }\n')) falla(G, S, 0, "una historia que ya se bajó entera no se vuelve a recortar (se bajaría entera en cada vuelta)");
  for (const l of des.split("\n")) if (/\bfetch\b/.test(l) && !/ fetch -q --unshallow --refmap= origin "refs\/heads\/\$BR" refs\/heads\/pruebas /.test(l)) falla(G, S, 0, "después de resolver REMOTE, un fetch solo trae historia (--refmap= y sin destino)");
  if (!s.includes('\n    git rev-parse --short "$REMOTE" > "$STATE/last-deploy"; echo "$REMOTE" > "$STATE/last-deploy-sha"\n')) falla(G, S, 0, "lo anotado como desplegado es REMOTE");

  // Seguridad · S-49.
  const S49 = "Seguridad · S-49: ", o = fn("ok_del_fundador");
  for (const [t, x] of [[o, '    [ "$(git cat-file -t "refs/tags/$t" 2>/dev/null)" = tag ] || continue\n'], [o, `    [ "$(printf '%s\\n' "$cab" | head -3)" = "$(printf 'object %s\\ntype commit\\ntag %s' "$1" "$t")" ] || continue\n`],
    [o, `    correo=$(printf '%s\\n' "$cab" | sed -nE '4s/^tagger [^<>]*<([^<> ]+)> [0-9]+ [+-][0-9]{4}$/\\1/p')\n`], [o, '    [ -n "$correo" ] || continue\n'],
    [o, `    for i in \${TOLATINO_OK_IDENTIDADES:-}; do [ "$i" = "$correo" ] && { printf '%s' "$t"; return 0; }; done\n`],
    [s.slice(iB, iL), '    [ -n "${TOLATINO_OK_IDENTIDADES:-}" ] || RECHAZO="${RECHAZO:-esta máquina no sabe quién puede dar el OK'], [s.slice(iB, iL), '\n    OK_TAG=$(ok_del_fundador "$REMOTE")\n'], [s.slice(iB, iL), 'TOLATINO_OK_REF=""; [ -z "$OK_TAG" ] || TOLATINO_OK_REF=$(']])
    if (!t.includes(x)) falla(G, S, 0, `${S49}ok_del_fundador, falta «${x.trim().slice(0, 70)}»`);
  if (veces(o, "return 0") !== 1 || !o.endsWith("\n  return 1\n}\n") || (s.match(/\bTOLATINO_OK_IDENTIDADES=/g) ?? []).length) falla(G, S, 0, `${S49}un solo «sí», termina en «no» y la lista solo viene de la máquina`);
  if (!readFileSync(CI, "utf8").includes('\n      TOLATINO_OK_IDENTIDADES="__OK_IDENTIDADES__"\n') || !readFileSync(PV, "utf8").includes('-e "s|__OK_IDENTIDADES__|$ids|g"')) falla(G, CI, 0, `${S49}la máquina nace con su lista`);
  const pr = sinAlmohadilla(readFileSync(PR, "utf8")), iY = pr.indexOf('case " ${OK_IDENTIDADES:-} " in *" ${YO:-nadie} "*) ;; *) echo '), iT = pr.indexOf('git tag -a "$T" "$C"');
  if (iY < 0 || iT < iY || !/^case [^\n]*; exit 1 ;; esac$/m.test(pr.slice(iY))) falla(G, PR, 0, `${S49}promover.sh comprueba quién pone la etiqueta antes de ponerla`);

  if (!/\nrecorte\(\) \{ [^\n]*\$\{t:0:400\}[^\n]*\}\n/.test(s) || !fn("escribir_estado").includes('$(recorte < "$STATE/last-motivo" | tapar)')) falla(G, S, 0, "el motivo que sale en /estado/ lleva tope de largo");

  const t = readFileSync(T, "utf8");
  for (const x of ["una casilla abierta en LAUNCH: no se despliega", "sin docs/LAUNCH-CHECKLIST.md: no se despliega", "si no se puede contar (grep falla): no se despliega", "cero abiertas: se despliega como siempre", "sin la lista en la máquina no se despliega", "un empujón a mitad de vuelta no cambia lo que se despliega"])
    if (!t.includes(`\nok "${x}`) && !t.includes(`; ok "${x}`)) falla(G, T, 0, `falta el caso «${x}»`);
}
