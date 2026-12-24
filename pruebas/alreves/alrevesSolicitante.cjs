// Prueba al revés de solicitanteReservado (23 dic · Seguridad · S-42): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', G = 'solicitanteReservado';
const S = L + 'solicitante.ts', J = L + 'jobs.ts', V = L + 'visitas-inm.ts', P = 'apps/web/app/panel/JobsPanel.tsx', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', AN = L + 'admin-negocios.ts';
const casos = [
  // La clase: un lector hacia el negocio que no pasa por la regla.
  [J, '`a.id::text, a.number, ${SOLICITANTE_SQL}, a.experience', '`a.id::text, a.number, a.name, a.phone, a.note, a.experience', 'la lista del panel trae las columnas a mano'],
  [J, 'a.job_id::text as job, ${SOLICITANTE_SQL}, j.title', 'a.job_id::text as job, a.name, j.title', 'Hoy trae el nombre a mano'],
  [J, 'const x = paraNegocio(a); return', 'const x = a; return', 'la fila sale sin la regla'],
  [PG, 'select job_id::text as j from job_applications where id', 'select job_id::text as j, phone from job_applications where id', 'otra consulta del panel, sin alias'],
  [PG, 'select job_id::text as j from job_applications where id', 'select * from job_applications where id', 'todas las columnas'],
  [PG, 'select job_id::text as j from job_applications where id', 'select to_jsonb(z)::text as j from job_applications z where id', 'la fila entera en un json'],
  [AN, '(select count(*)::int from job_applications a where a.job_id = j.id) as apps', "(select string_agg(a.phone, ',') from job_applications a where a.job_id = j.id) as apps", 'otro archivo, dentro de una subconsulta'],
  [J, "    await c.query(`select 1 from businesses where id = $1 for share`, [negocio]);\n", '', 'espera a que termine de frenarse'],
  [J, 'a.user_id = $2 and not ${CORTADA_SQL} order by', 'a.user_id = $2 order by', 'no sale como retirada'],
  [L + 'novedades.ts', 'export async function ', 'export const zzPrueba = (n: string) => db().query(`select ja.note from job_applications as ja where ja.business_id = $1`, [n]);\nexport async function ', 'un lector nuevo en otro archivo'],
  // La regla.
  [S, 'SOLICITUD_DIAS = 30', 'SOLICITUD_DIAS = 300', 'otro plazo'],
  [S, "interval '30 days'", "interval '300 days'", 'otro plazo en la consulta'],
  [S, "a.status = 'withdrawn' or a.cut_at", 'a.cut_at', 'la retirada sigue saliendo'],
  [S, "coalesce(a.answered_at, '-infinity')", 'a.answered_at', 'sin fecha cuenta como viva'],
  [S, 'if (!equipo && !r.vencida) return r;', 'if (!r.vencida) return r;', 'la vista del equipo la recibe entera'],
  [S, 'phone: null, note: null }', 'phone: null }', 'la nota se queda'],
  [S, 'contratada && !equipo ? r.name', 'true ? r.name', 'el apellido se queda'],
  // Lo vencido no se reabre.
  [J, 'if (a.vencida) return no(', 'if (false) return no(', 'contestar reabre'],
  [J, "updated_at = case when status = 'filled' then updated_at else now() end", 'updated_at = now()', 'editar mueve la fecha'],
  [J, "case when status = 'filled' and $2 then updated_at else now() end", 'now()', 'quitarla mueve la fecha'],
  [J, "or (status = 'filled' and updated_at <= now() - ${PLAZO_SQL})", '', 'republicar reabre'],
  [P, '...(a.phone ? [{ k: E2("TELÉFONO", "PHONE")', '...(true ? [{ k: E2("TELÉFONO", "PHONE")', 'una fila vacía'],
  // Cerrada por el equipo (S-46).
  [S, 'a.cut_at is not null or ', '', 'el negocio sigue recibiendo los datos'],
  [S, "(a.cut_at is null and a.status in", '(a.status in', 'cuenta como contratada'],
  [J, "a.cut_at is null and a.status <> 'withdrawn' order", "a.cut_at is null and a.status in ('sent', 'seen') order", 'solo corta las nuevas'],
  [J, "status = case when v.abierta then 'withdrawn' else a.status end", 'status = a.status', 'la entrevista sigue en pie'],
  [J, 'if (a.status === "cut") return no(', 'if (false) return no(', 'el negocio la contesta'],
  [J, '`select a.number, ${ESTADO_SOL} as status,', '`select a.number, a.status,', 'la persona lee que la retiró'],
  [L + 'mi-cuenta.ts', 'j.title, ${ESTADO_SOL} as st', 'j.title, a.status as st', 'Empleos dice retirada'],
  [L + 'novedades.ts', 'export async function ', 'export const zzPrueba = (n: string) => db().query(`update job_applications set cut_at = null where business_id = $1`, [n]);\nexport async function ', 'otro archivo la reabre'],
  ['apps/web/app/admin/acciones-negocios.ts', "updated_at = case when status = 'filled' then updated_at else now() end where id", 'updated_at = now() where id', 'ocultar mueve la fecha'],
  // El carro a cambio.
  [V, '${TRADE_SQL} as trade, o.sent_at', "o.details->'trade_in' as trade, o.sent_at", 'la lista sin plazo'],
  [V, 'trade: tradeNeg(u?.trade ?? null), nota', 'nota', 'el detalle sin la regla'],
  [V, 'soloLectura() ? null : t ?? null', 't ?? null', 'la vista del equipo lo recibe'],
  [V, 'nota: soloLectura() ? null : v.nota, cliente', 'cliente', 'la nota va a la vista del equipo'],
  [V, 'coalesce((o.details->>\'at_home\')::boolean, false) as "enCasa",', 'coalesce((o.details->>\'at_home\')::boolean, false) as "enCasa", o.customer_note as nota,', 'la lista trae la nota'],
  [V, 'extra: { es: o.det.at_home ? " En su casa." : ""', 'extra: { es: o.det.trade_in ? ` ${(o.det.trade_in as TradeIn).model}` : ""', 'el aviso lleva el carro'],
  [V, "case when o.status = 'declined' then o.answered_at end,", 'o.updated_at,', 'la fecha que mueve el borrado de la nota'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (f) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}] ${f}`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(f); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
