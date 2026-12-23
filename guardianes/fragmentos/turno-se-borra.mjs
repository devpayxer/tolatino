// Iglesias, Ig-6 · Guardián turnoSeBorra: un turno se borra a los 7 días, con sus avisos y su cola; al pedir borrar la cuenta, en ese momento; y otra vez al restaurar una copia.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesTurnoSeBorra.cjs. Lo que pasa de verdad en la base: pruebas/e2e/fe-turnos.cjs.
import { readdirSync } from "node:fs";

const G = "turnoSeBorra";
export const NOMBRE = G;
const M = "packages/db/migrations/", limpio = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
/* La ÚLTIMA definición de una función de la base, en cualquier migración (una posterior no la puede aflojar sin que se vea). */
function ultima(readFileSync, fn) {
  let r = "";
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql")).sort()) {
    const s = readFileSync(M + f, "utf8"); if (!s.includes(`function ${fn}(`)) continue;
    for (const m of s.matchAll(new RegExp(`create (?:or replace )?function ${fn}\\(([\\s\\S]*?)\\$\\$([\\s\\S]*?)\\$\\$`, "gi"))) r = limpio(m[0]);
  }
  return r;
}

export function turnoSeBorra({ readFileSync, existsSync, falla }) {
  const M1 = M + "1025_turnos_de_ayuda.sql", L = "apps/web/lib/turnos.ts";
  if (!existsSync(M1) || !existsSync(L)) return falla(G, M1, 0, "faltan los turnos de la ayuda (1025 o lib/turnos.ts)");
  const lee = (f) => readFileSync(f, "utf8"), pide = (t, f, x, que) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, que); };
  const t1 = limpio(lee(M1)), F = M + "1026_turnos_de_ayuda_funciones.sql", b = ultima(readFileSync, "aid_turnos_barrer"), a = ultima(readFileSync, "aid_avisos_fuera"), u = ultima(readFileSync, "users_turnos_fuera"), t2 = limpio(lee(F));
  pide(t1, M1, "check (purge_at = on_date + 7)", "la fecha de borrado es siempre la del turno + 7 días");
  const orden = ["insert into aid_turn_counts", "delete from aid_turns t where t.purge_at <= hoy_en_ciudad(t.city_id)", "delete from aid_turn_again a where", "aid_avisos_fuera(null, now() - interval '7 days')"].map((x) => b.indexOf(x));
  if (orden.some((x, i) => x < 0 || (i && x < orden[i - 1]))) falla(G, F, 0, "el barrido cuenta el día y después borra los turnos, la fecha para volver y los avisos de 7 días");
  if (!/case when count\(\*\) >= 5 then count\(\*\)::integer end/.test(b) || !t1.includes("n integer check (n = 0 or n >= 5)")) falla(G, F, 0, "de 1 a 4 turnos no se guarda el número");
  const x = ["push_deliveries", "push_outbox", "notifications"].map((t) => a.indexOf(`delete from ${t} where`));
  if (x.some((v, i) => v < 0 || (i && v < x[i - 1]))) falla(G, F, 0, "el aviso se borra con su entrega y su cola de envío");
  for (const q of ["delete from aid_turns where user_id = new.id", "delete from aid_turn_again where user_id = new.id", "aid_avisos_fuera(new.id, null)"]) pide(u, F, q, `al pedir borrar la cuenta: falta «${q}»`);
  pide(t2, F, "create trigger users_turnos_fuera after update of delete_at, status on users for each row when ((new.delete_at is not null and old.delete_at is null) or (new.status in ('deleted_pending', 'deleted') and old.status is distinct from new.status))", "el borrado sale con el pedido, lo pida la persona o el equipo");
  for (const f of readdirSync(M).filter((y) => y.endsWith(".sql"))) { const s = limpio(lee(M + f)); if (/disable trigger users_turnos_fuera/i.test(s) || (/drop trigger (if exists )?users_turnos_fuera/i.test(s) && !s.includes("create trigger users_turnos_fuera"))) falla(G, M + f, 0, "nadie quita el borrado de turnos al pedir borrar la cuenta"); }
  // push_deliveries sigue siendo solo de inserción, salvo lo de un turno y solo desde la función.
  const pd = ultima(readFileSync, "push_deliveries_antes");
  if (!pd.includes("old.tpl in ('turno_hora', 'turno_cambio') and current_setting('tl.turno', true) = 'si' and current_user <> 'tolatino_app' then return old") || !pd.includes("if tg_op <> 'INSERT' then raise exception") || (pd.match(/return old/g) ?? []).length !== 1) falla(G, M + "1027_avisos_de_turno.sql", 0, "push_deliveries solo deja borrar lo de los dos avisos de turno, desde aid_avisos_fuera");
  const B = "apps/web/lib/barrido.ts", l = lee(L);
  pide(lee(B), B, /\["turnos", async \(\) => \(await import\("\.\/turnos"\)\)\.barrerTurnos\(\)\]/, "el barrido de cada minuto corre barrerTurnos");
  pide(l, L, "select aid_turnos_barrer() as n", "barrerTurnos llama a la base");
  const D = "infra/produccion/deploy.sh", d = lee(D).replace(/^\s*#.*$/gm, ""), k = d.indexOf('psql_local -c "select aid_turnos_barrer()"');
  if (k < 0 || !d.includes("RESTAURADA=1") || !d.slice(k, k + 200).includes("return 1")) falla(G, D, 0, "una base restaurada borra los turnos vencidos antes de abrir; si no puede, no abre");
  const R = "infra/comun/respaldos/restaurar-prueba.sh"; pide(lee(R).replace(/^\s*#.*$/gm, ""), R, "perform aid_turnos_barrer()", "la copia que queda corriendo también los borra");
  for (const [f, q] of [["docs/legal/us/privacidad.es.md", /7 días después del turno[\s\S]{0,260}35 días/], ["docs/legal/us/privacidad.en.md", /7 days after the turn[\s\S]{0,260}35 days/]]) pide(lee(f), f, q, "la página de privacidad dice los 7 días y los 35 de las copias");
}
