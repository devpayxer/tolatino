// 22 dic (Productos P-3, pieza 3; plan docs/diseno/plan/productos-p3.md, A1 a A5) · Guardián puestoSoloSuyo: el vendedor de un puesto solo lee y cambia SU puesto (permisos y datos: CE, nace con
// su «al revés»). Cada función suya abre la transacción con su identidad y pide que hoy lo lleve; la acción toma a la persona de la sesión, nunca de la pantalla; la
// base lo repite (RLS por puesto y puestos_antes); la invitación va atada al teléfono, de un uso, 7 días; al borrar la cuenta el puesto vuelve al mercado; del cliente
// solo sale el nombre de pila. El dinero: productos-p3-puestos-cobro.mjs.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesPuestos.cjs. De punta a punta: pruebas/e2e/prd3-puestos.cjs.
export const NOMBRE = "puestoSoloSuyo";
const L = "apps/web/lib/puestos.ts", K = "apps/web/lib/puestos-comun.ts", A = "apps/web/app/(app)/puesto/acciones.ts", AP = "apps/web/app/panel/acciones-puestos.ts", S = "packages/db/migrations/0558_puestos.sql", MD = "packages/db/mapa-de-datos.json", PG = "apps/web/app/panel/[id]/[[...r]]/page.tsx";
const fn = (t, n) => { const i = t.search(new RegExp(`(?:async )?function ${n}[(<]`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
const antes = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b); return i >= 0 && j >= 0 && i < j; };
const faltan = (G, { existsSync, falla }) => { for (const f of [L, K, A, AP, S, MD, PG]) if (!existsSync(f)) { falla(G, f, 0, "falta un archivo de los puestos"); return true; } return false; };

export function puestoSoloSuyo(h) {
  const G = "puestoSoloSuyo", { readFileSync, falla, sinComent } = h;
  if (faltan(G, h)) return;
  const l = sinComent(L), a = sinComent(A), ap = sinComent(AP), s = readFileSync(S, "utf8").replace(/^\s*--.*$/gm, "");
  const pide = (f, t, x, msg) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, msg); };
  // El puesto de quien pide.
  pide(L, l, 'const accesoDe = (q: Quien): Acceso => ("vendedor" in q ? { usuario: q.vendedor } : { negocio: q.negocio });', "el vendedor abre la transacción con su identidad; el mercado, con la suya");
  pide(L, fn(l, "tomarPuesto"), "p.removed_at is null and case when $2::boolean then p.vendedor_id = $3::uuid else p.business_id = $4 end for update of p", "tomar el puesto: el del vendedor que pide, o uno de ese mercado");
  for (const n of ["guardarMiPuesto", "guardarProducto", "bajarOSubir", "renovarLista", "pasoApartado", "noVoy", "siVoy"])
    pide(L, fn(l, n), /txAcceso\(accesoDe\(q\), async \(c\)[^\n]*=> \{\n\s*const p = await tomarPuesto\(c, q, (?:id|puesto)\);\n\s*if \(!p\) return NO_PUESTO;/, `${n}: con la identidad de quien pide y su puesto tomado, antes de nada`);
  pide(L, fn(l, "enlazarPagina"), /txAcceso\(\{ usuario: vendedor \}, async \(c\)[^\n]*=> \{\n\s*const p = await tomarPuesto\(c, \{ vendedor \}, id\);\n\s*if \(!p\) return NO_PUESTO;/, "enlazarPagina: con su identidad y su puesto tomado");
  pide(L, fn(l, "miPuesto"), "return txAcceso(accesoDe(q), ", "miPuesto: con la identidad de quien pide");
  pide(L, fn(l, "miPuesto"), "case when $2::boolean then p.vendedor_id = $3::uuid else p.business_id = $4 end", "miPuesto: solo el suyo");
  pide(L, fn(l, "misPuestos"), "qAcceso<{ id: string; nombre: string; negocio: string; pendientes: number }>({ usuario: userId }", "misPuestos: con su identidad");
  for (const n of ["guardarProducto", "bajarOSubir"]) if (!/id = \$1::bigint and puesto_id = \$2::bigint and removed_at is null for update/.test(fn(l, n))) falla(G, L, 0, `${n}: el producto es de ese puesto`);
  pide(L, fn(l, "pasoApartado"), "where numero = $1 and puesto_id = $2::bigint for update", "contestar: el apartado es de ese puesto");
  pide(L, fn(l, "fotoDe"), "owner_kind = 'user' and owner_id = $2 and uploaded_by = $3::uuid and status = 'visible' and not private and not rev_sin_c2", "la foto: de quien la subió, revisada y pública");
  // Las acciones: la persona sale de la sesión; el mercado, de su acceso al panel.
  pide(A, a, /async function quien\(\)[^\n]*\{\n\s*if \(!\(await mismoOrigen\(\)\)\) return null;\n\s*return yo\(\);/, "las acciones del vendedor: mismo sitio y con sesión");
  pide(A, a, "f({ vendedor: u.id })", "el vendedor es la persona de la sesión");
  if (/\bnegocio\b/.test(a)) falla(G, A, 0, "una acción del vendedor no pide como el mercado");
  pide(AP, ap, '(await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, parte) : null', "el panel: mismo sitio y miembro con esa parte");
  pide(AP, ap, "f({ negocio: a.negocio.id, actor: a.yo.id })", "el mercado sale de su acceso al panel");
  if (/\bvendedor:/.test(ap)) falla(G, AP, 0, "el panel no pide como el vendedor");
  // La invitación.
  const ac = fn(l, "aceptarInvitacion");
  pide(L, ac, "codigo = $2 and estado = 'abierta' and vence_at > now() and telefono = $3 for update", "la invitación: abierta, sin vencer y del teléfono de la sesión");
  pide(L, ac, "if (!s || !v || !u || s.vendedor) {", "aceptar: si algo no cuadra, se contesta igual y cuenta como intento");
  if (!antes(ac, 'await cerrarInvitacion(c, s.id, "usada");', "update mercado_puestos set vendedor_id = $2::uuid")) falla(G, L, 0, "la invitación se cierra al usarla, en la misma transacción");
  pide(L, ac, ">= INTENTOS) return no(", "tope de intentos de código por persona");
  pide(A, a, "aceptarInvitacion(u.id, u.phone, ", "el teléfono sale de la sesión");
  pide(S, s, "vence_at    timestamptz not null default now() + interval '7 days'", "la invitación dura 7 días");
  pide(S, s, "old.estado <> 'abierta' or new.estado = 'abierta'", "la base: la invitación se usa una vez");
  pide(S, s, "else telefono is null and codigo is null and nombre is null", "cerrada, no guarda el teléfono");
  // Los 7 días se cumplen: el barrido vacía la que venció (el teléfono no espera al borrado de la cuenta). Y el nombre del invitado no va a la auditoría.
  pide(L, fn(l, "barrerPuestos"), "update puesto_invitaciones set estado = 'vencida', telefono = null, codigo = null, nombre = null, cerrada_at = now() where estado = 'abierta' and vence_at <= now()", "el barrido vacía la invitación vencida");
  pide(L, fn(l, "invitarVendedor"), '"puesto.invitar", p, null, { puesto: p.nombre, telefono: `··${tel.slice(-4)}` });', "la auditoría de la invitación: el puesto y el final del teléfono, nada más");
  // Quien mira por el mercado: cada parte recibe solo lo suyo, y el equipo ni apartados ni invitación. Lo recorta la función, no la pantalla.
  for (const n of ["miPuesto", "puestosPanel"]) pide(L, fn(l, n), "ve: VePuestos = NADA", `${n}: sin decir qué partes ve, no sale nada`);
  pide(L, l, "const NADA: VePuestos = { cat: false, ord: false };", "de fábrica, ninguna parte");
  pide(L, fn(l, "miPuesto"), "conAp = mio || ve.ord === true;", "los apartados: el vendedor del puesto o quien tiene «Hoy y pedidos»");
  pide(L, fn(l, "miPuesto"), "const A = !conAp ? [] : ", "sin esa parte, los apartados ni se leen");
  for (const c of ["nombre", "telefono", "codigo"]) pide(L, fn(l, "puestosPanel"), `case when $4::boolean then i.${c} end`, `la invitación (${c}): solo con «Lo que vendes»`);
  pide(PG, sinComent(PG), "orden = !acc.soloVer && puedeParte(acc.partes, \"ord\"), ve = { cat: cat && !acc.soloVer, ord: orden }", "la vista del equipo no recibe apartados ni invitación");
  // La base.
  pide(S, s, "if p.vendedor_id = new.user_id then raise exception", "la base: quien lleva el puesto no aparta en él");
  pide(S, s, "por = 'cliente', cerrado_at = now(), aviso_pendiente = 'pst_cx_vend' where user_id = new.id and estado in ('pendiente', 'aceptado')", "la cuenta que se borra cancela lo que tenía apartado, con su aviso al puesto");
  if (s.includes("tl.purga")) falla(G, S, 0, "la purga no borra nada de los puestos");
  pide(S, s, "(new.nombre, new.lugar, new.dias, new.status, new.hidden_reason, new.hidden_by, new.removed_at) is distinct from (old.nombre,", "la base: lo que el vendedor no cambia");
  pide(S, s, "if u is not null and not exists (select 1 from mercado_puestos x where x.id = old.puesto_id and x.vendedor_id = u) and not (new.estado = 'cancelado' and new.por = 'cliente' and old.corte_at > now())", "la base: quien apartó solo cancela, y hasta el corte");
  pide(S, s, "after update of delete_at, status on users for each row execute function users_puestos_soltar()", "borrar la cuenta suelta el puesto");
  pide(S, s, "if (new.delete_at is not null and old.delete_at is null) or (new.status in ('deleted_pending', 'deleted', 'banned', 'merged') and new.status is distinct from old.status) then", "suelta el puesto en el momento en que lo pide");
  pide(S, s, "if (new.delete_at is not null and old.delete_at is null) or (new.status in ('deleted_pending', 'deleted') and new.status is distinct from old.status) then", "y cancela lo apartado en ese mismo momento");
  // Del cliente, el nombre de pila.
  pide(L, fn(l, "apartar"), "primerNombre(u.nombre).slice(0, 40)", "del cliente se guarda el nombre de pila");
  for (const n of ["miPuesto", "puestosPanel", "puestosAdmin"]) if (/user_id|\bphone\b|last_name|a\.nombre as cliente/.test(fn(l, n))) falla(G, L, 0, `${n}: nada de la cuenta de quien apartó`);
  if (/user_id|phone|last_name/.test(/const APARTADOS = `([\s\S]*?)`;/.exec(l)?.[1] ?? "user_id")) falla(G, L, 0, "la lectura de los apartados no trae la cuenta ni el teléfono");
  pide(MD, readFileSync(MD, "utf8"), /"puesto_apartados": \{ "reglas": \[ \{ "col": "user_id", "accion": "vaciar"[^\n]*"nombre": "'Cuenta borrada'", "nota": "null"/, "con la cuenta borrada se vacían su nombre y su nota");
}
