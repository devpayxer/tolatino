// 24 dic · Guardián licenciaSeVuelveAComprobar (1236; docs/diseno/plan/carril-confianza.md §6): ninguna licencia queda «no vence».
//   (1) la base no deja a la app marcar un tipo «no vence», ni poner la fecha de volver a comprobar a más de 12 meses en su ciudad; sin fecha no hay marca;
//   (2) la cola y la 360 ponen esos 12 meses solo si el equipo lo eligió, rechazan más, y escriben la marca junto con la fecha;
//   (3) la pantalla no ofrece «no vence» y su acción lo rechaza;
//   (4) al pasar la fecha, la página pública no dice que venció, y los avisos salen con su texto;
//   (5) la nota de USDOT nombra el registro ante la FMCSA sin dar plazos.
// Al revés: pruebas/alreves/alrevesVotoAparatoLicencia.cjs. Prueba: pruebas/e2e/licencia-recomprobar.cjs.
import { readdirSync, readFileSync } from "node:fs";
const G = "licenciaSeVuelveAComprobar";
export const NOMBRE = G;
const DM = "packages/db/migrations", M = `${DM}/1236_licencia_se_vuelve_a_comprobar.sql`, W = "apps/web", CO = `${W}/lib/licencias-comun.ts`, LI = `${W}/lib/licencias.ts`;
const u = (t) => String(t ?? "").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim();
export function licenciaSeVuelveAComprobar({ existsSync, falla, sinComent, ultimaFn }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración de volver a comprobar");
  const js = (f) => sinComent(f).replace(/\s+/g, " ");
  // (1)
  const r = u(ultimaFn("licenses_vencimiento_recomprobar")), k = u(ultimaFn("license_kinds_todas_con_fecha"));
  if (!r.includes("if new.expires_on is null then new.recomprobar := false; end if;")) falla(G, M, 0, "queda la marca de volver a comprobar sin su fecha");
  if (!r.includes("if current_user = 'tolatino_app' and new.recomprobar and (tg_op = 'INSERT' or not old.recomprobar or new.expires_on is distinct from old.expires_on)") || !r.includes("new.expires_on > licencia_comprobar_hasta(new.city_id) or")) falla(G, M, 0, "la base deja a la app pasar de los 12 meses");
  if (!k.includes("if current_user = 'tolatino_app' and new.no_vence and (tg_op = 'INSERT' or not old.no_vence) then raise exception")) falla(G, M, 0, "la base deja a la app marcar un tipo «no vence»");
  const puesto = {};
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) for (const m of u(readFileSync(`${DM}/${f}`, "utf8")).matchAll(/(drop trigger (?:if exists )?|create trigger |disable trigger )(licenses_vencimiento_recomprobar|license_kinds_todas_con_fecha)\b([^;]*);/g)) puesto[m[2]] = m[1].startsWith("create") ? m[3] : "";
  if (!/^ before insert or update on licenses for each row/.test(puesto.licenses_vencimiento_recomprobar ?? "") || !/^ before insert or update on license_kinds for each row/.test(puesto.license_kinds_todas_con_fecha ?? "")) falla(G, M, 0, "falta un disparador de volver a comprobar (o ya no mira toda escritura)");
  // (2)
  for (const [f, el, fe, up] of [["acciones-colas.ts", "sinVence", "vence", "$6::date is not null then $7::boolean"], ["acciones-negocios.ts", "otraVez", "hasta", '$5::date is not null then ${otraVez ? "true" : "false"}']]) {
    const t = js(`${W}/app/admin/${f}`), i = t.indexOf(`if (${el} && l.pasa_tope) return`), p = t.indexOf(`if (${el} && !${fe}) ${fe} = l.tope;`);
    if (i < 0 || i > t.indexOf("update licenses set status = $2")) falla(G, `${W}/app/admin/${f}`, 0, "el equipo puede poner la fecha de volver a comprobar a más de 12 meses");
    if (p < 0 || !new RegExp(`${el} = accion === "valid" && [\\w?.]+ === true`).test(t)) falla(G, `${W}/app/admin/${f}`, 0, "los 12 meses no se ponen solos, o se ponen sin que el equipo lo elija");
    if (!t.includes(`recomprobar = case when $2 = 'valid' and ${up} else recomprobar end`)) falla(G, `${W}/app/admin/${f}`, 0, "la fecha se guarda sin decir si es la del documento o la de volver a comprobar");
  }
  if (!js(CO).includes("`licencia_comprobar_hasta(${l}.city_id)`") || !u(ultimaFn("licencia_comprobar_hasta")).includes("select (fecha_en_ciudad(p_ciudad, now()) + interval '12 months')::date")) falla(G, CO, 0, "el tope ya no son 12 meses en su ciudad");
  const p3 = js(`${W}/app/admin/N360.tsx`); if ((p3.match(/verificar\(l, true\)/g) ?? []).length !== (p3.match(/!l\.alcohol && !l\.local \? \[verificar\(l, true\)\]/g) ?? []).length) falla(G, `${W}/app/admin/N360.tsx`, 0, "la ficha 360 ofrece «no trae vencimiento» en una de licor o de autoridad local: va por su caso en Colas");
  // (3)
  const pe = js(`${W}/app/admin/acciones-permisos.ts`), iN = pe.indexOf("if (noVence) return E2(");
  if (iN < 0 || iN > pe.indexOf("update license_kinds set no_vence") || /tipoNoVence\([^)]*\btrue\b/.test(js(`${W}/app/admin/CatalogoPermisos.tsx`))) falla(G, `${W}/app/admin/acciones-permisos.ts`, 0, "un tipo se puede volver a marcar «no vence»");
  // (4)
  const li = js(LI);
  if (/licencia_vale\(id\) then 'expired'/.test(js(`${W}/lib/ninos.ts`)) || !/l\.recomprobar as comprobar/.test(js(`${W}/lib/ninos.ts`)) || !js(`${W}/lib/ninos.ts`).includes('(L.status === "valid" && !L.comprobar) || L.status === "expired" ? "expired" : "review"')) falla(G, `${W}/lib/ninos.ts`, 0, "la guardería dice que venció una que solo toca volver a comprobar");
  if (!li.includes('x.status === "sin_fecha" || tocaComprobar({ ...x, recomprobar }) ? { ...x, status: "review" }')) falla(G, LI, 0, "la página pública dice que venció una que solo toca volver a comprobar");
  if (!li.includes('`biz_licencia_${a.otra ? "comprobar_" : ""}${a.marca}`')) falla(G, LI, 0, "los avisos de volver a comprobar dicen que la licencia vence");
  // (5)
  const nota = /NOTA_USDOT[^=]*= \{(.*?)\} ; ?|NOTA_USDOT[^=]*= \{(.*?)\};/.exec(js(CO))?.[0] ?? "";
  if ((nota.match(/MCS-150/g) ?? []).length !== 4 || /\d+ (?:años|years|días|days|meses|months)|dos años|two years|multa|penalt/i.test(nota)) falla(G, CO, 0, "la nota de USDOT falta, o da plazos o multas sin confirmar");
  for (const f of ["app/admin/Colas.tsx", "app/admin/N360.tsx", "app/panel/Licencias.tsx"]) if (!js(`${W}/${f}`).includes('=== "usdot"') || !js(`${W}/${f}`).includes("NOTA_USDOT.")) falla(G, `${W}/${f}`, 0, "la pantalla no lleva la nota de USDOT");
}
