// 24 dic · Guardián sandboxConstruyeConMemoria: el sandbox no pudo servir un paquete al construir, y desde fuera no se podía saber dónde falló.
//   · deploy.sh, antes de construir: intercambio y, con poca memoria, los ayudantes pesados paran; vuelven al terminar el build, al salir del guion y
//     en el despliegue siguiente (la lista se anota antes de parar).
//   · «Estado del sandbox» (registro público) dice solo el tramo en que falló el último despliegue, con un nombre de su lista.
// Prueba: pruebas/infra/orden-despliegue.test.sh. Al revés: pruebas/alreves/alrevesSandboxMemoria.cjs.
const G = "sandboxConstruyeConMemoria";
export const NOMBRE = G;
const D = "infra/pruebas/deploy.sh", W = ".github/workflows/estado-sandbox.yml", P = "pruebas/infra/orden-despliegue.test.sh";
const sinC = (t) => t.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
const fn = (t, n) => { const i = t.indexOf(`\n${n}() {\n`); return i < 0 ? "" : t.slice(i, t.indexOf("\n}\n", i) + 3); };
export function sandboxConstruyeConMemoria({ readFileSync, existsSync, falla }) {
  for (const f of [D, W, P]) if (!existsSync(f)) { falla(G, f, 0, "falta el archivo"); return; }
  const d = sinC(readFileSync(D, "utf8")), pa = fn(d, "ayudantes_paran"), vu = fn(d, "ayudantes_vuelven"), it = fn(d, "intercambio_listo"), fin = fn(d, "fin_tramos");
  const iI = d.indexOf('\n  intercambio_listo || log "'), iP = d.indexOf("\n  ayudantes_paran || true\n"), iB = d.indexOf('\n  if ! "${COMPOSE[@]}" build web; then\n'), iV = d.indexOf("\n  fi\n  ayudantes_vuelven || true\n", iB), iH = d.indexOf("\n  mkdir -p /var/lib/tolatino\n", iB);
  if (iI < 0 || iP < iI || iB < iP) falla(G, D, 0, "antes de construir la app: el intercambio y, con poca memoria, los ayudantes parados");
  if (iB < 0 || iV < iB || iH < iV) falla(G, D, 0, "los ayudantes vuelven justo después de construir, no al final del despliegue");
  if (!/^\nfin_tramos\(\) \{\n[^\n]*\n  ayudantes_vuelven \|\| true\n/.test(fin)) falla(G, D, 0, "los ayudantes vuelven al salir del guion, también si falla (fin_tramos)");
  if (!/\ntramo imagen\nayudantes_vuelven \|\| true\b/.test(d)) falla(G, D, 0, "un despliegue cortado a mitad no deja los ayudantes apagados: el siguiente los enciende antes de mirar la imagen");
  if (!/\ntrap 'exit 143' TERM\n/.test(d)) falla(G, D, 0, "un despliegue cortado por su tope no se anota como bueno (trap TERM)");
  const iL = pa.indexOf('echo "$ids" > "$AYUDANTES_LISTA"; } || {'), iS = pa.indexOf("docker stop -t 30 $ids");
  if (iL < 0 || iS < iL || !/no se pudo anotar[^\n]*return 0; \}/.test(pa)) falla(G, D, 0, "la lista de lo que se para se anota antes de parar; sin lista no se para nada");
  if (!/\nMEMORIA_MINIMA_MB=6144\n/.test(d) || !pa.includes('[ "$libre" -lt "$MEMORIA_MINIMA_MB" ] ||') || !pa.includes("case \"$libre\" in ''|*[!0-9]*) libre=0 ;; esac")) falla(G, D, 0, "se para con menos de 6 GB disponibles, y no saber cuánta hay cuenta como poca");
  if (!pa.includes("for s in moderacion-img video traductor; do ids=") || /\b(db|medios|web|barrido)\b/.test(pa)) falla(G, D, 0, "solo se paran moderación, video y traductor: nunca la base, las fotos ni la app");
  if (!vu.includes('docker start "$id" >/dev/null 2>&1 || mal=1') || !vu.includes('if [ "$mal" = 0 ]; then rm -f "$AYUDANTES_LISTA"')) falla(G, D, 0, "la lista solo se borra cuando todos volvieron a encender");
  if (!pa.includes('ids=$( { echo "$ids"; cat "$AYUDANTES_LISTA"') || !/docker info >\/dev\/null 2>&1 \|\| \{ log [^\n]*return 0; \}[\s\S]*docker start/.test(vu)) falla(G, D, 0, "uno que no volvió a encender no se pierde de la lista, y sin Docker nadie se da por encendido");
  if (!it.includes('swapon "$INTERCAMBIO" || { rm -f "$INTERCAMBIO"; return 1; }')) falla(G, D, 0, "un archivo de intercambio que no sirve se borra para crearlo de nuevo");
  if (!it.includes('umask 077; fallocate -l 4G "$INTERCAMBIO.nuevo"') || !it.includes('chmod 600 "$INTERCAMBIO.nuevo"') || !it.includes('mv -f "$INTERCAMBIO.nuevo" "$INTERCAMBIO"')) falla(G, D, 0, "el archivo de intercambio nace 600 y con nombre provisional (guarda trozos de memoria; uno a medias no parece listo)");
  if (!it.includes('[ "$libre" -ge 12288 ] ||')) falla(G, D, 0, "el intercambio no se crea sin 12 GB de disco libre");
  const w = readFileSync(W, "utf8");
  if (!w.includes('tramo = next((x for x in TRAMOS if fin and fin[-1] == f"fallo en {x}"), None)') || !w.includes('print("terminó bien" if fin and fin[-1] == "ok" else f"falló en: {tramo}" if tramo else "sin datos")'))
    falla(G, W, 0, "«Estado del sandbox» dice el tramo en que falló el último despliegue, con un nombre de su lista");
  if (/print\([^\n]*(\bfin\[|d\[?"?(estado|diag|avisos)|d\.get\("(estado|diag|avisos)"\)(?! else| or))[^\n]*\)/.test(w.replace(/print\("terminó bien" if fin and fin\[-1\] == "ok"[^\n]*/, ""))) falla(G, W, 0, "el registro es público: no se imprime el texto del servidor");
  const lista = /TRAMOS = \(([^)]*)\)/.exec(w)?.[1].match(/[a-z]+/g) ?? [], reales = ["preparar", ...[...d.matchAll(/^tramo ([a-z]+)$/gm)].map((m) => m[1])];
  if (lista.join() !== reales.join()) falla(G, W, 0, `la lista de tramos es la de deploy.sh (${reales.join(", ")})`);
  if (!/la memoria para construir/.test(readFileSync(P, "utf8"))) falla(G, P, 0, "orden-despliegue.test.sh prueba la memoria del build");
}
