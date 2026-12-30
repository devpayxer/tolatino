// 28 dic (1470) · Guardián lecturaQueSaleCorta: hay tablas que solo se leen como sistema o como equipo. Una consulta hecha como un negocio o como una persona no falla al leerlas: sale
// vacía, y la pantalla enseña un número que no es. Pasó con las ventas de un evento tras un cambio de dueño ($0 donde había ventas). Lo que un negocio necesite de una de esas tablas sale
// de una función de la base que mira ella misma quién pide. Al revés: pruebas/alreves/alrevesLecturaQueSaleCorta.cjs. De punta a punta: pruebas/e2e/cuenta-dueno-nuevo.cjs.
const G = "lecturaQueSaleCorta", MG = "packages/db/migrations", B = "apps/web/lib/boletos.ts";
export const NOMBRE = G;
// Las que se sabe hoy que son así: si la lectura de las migraciones deja de encontrarlas, el guardián se quedó ciego y lo dice. Las nuevas las encuentra él solo.
const SABIDAS = ["admin_messages", "alcohol_bloqueos", "alcohol_casos", "alcohol_confirmaciones", "alcohol_id_checks", "archivos_por_conciliar", "business_owner_changes", "dmca_private",
  "driver_background_events", "negocio_traspasos", "payment_reviews", "payout_holds", "safety_pages", "staff_duty", "stripe_accounts_past", "wake_consents_kept", "wake_removals"];
// Estas dos nacen dentro de un bucle (1128) y no se leen de la migración.
const EN_BUCLE = ["video_pasadas", "video_sin_explicar"];

export function lecturaQueSaleCorta({ falla, sinComent, readFileSync, archivos, codigo }) {
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), politicas = new Map(), funciones = new Map();
  for (const f of archivos.filter((x) => x.startsWith(`${MG}/`) && x.endsWith(".sql")).sort()) {
    const t = uno(readFileSync(f, "utf8"));
    for (const m of t.matchAll(/drop policy if exists (\w+) on (?:public\.)?(\w+)|create policy (\w+) on (?:public\.)?(\w+)([^;]*);/gi)) {
      const tb = m[2] ?? m[4], P = politicas.get(tb) ?? new Map(); politicas.set(tb, P);
      if (m[1]) P.delete(m[1]); else P.set(m[3], m[5]);
    }
    for (const m of t.matchAll(/create or replace function (evt_tramo|evt_tramo_dueno|evt_tramo_de_hoy|evt_tramos_de_hoy)\((.*?)\$\$(.*?)\$\$/gi)) funciones.set(m[1], [f, m[2], m[3]]);
  }
  const deSistema = new Set(EN_BUCLE);
  for (const [tb, P] of politicas) {
    const lee = [...P.values()].filter((x) => !/ for (insert|update|delete) /i.test(x)), usa = (x) => (/using (\(.*?\))(?: with check|$)/i.exec(x.trim())?.[1] ?? "").replace(/[\s()]/g, "").toLowerCase();
    if (lee.length && lee.every((x) => usa(x) === "selectacceso_ve_todo")) deSistema.add(tb);
  }
  // Lo mismo entre ellos: una tabla que solo ve la persona, leída como negocio, o al revés. Solo las que se deciden sin duda: con «true», «exists» u otra función en su política, no se juzga.
  const soloDe = new Map();
  for (const [tb, P] of politicas) {
    const U = [...P.values()].filter((x) => !/ for (insert|update|delete) /i.test(x)).map((x) => /using (\(.*?\))(?: with check|$)/i.exec(x.trim())?.[1] ?? "exists").join(" or ").toLowerCase();
    if (/\b(true|exists)\b/.test(U) || /\b(?!acceso_ve_todo|acceso_usuario|acceso_negocio|coalesce|or|and|select|in|not)[a-z_]+\s*\(/.test(U)) continue;
    const u = U.includes("acceso_usuario("), n = U.includes("acceso_negocio(");
    if (u !== n) soloDe.set(tb, u ? "usuario" : "negocio");
  }
  if (soloDe.get("payment_methods") !== "usuario" || soloDe.get("stripe_accounts") !== "negocio") falla(G, MG, 0, "el guardián ya no distingue las tablas que solo ve la persona (payment_methods) de las que solo ve el negocio (stripe_accounts)");
  for (const s of SABIDAS) if (!deSistema.has(s)) falla(G, MG, 0, `${s} ya no se reconoce como tabla que solo ve el sistema: si se abrió a propósito, se quita de la lista; si no, el guardián dejó de verla`);
  // (1) Nada se lee de ellas como negocio ni como persona.
  let vistas = 0;
  for (const f of codigo) {
    if (!f.startsWith("apps/web/")) continue;
    const t = sinComent(f);
    for (const m of t.matchAll(/\b(?:qAcceso|txAcceso)\b/g)) {
      let i = m.index + m[0].length;
      if (t[i] === "<") { let d = 0; do { if (t[i] === "<") d++; else if (t[i] === ">" && t[i - 1] !== "=") d--; i++; } while (d && i < t.length); }
      if (t[i] !== "(" || !/^\(\s*\{\s*(negocio|usuario)\b/.test(t.slice(i, i + 60))) continue;
      let d = 0, j = i; do { if (t[j] === "(") d++; else if (t[j] === ")") d--; j++; } while (d && j < t.length);
      vistas++;
      const quien = /^\(\s*\{\s*(negocio|usuario)\b/.exec(t.slice(i, i + 60))[1];
      for (const x of t.slice(i, j).matchAll(/\b(?:from|join|update|into)\s+(?:only\s+)?(?:public\.)?(\w+)/gi)) { const ln = t.slice(0, i + x.index).split("\n").length;
        if (deSistema.has(x[1])) falla(G, f, ln, `«${x[1]}» leída como negocio o como persona sale vacía sin fallar: pasa por una función de la base que mire quién pide`);
        else if (soloDe.has(x[1]) && soloDe.get(x[1]) !== quien) falla(G, f, ln, `«${x[1]}» solo la ve ${soloDe.get(x[1]) === "usuario" ? "la persona" : "el negocio"}, y aquí se lee como ${quien === "usuario" ? "persona" : "negocio"}: sale vacía sin fallar`); }
    }
  }
  if (vistas < 300) falla(G, "apps/web", 0, `el guardián solo reconoce ${vistas} consultas con acceso de negocio o de persona: dejó de verlas`);
  // (2) Las ventas de un evento: los tramos del dueño de hoy salen de la base, que los da solo a ese negocio.
  for (const n of ["evt_tramo", "evt_tramo_dueno", "evt_tramo_de_hoy", "evt_tramos_de_hoy"]) { const x = funciones.get(n);
    if (!x || !/language sql stable security definer set search_path = public, pg_temp as/i.test(x[1])) falla(G, x?.[0] ?? MG, 0, `${n}: sin security definer y su ruta fija, la cuenta sale corta sin fallar`); }
  const H = funciones.get("evt_tramos_de_hoy");
  if (H && !/where \(acceso_ve_todo\(\) or coalesce\(acceso_negocio\(\) = p_negocio, false\)\) and evt_tramo_de_hoy\(p_negocio, z\.t\)/i.test(H[2])) falla(G, H[0], 0, "evt_tramos_de_hoy le contesta a quien no entró por ese negocio, o le da lo del dueño anterior");
  if (!/revoke execute on function evt_tramos_de_hoy\(text\) from public;/i.test(H ? uno(readFileSync(H[0], "utf8")) : "")) falla(G, H?.[0] ?? MG, 0, "cualquiera puede llamar a evt_tramos_de_hoy");
  const v = uno(sinComent(B)).match(/cross join evt_tramos_de_hoy\(\$2\) z cross join lateral evt_tramo_calc\(d\.id, z\.tramo\) q where e\.id = \$1::bigint and e\.business_id = \$2 /g) ?? [];
  if (v.length !== 2) falla(G, B, 0, "las ventas de un evento (lo vendido y la comisión) no salen de los tramos del dueño de hoy");
}
