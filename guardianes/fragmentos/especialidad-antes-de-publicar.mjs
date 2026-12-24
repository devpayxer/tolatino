// 24 dic (Seguridad · S-91) · Guardián especialidadAntesDePublicar: en un negocio con alguna especialidad con control, cada servicio dice de cuál es antes de salir en su página.
//   (1) la base: UNA definición (servicio_sin_especialidad), el disparador que no publica sin ella y el que empieza el plazo al cambiar las especialidades; el plazo sale de Configuración
//       y su fecha no se mueve; la que un servicio tenía solo se cambia, a mano o sola, si no pide nada o hoy cumple lo que pide;
//   (2) lo que se ve pregunta por ella: CONTROL_OK y las ofertas (novedad_permitida) y la fuerza del perfil, siempre en su ÚLTIMA definición, la escriba la migración que sea;
//   (3) la especialidad puesta solo se vuelve a escoger si ya no es del negocio (items_origen_fijo);
//   (4) quien publica un servicio en el panel (lib/ y app/) dice qué falta: cada `insert into items` o `sell =` de un servicio está en la lista de abajo con cómo lo pide;
//   (5) escoger valida en el servidor (del negocio, viva, sin revisión pendiente) y no comprueba licencias por su cuenta; se avisa una vez por negocio.
// Al revés: pruebas/alreves/alrevesEspecialidadPublicar.cjs. Prueba: pruebas/e2e/especialidad-publicar.cjs.
const G = "especialidadAntesDePublicar";
export const NOMBRE = G;
const DM = "packages/db/migrations", M = `${DM}/1263_especialidad_de_cada_servicio.sql`, L = "apps/web/lib/especialidad-servicio.ts", VP = "apps/web/lib/visible-publico.ts",
  AS = "apps/web/app/panel/acciones-servicios.ts", AO = "apps/web/app/panel/acciones-oficios.ts", AC = "apps/web/lib/onb/alta-catalogo.ts", AA = "apps/web/lib/onb/alta-auto.ts";
const u = (t) => t.replace(/\s+/g, " ");
/* Quién crea filas de items: archivo → [cuántas veces, por qué está bien]. */
const CREAN = {
  [AS]: [1, "servicioGuardar: faltaEscoger"], [AO]: [1, "oficioGuardar: faltaEscoger"], [AC]: [1, "ponerFilas: nace sin salir; lo que escribe él, sin especialidad (porEscoger)"],
  "apps/web/lib/onb/alta-lista.ts": [1, "categoría con el catálogo apagado: no tiene especialidades con control"], "apps/web/app/panel/acciones-menu.ts": [2, "platos y productos"], "apps/web/lib/carta-foto.ts": [1, "platos"],
  "apps/web/app/panel/acciones-rentas.ts": [1, "artículos de renta"], "apps/web/lib/inmuebles.ts": [1, "propiedades"], "apps/web/lib/autos.ts": [1, "carros"],
};
export function especialidadAntesDePublicar({ readFileSync, readdirSync, existsSync, falla, sinComent, ultimaFn, codigo }) {
  for (const f of [M, L, VP, AS, AO, AC, AA]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la especialidad de cada servicio");
  const fn = (n) => u(ultimaFn(n).replace(/--[^\n]*/g, ""));
  // (1)
  const d = fn("servicio_sin_especialidad");
  if (!d.includes("exists (select 1 from businesses b where b.id = p_business and b.subcategory_ids && subcategorias_en_permiso() and especialidad_falta_en(p_module, p_kind, p_subcategory, b.subcategory_ids))")
    || !fn("especialidad_falta_en").includes("p_module = 'svc' and coalesce(p_kind, '') not in ('renta', 'venta', 'auto') and (p_subcategory is null or p_subcategory <> all (p_subs))"))
    falla(G, M, 0, "servicio_sin_especialidad ya no es «sin ninguna, o con una que el negocio dejó, en un negocio con alguna con control»");
  const t = fn("items_especialidad");
  if (!t.includes("if not servicio_sin_especialidad(new.business_id, new.module, new.svc_kind, new.subcategory_id) then new.falta_especialidad := false; return new; end if;") || !t.includes("elsif new.sell and new.removed_at is null and (tg_op = 'INSERT' or not old.sell or old.removed_at is not null) then new.sell := false; end if;")
    || !t.includes("if suya is null and cardinality(subs) = 1 then suya := subs[1]; end if;") || !t.includes("where t.id = new.template_id and x.id = any (subs)")) falla(G, M, 0, "un servicio se publica sin su especialidad (nuevo, vuelto a mostrar o recuperado)");
  if (!t.includes("if (tg_op = 'INSERT' or new.subcategory_id is null or new.subcategory_id is not distinct from old.subcategory_id) and especialidad_se_cambia(new.business_id, new.template_id, new.subcategory_id, new.created_at) then select b.subcategory_ids into subs") || (t.match(/suya := |into suya /g) ?? []).length !== 2 || t.indexOf("into suya") < t.indexOf("and especialidad_se_cambia(")
    || !fn("especialidad_se_cambia").includes("p_antes is null or p_antes <> all (subcategorias_en_permiso()) or articulo_permitido(p_business, p_template, p_antes, p_creado)") || !fn("especialidad_por_escoger").includes("and especialidad_se_cambia(p_business, p_template, p_antes, p_creado)"))
    falla(G, M, 0, "la especialidad que un servicio tenía se cambia por otra sin cumplir lo que pide");
  if ((t.match(/return new;/g) ?? []).length !== 3 || !t.includes("if pg_has_role(current_user, (select c.relowner from pg_class c where c.oid = 'items'::regclass), 'member') then return new; end if;")) falla(G, M, 0, "items_especialidad exime a alguien más que al dueño de la tabla");
  const puesto = {};
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const s = u(readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, ""));
    for (const m of s.matchAll(/(drop trigger (?:if exists )?|create trigger |disable trigger )(items_especialidad|businesses_especialidad|items_origen_fijo)\b([^;]*);/g)) puesto[m[2]] = m[1].startsWith("create") ? m[3] : "";
  }
  if (puesto.items_especialidad?.trim() !== "before insert or update of sell, removed_at, subcategory_id, template_id, svc_kind on items for each row when (new.module = 'svc') execute function items_especialidad()") falla(G, M, 0, "el disparador items_especialidad no corre en todo lo que publica un servicio");
  if (puesto.businesses_especialidad?.trim() !== "after update of subcategory_ids on businesses for each row when (new.subcategory_ids is distinct from old.subcategory_ids) execute function businesses_especialidad()" || !fn("businesses_especialidad").includes("perform especialidad_marcar(new.id);")) falla(G, M, 0, "cambiar las especialidades del negocio no empieza el plazo de lo que se quedó sin la suya");
  const mk = fn("especialidad_marcar");
  if (!mk.includes("falta_especialidad_at = case when f.falta then coalesce(i.falta_especialidad_at, now()) else i.falta_especialidad_at end")) falla(G, M, 0, "el plazo se reinicia: falta_especialidad_at se escribe una sola vez");
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x))) if (/falta_especialidad(_at)?\s*=/.test(sinComent(f))) falla(G, f, 0, "la app mueve el plazo (falta_especialidad_at): lo escribe solo la base");
  const at = fn("especialidad_a_tiempo");
  if (!fn("especialidad_vence").includes("make_interval(days => cfg_int('especialidad_plazo_dias'))") || !at.includes("coalesce(now() >= especialidad_vence(i.falta_especialidad_at), false)") || !at.includes("when negocio_en_permiso(i.business_id) then i.subcategory_id is not null and not articulo_permitido(i.business_id, null, null, i.created_at)"))
    falla(G, M, 0, "el plazo ya no vence, o no sale de Configuración, o cambió lo que pide un negocio con todas sus especialidades en permiso");
  // (2)
  const vp = sinComent(VP), P = "(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((";
  if (!(vp.match(/export const CONTROL_OK = [^\n]*\n[^\n]*/) ?? [""])[0].includes(`\`${P}`)) falla(G, VP, 0, "lo que se ve no pregunta por la especialidad pendiente");
  if (!fn("novedad_permitida").includes("and especialidad_a_tiempo(p_item)")) falla(G, M, 0, "la oferta de un servicio sale cuando el servicio ya no");
  if (!fn("perfil_fuerza").includes("and (not i.falta_especialidad or especialidad_a_tiempo(i.id)) and (((i.template_id is null")) falla(G, M, 0, "la fuerza del perfil cuenta un servicio que ya no sale");
  // (3)
  if (!(puesto.items_origen_fijo ?? "").includes("(old.template_id is not null and new.template_id is distinct from old.template_id) or (old.subcategory_id is not null and new.subcategory_id is distinct from old.subcategory_id and not especialidad_por_escoger(old.business_id, old.template_id, old.subcategory_id, new.subcategory_id, old.created_at))")
    || !fn("especialidad_por_escoger").includes("p_ahora = any (b.subcategory_ids) and p_antes <> all (b.subcategory_ids)")) falla(G, M, 0, "un servicio cambia de especialidad aunque la suya siga siendo del negocio");
  // (4)
  const hay = {};
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.ts$/.test(x) && !x.startsWith("apps/web/lib/datos/"))) { const n = (sinComent(f).match(/insert into items\b/g) ?? []).length; if (n) hay[f] = n; }
  for (const f of new Set([...Object.keys(hay), ...Object.keys(CREAN)])) if ((hay[f] ?? 0) !== (CREAN[f]?.[0] ?? 0)) falla(G, f, 0, `${hay[f] ?? 0} insert de items y la lista dice ${CREAN[f]?.[0] ?? 0}: si crea servicios, dice qué especialidad falta; anótalo en CREAN`);
  const as = u(sinComent(AS)), ao = u(sinComent(AO)), ac = u(sinComent(AC)), aa = u(sinComent(AA));
  if (!as.includes("if (p?.visible !== false && (await faltaEscoger(c, a.negocio.id, id)))") || !as.includes("if (visible && (await faltaEscoger(c, a.negocio.id, itemId))) return") || !ao.includes("if (p?.visible !== false && (await faltaEscoger(c, a.negocio.id, idG)))")) falla(G, AS, 0, "guardar o mostrar un servicio no dice que falta su especialidad");
  if (!ac.includes("sub: f.sinSub ? null : f.sub,") || !ac.includes('const sinSub = modC === "svc" && (await porEscoger(c, x.negocio));') || !ac.includes("filas.push({ sub: sub0!, tpl: null, mod: modC!, sinSub,") || !aa.includes("(await porEscoger(c, x.negocio))") || !aa.includes("filas.push({ sinSub, sub: conPerfil[0]!.id, tpl: null,"))
    falla(G, AC, 0, "el alta le pone la primera especialidad a lo que el dueño escribió, sin preguntarle");
  // (5)
  const l = u(sinComent(L)), e = l.slice(l.indexOf("export async function escogerEspecialidad"), l.indexOf("export async function barrerEspecialidades"));
  if (!e.includes("for update of i") || !e.includes("if (!x.falta) return") || !e.includes("if (!x.cambia) return x.revision ? FIJA_REVISION : FIJA;") || !e.includes("if (!x.tiene) return") || !e.includes("from subcategorias_vivas where id = $1 for share") || !e.includes("if (!(await sinAbogado([sub], c)).length) return")) falla(G, L, 0, "escoger acepta una especialidad que no es del negocio, apagada, en revisión o sobre una ya puesta");
  if (!l.slice(l.indexOf("function faltaEscoger")).includes("where i.id = $1::bigint and i.business_id = $2 and not i.sell")) falla(G, L, 0, "faltaEscoger mira un servicio de otro negocio");
  if (/\blicenses\b|licencia_vale|permiso_de_persona|expires_on/.test(l)) falla(G, L, 0, "comprueba licencias por su cuenta: eso es solo de permiso_vigente");
  if (!u(sinComent("apps/web/app/panel/Especialidad.tsx")).includes("if (sale && !o.vale) c.setUi({ espConf:")) falla(G, "apps/web/app/panel/Especialidad.tsx", 0, "un toque saca de la página un servicio publicado sin decirlo antes");
  const du = "exists (select 1 from business_members d where d.business_id = "; if (!l.includes(`and ${du}b.id and d.status = 'active' and d.kind = 'owner')`) || !fn("especialidades_pendientes").includes(`${du}m.id and d.status = 'active' and d.kind = 'owner')`)) falla(G, L, 0, "da por avisado a un negocio sin dueño");
  if (!l.includes("i.falta_especialidad_aviso_at is null") || !l.includes("update items set falta_especialidad_aviso_at = now()") || !sinComent("apps/web/lib/barrido.ts").includes(".barrerEspecialidades()]")) falla(G, L, 0, "el aviso no sale, o sale más de una vez por lo mismo");
}
