// 23 dic (Cursos, Cu-1a) · Guardián grupoSigueAbierto: un grupo por mes o por semana sigue abierto hasta que la escuela lo cierra (el barrido lo daba por terminado al día
// siguiente de empezar: desaparecía del panel y se entraba sin tope). Lo decide la base, en la última definición de class_groups_sigue():
//   (1) sin fecha de fin y por mes o semana = sigue; la semana de campamento, con su fecha; un grupo que sigue nunca está «empezado»;
//   (2) el disparador corre al insertar y al cambiar el estado o las fechas, y ninguna migración posterior lo quita ni quita class_groups_sigue_check;
//   (3) nadie escribe ongoing desde el código;  (4) abrirGrupo deja sin fin el mes y la semana, salvo «solo esa semana»;  (5) la prueba existe.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesGrupoSigue.cjs. Lo que pasa de verdad: pruebas/e2e/cursos-grupo-sigue.cjs.
const G = "grupoSigueAbierto";
export const NOMBRE = G;
const M = "packages/db/migrations/0961_grupos_que_siguen_abiertos.sql", E = "apps/web/lib/edu.ts", P = "pruebas/e2e/cursos-grupo-sigue.cjs";

export function grupoSigueAbierto({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [M, E, P]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los grupos que siguen");
  const sql = (f) => readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
  const migs = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && x >= M).sort();
  // (1)
  const ult = migs.filter((x) => /create or replace function class_groups_sigue\(/.test(sql(x))).at(-1) ?? M, q = sql(ult), i = q.indexOf("function class_groups_sigue("), f = q.slice(i, q.indexOf("end $$", i));
  if (!/new\.purpose = 'insc' and new\.ends_on is null/.test(f) || !/new\.ongoing := coalesce\(k in \('mes', 'semana'\), false\);/.test(f)) falla(G, ult, 0, "un grupo por mes o por semana sin fecha de fin sigue abierto");
  if (!/if k = 'semana' and tipo = 'camp' then new\.ends_on := new\.starts_on \+ 6; k := null; end if;/.test(f)) falla(G, ult, 0, "la semana de un campamento termina a los 7 días");
  if (!/if new\.ongoing and new\.status = 'started' then new\.status := 'open'; end if;/.test(f)) falla(G, ult, 0, "un grupo que sigue nunca queda «empezado»: así el barrido no lo da por terminado");
  // (2)
  const disp = migs.filter((x) => /create trigger class_groups_sigue\b/.test(sql(x))).at(-1) ?? M;
  if (!/create trigger class_groups_sigue before insert or update of [^;]*\bstatus\b[^;]*\bends_on\b[^;]* on class_groups for each row/.test(sql(disp))) falla(G, disp, 0, "el disparador corre al insertar y al cambiar el estado o la fecha de fin");
  if (!/add constraint class_groups_sigue_check check \(not \(ongoing and \(ends_on is not null or status = 'started'\)\)\)/.test(sql(M))) falla(G, M, 0, "falta la regla class_groups_sigue_check");
  for (const x of migs) {
    const t = sql(x), quita = (re, pone) => { const a = [...t.matchAll(re)].at(-1); return !!a && !pone.test(t.slice(a.index)); };
    if (quita(/drop trigger (?:if exists )?class_groups_sigue\b|disable trigger (?:class_groups_sigue|all|user)\b(?=[\s\S]*class_groups)|alter table class_groups disable trigger/g, /create trigger class_groups_sigue\b|enable trigger/)) falla(G, x, 0, "quita el disparador class_groups_sigue sin volver a ponerlo");
    if (quita(/drop constraint (?:if exists )?class_groups_sigue_check/g, /add constraint class_groups_sigue_check/)) falla(G, x, 0, "quita class_groups_sigue_check sin volver a ponerla");
  }
  // (3)
  for (const x of archivos.filter((y) => /^(apps\/web|packages|services|scripts)\/.*\.(tsx?|mjs|cjs|js)$/.test(y) && existsSync(y))) {
    const t = readFileSync(x, "utf8");
    if (t.includes("class_groups") && /update class_groups[^`;]*\bset\b[^`;]*\bongoing\s*=|insert into class_groups \([^)]*\bongoing\b/.test(t)) falla(G, x, 0, "class_groups.ongoing lo pone la base, no el código");
  }
  // (4)
  const e = sinComent(E), a = e.slice(e.indexOf("export async function abrirGrupo("), e.indexOf("export async function quitarGrupo("));
  if (!/: it\.k === "clase" \|\| it\.k === "hora" \? ini\s*: it\.k === "semana" && p\.una === true \? sumarDiasI\(ini, 6\) : null;/.test(a)) falla(G, E, 0, "abrirGrupo: el mes y la semana van sin fecha de fin, salvo «solo esa semana»");
}
