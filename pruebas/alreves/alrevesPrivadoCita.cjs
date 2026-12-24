// Prueba al revés de loPrivadoDeLaCita, purgaPorRazon (la clase) y privacidadSalud (23 dic · Seguridad · S-36): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', G = 'loPrivadoDeLaCita', P = 'purgaPorRazon', S = 'privacidadSalud';
const CF = L + 'citas-flujo.ts', CP = L + 'citas-panel.ts', RE = L + 'resenas.ts', RF = L + 'resenas-filtro.ts', PC = 'apps/web/app/panel/Citas.tsx', NI = L + 'ninos-privado.ts', PA = L + 'paciente-cita.ts',
  RT = 'apps/web/app/(app)/n/[id]/Resenas.tsx', ES = 'apps/web/app/(app)/n/[id]/resena/Escribir.tsx', M = 'packages/db/migrations/1325_privado_de_la_cita_respuestas_idx.sql', MA = 'packages/db/mapa-de-datos.json';
const casos = [
  [P, CF, "coalesce(p.reason, '') not in ('nino', 'fe', 'casa', 'otro')\n", "p.reason not in ('nino', 'fe', 'casa', 'otro')\n", 'las citas sin motivo no se borran'],
  [P, CF, "coalesce(p.reason, 'destinatario') <> 'destinatario'", "p.reason <> 'destinatario'", '«<>» sobre una columna que admite nulo'],
  [P, NI, "p.reason in ('nino', 'fe', 'otro') and p.note_enc is not null", "p.reason != 'casa' and p.note_enc is not null", '«!=» en otra purga'],
  [P, CF, "where s.status = 'cancelled' and s.access is not null", "where s.status = 'cancelled' and s.pause_reason not in ('x') and s.access is not null", 'otra tabla, otra columna que admite nulo'],
  [P, CF, "where z.details->>'accesoNota' is not null and z.status", "where z.details->>'accesoNota' is not null and z.details->>'rubro' <> 'auto' and z.status", 'una clave de un json'],
  // S-121 · Pasada la cita, lo mismo con seguro que sin él.
  [G, CP, 'viva || z.gratis ? { es: corto(', 'true ? { es: corto(', 'el texto del precio delata'],
  [G, CP, '  if (r.salud && !r.viva) r.total = 0;\n', '', 'el total delata'],
  [G, CP, '(soloLectura() || !r.viva) && r.salud && e.kind === "declined"', 'soloLectura() && r.salud && e.kind === "declined"', 'no aceptaron su seguro'],
  [G, CP, '(soloLectura() || (!r.viva && e.kind === "accepted")) && r.salud', 'soloLectura() && r.salud', 'siguió sin seguro'],
  [G, L + 'datos/exportar.ts', "sum(case when ${DE_DOCTORES} then null else", 'sum(case when false then null else', 'trae el importe de una cita'],
  [G, L + 'datos/exportar.ts', 'case when not ${DE_DOCTORES} then o.discount_cents end', 'o.discount_cents', 'trae el importe de una cita'],
  [G, L + 'datos/exportar.ts', "= 'salud' or exists", "= 'medico' or exists", 'no sabe cuál cita es de Doctores'],
  [G, CF, 'patient_enc = null, patient_age = null, interp = false, reason = case', 'patient_age = null, interp = false, reason = case', 'el nombre del paciente se queda'],
  [G, CF, 'patient_age = null, interp = false, reason = case', 'patient_age = null, reason = case', 'que pidió intérprete se queda'],
  [G, CF, "reason = case when p.reason = 'destinatario' then p.reason end, purge_at", 'purge_at', 'el motivo se queda'],
  [G, CF, "(o.details - 'para' - 'seguro') ||", "(o.details - 'seguro') ||", '«para quién» se queda'],
  [G, CF, "and coalesce(o.scheduled_at, o.sent_at) < now() - make_interval(days => ${ESPERA_TOTAL_DIAS} + ${DIAS_PRIVADO})", 'and false', 'la que no se cierra no vence'],
  [G, CF, 'limit 500 for update of p, o skip locked', 'for update of p, o', 'sin tandas'],
  [G, CP, 'const viva = !soloLectura() && r.viva,', 'const viva = r.viva,', 'la vista del equipo ve el seguro'],
  [G, CP, 'const viva = !soloLectura() && r.viva,', 'const viva = !soloLectura(),', 'cerrada, el seguro sigue'],
  [G, CP, "o.status in ('pending', 'change_proposed', 'confirmed') as viva", "o.status in ('pending', 'change_proposed', 'confirmed', 'done') as viva", 'terminada cuenta como viva'],
  [G, CP, 'last4: seg?.last4 ?? null', 'last4: z.seguro?.last4 ?? null', 'los 4 últimos sin condición'],
  [G, CP, 'para: d.rubro === "salud" || d.rubro === "pro" ? "me" : d.para ?? "me",', 'para: d.para ?? "me",', '«para quién» por otro lado'],
  [G, PC, '...(s.para ? [{ k: E2("PARA", "FOR")', '...(true ? [{ k: E2("PARA", "FOR")', 'una fila vacía'],
  [G, RF, '["pago", "tot", "seg", "segOk"]', '["pago", "seg", "segOk"]', 'el total sale'],
  [G, RF, 'answers: answers as A, rec: [], sp };', 'answers: answers as A, rec: x.rec, sp };', 'los servicios salen'],
  [G, RE, 'filas.map((x) => tarjeta(x, false))', 'filas.map((x) => tarjeta(x, true))', 'la lista manda la reseña entera'],
  [G, RE, 'facts: w.facts, sp: v.sp,', 'facts: x.facts, sp: v.sp,', 'la tarjeta sin filtrar'],
  [G, RT, '  if (c.sp) {\n', '  if (c.sp) {\n    if (F.tot) f.push({ icon: "dollar", label: String(F.tot), color: BIEN });\n', 'la tarjeta pinta el total'],
  [G, ES, 'rec: reservada ? [] : ', 'rec: ', 'la vista previa promete los servicios'],
  [S, PA, 'cifrar(nombre)', 'Buffer.from(nombre)', 'el nombre sin cifrar'],
  [S, CP, '`select reason, note_enc, interp from op_private', '`select reason, note_enc, patient_enc, interp from op_private', 'otro archivo lee el nombre'],
  [G, M, "coalesce(reason, 'destinatario') <> 'destinatario'", 'reason is not null', 'el índice no es el del borrado'],
  ['purgaDentroDeJson', MA, 'trade_in,para,seguro,seguro.insurer', 'trade_in,para,seguro.insurer', 'al borrar la cuenta queda un resto del seguro'],
  ['purgaDentroDeJson', MA, 'trade_in,para,seguro,', 'trade_in,seguro,', 'al borrar la cuenta queda «para quién»'],
  ['purgaPorPadre', MA, '"patient_enc": "null", "patient_age"', '"patient_age"', 'al borrar la cuenta queda el nombre del paciente'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (g, f) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}] ${f}`)) ?? ''; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g, f); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${g} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
