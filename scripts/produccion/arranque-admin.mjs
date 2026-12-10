#!/usr/bin/env node
/* 10 dic (LAUNCH «Código de arranque del primer Admin») · El código de arranque NUEVO de un entorno de servidor (produccion o ensayo), el día que se abre.
   Uso (lo corre Claude, nunca el fundador):
     node scripts/produccion/arranque-admin.mjs sellar produccion   genera el código, sella SU huella para la máquina «app» (ADMIN_ARRANQUE_HUELLA, por
                                                                   scripts/produccion/sellar.sh: solo texto cifrado entra al repo) y muestra el código UNA vez
     node scripts/produccion/arranque-admin.mjs probar               genera un código y comprueba la ida y vuelta con lib/arranque.ts (no sella ni muestra nada)
   El código no se guarda en ningún archivo ni en el repo: sale una vez por la pantalla de quien lo corre y se le entrega al fundador en el paquete del
   día de apertura. Sirve UNA vez y solo mientras no exista ningún Admin (lib/admin.ts › arrancar). La huella sale de lib/arranque.ts (la MISMA función
   que la app), nunca de una copia. Guardián arranqueConHuellaDelEntorno. */
import { spawnSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I: se dicta y se escribe sin dudas

/* lib/arranque.ts, la real: transpilada sin «server-only»; su entorno, el que se le pase (la huella no depende de él). */
export function cargarArranque(entorno = "produccion", envHuella) {
  const ts = createRequire(join(RAIZ, "package.json"))("typescript");
  const fuente = readFileSync(join(RAIZ, "apps/web/lib/arranque.ts"), "utf8").replace(/^import "server-only";\n/m, "");
  const js = ts.transpileModule(fuente, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  const req = (m) => (m === "./entorno" ? { entornoActual: () => entorno } : m === "node:crypto" ? createRequire(import.meta.url)("node:crypto") : (() => { throw new Error(`arranque.ts importa ${m}`); })());
  const antes = process.env.ADMIN_ARRANQUE_HUELLA;
  new Function("module", "exports", "require", "process", js)(mod, mod.exports, req, { env: { ADMIN_ARRANQUE_HUELLA: envHuella } });
  if (antes !== process.env.ADMIN_ARRANQUE_HUELLA) throw new Error("no debía tocar el entorno");
  return mod.exports;
}

export function codigoNuevo() {
  let s = "";
  for (let i = 0; i < 20; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s.replace(/(.{4})(?=.)/g, "$1-");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [accion, ent] = process.argv.slice(2);
  const codigo = codigoNuevo();
  const A = cargarArranque("produccion");
  const huella = A.huellaDeCodigo(codigo);
  const B = cargarArranque("produccion", huella);
  if (!/^[0-9a-f]{64}$/.test(huella) || huella === A.HUELLA_SANDBOX || !B.codigoDeArranqueValido(codigo) || B.codigoDeArranqueValido(codigoNuevo()) || A.huellaVigente() !== null) {
    console.error("✗ la ida y vuelta con lib/arranque.ts no cuadra: no se sella nada");
    process.exit(1);
  }
  if (accion === "probar") { console.log("✓ código nuevo: su huella la acepta lib/arranque.ts en producción, otro código no, y sin huella no hay arranque"); process.exit(0); }
  if (accion !== "sellar" || !["produccion", "ensayo"].includes(ent)) { console.error("uso: arranque-admin.mjs sellar produccion|ensayo · arranque-admin.mjs probar"); process.exit(2); }
  const r = spawnSync("bash", [join(RAIZ, "scripts/produccion/sellar.sh"), "sellar", ent, "app", "ADMIN_ARRANQUE_HUELLA"], { env: { ...process.env, ADMIN_ARRANQUE_HUELLA: huella }, stdio: ["ignore", "inherit", "inherit"] });
  if (r.status !== 0) { console.error("✗ no se pudo sellar la huella: el código no sirve, no se muestra"); process.exit(1); }
  console.log(`\nCódigo de arranque de «${ent}» (una vez; no queda guardado en ningún lado): ${codigo}`);
  console.log("Siguiente: commit de infra/" + ent + "/sellado/ (solo la huella cifrada) y, tras el despliegue, el fundador lo escribe en /admin.");
}
