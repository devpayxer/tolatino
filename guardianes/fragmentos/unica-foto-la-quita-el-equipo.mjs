// 23 dic (Confianza · pieza 3) · Guardián unicaFotoLaQuitaElEquipo: el equipo puede quitar la única foto de un negocio, y el dueño se entera.
//   (1) la cuenta va con el negocio bloqueado (la ficha 360 por hacer(); «Medios marcados», antes de tocar la foto);
//   (2) al quedar en cero sale UN aviso al dueño, después de la transacción;
//   (3) ni las acciones ni los botones vuelven a impedir quitar la última.
// Al revés: pruebas/alreves/alrevesVotosFoto.cjs. Prueba: pruebas/e2e/votos-y-foto.cjs.
const G = "unicaFotoLaQuitaElEquipo";
export const NOMBRE = G;
const AN = "apps/web/app/admin/acciones-negocios.ts", AC = "apps/web/app/admin/acciones-colas.ts", N = "apps/web/app/admin/N360.tsx", C = "apps/web/app/admin/Colas.tsx";
const u = (t) => t.replace(/\s+/g, " ");

export function unicaFotoLaQuitaElEquipo({ existsSync, falla, sinComent }) {
  for (const f of [AN, AC, N, C]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las fotos del negocio");
  const fn = (f, n) => { const t = u(sinComent(f)), i = t.indexOf(`export async function ${n}(`); return i < 0 ? "" : t.slice(i, t.indexOf("export async function ", i + 10)); };
  const foto = fn(AN, "foto"), med = fn(AC, "decidirMedios");
  if (!u(sinComent(AN)).replace("for no key update`", "for update`").includes("temp_closed_until from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`") || !foto.includes("await hacer(id, \"retirar\"")) falla(G, AN, 0, "la ficha 360 cuenta las fotos sin el negocio bloqueado");
  const k = med.indexOf("from businesses where id = $1 for update"), q = med.indexOf("from media where id = $1::uuid and rev_llave");
  if (k < 0 || q < 0 || k > q) falla(G, AC, 0, "«Medios marcados» no bloquea el negocio antes de tocar la foto");
  for (const [f, d, despues] of [[AN, foto, "if (res.ok && v) await avisarNegocio(id, \"biz_sin_fotos\""], [AC, med, "if (r !== \"ok\") return no(r);"]]) {
    const a = d.indexOf('avisarNegocio(id, "biz_sin_fotos"');
    if (a < 0 || d.indexOf(despues) < 0 || d.indexOf(despues) > a) falla(G, f, 0, "al quitar la última foto no se avisa al dueño después de guardar");
    if (/\bn <= 1\b|visibles? *<= *1\) return/.test(d)) falla(G, f, 0, "vuelve a impedir que el equipo quite la única foto");
  }
  if (!med.includes("if (quitada && ")) falla(G, AC, 0, "avisa aunque esta decisión no haya quitado la foto (dos quitas, dos avisos)");
  if (/vis\.length > 1 \?/.test(u(sinComent(N)))) falla(G, N, 0, "el botón de la ficha 360 esconde «Quitar» en la única foto");
  if (/off: unica\b/.test(u(sinComent(C)))) falla(G, C, 0, "el botón de «Medios marcados» se apaga en la única foto");
}
