// 24 dic (permisos) · Guardián inspeccionConEtiqueta: la inspección del estado y la de emisiones solo se venden con la etiqueta de inspector verificada, estado por estado (0792).
//   (1) los sugeridos oficiales piden la clase inspeccion_estado y la regla de todo el país pide la etiqueta; «sin programa» se dice estado por estado;
//   (2) lo escrito a mano se liga a su sugerido y lo de otro no se vuelve una inspección: ni por el nombre, ni como extra (la base y oficioGuardar);
//   (3) la fila que cumple el permiso sale de la etiqueta y de lo declarado, la escribe solo la base y se pone al día cuando cambia algo de lo que depende;
//       y lo que el equipo no encontró vuelve a su cola cuando el negocio la declara otra vez; quien la ofrece sin declararla también le llega;
//   (4) la app no la manda, no la da por buena ni la cambia: la verifica especialidadVerificar; el negocio solo la declara. El público no lee «sin programa» como licencia.
// Al revés: pruebas/alreves/alrevesInspeccionConEtiqueta.cjs. Lo que pasa de verdad: pruebas/e2e/inspeccion-estado.cjs.
import { readFileSync } from "node:fs";
const G = "inspeccionConEtiqueta";
export const NOMBRE = G;
const M = "packages/db/migrations/0792_inspeccion_con_etiqueta.sql", PN = "apps/web/lib/permisos-negocio.ts", AO = "apps/web/app/panel/acciones-oficios.ts", AC = "apps/web/app/admin/acciones-colas.ts", AN = "apps/web/app/admin/acciones-negocios.ts", AP = "apps/web/app/admin/acciones-permisos.ts", LI = "apps/web/lib/licencias.ts";
const M2 = "packages/db/migrations/0798_inspeccion_del_estado_del_negocio.sql";
const u = (t) => t.replace(/\s+/g, " ");
export function inspeccionConEtiqueta({ existsSync, falla, sinComent, archivos }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración que pide la etiqueta de inspector");
  const m = u(readFileSync(M, "utf8").replace(/^\s*--.*$/gm, "")), pn = u(sinComent(PN)), ao = u(sinComent(AO));
  // (0) 24 dic · Ninguna licencia sin fecha (licenciaConFecha, licenciaSeVuelveAComprobar): estas dos llevan la de volver a comprobarla y la etiqueta solo la renueva el equipo.
  if (!m.includes("hasta := case when est = 'valid' then (fecha_en_ciudad(b.city_id, now()) + interval '12 months')::date end;") || !m.includes("hasta, hasta is not null, hasta from license_kinds") || !m.includes("expires_on = hasta, recomprobar = hasta is not null, next_review = hasta where id = v_id;")) falla(G, M, 0, "la etiqueta verificada lleva la fecha de volver a comprobarla");
  if (!u(sinComent(LI)).includes("where kind = 'inspeccion_sin_programa' and status = 'valid' and recomprobar and expires_on <") || !u(sinComent(LI)).includes("l.kind = 'inspector_estatal' and l.status = 'valid' and not licencia_vale(l.id) and l.expires_on < fecha_en_ciudad(l.city_id, now()) - 1)")) falla(G, LI, 0, "«sin programa» se renueva sola y la etiqueta con su fecha pasada se quita");
  if (!u(sinComent(AC)).includes('if (esInspeccion(l.kind) && q.business_id) await (await import("@/lib/licencias")).quitarInspector(c, q.business_id);')) falla(G, AC, 0, "al decir que no aparece, la etiqueta también se quita");
  // (1)
  if (!m.includes("update service_templates set control = 'permiso', license_need = 'inspeccion_estado'") || !m.includes("('inspeccion_estado', 'US', 'inspector_estatal')") || !pn.includes("suyo.has(clase) ? {} : { sinComprobar: true as const }")) falla(G, M, 0, "en todo estado sin comprobar se pide la etiqueta");
  if (!m.includes("(license_class = 'inspeccion_estado') = (kind in ('inspector_estatal', 'inspeccion_sin_programa')) and not (kind = 'inspeccion_sin_programa' and scope = 'US')")) falla(G, M, 0, "«sin programa» se dice estado por estado y solo de este permiso");
  // (2)
  if (!m.includes("create trigger inspeccion_ligar_nuevo before insert on items") || !m.includes("create trigger inspeccion_ligar_cambio before update of name, svc_kind, svc_attrs, svc_opts, template_id, module on items") || !m.includes("new.template_id := v_tpl;")) falla(G, M, 0, "la inspección escrita a mano se liga a su sugerido");
  if (!m.includes("select coalesce(p_kind, '') = 'insp' or n.es ~") || !m.includes("select es_inspeccion_estado(p_kind, p_name->>'es', p_name->>'en') or exists (") || !m.includes("where es_inspeccion_estado(null, o->'n'->>'es', o->'n'->>'en')) $$;") || !m.includes("if not inspeccion_en_servicio(new.svc_kind, new.name, new.svc_opts) then return new; end if;")) falla(G, M, 0, "cuenta el tipo «inspección», con cualquier nombre, y también lo que ofrece en una opción");
  if (!m.includes("or (z.template_id is not null and t.license_need is distinct from 'inspeccion_estado' and inspeccion_en_servicio(z.svc_kind, z.name, z.svc_opts))") || !m.includes("and i.template_id is null and i.removed_at is null and inspeccion_en_servicio(i.svc_kind, i.name, i.svc_opts);")) falla(G, M, 0, "lo que ya estaba guardado también queda ligado a la regla");
  if ((m.match(/hint = 'inspeccion_aparte'/g) ?? []).length !== 2) falla(G, M, 0, "ni un extra ni otro servicio se vuelve una inspección del estado");
  if (!ao.includes("if (z.extra) return no(") || !ao.includes("if (z.es && tpl && !z.suya) return no(")) falla(G, AO, 0, "al guardar un servicio se dice por qué no se vuelve una inspección");
  // (3)
  if (!m.includes("elsif b.etiqueta and coalesce(b.declara, true) then quiere := 'inspector_estatal'; est := 'valid'; elsif b.declara then quiere := 'inspector_estatal'; est := 'review'; else sin_decir := b.status = 'active' and exists (")) falla(G, M, 0, "vale solo con la etiqueta verificada; lo declarado queda en revisión");
  if (!m.includes("if l.status = 'not_found' and est = 'review' and coalesce(b.pide <= coalesce(l.checked_at, '-infinity'), true) then return; end if;") || !ao.includes("then jsonb_build_object('inspector_pide', now())")) falla(G, M, 0, "después de un «No aparece», declararla otra vez la devuelve a la cola");
  if (!m.includes("if sin_decir then insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'business', b.id") || !u(sinComent(AC)).includes('if (q.queue !== "lic" || q.subject_kind !== "license") return') || !u(sinComent(AC)).includes('if (q.queue !== "lic" || q.subject_kind !== "business") return')) falla(G, M, 0, "quien la ofrece sin declararla le llega al equipo, y ese caso no se decide como una licencia");
  if (!m.includes("(quiere is null or kind <> quiere) returning id, kind loop if l.kind = 'inspector_estatal' then update businesses set filter_values = array_remove(filter_values, 'inspector'), updated_at = now() where id = b.id")) falla(G, M, 0, "al retirarse la licencia se va su etiqueta: declararla otra vez no la da por buena sola");
  if (!m.includes("where x.id = p_business for no key update of x;")) falla(G, M, 0, "se bloquea el negocio antes de mirar su etiqueta");
  for (const t of ["inspeccion_items_nuevo after insert on items", "inspeccion_items_cambio after update of template_id, removed_at on items", "inspeccion_otro_estado before update of city_id on businesses", "inspeccion_negocio after update on businesses", "inspeccion_negocio_nuevo after insert on businesses", "inspeccion_regla after insert or update on license_rules"])
    if (!m.includes(`create trigger ${t}`)) falla(G, M, 0, `la licencia sigue a su etiqueta: falta el disparador ${t.split(" ")[0]}`);
  if (!m.includes("create trigger inspeccion_solo_la_base before insert or update on licenses") || !m.includes("new.status in (old.status, 'not_found') then return new; end if;") || !m.includes("revoke all on function inspeccion_al_dia(text)")) falla(G, M, 0, "la app no puede dar por buena esa licencia");
  for (const f of archivos.filter((x) => /^packages\/db\/migrations\/\d+.*\.sql$/.test(x) && x !== M && x !== M2 && existsSync(x))) if (/create or replace function (es_inspeccion_estado|inspeccion_(al_dia|solo_la_base|ligar|en_servicio|en_extras))\b|drop (trigger|function)[^;]*\binspeccion_/i.test(readFileSync(f, "utf8"))) falla(G, f, 0, "otra migración cambia la regla de la etiqueta: se revisa aquí");
  // (3b) 25 dic · El estado es el del negocio (estado_negocio, 0782), no el de su ciudad: la 0798 es la 0792 con ese cambio y nada más.
  if (!existsSync(M2)) falla(G, M2, 0, "la etiqueta es del estado del negocio: falta la migración que lo dice");
  else {
    const n = u(readFileSync(M2, "utf8").replace(/^\s*--.*$/gm, "")), fn = (t, a, b) => { const i = t.indexOf(a); return i < 0 ? "" : t.slice(i, t.indexOf(b, i) + b.length); };
    const AL = "create or replace function inspeccion_al_dia(", RG = "create or replace function inspeccion_de_regla()", FIN = "end $$;";
    if (!fn(n, AL, FIN) || fn(n, AL, FIN) !== fn(m, AL, FIN).replace("c.state into b from businesses x join cities c on c.id = x.city_id where", "estado_negocio(x.id) as state into b from businesses x where")) falla(G, M2, 0, "inspeccion_al_dia es la de la 0792 con el estado del negocio, y nada más");
    if (fn(n, RG, FIN) !== fn(m, RG, FIN).replace("from businesses x join cities c on c.id = x.city_id where", "from businesses x where").replace("c.state = new.scope", "estado_negocio(x.id) = new.scope")) falla(G, M2, 0, "al cambiar una regla se ponen al día los talleres cuyo estado es ese");
    if (!n.includes("before update of city_id, state on businesses") || !n.includes("when ((new.city_id, new.state) is distinct from (old.city_id, old.state) and") || !n.includes("coalesce(new.state, (select state from cities where id = new.city_id)) is distinct from coalesce(old.state,") || !n.includes("(new.status, new.city_id, new.state,") || !n.includes("(old.status, old.city_id, old.state,")) falla(G, M2, 0, "si la dirección pasa a otro estado, la etiqueta se quita y se pide otra vez");
  }
  // (4)
  if (!pn.includes("if (!k || k.alcohol || esInspeccion(kind)) return null;")) falla(G, PN, 0, "esa licencia no se manda como las demás: se declara la etiqueta");
  if (!u(sinComent(LI)).includes("l.status <> 'withdrawn' and l.kind <> 'inspeccion_sin_programa'")) falla(G, LI, 0, "la página pública de licencias no enseña «sin programa» como una licencia");
  if (!u(sinComent(AC)).includes('if (esInspeccion(l.kind) && accion !== "not_found") return')) falla(G, AC, 0, "en Colas no se da por buena: la verifica especialidadVerificar");
  if (!u(sinComent(AN)).includes("if (esInspeccion(l.kind)) return")) falla(G, AN, 0, "en la ficha del equipo no se decide como una licencia: es «Lo que declara»");
  if (!u(sinComent(AP)).includes("if ((clase === CLASE_INSPECCION) !== esInspeccion(kind)) return")) falla(G, AP, 0, "la regla de la inspección solo se cumple con lo suyo");
}
