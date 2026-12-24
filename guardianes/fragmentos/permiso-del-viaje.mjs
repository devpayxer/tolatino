// 23 dic (Transporte, mandato TR-0; Seguridad · S-37, permisos: CE, nace con su «al revés») · Guardián permisoDelViaje. Reglas:
//   (1) la base decide (0870): viaje_clases sale de la subcategoría del SERVICIO si es una de las del negocio y, si no, de todas; sin fila = 'sin_regla' (no se vende); sin destino, todos
//       los alcances. viaje_permiso pregunta a permiso_vigente con la fecha del viaje, en el estado de donde sale y en el de a dónde va;
//   (2) la app no escribe transport_permits;
//   (3) todo el que vende un viaje lo pregunta: publicar y mostrar (panel), la ficha y sus días, reservar (antes de retener), proponer otra hora y el precio cerrado de una mudanza;
//   (4) el permiso de un viaje sale de un solo sitio: viaje_permiso;
//   (5) Seguridad · S-46: lo que se acepta de nuevo (confirmar, otra hora, precio cerrado) relee el servicio y toma su fila ANTES que la del viaje, y se niega antes de escribir o de tocar la tarjeta.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesTransporteSeguro.cjs.
const G = "permisoDelViaje";
export const NOMBRE = G;

export function permisoDelViaje({ readFileSync, readdirSync, existsSync, falla, sinComent, ultimaFn }) {
  const L = "apps/web/lib", DM = "packages/db/migrations", M = `${DM}/0870_transporte_permisos.sql`, VP = `${L}/viaje-permiso.ts`, AS = "apps/web/app/panel/acciones-servicios.ts";
  for (const f of [M, VP]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del permiso de un viaje");
  const no = (f, t) => falla(G, f, 0, t), u = (t) => t.replace(/\s+/g, " ");
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}(?:<\\w+>)?\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return u(t.slice(i, t.indexOf("\n}", i))); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (1) La base.
  const vc = u(ultimaFn("viaje_clases_hoy")), vp = u(ultimaFn("viaje_permiso"));
  if (!vc.includes("s.category_id = 'NEG-TRANS' where i.sub = any (i.subs))")) no(M, "viaje_clases: la subcategoría del servicio cuenta solo si es una de las del negocio");
  if ((vc.match(/not exists \(select 1 from propia\)/g) ?? []).length !== 3 || !vc.includes("union select t.kind_override from i join trans_settings t")) no(M, "viaje_clases: sin subcategoría propia se piden las de todas las del negocio y su tipo forzado");
  if (!vc.includes("when i.dest is null or 'ZZ' in (i.orig, i.dest) then case when i.form = 'caja' then array['dentro', 'entre', 'fuera'] else array['dentro', 'entre'] end when i.dest = 'XX' then array['fuera'] when i.dest = i.orig then array['dentro'] else array['entre'] end")) no(M, "viaje_clases: sin destino se piden todos los alcances, y otro estado es otro alcance");
  if (!vc.includes("left join transport_permits p on") || !vc.includes("select distinct coalesce(license_class, 'sin_regla') from pide where license_class is distinct from 'ninguna'")) no(M, "viaje_clases: sin fila no se vende (sin_regla)");
  if (!vp.includes("where not permiso_vigente(i.biz, k.clase, p_at, i.orig) or not permiso_vigente(i.biz, k.clase, p_at, i.dest)")) no(M, "viaje_permiso: vigente en la fecha del viaje, de donde sale y a donde va");
  if (!/case when not exists \(select 1 from i where cat = 'NEG-TRANS'\) then 'no' when not exists \(select 1 from falta\) then 'ok'/.test(vp)) no(M, "viaje_permiso: 'ok' solo si no falta ninguna clase");
  if (!vp.includes("when not exists (select 1 from falta where clase <> 'por_telefono') then 'llama'")) no(M, "viaje_permiso: lo que se pide llamando nunca es 'ok'");
  if (/'cotiza', '(?:dentro|entre)', 'ninguna'/.test(readFileSync(M, "utf8"))) no(M, "un precio cerrado con fotos (cotiza) siempre pide permiso o se pide llamando");
  const sql = readdirSync(DM).filter((x) => x.endsWith(".sql")).sort().map((x) => readFileSync(`${DM}/${x}`, "utf8").replace(/--.*$/gm, "")).join("\n");
  if (!/revoke insert, update, delete on transport_permits from tolatino_app;/.test(sql) || /grant [^;]*(?:insert|update|delete)[^;]* on (?:table )?transport_permits/i.test(sql)) no(M, "transport_permits: la app solo la lee");

  // (6) S-56 · Cambiar de tipo no quita un permiso ya exigido: los disparadores lo anotan, viaje_clases pide los de hoy y los de antes, y solo el equipo lo da por revisado.
  const M6 = `${DM}/0880_transporte_tipos_de_antes.sql`, va = u(ultimaFn("viaje_clases_antes"));
  const vj = u(ultimaFn("viaje_clases"));
  if (!vj.includes("begin return query select h.k from viaje_clases_hoy(p_item, p_from, p_to) h(k);") || !vj.includes("if exists (select 1 from items i where i.id = p_item and i.kinds_before <> '{}') then return query select a.k from viaje_clases_antes(p_item, p_from, p_to) a(k) where a.k not in (select viaje_clases_hoy(p_item, p_from, p_to)); end if; end")) no(M6, "viaje_clases: lo que pide el tipo de hoy y lo que pedían los de antes");
  if (!va.includes("from i cross join lateral unnest(i.antes) t(kind) cross join alcances a") || !va.includes("where license_class is null or license_class not in ('ninguna', 'por_telefono')") || !va.includes("when i.dest is null or 'ZZ' in (i.orig, i.dest) then case when i.form = 'caja' then array['dentro', 'entre', 'fuera'] else array['dentro', 'entre'] end")) no(M6, "viaje_clases_antes: todos los tipos de antes, con la ruta de hoy");
  for (const [f, x] of [["items_tipos_de_antes", "tipos_juntos(new.kinds_before, case when old.subcategory_id is not null then viaje_tipos(old.subcategory_id, array[old.subcategory_id], null) else viaje_tipos(old.subcategory_id, b.subcategory_ids, t.kind_override) end)"], ["businesses_tipos_de_antes", "set kinds_before = tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, old.subcategory_ids,"], ["trans_settings_tipos_de_antes", "set kinds_before = tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, b.subcategory_ids, old.kind_override))"]])
    if (!u(ultimaFn(f)).includes(x)) no(M6, `${f}: anota los tipos que tenía`);
  for (const x of ["before update of subcategory_id on items for each row when (new.module = 'svc' and new.subcategory_id is distinct from old.subcategory_id) execute function items_tipos_de_antes()", "after update of subcategory_ids, category_id on businesses for each row when (old.category_id = 'NEG-TRANS' and (new.subcategory_ids is distinct from old.subcategory_ids or new.category_id is distinct from old.category_id)) execute function businesses_tipos_de_antes()",
    "after update of kind_override on trans_settings for each row when (new.kind_override is distinct from old.kind_override) execute function trans_settings_tipos_de_antes()"]) if (!u(sql).includes(x)) no(M6, "cada cambio de tipo lo ve su disparador");
  if ((sql.match(/drop trigger if exists (?:items|businesses|trans_settings)_tipos_de_antes/g) ?? []).length !== 3 || /disable trigger (?:items|businesses|trans_settings)_tipos_de_antes/.test(sql)) no(M6, "los disparadores del cambio de tipo no se quitan");
  const AN = "apps/web/app/admin/acciones-negocios.ts", tr = fn(AN, "tipoServicioRevisado");
  if (!antes(tr, 'return hacer(id, "editar", motivo, async', "update items set kinds_before = '{}'") || !antes(tr, 'if (!s.puede("cat", "encender")) return', "update items set kinds_before = '{}'") || !antes(tr, "if (!x.revisar) return", "update items set kinds_before = '{}'") || !tr.includes('action: "negocio.servicio.tipo_revisado"') || !tr.includes("reason: m });")) no(AN, "tipoServicioRevisado: cat:encender, un cambio de verdad, motivo y auditoría");

  // (2) y (4) Ningún archivo la escribe ni decide por el tipo.
  const ver = (d) => { for (const x of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${x.name}`; if (x.isDirectory()) { if (x.name !== "node_modules" && x.name !== ".next") ver(p); } else if (/\.tsx?$/.test(x.name)) {
    const t = readFileSync(p, "utf8"); if (/\bLIC_TRANS\b/.test(t)) no(p, "la licencia de un viaje no se decide por el tipo del negocio (viaje_permiso)");
    if (/\bkinds_before\s*=/.test(t) && (p !== "apps/web/app/admin/acciones-negocios.ts" || (t.match(/\bkinds_before\s*=/g) ?? []).length !== 1)) no(p, "los tipos de antes solo los borra tipoServicioRevisado");
    if (/(?:insert into|update|delete from) transport_permits\b/.test(t)) no(p, "la app no escribe transport_permits (cambia por migración)"); } } };
  ver("apps/web/lib"); ver("apps/web/app");

  // (3) Quien vende, pregunta.
  const pv = fn(VP, "permisoViaje");
  if (!pv.includes("?.s ?? DESCONOCIDO : null") || !pv.includes('.rows[0]?.p ?? "no"') || !/viaje_permiso\(i\.id, \(\$2::date \+ make_interval\(mins => \$3::int\)\) at time zone ci\.timezone, \$4, \$5\)/.test(pv)) no(VP, "permisoViaje: con la fecha del viaje; una dirección que no se conoce cuenta como otro estado");
  if (!pv.includes("v.destino ? (await estadoEscrito(c, v.destino)) ?? DESCONOCIDO : null") || !fn(VP, "estadoEscrito").includes("return z && (!est || est === z) ? z : null;")) no(VP, "estadoEscrito: un destino que no se reconoce, o que se contradice, no cuenta como el del negocio");
  const rv = fn(`${L}/viajes.ts`, "reservarViaje"), R = "await permisoViaje(c, s.id, { ymd: f.day, m, recogida: pickup?.id, destino: drop });";
  if (!antes(rv, `${R} if (perm !== "ok") { await c.query("rollback");`, "pasarela.retener(") || !antes(rv, "pickup = { id: String(f.pickup), t: p.t };", R)) no(`${L}/viajes.ts`, "reservarViaje: el permiso, con la recogida ya leída y antes de retener la tarjeta");
  if (!/if \(\(await permisoViaje\(c, s\.id, \{ ymd, m: 720 \}\)\) !== "ok"\) for \(const z of dias\[i\]!\.salidas\) z\.libre = false;/.test(fn(`${L}/viajes.ts`, "bookingViaje"))) no(`${L}/viajes.ts`, "bookingViaje: un día sin su permiso no se ofrece");
  const re = fn(`${L}/viajes.ts`, "responderViaje");
  if (!antes(re, 'if ((await permisoDelGuardado(c, o, prop)) !== "ok")', "insert into change_proposals")) no(`${L}/viajes.ts`, "responderViaje: la otra hora, con su permiso en su fecha");
  if (!antes(re, 'if ((await permisoDelGuardado(c, o)) !== "ok") return no(', "set status = 'confirmed', answered_at")) no(`${L}/viajes.ts`, "responderViaje: confirmar mira el permiso antes de cobrar");
  if (!antes(fn(`${L}/viajes.ts`, "viajeCliente"), 'if ((await permisoDelGuardado(c, o, p)) !== "ok") return no(', "set status = 'confirmed', scheduled_at")) no(`${L}/viajes.ts`, "viajeCliente: aceptar la otra hora mira el permiso antes de cobrar");
  if (!antes(rv, 'if (s.k === "cotiza" && !(await estadoEscrito(c, drop)))', "pasarela.retener(")) no(`${L}/viajes.ts`, "reservarViaje: el destino de una mudanza dice su estado");
  if (!/at time zone \$3 > now\(\) and \$1::date < \(now\(\) at time zone \$3\)::date \+ \$4::int as ok/.test(re) || !re.includes("if (!dd?.ok) return no(")) no(`${L}/viajes.ts`, "responderViaje: la otra hora es futura y dentro de los días que se reservan");
  if (!antes(fn(`${L}/envios.ts`, "mandarPrecio"), 'if ((await permisoDe(c, o.id)) !== "ok") return no(', "insert into written_totals")) no(`${L}/envios.ts`, "mandarPrecio: el precio cerrado, con el permiso de esa ruta y fecha");
  if (!antes(fn(`${L}/envios.ts`, "aceptarPrecio"), 'if (perm !== "ok") { await c.query("rollback");', "pasarela.retener(")) no(`${L}/envios.ts`, "aceptarPrecio: el permiso antes de la tarjeta");
  // (5) S-46 · Oculto por el equipo = no se acepta nada nuevo.
  const av = fn(VP, "articuloALaVista");
  if (!/return \(await c\.query<\{ s: string \}>\(`select i\.status as s from items i where i\.id = \(select [^`]*\) for share`, \[numero\]\)\)\.rows\[0\]\?\.s === "live";\s*$/.test(av)) no(VP, "articuloALaVista: lee el estado de ahora y toma la fila (for share); sin servicio, no");
  for (const [f, n, lee, para, hace] of [["viajes.ts", "responderViaje", "await leerViaje(c,", 'if (!vivo && paso !== "nopuedo") return no(', "set status = 'confirmed', answered_at"], ["viajes.ts", "responderViaje", "await leerViaje(c,", 'if (!vivo && paso !== "nopuedo") return no(', "insert into change_proposals"],
    ["viajes.ts", "viajeCliente", "await leerViaje(c,", "if (!vivo) return no(", "set status = 'confirmed', scheduled_at"], ["envios.ts", "mandarPrecio", "await op(c,", "if (!vivo) return no(", "insert into written_totals"], ["envios.ts", "aceptarPrecio", "await op(c,", 'if (!vivo) { await c.query("rollback"); return no(', "pasarela.retener("]]) {
    const t = fn(`${L}/${f}`, n);
    if (!antes(t, "const vivo = await articuloALaVista(c, numero);", lee) || !antes(t, para, hace)) no(`${L}/${f}`, `${n}: el servicio oculto se mira con su fila tomada antes que la del viaje, y se niega antes de aceptar`);
  }
  const vca = fn(`${L}/viajes.ts`, "viajeCliente");
  if (!antes(vca, "if (!vivo) return no(", "if (!(await tomarAsientos(c, o.id, p.run, seats))) return no(") || !antes(vca, "if (!(await tomarAsientos(c, o.id, p.run, seats))) return no(", "await soltarAsientos(c, o.id, viejo);") || /soltarAsientos\(/.test(vca.slice(vca.indexOf("if (!vivo) return no("), vca.indexOf("if (!(await tomarAsientos(")))) no(`${L}/viajes.ts`, "viajeCliente: aceptar otra salida toma el asiento nuevo antes de soltar el que tenía, y todo «no» sale antes de escribir");
  for (const [f, n] of [["viajes.ts", 2], ["envios.ts", 1], ["viajes-salidas.ts", 0], ["viajes-cambios.ts", 0]]) if ((sinComent(`${L}/${f}`).match(/set status = 'confirmed'/g) ?? []).length !== n) no(`${L}/${f}`, `hay otro sitio que confirma un viaje (se esperaban ${n}): mira el servicio con articuloALaVista y súmalo aquí`);
  const tp = u(sinComent(`${L}/trans-publico.ts`));
  if (!tp.includes("viaje_permiso(i.id) as permiso") || !tp.includes('I.rows.some((s) => s.permiso === "ok")') || !tp.includes("l.status = 'valid' and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, now()))")) no(`${L}/trans-publico.ts`, "la ficha: el permiso de cada servicio, y solo licencias vigentes");
  if (!u(sinComent("apps/web/app/(app)/n/[id]/Viaje.tsx")).includes('const enApp = tp.booking && !(cot && tp.cotOff) && s.permiso === "ok";')) no("apps/web/app/(app)/n/[id]/Viaje.tsx", "la ficha reserva en la app solo el servicio con su permiso");
  const sg = fn(AS, "servicioGuardar"), sv = fn(AS, "servicioVisible");
  if (!/const f = p\?\.visible !== false \? await faltaPermiso\(c, id\) : null; if \(f\?\.p === "no"\) throw new SinGuardar\(no\(/.test(sg)) no(AS, "servicioGuardar: no se muestra sin su permiso, y no queda nada escrito");
  if (!antes(sv, 'if (f?.p === "no") return no(f.msg.es, f.msg.en);', "update items set sell = $3")) no(AS, "servicioVisible: no se muestra sin su permiso");
}
