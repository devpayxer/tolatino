// 23 dic (Seguridad · S-29) · Guardián fotoPuestaUnaVez: la foto que sostiene un cobro es nueva, de quien la manda, y se pone una sola vez.
//   (1) tomarFotoNueva (lib/foto-nueva.ts) toma la fila de la foto en su propia consulta y después la lee: de quien la manda, sin poner, visible, de las últimas 24 horas, sin daño y sin puesto.
//   (2) pesarUna (lib/pesar.ts), por donde pesa Mercados, la usa antes de escribir; sin foto nueva solo vale la que ya tiene esa misma línea.   (3) El daño de una renta, dentro de la transacción y antes de anotarlo.
//   (4) Todo el que cambia el dueño de una foto (owner_kind u owner_id) parte de una sin poner: de quien la subió ('user') o de su espera ('pendiente', 'mandao').
//   (5) La base no deja cambiar de dueño la de una línea, la de un estimado ni la de un daño (media_foto_puesta).
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesFotoPuesta.cjs. Lo que pasa de verdad: pruebas/e2e/foto-puesta.cjs.
const G = "fotoPuestaUnaVez";
export const NOMBRE = G;
const W = "apps/web/", F = `${W}lib/foto-nueva.ts`, ME = `${W}lib/mercado.ts`, PE = `${W}lib/pesar.ts`, RE = `${W}lib/rentas.ts`, S = "packages/db/migrations/0692_foto_puesta_una_vez.sql";
// Quien cambia un dueño sin partir de 'user': la foto que espera a su mensaje, a su Mandao o a su reclamo (la acción la toma antes, con candado).
const ESPERA = { [`${W}lib/mensajes.ts`]: "owner_id = 'pendiente'", [`${W}lib/mensajes-vecinos.ts`]: "owner_id = 'pendiente'", [`${W}lib/mandao-cliente.ts`]: "owner_kind = 'delivery' and owner_id = 'mandao'",
  [`${W}lib/mandao-barrido.ts`]: "m.owner_kind = 'delivery' and m.owner_id = 'mandao'", [`${W}app/(app)/recuperar/acciones.ts`]: "where id = $1::uuid" };

export function fotoPuestaUnaVez({ existsSync, falla, sinComent, archivos, ultimaFn, readFileSync }) {
  for (const f of [F, ME, PE, RE, S]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla de las fotos que sostienen un cobro");
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  // (1)
  const t = fn(sinComent(F), "tomarFotoNueva");
  if (!orden(t, "await c.query(`select 1 from media where id = $1::uuid for update`, [foto]);", "return !!(await c.query(")) falla(G, F, 0, "tomarFotoNueva: primero toma la fila de la foto, en su propia consulta, y después la lee");
  for (const x of ["m.uploaded_by = $2::uuid", "m.owner_kind = 'user'", "m.status = 'visible'", "m.purged_at is null", "m.created_at > now() - interval '24 hours'", "not exists (select 1 from rentals r where r.damage_photo = m.id or r.said_photo = m.id)", "not foto_de_un_puesto(m.id)"])
    if (!t.includes(x)) falla(G, F, 0, `tomarFotoNueva: la foto es de quien la manda, sin poner, visible y de las últimas 24 horas (${x})`);
  // (2)
  const p = fn(sinComent(PE), "pesarUna"), pl = fn(sinComent(ME), "pesarLinea");
  if (!pl.includes("const p = await pesarUna(c, { op: o.id, linea, lb, foto, actor: actorId });") || /weigh_photo_id|update media/.test(pl)) falla(G, ME, 0, "pesarLinea pesa por pesarUna (lib/pesar.ts), nunca aparte");
  if (!/where l\.id = \$1::bigint and l\.weigh_photo_id = \$2::uuid and m\.owner_kind = 'line' and m\.owner_id = l\.id::text and m\.uploaded_by = \$3::uuid/.test(p)) falla(G, PE, 0, "pesarUna: sin foto nueva solo vale la que ya tiene esa misma línea");
  if (!orden(p, "if (!suya) {", "if (!(await tomarFotoNueva(c, x.foto, x.actor))) return no(", "update media set owner_kind = 'line'", "update operation_lines set weight_final")) falla(G, PE, 0, "pesarUna: una foto nueva pasa por tomarFotoNueva antes de guardar el peso");
  // (3)
  if (!/const ok = await tx\(async \(c\) => \{\s*if \(dano && !\(await tomarFotoNueva\(c, dano\.foto, actorId\)\)\) return "foto" as const;[\s\S]{0,200}?update rentals set status = 'back'/.test(fn(sinComent(RE), "rentaNegocio"))
    || !/if \(ok === "foto"\) return no\(/.test(fn(sinComent(RE), "rentaNegocio"))) falla(G, RE, 0, "el daño de una renta toma una foto nueva dentro de la transacción, antes de anotarlo");
  // (4)
  for (const f of archivos.filter((x) => /^(apps\/web|services|packages)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    if (!readFileSync(f, "utf8").includes("update media")) continue;
    for (const m of sinComent(f).matchAll(/update media\b[^`]*/g)) {
      const q = m[0], w = q.indexOf(" where") < 0 ? q.search(/\n\s*where/) : q.search(/\swhere\b/), set = w < 0 ? q : q.slice(0, w), donde = w < 0 ? "" : q.slice(w);
      if (!/\bset\b[\s\S]*\bowner_(?:kind|id)\s*=/.test(set.replace(/case when [\s\S]*? end/g, ""))) continue;
      if (ESPERA[f] && q.includes(ESPERA[f])) continue;
      if (!/owner_kind = 'user'/.test(donde) || /owner_kind (?:in \(|= any)/.test(donde)) falla(G, f, 0, "cambia el dueño de una foto sin partir de una que nadie ha puesto (owner_kind = 'user')");
    }
  }
  // (5)
  const b = ultimaFn("media_foto_puesta"), s = readFileSync(S, "utf8").replace(/--[^\n]*/g, "");
  if (!b.includes("old.owner_kind in ('line', 'estimate_line') or exists (select 1 from rentals r where r.damage_photo = old.id or r.said_photo = old.id)") || !/raise exception [^;]*hint = 'foto_puesta'/.test(b)
    || !/before update of owner_kind, owner_id on media for each row\s+when \(new\.owner_kind is distinct from old\.owner_kind or \(old\.owner_kind <> 'user' and new\.owner_id is distinct from old\.owner_id\)\) execute function media_foto_puesta\(\)/.test(s))
    falla(G, S, 0, "la base no deja cambiar de dueño la foto de una línea, de un estimado ni de un daño");
}
