// Prueba al revés de proSalidas (23 dic, Profesionales · PR-1; guardianes/fragmentos/pro-salidas.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/pro-salidas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'proSalidas', L = 'apps/web/lib/', P = 'apps/web/lib/pro-comun.ts', T = 'apps/web/lib/total-escrito.ts', PA = 'apps/web/app/panel/Citas.tsx', V = 'apps/web/lib/citas-pro.ts', M = 'apps/web/lib/mensajes.ts', FL = 'apps/web/lib/citas-flujo.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [P, 'return { credit, total: fee - credit + gov };', 'return { credit, total: fee + gov };', 'el total por escrito es honorario'],
  [T, '= totalPro(o.det, fee, gov);', '= { credit: 0, total: fee + gov };', 'el total sale de una sola cuenta'],
  [PA, 'T = totalPro(p.det, fee, gov)', 'T = { credit: 0, total: fee + gov }', 'el total sale de una sola cuenta'],
  [P, 's.unit === "caso" && !!kind && ABOGADO.includes(kind)', 's.unit === "caso"', 'solo un abogado'],
  [T, '      if (!Object.hasOwn(MOT_CAMBIO, String(f?.motivo ?? ""))) return no("Di por qué cambia el precio.", "Say why the price changes.");\n', '', 'pide motivo y lleva escrito'],
  [T, 'JSON.stringify([...kept, ...extras])', 'JSON.stringify(extras)', 'pide motivo y lleva escrito'],
  [T, 'else if (!cambia) await c.query(', 'else await c.query(', 'mandar un cambio no toca'],
  [T, '      if (cambio) {\n        await ev(c, o.id, "change_declined"', '      if (false) {\n        await ev(c, o.id, "change_declined"', 'decir que no a un cambio'],
  [T, 'if (o.detail === "hired") { //', 'if (false) { //', 'un cambio que vence no cierra'],
  [T, 'i < t.kept || (Array', '(Array', 'lo que ya había aceptado sigue'],
  [T, 'if (t.version !== Math.round(Number(version))) return no(', 'if (!version) return no(', 'se acepta la versión que se vio'],
  [T, '    if (t.vencido) return no("Este total venció. Pídele uno nuevo a la oficina.", "This total expired. Ask the office for a new one.");\n', '', 'se acepta la versión que se vio'],
  [T, '    if (cambio) return no("Tienes', '    if (false) return no("Tienes', 'terminar exige un total aceptado'],
  [T, 'if (!conf || d !== "hired") return paso', 'if (!conf) return paso', 'terminar exige un total aceptado'],
  [T, '      if (!o.paso_hora) return no("Todavía no es la hora de la consulta.", "It is not time for the consultation yet.");\n', '', 'sale desde su hora'],
  [T, 'and o.kind = \'appointment\' and o.details->>\'rubro\' = \'pro\'`, [numero, id]', 'and o.kind = \'appointment\'`, [numero, id]', 'toda acción toma el candado'],
  [T, '  await c.query(`select pg_advisory_xact_lock(hashtext(\'cita:\' || $1))`, [z.biz]);\n', '', 'toda acción toma el candado'],
  [T, '  await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);\n', '', 'toda acción toma el candado'],
  [T, '        await c.query(`select pg_advisory_xact_lock(hashtext(\'cita:\' || $1))`, [biz]);\n', '', 'el barrido trabaja cita por cita'],
  [T, '      await retirarMandado(c, o.id);\n      await cerrar(c, o.id, "sintotal"', '      await cerrar(c, o.id, "sintotal"', '«cerrar sin total» retira'],
  [T, '      await retirarMandado(c, o.id);\n      await cerrar(c, o.id, "sinterminar"', '      await cerrar(c, o.id, "sinterminar"', '«no puedo seguir» retira'],
  [T, '    await retirarMandado(c, o.id, d === "quote" ? "declined" : "superseded");\n', '', '«cierra el cliente» retira'],
  [T, 'if (o.renueva && !o.partes) return NO_PARTE;', '', 'reabrir exige su plazo'],
  [T, '      if (!o.si_estuve) return no("Pasó el tiempo para decirlo.", "The time to say so has passed.");\n', '', 'reabrir exige su plazo'],
  [V, 'x.fecha ? cifrar(x.fecha) : null', 'x.fecha ?? null', 'la fecha cifrada'],
  [T, '; copia?: boolean };', '; copia?: boolean; motivo?: string };', 'la cita no guarda el motivo'],
  [T, '"usuario" in quien && p.m === "notomar" ? null : p.m', 'p.m', 'no se le enseña al cliente'],
  [V, 'near_enc = excluded.near_enc, purge_at = null', 'near_enc = excluded.near_enc', 'otra vez por purgar'],
  [FL, 'near_enc = null, close_code = null', 'near_enc = null', 'se borran con la nota'],
  [M, 'o.details->>\'rubro\' = \'pro\' and persona_recibe(o.user_id) and', 'persona_recibe(o.user_id) and', 'la oficina escribe primero'],
  [M, 'where chat_threads.blocked_at is null', '', 'la oficina escribe primero'],
  [FL, "and coalesce(p.reason, '') not in ('nino', 'fe', 'casa', 'otro')", "and p.reason not in ('nino', 'fe', 'casa', 'otro')", 'aunque el cliente no haya marcado'],
  [T, '!Object.hasOwn(MOT_OFICINA, String(x.m))', '!(x.m in MOT_OFICINA)', 'los motivos son solo los de la lista'],
  [L + 'resenas.ts', "and not (o.details->>'disputa'", "and not (o.details->>'nada'", 'no da reseña verificada'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
