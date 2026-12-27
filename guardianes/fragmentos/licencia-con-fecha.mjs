// 23 dic · Guardián licenciaConFecha (1235; docs/diseno/plan/carril-confianza.md §6): una licencia se da por buena con hasta cuándo vale.
//   (1) la base se lo exige al rol de la app (licenses_vencimiento_fecha, en toda escritura), y el plazo de las de antes lo pone solo ella, una vez;
//   (2) licencia_vale pide fecha, tipo que no vence o plazo; licencia_con_fecha no cuenta el plazo;
//   (3) la cola y la ficha 360 rechazan «verificada» sin fecha, y la cola no la ofrece;
//   (4) la fecha que escribe el negocio (fecha_dicha) no toca ni el estado ni la fecha que manda, y ni ella ni el plazo salen a la página pública;
//   (5) «no vence» se cambia en un solo sitio, con permiso, motivo y auditoría; nunca en la de una autoridad local;
//   (6) una salida de Transporte que nunca salió se abre solo con licencia_con_fecha.
// Al revés: pruebas/alreves/alrevesLicenciaFecha.cjs. Prueba: pruebas/e2e/licencia-con-fecha.cjs.
import { readdirSync, readFileSync } from "node:fs";
const G = "licenciaConFecha";
export const NOMBRE = G;
const DM = "packages/db/migrations", M = `${DM}/1235_licencia_con_fecha.sql`, W = "apps/web", LIB = `${W}/lib`;
const u = (t) => String(t ?? "").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim();
export function licenciaConFecha({ codigo, existsSync, falla, sinComent, ultimaFn }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración de la fecha obligatoria");
  const js = (f) => sinComent(f).replace(/\s+/g, " "), fn = (t, n) => t.slice(t.indexOf(`function ${n}(`)).split("export async function ")[0];
  // (1)
  const d = u(ultimaFn("licenses_vencimiento_fecha")), p = u(ultimaFn("licencias_dar_plazo")), k = u(ultimaFn("license_kinds_no_vence"));
  if (!d.includes("if current_user = 'tolatino_app' and new.status = 'valid' and new.expires_on is null and (tg_op = 'INSERT' or old.status <> 'valid' or old.expires_on is not null or new.checked_at is distinct from old.checked_at or new.verified_at is distinct from old.verified_at")
    || !d.includes("where k.key = new.kind and (k.no_vence or k.alcohol)) then raise exception")) falla(G, M, 0, "la base deja a la app dar por buena una licencia sin fecha");
  if (!d.includes("if current_user = 'tolatino_app' and new.sin_fecha_hasta is distinct from (case when tg_op = 'UPDATE' then old.sin_fecha_hasta end) then raise exception")) falla(G, M, 0, "la app puede poner, mover o alargar el plazo sin fecha");
  if (!d.includes("new.number is distinct from old.number or new.issued_by is distinct from old.issued_by) then") || !d.includes("new.sin_fecha_hasta := null") || !d.includes("new.fecha_dicha := null")) falla(G, M, 0, "cambiar el número ya no borra el plazo y la fecha que dijo el negocio");
  if (!p.includes("+ 30 from") || !p.includes("l.expires_on is null and l.sin_fecha_hasta is null and b.status not in ('closed', 'merged')") || !p.includes("on conflict do nothing")) falla(G, M, 0, "el plazo se reinicia o se da a quien no toca: solo donde nunca lo hubo");
  if (!k.includes("if not new.no_vence then perform licencias_dar_plazo(new.key); end if;") || !k.includes("perform licencias_refrescar(")) falla(G, M, 0, "quitar «no vence» ya no da el plazo ni rehace las marcas");
  const puesto = {};
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) for (const m of u(readFileSync(`${DM}/${f}`, "utf8")).matchAll(/(drop trigger (?:if exists )?|create trigger |disable trigger )(licenses_vencimiento_fecha|license_kinds_no_vence|licencias_plazo_al_volver)\b([^;]*);/g)) puesto[m[2] === "licencias_plazo_al_volver" ? `${m[2]} ${/ on (\w+)/.exec(m[3])?.[1]}` : m[2]] = m[1].startsWith("create") ? m[3] : "";
  for (const [t2, si] of [["businesses", "old.status in ('closed', 'merged')"], ["business_members", "new.status = 'active'"]]) if (!(puesto[`licencias_plazo_al_volver ${t2}`] ?? "").includes(si) || !u(ultimaFn("licencias_plazo_al_volver")).includes("if licencias_dar_plazo() > 0")) falla(G, M, 0, "un negocio que reabre o una persona que vuelve al equipo se queda sin su plazo");
  if (!/^ before insert or update on licenses for each row/.test(puesto.licenses_vencimiento_fecha ?? "") || !/^ after update of no_vence on license_kinds for each row/.test(puesto.license_kinds_no_vence ?? "")) falla(G, M, 0, "falta un disparador de la fecha obligatoria (o ya no mira toda escritura)");
  // (2)
  const v = u(ultimaFn("licencia_vale")), c = u(ultimaFn("licencia_con_fecha"));
  if (!v.includes("and (l.expires_on is not null or al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at))")) falla(G, M, 0, "licencia_vale da por buena una sin fecha para siempre");
  if (!c.includes("and (l.expires_on is not null or al.expires_on is not null or k.no_vence))") || /sin_fecha_hasta/.test(c)) falla(G, M, 0, "licencia_con_fecha acepta una que no tiene fecha");
  // (3)
  const col = js(`${W}/app/admin/acciones-colas.ts`), neg = js(`${W}/app/admin/acciones-negocios.ts`), co = js(`${LIB}/licencias-comun.ts`);
  const iC = col.indexOf('if (accion === "valid" && !l.no_vence && !vence && l.sin_fecha) return'), iN = neg.indexOf('if (accion === "valid" && l.pide && !hasta) return');
  if (iC < 0 || iC > col.indexOf("update licenses set status = $2")) falla(G, `${W}/app/admin/acciones-colas.ts`, 0, "la cola da por buena una licencia sin fecha");
  if (iN < 0 || iN > neg.indexOf("update licenses set status = $2") || !neg.includes("l.expires_on is null and not k.no_vence as pide")) falla(G, `${W}/app/admin/acciones-negocios.ts`, 0, "la ficha 360 da por buena una licencia sin fecha");
  if (!co.includes("not licencia_vale(${l}.id)") || !co.includes("(${l}.expires_on is null and not ${k}.no_vence")) falla(G, `${LIB}/licencias-comun.ts`, 0, "«Falta la fecha» ya no sale de la fecha, el tipo y licencia_vale");
  // (4)
  const ac = js(`${W}/app/panel/acciones.ts`), lf = fn(ac, "licenciaFecha"), li = js(`${LIB}/licencias.ts`);
  const ups = lf.match(/update licenses set [^`]*/g) ?? [];
  if (ups.length !== 1 || !ups[0].startsWith("update licenses set fecha_dicha = $2::date, updated_at = now() where") || !lf.includes("for update of l`") || !lf.includes("insert into queue_items")) falla(G, `${W}/app/panel/acciones.ts`, 0, "la fecha que escribe el negocio cambia algo más que su palabra (o no llega al equipo)");
  if (!/const publica = \(\{ falta: _f, plazo: _p, dicha: _d, [^}]*\.\.\.x \}: LicFila\)/.test(li) || !fn(li, "licenciasDe").includes(".rows.map(publica)")) falla(G, `${LIB}/licencias.ts`, 0, "la página pública lleva la fecha que dijo el negocio o su plazo");
  if (!li.includes("n.key = 'lic_fecha:' || e.id || ':' || e.plazo || ':' || e.marca || ':' || m.user_id") || !li.includes("await avisarPlazos(B,")) falla(G, `${LIB}/licencias.ts`, 0, "los avisos del plazo ya no salen una vez por umbral y por dueña");
  // (1) y (5), en todo el código
  const PE = `${W}/app/admin/acciones-permisos.ts`;
  for (const f of codigo) {
    if (!/^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(f)) continue;
    const t = sinComent(f);
    if (/\bset\b[^`]*\bsin_fecha_hasta\s*=[^=]/.test(t) || /insert into licenses \([^)]*sin_fecha_hasta/.test(t)) falla(G, f, 0, "la app escribe licenses.sin_fecha_hasta: lo pone solo la base");
    if (f !== PE && /\bset\b[^`]*\bno_vence\s*=[^=]/.test(t)) falla(G, f, 0, "«no vence» se cambia fuera de Catálogo › Permisos por estado");
  }
  const nv = fn(js(PE), "tipoNoVence");
  if (!nv.includes("return hacer(motivo, async") || !nv.includes("if (noVence && k.local) return") || nv.indexOf("await auditar(c,") < nv.indexOf("update license_kinds set no_vence")) falla(G, PE, 0, "«no vence» se cambia sin permiso, sin motivo, sin auditoría o en una de autoridad local");
  // (6)
  const tr = js(`${LIB}/transporte.ts`);
  if (!tr.includes('and (${YA_SALIA("h", "$4")} or ${LIC_ABRE("($3::date + make_interval(hours => h)) at time zone $4")})') || !tr.includes("not exists (select 1 from viaje_clases(i.id) k(clase) where not exists (") || !tr.includes("licencia_con_fecha(l.id, ${momento})")) falla(G, `${LIB}/transporte.ts`, 0, "una salida nueva se abre sin cada permiso que pide ese viaje con su fecha");
}
