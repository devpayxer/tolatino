// 23 dic (Seguridad · S-54) · Guardián selloUnCamino: el sello «Verificado» se da en un solo lugar, con las tres comprobaciones.
//   (1) en todo el código de la app, «verified = true» sobre business_stats_cache está solo en decidirSello, después de exigir las tres marcas, el plan Pro y
//       que la solicitud siga en revisión;
//   (2) la ficha 360 abre el caso (selloRevisar) o quita el sello (selloQuitar): nunca lo da;
//   (3) la base lo exige al rol de la app (1221) y nada posterior quita esos disparadores.
// Al revés: pruebas/alreves/alrevesConfianza.cjs. Prueba: pruebas/e2e/sello-lecturas.cjs.
const G = "selloUnCamino";
export const NOMBRE = G;
const AC = "apps/web/app/admin/acciones-colas.ts", AN = "apps/web/app/admin/acciones-negocios.ts", DM = "packages/db/migrations", M = `${DM}/1221_sello_un_solo_camino.sql`;
const u = (t) => t.replace(/\s+/g, " ");

export function selloUnCamino({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [AC, AN, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del sello");
  const RE = /^`\s*update business_stats_cache\b[^`]*\bverified\s*=(?!\s*false\b)|^`\s*insert into business_stats_cache\b[^`]*\bverified\b/i;
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f)) continue;
    const t = sinComent(f); if (!t.includes("business_stats_cache") || !t.includes("verified")) continue;
    const n = (t.match(/`[^`]*`/g) ?? []).filter((q) => RE.test(q)).length;
    if (n > (f === AC ? 1 : 0)) falla(G, f, 0, "el sello se da en más de un lugar: solo decidirSello (acciones-colas.ts)");
  }
  const t = u(sinComent(AC)), i = t.indexOf("export async function decidirSello("), d = i < 0 ? "" : t.slice(i, t.indexOf("export async function ", i + 10)), da = d.indexOf("set verified = true");
  const antes = (x, msg) => { const k = d.indexOf(x); if (k < 0 || da < 0 || k > da) falla(G, AC, 0, msg); };
  antes('if (accion === "aprobar" && !(marcas.existe && marcas.representa && marcas.coincide)) return', "decidirSello no exige las tres comprobaciones antes de dar el sello");
  antes('if (st?.plan !== "pro") return', "decidirSello no exige que el negocio siga en Pro");
  antes("where id = $1::bigint and status = 'review'", "decidirSello decide una solicitud que ya no está en revisión");
  antes("if (!viva.rowCount) return", "decidirSello da el sello aunque la solicitud ya no esté en revisión");
  const m = u(readFileSync(M, "utf8"));
  if (!m.includes("'tolatino_app' in (session_user, current_user) and new.verified") || !m.includes("v.decided_at = now()") || !m.includes("create trigger business_sello_antes before insert or update of verified on business_stats_cache"))
    falla(G, M, 0, "la base deja al rol de la app dar el sello sin su solicitud aprobada en la misma transacción");
  if (!m.includes("'tolatino_app' in (session_user, current_user) and new.status = 'ok'") || !m.includes('new.checks @> \'{"existe": true, "representa": true, "coincide": true}\'::jsonb'))
    falla(G, M, 0, "la base deja aprobar una solicitud sin las tres comprobaciones");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && x > "1221_z")) if (/drop trigger[^;]*(business_sello_antes|verification_requests_tres)|function (business_sello_antes|verification_requests_tres)\(/i.test(readFileSync(`${DM}/${f}`, "utf8").replace(/--.*$/gm, "")))
    falla(G, `${DM}/${f}`, 0, "una migración posterior quita o cambia la regla del sello");
}
