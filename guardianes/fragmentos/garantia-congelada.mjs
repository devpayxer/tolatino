// 23 dic (Hogar H-3) · Guardián garantiaCongelada: la garantía que vale para una cita es la que se veía al reservar.
//   (1) operation_warranties es de solo inserción (disparador que ninguna migración quita) y solo la llena la base al nacer la cita;
//   (2) el disparador nunca impide guardar la cita, y una visita de regreso no estrena garantía;
//   (3) garantiaDeCita lee la copia, nunca la de hoy; y cambiar la garantía retira la fila anterior, no la edita ni la borra.
// Al revés: pruebas/alreves/alrevesHogarConfianza.cjs. Prueba: pruebas/e2e/hogar-confianza.cjs.
const G = "garantiaCongelada";
export const NOMBRE = G;
const DM = "packages/db/migrations", M1 = `${DM}/0831_garantia_del_trabajo.sql`, CF = "apps/web/lib/confianza.ts";
const u = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");

export function garantiaCongelada({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [M1, CF]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la garantía del trabajo");
  const m = u(readFileSync(M1, "utf8"));
  if (!m.includes("create trigger operation_warranties_solo_insercion before update or delete on operation_warranties for each row execute function reparto_solo_insercion();")) falla(G, M1, 0, "la garantía de una cita se puede cambiar o borrar");
  if (!m.includes("exception when others then raise warning")) falla(G, M1, 0, "un error de la garantía impide guardar la cita");
  if (!m.includes("new.details->>'rubro' = 'hogar' and new.details->'warr' is null)")) falla(G, M1, 0, "una visita de regreso estrena garantía");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && `${DM}/${x}` !== M1)) {
    const t = u(readFileSync(`${DM}/${f}`, "utf8"));
    if (/drop trigger (if exists )?(operation_warranties_solo_insercion|operations_garantia)\b|disable trigger[^;]*(operation_warranties_solo_insercion|operations_garantia)|(update|delete from) operation_warranties\b/i.test(t)) falla(G, `${DM}/${f}`, 0, "quita lo que congela la garantía de una cita, o la cambia");
  }
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x))) if (/(insert into|update|delete from) operation_warranties\b/.test(sinComent(f))) falla(G, f, 0, "el código escribe la garantía de una cita: la pone solo la base, al reservar");
  const cf = u(sinComent(CF)), i = cf.indexOf("export async function garantiaDeCita("), g = i < 0 ? "" : cf.slice(i, cf.indexOf("}", cf.indexOf("rows[0]", i)));
  if (!g.includes("from operation_warranties where operation_id = $1::bigint") || /work_warranties w|garantia_del_trabajo|from work_warranties/.test(g)) falla(G, CF, 0, "la garantía de una cita se lee de la de hoy y no de su copia");
  if (/delete from work_warranties/.test(cf) || /update work_warranties set (?!status = 'withdrawn')/.test(cf)) falla(G, CF, 0, "cambiar la garantía edita o borra la anterior en vez de retirarla");
}
