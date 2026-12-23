// 22 dic (CA-7a, porción H; docs/diseno/plan/ca7a.md, H1, H2, H5; permisos) · Guardián catalogoApagadoInvisible: el catálogo de una categoría se puede cargar sin encenderla.
//   (1) Ninguna migración enciende una categoría (categories.catalog_on), salvo la 0519, que nació con Auto ya encendida: la enciende un Admin en el Super Admin, con motivo y
//       auditoría. Así cargar una lista nunca cambia el flujo de negocios publicados;
//   (2) lo que un negocio o un cliente puede notar mira catalog_on: el panel (oficiosPanel y oficioGuardar, por perfilesEncendidosDe) y la ficha (especialidades y rótulo del equipo);
//   (3) lo que pide permiso o lo revisa un abogado (service_templates.control) no se enciende solo: el check de la 0528 lo cerraba todo hasta tener el motor de permisos (porción P);
//       desde la 0533 lo cierra el disparador service_templates_encender (permiso: solo con una regla encendida para su clase, que dice qué licencia lo cumple; abogado: solo una
//       persona del equipo). Uno de los dos está siempre puesto, y la acción del Super Admin lo rechaza y dice por qué. Lo que enseña cada negocio lo mira controlEnTodoLector;
//   (4) los alias de Buscar van en su propia rama, con la categoría encendida, nunca en un «or» junto a items.search_doc (dejaría sin usar items_search_gin).
// Al revés: pruebas/alreves/alrevesCatalogoApagado.cjs. Pruebas: hogar-sin-cambios y hogar-catalogo.
const G = "catalogoApagadoInvisible";
export const NOMBRE = G;
const DM = "packages/db/migrations", M = `${DM}/0528_plantillas_control.sql`, CS = "apps/web/lib/catalogo-sub.ts", OF = "apps/web/lib/oficios.ts", OP = "apps/web/lib/oficios-publico.ts",
  AO = "apps/web/app/panel/acciones-oficios.ts", AS = "apps/web/app/admin/acciones-catalogo-sub.ts", BP = "apps/web/lib/buscar-platos.ts";
const u = (t) => t.replace(/\s+/g, " ");

export function catalogoApagadoInvisible({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  for (const f of [M, CS, OF, OP, AO, AS, BP]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del catálogo que se carga apagado");
  // (1) y (3), en las migraciones, en orden.
  let check = false, disp = false;
  const DISP = "create trigger service_templates_encender before insert or update of status, control, license_need, updated_by on service_templates for each row when (new.status = 'on' and new.control <> 'normal') execute function service_templates_encender();";
  const DISP_FN = "if (new.control = 'permiso' and not exists (select 1 from license_rules r where r.license_class = new.license_need and r.status = 'on')) or (new.control = 'abogado' and new.updated_by is null) then raise exception";
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const t = u(readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, "")).toLowerCase();
    if (/^0519_/.test(f)) { if (/set catalog_on = true(?! where id = 'neg-auto' and not catalog_on;)/.test(t)) falla(G, `${DM}/${f}`, 0, "la 0519 enciende solo Auto"); }
    else if (/\bcatalog_on\s*=\s*(true|not\b|'t|\(|excluded)|insert into categories\b[^;]*\bcatalog_on\b|alter column catalog_on set default true/.test(t)) falla(G, `${DM}/${f}`, 0, "una migración enciende la experiencia de una categoría: se carga apagada y la enciende un Admin en el Super Admin");
    if (/drop trigger (if exists )?service_templates_encender\b(?!.*create trigger service_templates_encender\b)|disable trigger (service_templates_encender|all|user)\b|drop function (if exists )?service_templates_encender\b/.test(t)) disp = false;
    if (t.includes(DISP) && t.includes(DISP_FN)) disp = true; else if (/function service_templates_encender\(/.test(t)) disp = false;
    if (/drop constraint (if exists )?service_templates_control_(motivo|ok)\b/.test(t) || (/drop constraint (if exists )?service_templates_control_apagado\b/.test(t) && !disp)) { check = false; falla(G, `${DM}/${f}`, 0, "quita el check que mantiene apagado lo que pide permiso o abogado sin el disparador que lo sustituye (0533)"); }
    if (t.includes("'service_templates_control_apagado', $c$control = 'normal' or status = 'off'$c$")) check = true;
  }
  if (!disp) falla(G, `${DM}/0533_control_por_subcategoria.sql`, 0, "un sugerido que pide permiso o abogado se enciende sin regla o sin una persona del equipo: falta el disparador service_templates_encender");
  if (!check) falla(G, M, 0, "un sugerido que pide permiso o abogado se puede encender: falta service_templates_control_apagado (control = 'normal' or status = 'off')");
  const as = u(sinComent(AS)), pe = as.slice(as.indexOf("export async function plantillaEstado("), as.indexOf("export async function plantillaMover("));
  const iA = pe.indexOf('if (encender && x.control === "abogado" && !s.puede("cat", "encender")) return SIN_ENCENDER(E2);'), iR = pe.indexOf("if (encender && x.control === \"permiso\" && !(await c.query(`select 1 from license_rules where license_class = $1 and status = 'on' limit 1`, [x.need])).rowCount) return "), iU = pe.indexOf("update service_templates set status");
  if (iA < 0 || iR < 0 || iU < 0 || iR > iU || iA > iU) falla(G, AS, 0, "plantillaEstado enciende un sugerido que pide permiso sin regla o uno que revisa un abogado sin cat:encender (o no dice por qué no)");
  // (2)
  const cs = u(sinComent(CS)), en = cs.slice(cs.indexOf("export async function perfilesEncendidosDe("), cs.indexOf("export async function familiasDe("));
  if (!en.includes("(await c.query<{ on: boolean }>(`select catalog_on as on from categories where id = $1`, [cat])).rows[0]?.on !== true) return new Map(); return perfilesDe(subIds, c);")) falla(G, CS, 0, "perfilesEncendidosDe da perfiles de una categoría apagada");
  const of = u(sinComent(OF)), op1 = of.slice(of.indexOf("export async function oficiosPanel("), of.indexOf("export type OficioIn"));
  if (!op1.includes("const perfiles = await perfilesEncendidosDe(cat, V.map((v) => v.id));") || /\bperfilesDe\(/.test(op1)) falla(G, OF, 0, "el panel enseña los sugeridos y las especialidades de una categoría cargada y apagada");
  const ao = u(sinComent(AO));
  if (!ao.includes("if (!(await perfilesEncendidosDe(cat, [t.sub], c)).size) return no(")) falla(G, AO, 0, "un servicio se liga a un sugerido de una categoría apagada con la petición a mano");
  if (!ao.includes("const perfil = (await perfilesEncendidosDe(cat, [sub], c)).get(sub);")) falla(G, AO, 0, "un perfil cargado y apagado limita las formas de cobrar de un negocio");
  if (!u(sinComent(OP)).includes("join categories k on k.id = s.category_id left join subcategory_profiles p on p.subcategory_id = s.id and k.catalog_on where b.id = $1 order by u.n")) falla(G, OP, 0, "la ficha enseña las especialidades y el rótulo del equipo de una categoría cargada y apagada");
  // (4)
  const bp = u(sinComent(BP)), ramas = bp.split("al.alias_doc @@ to_tsquery('simple',").length - 1, puertas = bp.split("ak.catalog_on").length - 1;
  if (ramas !== 3 || puertas !== ramas) falla(G, BP, 0, "Buscar por alias va en tres sitios (negocios, la razón de la fila y platos), cada uno con la categoría encendida (ak.catalog_on)");
  if (/\bor (al|t|st)\.alias_doc @@|alias_doc @@ to_tsquery\([^)]*\) or\b/.test(bp)) falla(G, BP, 0, "los alias van en su propia rama (union), nunca en un «or» con el nombre: dejaría sin usar items_search_gin");
}
