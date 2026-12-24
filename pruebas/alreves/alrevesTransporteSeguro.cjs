// Prueba al revés de permisoDelViaje y datosDelViaje (23 dic, Transporte TR-0; guardianes/fragmentos/permiso-del-viaje.mjs y datos-del-viaje.mjs): un defecto por regla; el guardián tiene
// que fallar con SU mensaje; se restaura y al final todo queda limpio. Un caso con texto original null crea el archivo y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', PV = 'permisoDelViaje', DV = 'datosDelViaje';
const M6 = 'packages/db/migrations/0880_transporte_tipos_de_antes.sql', AN = 'apps/web/app/admin/acciones-negocios.ts', RT = "then array['dentro', 'entre', 'fuera'] else array['dentro', 'entre'] end\n                       when i.dest = 'XX' then array['fuera'] when i.dest = i.orig then array['dentro'] else array['entre'] end) as reach from i),\n  pide as (\n    select p.license_class\n      from i cross join ";
const M = 'packages/db/migrations/0870_transporte_permisos.sql', V = L + 'viajes.ts', E = L + 'envios.ts', T = L + 'trans-publico.ts', P = L + 'viaje-purga.ts', VP = L + 'viaje-permiso.ts', AS = 'apps/web/app/panel/acciones-servicios.ts', VI = 'apps/web/app/(app)/n/[id]/Viaje.tsx';
// [guardián, archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [PV, M6, "where i.sub = any (i.subs))", "where true)", 'una subcategoría que no es del negocio decide', 'cuenta solo si es una de las del negocio'],
  [PV, M6, "    union select t.kind_override from i", "    union select '*' from i", 'el tipo forzado no suma', 'todas las del negocio y su tipo forzado'],
  [PV, M6, RT + "tipos t", RT.replace("else array['dentro', 'entre'] end", "else array['dentro'] end") + "tipos t", 'sin destino, solo dentro del estado', 'sin destino se piden todos los alcances'],
  [PV, M6, "coalesce(license_class, 'sin_regla') from pide where license_class is distinct", "license_class from pide where license_class is distinct", 'una ruta sin regla se vende', 'sin fila no se vende'],
  [PV, M, "permiso_vigente(i.biz, k.clase, p_at, i.dest)", "permiso_vigente(i.biz, k.clase, now(), i.dest)", 'la licencia de hoy y no la de la fecha', 'vigente en la fecha del viaje'],
  [PV, M, "where cat = 'NEG-TRANS') then 'no'", "where cat = 'NEG-TRANS') then 'ok'", 'fuera de la categoría pasa', "'ok' solo si no falta"],
  [PV, M, "revoke insert, update, delete on transport_permits from tolatino_app;", "", 'la app puede escribir las reglas', 'la app solo la lee'],
  [PV, L + 'alreves-lic.ts', null, 'export const LIC_TRANS = { taxi: ["pa_puc"] };\n', 'la licencia por el tipo del negocio', 'no se decide por el tipo'],
  [PV, L + 'alreves-regla.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`delete from transport_permits`);\n', 'otro archivo escribe las reglas', 'la app no escribe transport_permits'],
  [PV, VP, "?.s ?? DESCONOCIDO : null", "?.s ?? null : null", 'una dirección sin estado cuenta como la del negocio', 'cuenta como otro estado'],
  [PV, VP, "?? DESCONOCIDO : null;\n  return", ": null;\n  return", 'un destino que no se reconoce cuenta como el del negocio', 'un destino que no se reconoce'],
  [PV, VP, "z && (!est || est === z) ? z : null", "z ?? est", 'un destino que se contradice pasa', 'un destino que no se reconoce'],
  [PV, M, "('grua', 'cotiza', 'dentro', 'por_telefono')", "('grua', 'cotiza', 'dentro', 'ninguna')", 'un precio cerrado sin permiso', 'siempre pide permiso o se pide llamando'],
  [PV, M, "where clase <> 'por_telefono') then 'llama'", "where clase <> 'por_telefono') then 'ok'", 'lo que se pide llamando se reserva', "nunca es 'ok'"],
  [PV, V, 'if ((await permisoDelGuardado(c, o)) !== "ok") return no(', 'if ((await permisoDelGuardado(c, o)) === "x") return no(', 'confirmar y cobrar sin permiso', 'confirmar mira el permiso'],
  [PV, V, 'if ((await permisoDelGuardado(c, o, p)) !== "ok") return no(', 'if ((await permisoDelGuardado(c, o, p)) === "x") return no(', 'aceptar la otra hora sin permiso', 'aceptar la otra hora mira'],
  [PV, V, '!(await estadoEscrito(c, drop))', '!drop', 'una mudanza sin saber a qué estado va', 'el destino de una mudanza'],
  [PV, V, 'if (perm !== "ok") { await c.query("rollback");', 'if (perm === "no") { await c.query("rollback");', 'reservar con la licencia en revisión', 'reservarViaje: el permiso'],
  [PV, V, 'z.libre = false; else conPermiso = true;', 'z.libre = z.libre; else conPermiso = true;', 'el calendario ofrece un día sin permiso', 'un día sin su permiso no se ofrece'],
  [PV, V, 'permisoDelGuardado(c, o, prop)', 'permisoDelGuardado(c, o)', 'la otra hora con otra fecha', 'la otra hora, con su permiso'],
  [PV, V, 'if (!dd?.ok) return no(', 'if (!dd) return no(', 'proponer una hora pasada', 'futura y dentro de los días'],
  [PV, E, 'if ((await permisoDe(c, o.id)) !== "ok") return no(', 'if ((await permisoDe(c, o.id)) === "x") return no(', 'el precio cerrado sin permiso', 'mandarPrecio'],
  [PV, E, 'if (perm !== "ok") { await c.query("rollback");', 'if (perm === "x") { await c.query("rollback");', 'aceptar el precio sin permiso', 'aceptarPrecio'],
  [PV, T, "l.status = 'valid' and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, now()))", "l.status = 'valid'", 'la ficha enseña una licencia vencida', 'solo licencias vigentes'],
  [PV, VI, '!(cot && tp.cotOff) && s.permiso === "ok"', '!(cot && tp.cotOff)', 'la ficha reserva lo que no tiene permiso', 'solo el servicio con su permiso'],
  [PV, AS, 'const f = p?.visible !== false ? await faltaPermiso(c, id) : null;', 'const f = null as { p: string; msg: { es: string; en: string } } | null;', 'publicar sin permiso', 'servicioGuardar'],
  [PV, AS, 'if (f?.p === "no") return no(f.msg.es, f.msg.en);', '', 'mostrar sin permiso', 'servicioVisible'],
  [PV, VP, "for share`, [numero])", "`, [numero])", 'lo ocultan mientras se confirma', 'articuloALaVista'],
  [PV, V, 'if (!vivo && paso !== "nopuedo") return no(', 'if (!vivo && paso === "otra") return no(', 'confirmar lo que el equipo ocultó', 'responderViaje: el servicio oculto'],
  [PV, V, 'if (!vivo) return no(', 'if (vivo === null) return no(', 'aceptar la otra hora de algo oculto', 'viajeCliente: el servicio oculto'],
  [PV, E, 'if (!vivo) return no(', 'if (vivo === null) return no(', 'mandar precio de algo oculto', 'mandarPrecio: el servicio oculto'],
  [PV, E, 'if (!vivo) { await c.query("rollback");', 'if (vivo === null) { await c.query("rollback");', 'cobrar el precio de algo oculto', 'aceptarPrecio: el servicio oculto'],
  [PV, V, 'if (!(await tomarAsientos(c, o.id, p.run, seats))) return no(', 'await soltarAsientos(c, o.id); if (!(await tomarAsientos(c, o.id, p.run, seats))) return no(', 'suelta el asiento antes de saber si cabe', 'antes de soltar el que tenía'],
  [PV, VP, '.rows[0]?.s === "live";', '.rows[0]?.s === "live" || true;', 'todo está a la vista', 'articuloALaVista'],
  [PV, L + 'viajes-cambios.ts', "set status = 'accepted', answered_at = now()", "set status = 'confirmed', answered_at = now()", 'otro sitio confirma un viaje', 'otro sitio que confirma'],
  [DV, P, '${cfgSql("sp_notas_purga_dias")}', '3650', 'un plazo escrito en el código', 'el plazo sale de Configuración'],
  [DV, P, "case when o.status in ${CERRADO} then", "o.status in ${CERRADO} and case when true then", 'el que nunca se cerró se queda', 'también el que nunca se cerró'],
  [DV, P, "h.status <> 'resolved'", "h.status = 'open'", 'una ayuda con el equipo no espera', 'una ayuda sin resolver'],
  [DV, P, "('needs_response', 'under_review')", "('needs_response')", 'una disputa en revisión no espera', 'una disputa abierta'],
  [DV, P, "and ${TOCA} for update of o skip locked", "for update of o skip locked", 'no se mira otra vez', 'con la fila tomada'],
  [DV, L + 'citas-flujo.ts', "case when o.kind = 'trip' then ${VIAJE_CUMPLIO}", "case when o.kind = 'trip' then true", 'el destinatario sale con otra regla', 'el destinatario de una caja'],
  [DV, P, "or o.scheduled_at < ${TOPE_CAJA} end", "end", 'la caja sin entregar guarda todo para siempre', 'la caja en camino, con su tope'],
  [DV, P, " - 'drop' - 'prov'", "", 'el destino se queda', 'la recogida, el destino'],
  [DV, P, "JSON.stringify({ viaje: o.num, fotos: m.rowCount })", "JSON.stringify({ viaje: o.num, fotos })", 'la auditoría guarda las fotos', 'la auditoría no guarda'],
  [DV, P, "|| (await enOtraFila(f))", "", 'saca del almacén una foto que otra fila usa', 'primero si otra fila la usa'],
  [DV, L + 'barrido.ts', '["viajesPurga", async () => (await import("./viaje-purga")).purgarViajes()],', '', 'nadie la corre', 'el barrido corre viajesPurga'],
  [DV, V, 'to: s.to, run, pickup, sms:', 'to: s.to, run, ...(pickup ? { pickup } : {}), sms:', 'un viaje sin su marca', 'todo viaje nace con details.pickup'],
];
casos.push(
  [PV, M6, "return query select a.k from viaje_clases_antes(p_item, p_from, p_to) a(k)", "return query select a.k from viaje_clases_hoy(p_item, p_from, p_to) a(k)", 'lo de antes deja de pedirse', 'lo que pide el tipo de hoy y lo que pedían los de antes'],
  [PV, M6, "unnest(i.antes) t(kind)", "unnest(i.antes[1:1]) t(kind)", 'solo cuenta uno de los de antes', 'todos los tipos de antes'],
  [PV, M6, "not in ('ninguna', 'por_telefono')", "in ('ninguna', 'por_telefono')", 'lo de antes no pide su permiso', 'todos los tipos de antes'],
  [PV, M6, "else viaje_tipos(old.subcategory_id, b.subcategory_ids", "else viaje_tipos(new.subcategory_id, b.subcategory_ids", 'se anota el tipo nuevo del servicio', 'items_tipos_de_antes: anota'],
  [PV, M6, "tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, old.subcategory_ids,", "tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, new.subcategory_ids,", 'se anotan las del negocio de ahora', 'businesses_tipos_de_antes: anota'],
  [PV, M6, "tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, b.subcategory_ids, old.kind_override))", "tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, b.subcategory_ids, new.kind_override))", 'se anota el tipo forzado de ahora', 'trans_settings_tipos_de_antes: anota'],
  [PV, M6, "after update of subcategory_ids, category_id on businesses", "after update of category_id on businesses", 'cambiar las subcategorías no se ve', 'cada cambio de tipo lo ve su disparador'],
  [PV, 'packages/db/migrations/9999_alreves.sql', null, 'drop trigger if exists items_tipos_de_antes on items;\n', 'otra migración quita el disparador', 'los disparadores del cambio de tipo no se quitan'],
  [PV, AN, 'if (!s.puede("cat", "encender")) return E2("Tu rol no decide qué permiso se pide."', 'if (false) return E2("Tu rol no decide qué permiso se pide."', 'lo da por revisado cualquiera del equipo', 'tipoServicioRevisado: cat:encender'],
  [PV, L + 'alreves-tipo.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`update items set kinds_before = \'{}\'`);\n', 'otro archivo borra los tipos de antes', 'solo los borra tipoServicioRevisado'],
);
const correr = (G) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [G, f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  try { l = correr(G); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
