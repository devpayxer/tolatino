// 22 dic (S-1, Belleza) · Guardián edadMinimaServidor: un servicio con edad mínima (subcategory_profiles.min_age: tatuajes y perforaciones) la hace cumplir el
// SERVIDOR, no la pantalla.
//   (1) edadMinima lee el perfil de la subcategoría del servicio; sin subcategoría, la de las del negocio; y nada con la categoría apagada;
//   (2) enviarCita la lee del servicio, rechaza la cita de un niño y la que no confirma la edad, y todo eso (con las preguntas y la foto obligatoria) va ANTES de
//       retener la tarjeta; lo que se confirmó queda en la cita (details.mayor) y las respuestas en customer_answers;
//       El negocio las ve en el detalle de la cita;
//   (3) la base solo admite 0, 18 o 21, y tatuajes (BELL-32) y perforaciones (BELL-34) se cargan con 18.
//   (4) Belleza no pregunta por la salud de nadie (alergias, embarazo, medicinas, piel, dieta): la respuesta quedaría guardada en la cita. En su lugar, el aviso
//       fijo de la plantilla (service_templates.notice), que la reserva enseña y no guarda. Se decide con Doctores (S-3).
// Al revés: pruebas/alreves/alrevesEdadMinima.cjs. Prueba: pruebas/e2e/belleza-catalogo.cjs.
const G = "edadMinimaServidor";
export const NOMBRE = G;
const CS = "apps/web/lib/catalogo-sub.ts", CT = "apps/web/lib/citas.ts", M0 = "packages/db/migrations/0600_belleza_formas_y_edad.sql", J = "packages/db/catalogo/belleza.json", DM = "packages/db/migrations";
const SALUD = /alerg|embaraz|amamant|cirug|m[eé]dic|irritad|irritaci|sensible|retin(ol|a)\b|[aá]cidos|lentes de contacto|coronas o carillas|alimentos|comidas|enfermedad|condici[oó]n de|allerg|pregnan|surgery/i;
const u = (t) => t.replace(/\s+/g, " ");

export function edadMinimaServidor({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  for (const f of [CS, CT, M0, J]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la edad mínima");
  const cs = u(sinComent(CS)), i0 = cs.indexOf("export async function edadMinima("), em = i0 < 0 ? "" : cs.slice(i0, cs.indexOf("export function respuestasDe(", i0));
  if (!em.includes("coalesce(max(greatest(t.age_min, case when i.subcategory_id is not null then (select sp.min_age from subcategory_profiles sp where sp.subcategory_id = i.subcategory_id) else (select case when i.name::text ~* '(tatua|tattoo|piercing|perforaci)' then max(sp.min_age) else min(sp.min_age) end from subcategory_profiles sp where sp.subcategory_id = any(n.subcategory_ids)) end)"))
    falla(G, CS, 0, "edadMinima no lee la edad del perfil del servicio de cada servicio y extra (o, sin subcategoría, la de las del negocio)");
  if (!em.includes("join categories k on k.id = n.category_id and k.catalog_on")) falla(G, CS, 0, "edadMinima pide edad con la categoría apagada: una categoría cargada no cambia nada hasta encenderse");
  const ct = u(sinComent(CT)), e = ct.slice(ct.indexOf("export async function enviarCita(")), ret = e.indexOf("pasarela.retener(");
  const antes = (t, msg) => { const i = e.indexOf(t); if (i < 0 || i > ret) falla(G, CT, 0, msg); };
  antes("edadMin = await edadMinima(negocio, [P.s.id, ...calc.al.map((a) => a.id)], c)", "enviarCita no lee la edad mínima del servicio y de sus extras antes de retener la tarjeta");
  antes('if (edadMin && para === "kid") { await c.query("rollback"); return no(', "enviarCita acepta la cita de un niño en un servicio con edad mínima (o lo mira después de retener la tarjeta)");
  antes('if (edadMin && f.mayor !== true) { await c.query("rollback"); return no(', "enviarCita no exige confirmar la edad (o lo mira después de retener la tarjeta)");
  antes('if (!R.ok) { await c.query("rollback"); return { ok: false, msg: R.msg }; }', "enviarCita no revisa las respuestas del cliente antes de retener la tarjeta");
  antes('if (A?.ask.fotos === "req" && !fotos.length) { await c.query("rollback"); return no(', "enviarCita no exige la foto obligatoria antes de retener la tarjeta");
  if (!e.includes("...(edadMin ? { mayor: edadMin } : {})")) falla(G, CT, 0, "la cita no guarda qué edad se confirmó (details.mayor)");
  const cp = u(sinComent("apps/web/lib/citas-panel.ts")), pc = u(sinComent("apps/web/app/panel/Citas.tsx"));
  if (!cp.includes('d.rubro === "auto" || r.resp?.length || (r.det as { mayor?: unknown }).mayor ? { mayor:') || !pc.includes("...o.respuestas.map((x) =>") || !pc.includes("...(o.mayor ? ["))
    falla(G, "apps/web/lib/citas-panel.ts", 0, "el negocio no ve en la cita lo que el cliente contestó ni la edad que confirmó");
  if (!e.includes("R.v ? JSON.stringify(R.v) : null]")) falla(G, CT, 0, "la cita no guarda las respuestas del cliente (customer_answers)");
  if (!u(readFileSync(M0, "utf8")).includes("add constraint subcategory_profiles_min_age_ok check (min_age in (0, 18, 21));")) falla(G, M0, 0, "la base admite cualquier edad mínima (0, 18 o 21)");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x))) if (/drop constraint (if exists )?subcategory_profiles_min_age_ok/i.test(readFileSync(`${DM}/${f}`, "utf8"))) falla(G, `${DM}/${f}`, 0, "quita el límite de la edad mínima");
  let L = [], D = {}; try { D = JSON.parse(readFileSync(J, "utf8")); L = D.subcategorias; } catch { falla(G, J, 0, "la lista de Belleza no es JSON"); }
  for (const s of ["NEG-BELL-32", "NEG-BELL-34"]) if (L.find((x) => x.id === s)?.edad_min !== 18) falla(G, J, 0, `${s} (tatuajes o perforaciones) se carga sin su edad mínima de 18`);
  // Todo lo que lleve preguntas, esté en la lista que esté (también lo apagado y lo que aún no tiene forma: si la gana, no trae una de salud).
  const T = [], anda = (o, s) => { if (!o || typeof o !== "object") return; if (o.key && (o.preguntas || o.fuera)) T.push([{ id: s }, o]); for (const v of Object.values(o)) anda(v, String(o.id ?? s)); };
  anda(D, "");
  for (const [s, t] of T) {
    for (const p of Array.isArray(t.preguntas) ? t.preguntas : []) if (SALUD.test(`${p.es} ${p.en}`)) falla(G, J, 0, `${s.id}/${t.key} pregunta por la salud del cliente («${p.es}»): va como aviso, sin guardar nada`);
    if (t.fuera?.preguntas_de_salud?.length && !t.fuera.aviso?.en) falla(G, J, 0, `${s.id}/${t.key} perdió su aviso de salud (fuera.aviso, ES y EN)`);
  }
  if (!cs.includes("then t.notice end as aviso")) falla(G, CS, 0, "la reserva no lee el aviso fijo de la plantilla");
}
