// 22 dic (Productos P-2; plan docs/diseno/plan/productos-p2.md) · Guardián encargoConFecha: los encargos con fecha (dinero, permisos y datos: CE, nace con su
// «al revés»). Reglas:
//   - Se cobra el 100 % al aceptar (la base no deja otra cosa) y la fecha y los plazos no cambian; el negocio contesta en 24 horas o menos.
//   - Cancelar devuelve todo una sola vez: candado antes de mirar el estado, devolución anotada en la misma transacción y una llave por encargo. Lo que se
//     cobró después de cancelar lo termina el barrido.
//   - El cupo se decide con candado (en el motor y otra vez en la base) y se cuenta; nadie guarda la cifra.
//   - El texto y la foto: quien encargó y ese negocio; el equipo no; el negocio, la foto hasta 30 días después de terminar. No salen en eventos ni avisos.
//   - Con la cuenta borrada, lo personalizado espera a que el encargo termine y después se vacía. El alcohol nunca es por encargo.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesEncargoConFecha.cjs.
const G = "encargoConFecha";
export const NOMBRE = G;

export function encargoConFecha({ readFileSync, existsSync, falla, sinComent }) {
  const E = "apps/web/lib/encargos.ts", F = "apps/web/lib/fotos-privadas.ts", B = "apps/web/lib/barrido.ts", U = "apps/web/lib/datos/purgar.ts", M = "packages/db/migrations/0543_encargos_con_fecha.sql", MD = "packages/db/mapa-de-datos.json";
  for (const f of [E, F, B, U, M, MD]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los encargos con fecha");
  const e = sinComent(E), m = readFileSync(M, "utf8").replace(/^\s*--.*$/gm, ""), no = (f, t) => falla(G, f, 0, t);
  const fn = (n) => { const i = e.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : e.slice(i, e.indexOf("\n}", i)); };
  const sql = (n) => { const i = m.indexOf(`create or replace function ${n}(`); return i < 0 ? "" : m.slice(i, m.indexOf("$$;", i + 1)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (1) El cobro y los plazos.
  if (!/check \(cobro_pct = 100\)/.test(m)) no(M, "un encargo se cobra completo al aceptar (cobro_pct = 100, cerrado en la base)");
  if (!/new\.prep_from, new\.cancel_until, new\.modo, new\.cobro_pct\) is distinct from/.test(sql("operation_encargos_antes"))) no(M, "la fecha, los plazos y lo que se cobra de un encargo no cambian después de guardarlo");
  if (!/least\(now\(\) \+ make_interval\(hours => \$5::int\), p\.prep\) as resp/.test(fn("plazos")) || !/Math\.min\(24, x\.responderH\)/.test(fn("plazos"))) no(E, "plazos: el negocio contesta en 24 horas o menos, y antes de que empiece la preparación (la retención de la tarjeta dura pocos días)");

  // (2) Cancelar y devolver.
  const c = fn("cancelarEncargo"), d = fn("devolverEncargo"), b = fn("barrerEncargosSinDevolver");
  if (!/o\.user_id = \$2::uuid and exists \(select 1 from operation_encargos e where e\.operation_id = o\.id\) for update of o`/.test(c) || !antes(c, "for update of o`", "select status, cancelled_by")) no(E, "cancelarEncargo: solo el de quien encargó, y con el candado ANTES de mirar el estado");
  if (!/const p = await puedeCancelar\(c, id, userId\);\s*if \(!p\?\.puede\) return/.test(c) || !/clock_timestamp\(\) < e\.cancel_until/.test(fn("puedeCancelar"))) no(E, "cancelarEncargo: el plazo se mira dentro del candado, con la hora de ese momento");
  if (!/if \(pg && pg\.falta > 0\) await anotarDevolucionPago\(c, \{ paymentId: pg\.pid, centavos: pg\.falta, [^\n]*idem: `ccx-\$\{id\}`/.test(c)) no(E, "cancelarEncargo: lo cobrado se anota para devolver COMPLETO en la misma transacción (c), con la llave ccx-<operación>");
  if (!/const llave = `ccx-\$\{opId\}`;/.test(d) || !/idem: llave/.test(d) || !/devDeLaLlave\(y\.pid, llave\)\) \?\? \(await devolverAlCancelar\(/.test(d)) no(E, "devolverEncargo: una sola llave por encargo, y si ya hay una devolución con ella no se hace otra");
  if (!/if \(s\.e === "retenida"\) return/.test(d) || !/y = \(await leer\(\)\)!; resulto = true;/.test(d)) no(E, "devolverEncargo: después de soltar se relee el cobro (si resultó cobrado, se devuelve)");
  if (!/from operation_encargos e join operations o/.test(b) || !/o\.status in \('cancelled', 'declined', 'expired'\)/.test(b) || !/split_part\(r\.idem_key, '~fallida-', 1\) in \('ccx-' \|\| o\.id, 'pcx-' \|\| o\.id\)/.test(b) || !/not exists \(select 1 from disputes d where d\.payment_id = p\.id/.test(b)) no(E, "barrerEncargosSinDevolver: solo encargos que ya no van, sin una devolución ya hecha o en camino y sin disputa");
  if (!/\(await import\("\.\/encargos"\)\)\.barrerEncargosSinDevolver\(\)/.test(sinComent(B))) no(B, "el barrido termina los encargos cancelados que resultaron cobrados");

  // (3) El cupo.
  const r = fn("reservarEncargo"), t = sql("operation_encargos_antes");
  if (!antes(r, "select encargo_candado($1, $2::date)", "await dias(c, r, x.fecha, GRACIA_MIN)")) no(E, "reservarEncargo: primero el candado del día y después se cuenta el cupo");
  if (!/if \(d\?\.lleno\) return no\(/.test(r) || !/if \(!d \|\| !d\.horas\.includes\(x\.hora\)\) return no\(/.test(r)) no(E, "reservarEncargo: el servidor rechaza un día lleno y una fecha u hora que no ofrece");
  if (!antes(t, "perform encargo_candado(new.business_id, new.fecha)", "encargos_del_dia(new.business_id, new.fecha) >= tope")) no(M, "la base repite el cupo al guardar, con el candado antes de contar");
  if (!/pg_advisory_xact_lock\(/.test(sql("encargo_candado"))) no(M, "encargo_candado: el candado dura hasta el final de la transacción");

  // (4) Quién ve lo personalizado.
  const pol = m.slice(m.indexOf("create policy acceso on operation_line_encargo"), m.indexOf(";", m.indexOf("create policy acceso on operation_line_encargo")));
  if (!/alter table operation_line_encargo force row level security/.test(m) || !pol || /acceso_ve_todo|equipo/.test(pol)) no(M, "operation_line_encargo: RLS forzada y sin el equipo (quien encargó, ese negocio y el sistema)");
  const l = fn("leerPersonalizado");
  if (!/if \(neg && soloLectura\(\)\) return \[\];/.test(l) || !/then o\.business_id = \$2 else o\.user_id = \$4::uuid end/.test(l) || !/not \$3::boolean or encargo_foto_negocio\(o\.id\)/.test(l)) no(E, "leerPersonalizado: solo quien encargó o ese negocio, nada para el equipo que mira el panel, y la foto con su plazo");
  if (!/<= now\(\) - interval '30 days'/.test(sql("encargo_foto_negocio"))) no(M, "encargo_foto_negocio: 30 días después de terminar, el negocio deja de ver la foto");
  const f = sinComent(F);
  if (!/case when encargo_foto_negocio\(o\.id\) then o\.business_id end, case when not exists \(select 1 from operation_encargos e where e\.operation_id = o\.id\) then o\.id end/.test(f)) no(F, "la ruta de la foto de un encargo: el negocio con su plazo y el equipo nunca");
  if (!/uploaded_by = \$2::uuid and owner_kind = 'user' and private and status = 'visible'/.test(r) || !/m\.private and m\.purged_at is null and m\.status = 'visible' and m\.uploaded_by = o\.user_id/.test(sql("operation_line_encargo_antes"))) no(E, "la foto de un encargo es privada y de quien encarga (el motor y la base)");
  for (const x of e.matchAll(/insert into (operation_events|audit_entries)[^\n]*\n?/g)) if (/texto|media|campos|foto/.test(x[0])) no(E, "lo personalizado no va en un evento ni en la auditoría");
  if (/\bavisar\w*\(/.test(e)) no(E, "el motor no avisa: quien llama avisa sin el texto ni la foto");

  // (5) La cuenta borrada y el alcohol.
  if (!/current_setting\('tl\.purga', true\) = 'si' and encargo_vivo\(old\.operation_id\) then return null/.test(sql("operation_line_encargo_antes")) || !/operation_line_encargo_fotos_vivas\(old\.id\)\) then return null/.test(sql("media_encargo_purga"))) no(M, "con la cuenta borrada, el texto y la foto de un encargo vivo esperan a que termine");
  if (!/not \(x\.owner_kind = 'line' and exists \(select 1 from operation_line_encargo_fotos_vivas\(x\.id\)\)\)/.test(sinComent(U))) no(U, "fotosDe: la foto de un encargo vivo no sale del almacén todavía");
  const g = (JSON.parse(readFileSync(MD, "utf8")).tablas ?? {}).operation_line_encargo?.reglas?.[0];
  if (g?.accion !== "vaciar" || g?.set?.texto !== "null" || g?.set?.media_id !== "null") no(MD, "la purga de la cuenta vacía el texto y la foto de los encargos");
  if (!/if alc then raise exception/.test(sql("item_encargo_antes")) || !/if o\.alcohol then raise exception/.test(t) || !/if \(x\.alcohol\) return no\(/.test(fn("reglasCarrito"))) no(M, "el alcohol nunca es por encargo (el producto, el carrito y la operación)");
}
