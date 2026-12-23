// Guardián velorioSinCausaNiCasa (Ig-7, 23 dic). Un aviso nunca dice la causa, una casa ni pide dinero: (1) conducta: lo que se puede escribir (nombreVelOk, direccionVelOk) rechaza
//   causa, dinero, enlaces, teléfonos y apartamentos, y acepta nombres de verdad; (2) la lista de palabras del código es la de la base; (3) «en una casa» guarda solo la zona de
//   la lista y la página no da dirección, punto ni «Cómo llegar»; (4) ninguna columna de texto libre en las tablas; (5) de un menor, sin apellido, sin foto y fuera de
//   buscadores; (6) hora local sin instantes, dentro de 60 días; (7) ningún campo libre (area) en el panel ni comentarios en la página.
// Al revés: pruebas/alreves/alrevesVelorioSinCausaNiCasa.cjs. Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
import { createRequire } from "node:module";
const G = "velorioSinCausaNiCasa";
export const NOMBRE = G;
const D = "packages/db/migrations/", M = `${D}1029_iglesias_aviso_de_velorio.sql`, F = `${D}1030_iglesias_velorio_funciones.sql`, C = "apps/web/lib/velorio-comun.ts", P = "apps/web/app/panel/Velorios.tsx", U = "apps/web/app/(app)/aviso/[id]/Aviso.tsx";
const plano = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
const COLS = { wake_notices: "id business_id city_id is_minor first_name last_name photo_id photo_ok_id share_photo search_on status hidden_at version ok_version aviso_version closes_on created_at published_at cancelled_at closed_at",
  wake_services: "id notice_id business_id city_id kind day at place public_kind address zone_id", wake_consents: "notice_id business_id relative_name relation given_on noted_by photo_ok search_ok created_at",
  wake_consents_kept: "notice_id business_id relative_name relation given_on closed_on", wake_removals: "id notice_id city_id reason ip_hash hid decision created_at decided_at", wake_saves: "notice_id user_id notified created_at" };

export function velorioSinCausaNiCasa({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  for (const f of [M, F, C, P, U]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso de velorio");
  // (1) Conducta.
  let X = null;
  try { X = createRequire(import.meta.url)("../../pruebas/lib/ts-servidor.cjs").cargarApp(C); } catch (e) { return falla(G, C, 0, `no carga: ${String(e?.message ?? e).split("\n")[0]}`); }
  for (const t of ["Rosa Elena", "José", "O'Brien", "María-José", "De la Calle", "J. Ramón"]) if (!X.nombreVelOk(t, 4)) falla(G, C, 0, `«${t}» es un nombre y se rechaza`);
  for (const t of ["Rosa murió de cáncer", "Rosa CÁNCER", "Rosa zelle 570", "Rosa 5705551234", "Rosa http://x.co", "Rosa suicidio", "Rosa apt", "Donación Rosa", "Rosa GoFundMe", "R", ""]) if (X.nombreVelOk(t, 9)) falla(G, C, 0, `«${t}» no va en un aviso y se acepta`);
  if (X.nombreVelOk("Ana María Pérez", 2)) falla(G, C, 0, "de un menor, una o dos palabras");
  for (const t of ["119 W Broad St, Hazleton", "45 N Church St"]) if (!X.direccionVelOk(t)) falla(G, C, 0, `«${t}» es un lugar público y se rechaza`);
  for (const t of ["119 W Broad St Apt 3", "Casa de la familia", "119 Broad St casa azul", "119 Broad St 570-555-1234", "119 www.x.com", "119 Broad St, piso 2"]) if (X.direccionVelOk(t)) falla(G, C, 0, `«${t}» no es la dirección de un lugar público y se acepta`);
  const casa = X.lugarVel({ lugar: "casa", publico: null, direccion: "12 Oak St", zona: { es: "Centro", en: "Downtown" } }, "Funeraria", true);
  if (/Oak|12/.test(casa) || !/Centro/.test(casa) || !/Pregunta a la familia/.test(casa)) falla(G, C, 0, "en una casa sale solo la zona y «Pregunta a la familia»");
  if (X.horaVel("02:30") !== "2:30 AM" || X.horaVel("18:00") !== "6:00 PM" || !/8 mar/.test(X.cuandoVel({ dia: "2026-03-08", hora: "02:30" }, true))) falla(G, C, 0, "la hora es la que se escribió, también el día del cambio de hora");
  // (2) Una sola lista.
  const sql = [...ultimaFn("velorio_nombre_ok").matchAll(/'([a-z]+)'/g)].map((x) => x[1]).filter((x) => x !== "g"), code = X.PALABRAS_NO, falta = code.filter((w) => !sql.includes(w)), sobra = sql.filter((w) => !code.includes(w) && w.length > 1 && w !== "aeiouunaeiou");
  if (falta.length || sobra.length) falla(G, C, 0, `la lista de palabras del código y la de la base no son la misma: ${[...falta, ...sobra].join(", ")}`);
  // (3) En una casa, solo la zona.
  const m = plano(readFileSync(M, "utf8")), pub = plano(ultimaFn("velorio_publico"));
  if (!m.includes("else public_kind is null and address is null and zone_id is not null end)")) falla(G, M, 0, "«en una casa» guarda solo la zona de la lista");
  if (!pub.includes("'direccion', case s.place when 'publico' then s.address when 'negocio' then") || !pub.includes("'lat', case when s.place = 'negocio' and") || !pub.includes("'zona', case when s.place = 'casa' then z.name end")) falla(G, F, 0, "velorio_publico no da dirección ni punto de una casa");
  if (!/\{s\.lugar !== "casa" && s\.direccion && <div[^>]*><Button[^>]*abrirComoLlegar/.test(sinComent(U).replace(/=>/g, "=›"))) falla(G, U, 0, "una casa no lleva «Cómo llegar»");
  // (4) Ninguna columna nueva sin pasar por aquí.
  for (const [t, cols] of Object.entries(COLS)) {
    const q = new RegExp(`create table if not exists ${t} \\(([\\s\\S]*?)\\n\\);`).exec(readFileSync(M, "utf8"));
    const hay = (q?.[1] ?? "").replace(/--[^\n]*/g, "").split("\n").map((l) => /^ {2}([a-z_]+)\s+(?:uuid|text|boolean|integer|date|time|timestamptz|bigint)\b/.exec(l)?.[1]).filter(Boolean);
    if (hay.join(" ") !== cols) falla(G, M, 0, `${t}: sus columnas son una lista cerrada (sin texto libre): ${hay.filter((x) => !cols.split(" ").includes(x)).join(", ") || "falta una"}`);
  }
  for (const f of readdirSync(D).filter((x) => x.endsWith(".sql"))) if (/alter table (?:if exists )?wake_\w+ add column/i.test(readFileSync(D + f, "utf8").replace(/--[^\n]*/g, ""))) falla(G, D + f, 0, "una columna nueva en un aviso de velorio se revisa aquí primero (sin texto libre)");
  // (5) y (6)
  const an = plano(ultimaFn("wake_notices_antes")), se = plano(ultimaFn("wake_services_antes"));
  if (!an.includes("new.last_name := null; new.photo_id := null; new.photo_ok_id := null; new.share_photo := false; new.search_on := false;") || !m.includes("when is_minor then last_name is null and photo_id is null and not share_photo and not search_on and velorio_nombre_ok(first_name, 2)")) falla(G, M, 0, "de un menor, sin apellido, sin foto y fuera de buscadores");
  if (!se.includes("new.day < hoy or new.day > fecha_en_ciudad(n.city_id, n.created_at) + 60")) falla(G, M, 0, "la fecha va de hoy a 60 días desde que se creó");
  if (!/\n {2}day {9}date not null,\n {2}at {10}time not null,/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "fecha y hora locales, sin instantes");
  // (7)
  if (/area: true|type: "nprev"/.test(sinComent(P))) falla(G, P, 0, "el panel no tiene ningún campo de texto libre");
  if (/<textarea|<input|coment|donat|Zelle/i.test(sinComent(U))) falla(G, U, 0, "la página no tiene comentarios, campos ni dinero");
}
