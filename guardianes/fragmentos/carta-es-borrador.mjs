// 23 dic (C-6, pieza 8; plan docs/diseno/plan/c6-menu-y-alergias.md, reglas 2 y 14) · Guardián cartaEsBorrador (dinero y datos del negocio: CE, nace con su «al revés»). Afirma:
//   (a) Solo lib/compa/modelo-claude.ts habla con el proveedor y lee su llave; la lectura de la carta va por la interfaz `Modelo`.
//   (b) lib/compa/carta-lectura.ts aparta el gasto (carta_reservar) ANTES de llamar y lo liquida (carta_anotar) también cuando el modelo falla.
//   (c) Agregar al menú crea categorías OCULTAS y platos sin vender, y no escribe dietary, tags ni alérgenos; la fila se toma y solo se aplica una lectura «lista».
//   (d) Las fotos viven en privado/carta/, fuera de media; la ruta mira permiso, interruptor y tope antes de leer el cuerpo, y el modelo propio la revisa antes de guardarla: solo lo que está «ok» puede salir al proveedor.
//   (e) El interruptor nace apagado y la base no acepta alérgenos ni dieta en el borrador.
// Al revés: pruebas/alreves/alrevesCarta.cjs. De punta a punta: pruebas/e2e/c6-carta-base.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "cartaEsBorrador";

export function cartaEsBorrador({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", MC = `${W}/lib/compa/modelo-claude.ts`, L = `${W}/lib/compa/carta-lectura.ts`, C = `${W}/lib/carta-foto.ts`, R = `${W}/app/api/panel/carta/route.ts`,
    A = `${W}/app/panel/acciones-carta.ts`, M = "packages/db/migrations/0856_leer_carta.sql";
  for (const f of [MC, L, C, R, A, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de leer la carta de una foto");
  const no = (f, t) => falla(G, f, 0, t);

  // (a) · Un solo archivo habla con el proveedor.
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...ver(`${W}/lib/compa`), C, R, A, `${W}/app/panel/CartaFoto.tsx`].filter((x) => x !== MC && existsSync(x)))
    if (/api\.anthropic\.com|x-api-key|process\.env\.\w*ANTHROPIC\w*|@anthropic-ai\//i.test(sinComent(f))) no(f, "solo lib/compa/modelo-claude.ts habla con el proveedor y lee su llave");

  // (b) · Reserva antes, liquida siempre.
  const l = sinComent(L), i = l.indexOf("export async function leerFotos("), cu = i < 0 ? "" : l.slice(i);
  if (!/select carta_reservar\(/.test(l) || !/select carta_anotar\(/.test(l)) no(L, "el gasto se aparta con carta_reservar y se liquida con carta_anotar");
  const g = cu.indexOf("await gastar("), ll = cu.indexOf(".responder(");
  if (g < 0 || ll < 0 || g > ll || !/if \(!r\) \{ for \(const x of reservas\) await anotarUso\(\{ reserva: x \}\); return \{ ok: false, por: "tope" \}; \}/.test(cu)) no(L, "aparta el gasto de TODAS las fotos antes de llamar; si una no cabe, no llama y suelta las demás");
  if (!/\} catch \(e\) \{[^}]*?const err = [^\n]*\n\s*costo \+= await anotarUso\(\{ reserva, tokens: err\.tokens, cobrarReservado: err\.cobrar && !err\.tokens \}\);/.test(cu) || !/costo \+= await anotarUso\(\{ reserva, tokens: sal\.tokens \}\);/.test(cu)) no(L, "liquida la reserva al contestar y también cuando el modelo falla");

  // (c) · Un borrador, no una publicación.
  const c = sinComent(C), k = c.indexOf("export async function aplicarCarta("), ap = k < 0 ? "" : c.slice(k, c.indexOf("export async function descartarCarta(", k));
  const it = [...ap.matchAll(/insert into items \(([^)]*)\) values \(([^`]*?)\)(?: returning id::text)?`/g)];
  if (it.length !== 1 || !/\bsell\b/.test(it[0]?.[1] ?? "") || !/\$5, false, \$6::bigint\[\]/.test(it[0]?.[2] ?? "")) no(C, "agregar al menú crea cada plato sin vender (sell = false)");
  if (!/insert into item_sections \(business_id, name, avail, visible, sort, module\)\s*values \(\$1, \$2::jsonb, 'siempre', false,/.test(ap)) no(C, "agregar al menú crea cada categoría oculta (visible = false)");
  if (/\b(?:dietary|tags|allergens?|alergenos?)\b/i.test(c)) no(C, "la lectura no escribe ni lee dieta, etiquetas ni alérgenos: eso lo dice el dueño en cada plato");
  if (!/from menu_readings where id = \$1::uuid and business_id = \$2 for update/.test(ap) || !/if \(L\.estado !== "lista"\) return/.test(ap)) no(C, "agregar toma la fila (for update) y solo aplica una lectura «lista»: dos toques no duplican");
  if (!/if \(base === null\) return falta;/.test(c)) no(C, "un plato sin precio no entra: lo escribe el dueño");

  // (d) · Las fotos no son públicas y la puerta va primero.
  if (/\bmedia\b/.test(c.replace(/\.\/medios/g, "")) || !/`privado\/carta\/\$\{id\}\.jpg`/.test(c)) no(C, "las fotos de la carta van a privado/carta/ y nunca a media (galería y revisión pública)");
  const r = sinComent(R), orden = ["await mismoOrigen()", "await yo()", 'accesoPanel(req.nextUrl.searchParams.get("negocio") ?? "", "cat")', "await cartaOn(", 'dentroDelTope("carta_subir"', "return conFotoSubida(req"].map((x) => r.indexOf(x));
  if (orden.some((x, j) => x < 0 || (j && x < orden[j - 1]))) no(R, "mismo origen, sesión, «Lo que vendes», interruptor y tope, en ese orden, antes de leer el cuerpo");
  const v1 = r.indexOf("await revisarImagen(img,"), v2 = r.indexOf('if (rv.estado !== "ok") return err('), v3 = r.indexOf("await guardarFotoCarta(");
  if (v1 < 0 || v2 < v1 || v3 < v2 || r.split("guardarFotoCarta(").length !== 2) no(R, "la foto se revisa antes de guardarla: marcada o sin revisar, no se guarda ni sale al proveedor");
  if ((sinComent(A).match(/if \(!a \|\| a\.soloVer\) return SIN_ACCESO;/g) ?? []).length !== 3) no(A, "empezar, agregar y descartar son de una persona del negocio con «Lo que vendes», no de quien solo mira");

  // (e) · La base.
  const m = readFileSync(M, "utf8").replace(/--[^\n]*/g, "");
  if (!/\('carta_foto', false, true,/.test(m)) no(M, "carta_foto nace APAGADO");
  if (!/draft::text !~\* '"\(dietary\|tags\|allergens\?\|al\[eé\]rgenos\?\|dieta\)" \*:'/.test(m)) no(M, "la base no acepta un borrador con dieta, etiquetas ni alérgenos");
}
