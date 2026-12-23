// 23 dic (Hogar H-3) · Guardián declaradoNoEsVerificado: lo que un negocio de Hogar dice de sí mismo nunca sale como revisado por To'Latino.
//   (1) la base (confianza_de) solo da 'verificada' a una licencia o un registro con permiso_vigente; seguro, fianza y antecedentes, nunca;
//   (2) lo retirado o vencido deja de contar en la consulta (negocios_que_declaran), sin esperar a ninguna tarea;
//   (3) el filtro 'lic' sale de lo verificado, nunca de lo declarado, y nadie se los pone a mano;
//   (4) business_declarations y work_warranties se escriben solo en lib/confianza.ts (el negocio) y en la acción del equipo, y ninguna escribe licenses;
//   (5) el negocio no vuelve a declarar lo que el equipo retiró, y retirar pide permiso, ciudad, que no sea su negocio, motivo y auditoría;
//   (6) lo público no lleva número, monto ni fecha; y el alta no guarda «Con licencia» ni «Con seguro» como si fueran un hecho.
// Al revés: pruebas/alreves/alrevesHogarConfianza.cjs. Prueba: pruebas/e2e/hogar-confianza.cjs.
const G = "declaradoNoEsVerificado";
export const NOMBRE = G;
const DM = "packages/db/migrations", CF = "apps/web/lib/confianza.ts", AH = "apps/web/app/admin/acciones-confianza-hogar.ts", CC = "apps/web/lib/confianza-comun.ts", DT = "apps/web/lib/onb/datos.ts", PU = "apps/web/app/(app)/publica/acciones.ts";
const u = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");

export function declaradoNoEsVerificado({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [CF, AH, CC, DT, PU]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la confianza de Hogar");
  // La versión vigente de cada función es la de la última migración que la define.
  const M = readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort(), vigente = (n) => { for (const f of [...M].reverse()) { const t = readFileSync(`${DM}/${f}`, "utf8"), i = t.indexOf(`create or replace function ${n}(`); if (i >= 0) { const j = t.indexOf("\n$$", i); return [`${DM}/${f}`, u(t.slice(i, j < 0 ? undefined : j))]; } } return [DM, ""]; };
  const [f1, c1] = vigente("confianza_de"), [f2, c2] = vigente("negocios_que_declaran"), [f3, c3] = vigente("filtros_derivados");
  if (!c1.includes("case when k.tipo in ('licencia', 'registro') and permiso_vigente(b.id, k.key) then 'verificada' when") || c1.split("'verificada'").length !== 2) falla(G, f1, 0, "confianza_de da «verificada» sin una licencia o registro revisado por el equipo (permiso_vigente)");
  if (!c1.includes("returns table (business_id text, class text, tipo text, name jsonb, estado text)")) falla(G, f1, 0, "confianza_de devuelve más que el estado: ni número, ni monto, ni fecha salen a lo público");
  if (!c2.includes("d.status = 'on'") || !c2.includes("(d.expires_on is null or d.expires_on >= fecha_en_ciudad(b.city_id, now()))")) falla(G, f2, 0, "una declaración retirada o vencida sigue contando");
  if (!c3.includes("quita := quita || array['lic', 'seguro', 'garantia'];") || !/k\.tipo in \('licencia', 'registro'\) where s\.subcategory_id = any \(b\.subcategory_ids\) and permiso_vigente\(b\.id, k\.key\)\) then pone := pone \|\| 'lic'/.test(c3))
    falla(G, f3, 0, "el filtro de licencia de Hogar no sale solo de lo verificado por el equipo");
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x))) {
    if (f === CF || f === AH) continue;
    if (/(insert into|update|delete from) (business_declarations|work_warranties)\b/.test(sinComent(f))) falla(G, f, 0, "lo que declara un negocio se escribe solo en lib/confianza.ts o en la acción del equipo");
  }
  const cf = u(sinComent(CF)), ah = u(sinComent(AH));
  for (const [f, t] of [[CF, cf], [AH, ah]]) if (/(insert into|update|delete from) (licenses|license_\w+)\b/.test(t)) falla(G, f, 0, "declarar escribe una licencia: verificar es solo de la cola Licencias");
  if (!cf.includes('if (a?.status === "removed") return { no: "retirada" };')) falla(G, CF, 0, "el negocio vuelve a declarar lo que el equipo retiró");
  if (!cf.includes("where business_id = $1 and class = $2 and status = 'on'`, [negocio, String(clase)])")) falla(G, CF, 0, "dejar de declarar borra el retiro del equipo (solo lo que está en 'on')");
  if (!ah.includes('if (!s || !s.puede("neg", "editar")) return no(')) falla(G, AH, 0, "retirar una declaración sin el permiso neg:editar");
  if (!ah.includes("and (cardinality($3::text[]) = 0 or b.city_id = any($3::text[])) for update of d`, [id, negocio, s.cities])")) falla(G, AH, 0, "retirar una declaración fuera de la ciudad de quien actúa");
  if (!ah.includes("if (await esSuNegocio(c, s.id, negocio)) return")) falla(G, AH, 0, "el equipo decide sobre su propio negocio");
  if (!ah.includes("if (m.length < 3) return no(") || !ah.includes("await auditar(c, { actor: s.id,")) falla(G, AH, 0, "retirar una declaración sin motivo o sin auditoría");
  if (!u(sinComent(CC)).includes('"Verificada')) falla(G, CC, 0, "no encuentro la palabra de cada estado");
  if (/C\('Con licencia', 'Con licencia', 'Licensed'\), C\('Con seguro'/.test(readFileSync(DT, "utf8"))) falla(G, DT, 0, "el alta de Hogar vuelve a ofrecer «Con licencia» y «Con seguro» como un hecho");
  if (!sinComent(PU).includes('if (d.cat === "NEG-HOGAR") await confianzaDelAlta(c, slug, me.id, dv.cx);')) falla(G, PU, 0, "lo que marca en el alta no entra como declarado");
}
