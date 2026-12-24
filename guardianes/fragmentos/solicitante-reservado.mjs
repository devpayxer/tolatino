// 23 dic · Seguridad · S-42 · Guardián solicitanteReservado (datos personales): quien aplicó a una vacante y el carro que alguien da a cambio.
//   (1) toda consulta de apps/web a job_applications que traiga nombre, teléfono o nota es de la propia persona (user_id = $n) o los trae por SOLICITANTE_SQL,
//       y cada una de esas sale por paraNegocio (lib/solicitante.ts); jobs.ts no arma esas columnas por otro lado;
//   (2) la regla: el plazo en un solo sitio, sus fechas, la vista del equipo y lo que queda vacío;
//   (3) contestar o republicar no reabre lo vencido, y editar una vacante cubierta no mueve su fecha;
//   (4) el carro a cambio llega al panel por TRADE_SQL y tradeNeg, y no va en el aviso; la nota de la visita no va a la vista del equipo.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesSolicitante.cjs. Prueba: pruebas/e2e/solicitante-reservado.cjs.
import { createRequire } from "node:module";
const G = "solicitanteReservado";
export const NOMBRE = G;
const una = (t) => t.replace(/\s+/g, " ");

export function solicitanteReservado({ readFileSync, existsSync, archivos, falla, sinComent }) {
  const L = "apps/web/lib/", S = `${L}solicitante.ts`, J = `${L}jobs.ts`, V = `${L}visitas-inm.ts`, P = "apps/web/app/panel/JobsPanel.tsx";
  for (const f of [S, J, V, P]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de lo que recibe el negocio de quien aplica");
  const ts = createRequire(import.meta.url)("typescript");

  // (1) La clase: cada texto con SQL de los archivos que nombran la tabla.
  let vistas = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && x !== S && existsSync(x))) {
    const t = readFileSync(f, "utf8");
    if (!/job_applications|SOLICITANTE_SQL/.test(t)) continue;
    const sf = ts.createSourceFile(f, t, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), textos = [];
    const anda = (n) => { if (ts.isTemplateExpression(n) || ts.isStringLiteralLike(n)) textos.push([una(n.getText(sf).replace(/--[^\n]*/g, "")), sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1]); else ts.forEachChild(n, anda); };
    anda(sf);
    const RE = /\bjob_applications(?: (?:as )?(?!(?:where|set|join|left|inner|cross|on|order|group|limit|for|using|union|natural)\b)([a-z]\w*))?/gi, alias = new Set();
    for (const [q] of textos) for (const m of q.matchAll(RE)) if (m[1]) alias.add(m[1]);
    let usa = 0;
    for (const [q, linea] of textos) {
      usa += q.split("${SOLICITANTE_SQL}").length - 1;
      const ms = [...q.matchAll(RE)], aqui = new Set(ms.map((m) => m[1]).filter(Boolean));
      if (ms.length) vistas++;
      if (/^[`"']\s*insert into job_applications\b/i.test(q) && !/\breturning\b.*\b(name|phone|note|\*)/i.test(q)) continue;
      // Un alias sin tabla en este texto (un trozo de consulta en una constante) cuenta como de la tabla; si aquí es de otra tabla, no.
      const mios = [...alias].filter((a) => aqui.has(a) || !new RegExp(`\\b(?:from|join|update|into) [\\w.]+ (?:as )?${a}\\b|\\) (?:as )?${a}\\b`, "i").test(q));
      const trae = mios.some((a) => new RegExp(`\\b${a}\\.(?:name|phone|note|\\*)|\\b(?:to_jsonb?|row_to_json|json_agg|jsonb_agg)\\( ?${a}\\b`, "i").test(q))
        || (ms.some((m) => !m[1]) && /\b(?:select|returning)\b[^()]*?(?<![\w.])(?:name|phone|note|\*)(?![\w.])/i.test(q));
      const propia = mios.some((a) => new RegExp(`\\b${a}\\.user_id = \\$\\d`).test(q)) || (ms.some((m) => !m[1]) && /(?<![\w.])user_id = \$\d/.test(q));
      if (trae && !propia) falla(G, f, linea, "nombre, teléfono o nota de quien aplicó a una vacante sin pasar por SOLICITANTE_SQL y paraNegocio (lib/solicitante.ts)");
    }
    const sale = (sinComent(f).match(/\bparaNegocio\(/g) ?? []).length;
    if (usa > sale) falla(G, f, 0, `${usa} consulta(s) con SOLICITANTE_SQL y ${sale} salida(s) por paraNegocio: cada una sale por la regla`);
  }
  if (vistas < 10) falla(G, J, 0, `solo ${vistas} consultas a job_applications: el guardián no las está viendo`);

  const pide = (f, trozos) => { const t = una(sinComent(f)); for (const [x, msg] of trozos) if (!t.includes(x)) falla(G, f, 0, msg); return t; };
  // (2) La regla.
  pide(S, [
    ["export const SOLICITUD_DIAS = 30; export const PLAZO_SQL = \"interval '30 days'\";", "el plazo, en un solo sitio (SOLICITUD_DIAS, 30)"],
    ["when a.status = 'withdrawn' or a.cut_at is not null or a.created_at < j.published_at then '-infinity'::timestamptz", "retirada, cerrada por el equipo o de una ronda anterior: cerrada desde ya"],
    ["(a.cut_at is null and a.status in ('contact', 'interview') and count(*)", "la que cerró el equipo no cuenta como contratada (S-46)"],
    ["when a.status = 'not_selected' then coalesce(a.answered_at, '-infinity') when j.status in ('filled', 'removed') then j.updated_at end", "la fecha del cierre; si falta, lo más reservado"],
    ["export const VENCIDA_SQL = `coalesce(${CIERRE} <= now() - ${PLAZO_SQL}, false)`;", "vencida: cerrada hace más del plazo"],
    ["<= j.openings) as contratada", "contratada: solo si no son más que los puestos"],
    ["equipo = soloLectura(); if (!equipo && !r.vencida) return r;", "solo la viva o en plazo sale entera, y nunca en la vista del equipo"],
    ["return { ...r, name: contratada && !equipo ? r.name : inicial(r.name), phone: null, note: null };", "vencida o en la vista del equipo: nombre e inicial, sin teléfono ni nota"],
  ]);
  // (3) Lo vencido no se reabre.
  const j = pide(J, [
    ["${VENCIDA_SQL} as vencida from job_applications a", "contestar mira si la solicitud ya venció"],
    ["if (a.vencida) return no(", "una solicitud vencida no se contesta"],
    ["answered_at = case when status = 'not_selected' and $2 = 'not_selected' then answered_at else now() end", "repetir «no seleccionado» no mueve la fecha"],
    ["updated_at = case when status = 'filled' then updated_at else now() end", "editar una vacante cubierta no mueve su fecha"],
    ["updated_at = case when status = 'filled' and $2 then updated_at else now() end where id = $1::bigint`, [id, paso === \"quitar\"]", "quitar una vacante ya cubierta no mueve su fecha"],
    ["(status = 'filled' and updated_at <= now() - ${PLAZO_SQL}) then now() else published_at end", "republicar una cubierta hace más del plazo empieza otra ronda"],
  ]);
  // S-46 · Cerrada por el equipo: se corta lo abierto, nadie la contesta, no la reabre nadie y la persona no lee que la retiró ella.
  pide(J, [
    ["a.cut_at is null and a.status <> 'withdrawn' order by a.id for update) update job_applications a set cut_at = now()", "cortarSolicitudes marca todas las que el negocio podía ver"],
    ["status = case when v.abierta then 'withdrawn' else a.status end", "cortarSolicitudes cierra las abiertas"],
    ["a.status in ('sent', 'seen', 'contact', 'interview') as abierta", "abiertas son las cuatro que esperan algo"],
    ["`select ${ESTADO_SOL} as status, ci.timezone as tz", "contestar distingue la que cerró el equipo"],
    ['if (a.status === "cut") return no(', "una solicitud que cerró el equipo no se contesta"],
    ["await c.query(`select 1 from businesses where id = $1 for share`, [negocio]); const j = (await c.query", "quien aplica espera a que termine de frenarse el negocio"],
    ["where a.job_id = $1::bigint and a.user_id = $2 and not ${CORTADA_SQL} order by", "en la vacante que vuelve, la cerrada por el equipo no sale como retirada"],
    ["`select a.number, ${ESTADO_SOL} as status,", "la persona lee que ya no está disponible, no que la retiró"],
  ]);
  pide(`${L}mi-cuenta.ts`, [["j.title, ${ESTADO_SOL} as st,", "la lista de Empleos dice cerrada, no retirada"]]);
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const t = readFileSync(f, "utf8"); if (!t.includes("cut_at")) continue;
    if (/cut_at = (?!now\(\))/.test(t) || (f !== J && /cut_at = /.test(t))) falla(G, f, 0, "cut_at lo escribe solo cortarSolicitudes y no se vacía");
  }
  pide("apps/web/app/admin/acciones-negocios.ts", [["updated_at = case when status = 'filled' then updated_at else now() end where id = $1::bigint and business_id = $2`, [job, b.id,", "ocultar o mostrar una vacante cubierta no mueve su fecha"]]);
  if (/days'/.test(j.replace(/interval '(?:1|14) days?'/g, "")) && /interval '30 days'/.test(j)) falla(G, J, 0, "el plazo se escribe solo en lib/solicitante.ts");
  pide(P, [["...(a.phone ? [{ k: E2(\"TELÉFONO\", \"PHONE\")", "sin teléfono no hay fila vacía"], ["else if (a.st !== \"withdrawn\" && !a.vencida)", "vencida no ofrece contestar"]]);
  // (4) El carro a cambio.
  const v = pide(V, [
    ["const TRADE_SQL = `case when o.status in ('pending', 'change_proposed', 'confirmed') or coalesce(o.done_at, o.cancelled_at, case when o.status = 'declined' then o.answered_at end, (select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'vis_exp')) > now() - make_interval(days => ${cfgSql(\"vis_purga_dias\")}) then o.details->'trade_in' end`;", "el carro a cambio, con la visita viva y hasta vis_purga_dias de cerrarse"],
    ["const tradeNeg = (t: TradeIn | null) => (soloLectura() ? null : t ?? null);", "el carro a cambio no va a la vista del equipo"],
    ["return { ...v, trade: tradeNeg(u?.trade ?? null), nota:", "el detalle del panel lleva el carro por la regla"],
    ["nota: soloLectura() ? null : v.nota, cliente:", "la nota de la visita no va a la vista del equipo"],
    ['extra: { es: o.det.at_home ? " En su casa." : "", en: o.det.at_home ? " At their home." : "" } });', "el aviso al negocio no lleva el carro a cambio"],
  ]);
  const fila = v.slice(v.indexOf("const FILA = `"), v.indexOf("export type VisPanel"));
  if (!fila || /customer_note/.test(fila)) falla(G, V, 0, "la lista de visitas del panel no trae la nota");
  if ((v.match(/details->'trade_in'/g) ?? []).length !== 1) falla(G, V, 0, "el carro a cambio se lee de la base solo en TRADE_SQL");
  if ((v.match(/await db\(\)\.query<FilaVis>\(/g) ?? []).length !== (v.match(/\.rows\.map\(\(x\) => \(\{ \.\.\.x, trade: tradeNeg\(x\.trade\) \}\)\)/g) ?? []).length) falla(G, V, 0, "cada lista del panel lleva el carro por tradeNeg");
}
