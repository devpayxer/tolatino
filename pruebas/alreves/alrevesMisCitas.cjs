// Prueba al revés del guardián misCitasSoloLoMio (E-6 · 1250): cada caso quita una de las reglas de «Mis citas», y el guardián lo dice con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'misCitasSoloLoMio';
const TA = 'apps/web/lib/trabajo-aprobado.ts', M = 'packages/db/migrations/1250_mis_citas.sql', R = 'apps/web/lib/citas-quien-regla.ts', L = 'apps/web/lib/citas-quien.ts', F = 'apps/web/lib/citas-flujo.ts', A = 'apps/web/app/panel/acciones-mias.ts', PE = 'apps/web/lib/equipo-permisos.ts', EP = 'apps/web/lib/equipo-partes.ts';
const casos = [
  [R, " and 'own' = any(e.partes)", '', 'la regla de quién decide una cita'],
  [R, "'{ord}') then 'todo'", "'{ord,own}') then 'todo'", 'la regla de quién decide una cita'],
  [R, ' and e.user_id = $2::uuid', '', 'la regla de quién decide una cita'],
  [R, '"listo", "nadie"]', '"listo", "nadie", "terminada"]', 'son seis'],
  [F, 'if (q !== "todo" && !(q === "mia" && PASOS_SUYOS.has(paso))) return no(', 'if (q === null) return no(', 'cobra antes de mirar'],
  [F, 'const quien = actorId ? await quienCita(c, negocio, actorId, o) : "todo";', 'const quien = "todo" as string | null;', 'con ella ya bloqueada'],
  [F, 'if (!PASOS_SUYOS.has(paso)) return no("Eso', 'if (!paso) return no("Eso', 'con ella ya bloqueada'],
  [L, "and e.user_id = $2::uuid and 'own' = any(e.partes)\n  join cities", "\n  join cities", 'usan la misma regla'],
  [L, '${COLS} ${MIAS} and o.status = \'done\'', '${COLS} from operations o where o.status = \'done\'', 'salen de la misma consulta'],
  [L, "coalesce(o.duration_min, 30) as dur,", "coalesce(o.duration_min, 30) as dur, o.total_cents as total,", 'toca dinero'],
  [L, "case when o.status = 'confirmed' then u.phone end as tel", 'u.phone as tel', 'solo con la cita viva'],
  [L, 'casa = r.viva && r.dom ?', 'casa = r.dom ?', 'la dirección sale solo'],
  [L, 'nota: reservado ? null : r.nota', 'nota: r.nota', 'sale lo que el cliente escribió'],
  [L, " and o.done_at > now() - interval '${DIAS_TERMINADA} days'", '', 'se quedan para siempre'],
  [TA, "select l.title->>'es' as es,", "select l.title->>'es' as es, l.line_total_cents as tot,", 'algo más que su nombre'],
  [TA, "and l.decision = 'ok' ", '', 'que el cliente no aprobó'],
  [L, 'r.viva && !reservado ? await trabajoAprobado(r.id) : []', 'await trabajoAprobado(r.id)', 'solo con la cita viva'],
  [A, 'accesoPanel(id, "own")', 'accesoPanel(id, "")', 'pide la parte'],
  [A, 'insert into audit_entries', 'insert into otra_cosa', 'no queda en la auditoría'],
  [A, /accesoPanel\(id, "own"\)(?![\s\S]*accesoPanel)/, 'accesoPanel(id, "")', 'miCitaLlamar: marcar una cita suya pide la parte'],
  [A, /insert into audit_entries(?![\s\S]*insert into audit_entries)/, 'insert into otra_cosa', 'miCitaLlamar: lo que marca no queda en la auditoría'],
  ['apps/web/lib/no-pude-entrar.ts', ' || !(await quienCita(c, negocio, actorId, o))', '', 'da el teléfono de una cita que no lleva'],
  [L, 'ausente = avisado ?', 'ausente = false ?', 'el botón no tiene salida'],
  ['apps/web/app/panel/MisCitas.tsx', 'x.ausente && !c.d.soloVer ? noPudeEntrar(', 'false ? noPudeEntrar(', 'no deja darlos'],
  [L, 'if (!PASOS_SUYOS.has(paso)) return {', 'if (!paso) return {', 'llega hasta la cita'],
  [L, 'if (x.nadie) ok = await avisarNadie(', 'if (!x) ok = await avisarNadie(', 'sin que el dueño sepa'],
  [PE, 'return sinRepetir([...new Set(x as Parte[])].sort());', 'return [...new Set(x as Parte[])].sort();', 'salta la espera'],
  [PE, 'x.every((k) => cubre(yo, k))', 'x.every((k) => yo.includes("all") || yo.includes(k))', 'no puede dar «Mis citas»'],
  [EP, 'partes.filter((k) => k !== "own") : partes', '[...partes] : partes', 'salta la espera'],
  [M, "where e.member_id = old.member_id and 'own' = any(e.partes)", 'where false', 'saldría como nueva'],
  [M, 'do update set v = cita_avisos_cola.v + 1', 'do nothing', 'mientras se avisa se pierde'],
  [M, 'after update of status, member_id, scheduled_at on operations', 'after update of status on operations', 'no avisa a quien la atiende'],
  [M, 'create trigger operations_mis_citas_nace after insert', 'create trigger operations_mis_citas_nace before delete', 'nace confirmada no avisa'],
  [L, 'set intentos = intentos + 1 where', 'set intentos = intentos + 1, desde = now() where', 'repite los que sí salieron'],
  [L, ' && !(x.estado === "confirmed" && d.uid === x.sigue)', '', 'a quien la sigue atendiendo'],
  [M, 'if exists (select 1 from cita_avisos_cola q where q.operation_id = new.id) or ', 'if ', 'mientras se avisa se pierde'],
  [L, 'unaVez: `mia:', 'ref2: `mia:', 'se repite'],
  [L, 'operation_id = $1::bigint and v = $2`', 'operation_id = $1::bigint and $2 > 0`', 'mientras se avisa se pierde'],
  [L, 'clienteReservado(x.cat, x.subs) || !x.svc.es', '!x.svc.es', 'dice para qué es'],
  [M, '"{dia} a las {hora}: {servicio}."', '"{cliente}, {dia} a las {hora}: {servicio}."', 'llevan al cliente'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: RZ, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stdout) + String(e.stderr); } };
let bien = 0;
const base = correr(); if (base) { console.log('  ✗ el guardián ya estaba rojo antes de empezar\n' + base.slice(0, 600)); process.exit(1); }
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(RZ, f), orig = fs.readFileSync(ruta, 'utf8'), roto = orig.replace(a, typeof a === 'string' ? () => b : b);
  if (roto === orig) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${String(a).slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, roto);
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const linea = r.split('\n').find((x) => x.includes(`[${G}]`) && x.includes(msg));
  if (linea) { bien++; console.log(`  ✓ ${path.basename(f)}: ${String(a).trim().slice(0, 60).replace(/\n/g, ' ')} → ${msg}`); } else console.log(`  ✗ ${path.basename(f)}: ${String(a).slice(0, 80)} → no lo dijo con «${msg}»\n${r.slice(0, 400)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(RZ, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
