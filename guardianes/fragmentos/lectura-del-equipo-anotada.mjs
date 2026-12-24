// 23 dic (Seguridad · S-55) · Guardián lecturaDelEquipoAnotada: abrir la ficha de una persona, un caso de Soporte o un caso de las colas queda anotado.
//   (1) usuario360, casoEquipo y caso() anotan después del permiso y la ciudad (el «return null») y ANTES de leer lo demás, y esperan a que quede (await);
//   (2) staff_reads es de solo inserción: la app no la cambia ni la borra, y la base solo deja salir lo que ya pasó su retención;
//   (3) una por apertura: anotar_lectura toma su candado antes de mirar si ya hay una.
// Al revés: pruebas/alreves/alrevesConfianza.cjs. Prueba: pruebas/e2e/sello-lecturas.cjs.
const G = "lecturaDelEquipoAnotada";
export const NOMBRE = G;
const L = "apps/web/lib/lecturas-equipo.ts", M = "packages/db/migrations/1222_lecturas_del_equipo.sql";
const LEEN = [
  ["apps/web/lib/admin-usuarios.ts", "export async function usuario360(", 'if (!u) return null; await anotarLectura(s, "user", u.id, u.city_id); const [lecturas, neg,', "la ficha de una persona"],
  ["apps/web/lib/soporte-equipo.ts", "export async function casoEquipo(", 'if (!c) return null; await anotarLectura(s, "support_case", c.num, c.ciudad); await (await import("./rastro-lectura")).rastroLectura(s.id,', "un caso de Soporte"],
  ["apps/web/lib/admin-colas.ts", "export async function caso(", '!s.cities.includes(q.city_id))) || casoSoloAdmin(s, q.subject_kind)) return null; await anotarLectura(s, "case", q.id, q.city_id); const sc', "un caso de las colas"],
];
const u = (t) => t.replace(/\s+/g, " ");

export function lecturaDelEquipoAnotada({ readFileSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [L, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del registro de lecturas");
  for (const [f, fn, texto, que] of LEEN) { const t = u(sinComent(f)), i = t.indexOf(fn); if (i < 0 || !t.slice(i).includes(texto)) falla(G, f, 0, `abrir ${que} no queda anotado antes de leer lo demás`); }
  if (!/await db\(\)\.query\(`select anotar_lectura\(/.test(sinComent(L)) || /catch/.test(sinComent(L))) falla(G, L, 0, "si no se puede anotar, no se lee: anotarLectura espera y no se traga el error");
  const m = u(readFileSync(M, "utf8").replace(/--.*$/gm, ""));
  if (!m.includes("if tg_op = 'UPDATE' then raise exception") || !m.includes("= 'lecturas' and old.at < now() - make_interval(months => cfg_int('retener_lecturas_meses')) then return old") || !m.includes("create trigger staff_reads_antes before insert or update or delete on staff_reads"))
    falla(G, M, 0, "staff_reads dejó de ser de solo inserción (solo sale lo que ya pasó su retención)");
  const k = m.indexOf("pg_advisory_xact_lock("), e = m.indexOf("if exists (select 1 from staff_reads"); if (k < 0 || e < 0 || k > e) falla(G, M, 0, "anotar_lectura mira si ya hay una sin tomar antes su candado");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f)) for (const q of sinComent(f).match(/`[^`]*`/g) ?? []) if (/\b(update|delete from|insert into) staff_reads\b/.test(q)) falla(G, f, 0, "staff_reads se escribe solo con anotar_lectura y no se cambia ni se borra");
}
