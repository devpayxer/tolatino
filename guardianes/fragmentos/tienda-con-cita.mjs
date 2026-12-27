// 23 dic (TIE-1b; docs/diseno/plan/tiendas-completa.md, decisión FL; permisos: nace con su «al revés») · Guardián tiendaConCita. Una tienda recibe citas con el motor de Belleza.
// Afirma, en apps/web:
//   (a) encender las citas de una tienda lo decide el servidor: solo si ya tiene servicios o si una de sus subcategorías se reserva y la lista está encendida;
//   (b) pasar un artículo a cita: por la puerta del panel (hacer), en el negocio de la sesión, solo un servicio, nunca una mercancía, algo de 21+, restringido, alcohol o
//       bajo control, con la fila bloqueada, y queda en la auditoría;
//   (c) lib/categoria.ts: la lista dice «Reservar» solo si hay un servicio reservable y alguien que lo haga;
//   (d) el carnet de vacunas se dice y no se sube ni se guarda (decisión 7).
// Al revés: pruebas/alreves/alrevesTiendaConCita.cjs. De punta a punta: pruebas/e2e/tie1b-cita.cjs.
export const NOMBRE = "tiendaConCita";

export function tiendaConCita({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", A = `${W}/app/panel/acciones-servicios.ts`, CA = `${W}/lib/categoria.ts`, S = `${W}/lib/catalogo-sub-comun.ts`, R = `${W}/lib/citas-tienda.ts`, B = `${W}/app/(app)/n/[id]/cita/Booking.tsx`;
  for (const f of [A, CA, S, B, R]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la cita en tiendas");
  const no = (f, t) => falla(G, f, 0, t), a = sinComent(A);
  const fn = (n) => { const i = a.indexOf(`export async function ${n}(`), j = i < 0 ? -1 : a.indexOf("\n}", i); return i < 0 ? "" : a.slice(i, j); };

  const m = fn("citasModulo");
  if (!/return hacer\(negocio,/.test(m) || !/\[a\.negocio\.id, !!on\]/.test(m)) no(A, "citasModulo: por la puerta del panel y en el negocio de la sesión");
  if (!m.includes("(not $2 or category_id <> 'NEG-TIENDA' or ${TIENDA_CON_CITA(\"businesses\")})")) no(A, "citasModulo: una tienda solo enciende citas con la regla TIENDA_CON_CITA");
  if (!/category_id = 'NEG-TIENDA' and \('svc' = any\(\$\{b\}\.modules_on\) or exists \(select 1 from categories k join subcategory_profiles p on p\.subcategory_id = any\(\$\{b\}\.subcategory_ids\) where k\.id = \$\{b\}\.category_id and k\.catalog_on and p\.cta = 'reservar'\)\)\)`/.test(sinComent(R)))
    no(R, "una tienda solo enciende citas si su subcategoría se reserva y la lista está encendida");

  const s = fn("servicioConCita"), lee = /select name from items i where [^`]*for update/.exec(s)?.[0] ?? "";
  if (!/return hacer\(negocio,/.test(s) || !s.includes('b?.cat !== "NEG-TIENDA" || !b.mods.includes("svc")')) no(A, "servicioConCita: por la puerta del panel y solo en una tienda con los servicios encendidos");
  for (const [t, d] of [["business_id = $1", "solo lo de ese negocio"], ["module = 'shop' and", "solo lo que está en Productos"], ["shop_kind = 'serv'", "solo un servicio, nunca una mercancía"], ["age_min = 0", "nunca lo de 21+"],
    ["restricted is null", "nunca lo restringido"], ["alcohol_class is null", "nunca el alcohol"], ["removed_at is null", "nunca lo quitado"], ['${CONTROL_OK("i")}', "nunca lo que To'Latino ocultó"]])
    if (!lee.includes(t)) no(A, `servicioConCita: ${d}, con la fila bloqueada`);
  if (!(s.search(/from business_posts where business_id = \$1 and item_id = \$2::bigint and kind = 'oferta' and status = 'live'/) > 0 && s.indexOf("from business_posts") < s.indexOf("update items set"))) no(A, "servicioConCita: con una oferta viva no se pasa (la cita cobra el precio normal)");
  if (!/update items set module = 'svc'[^`]*where id = \$2::bigint and business_id = \$1`, \[a\.negocio\.id,/.test(s) || !s.includes('auditar(c, a, "servicio.con_cita"')) no(A, "servicioConCita: escribe solo en su negocio y queda en la auditoría");

  if (!/NEG-TIENDA[^\n]*\? 'svc'\) and exists[^\n]*\$\{SERVICIO_BELLEZA[^\n]*\$\{ALGUIEN_LO_HACE/.test(sinComent(CA))) no(CA, "una tienda dice «Reservar» solo si hay un servicio reservable, alguien que lo haga y To'Latino no pausó Servicios");
  if (!/cta === "reservar" && cita \? "reservar" : "ver"\);/.test(sinComent(S))) no(S, "ctaTienda: sin citas de verdad, «Reservar» vuelve a «Ver la tienda»");
  const b = sinComent(B), i = b.indexOf('data-screen-label="Booking · carnet"'), c = i < 0 ? "" : b.slice(i, b.indexOf("</div>", i));
  if (!/no se sube ni se guarda/.test(c) || /<input|<Foto|onClick|<button/i.test(c)) no(B, "el carnet de vacunas se revisa en la tienda: se dice, y no se pide ni se sube");
}
