// Prueba al revés del guardián avisosDelEquipo (Equipo E-3): cada caso quita una de las reglas de a quién le llega un aviso del negocio, y el guardián tiene que decirlo con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'avisosDelEquipo';
const AV = 'apps/web/lib/avisos.ts', CO = 'apps/web/lib/push/cola.ts', SM = 'apps/web/lib/sms/index.ts', RU = 'apps/web/app/(cascara)/app/aviso/[id]/route.ts', AC = 'apps/web/app/panel/acciones.ts', PN = 'apps/web/lib/panel.ts', MI = 'packages/db/migrations/1242_avisos_del_equipo.sql', MA = 'packages/db/migrations/1354_aviso_del_dueno_suspendido.sql';
const casos = [
  [MA, ' and e.viva)', ')', 'lo atienden los demás'],
  [MA, "m.kind = 'owner' and m.status", 'm.status', 'lo del dueño con la cuenta suspendida'],
  [MA, 'partes, true as viva from equipo_hoy', 'panel_access as partes, true as viva from business_members', 'el equipo de hoy (equipo_hoy)'],
  [MA, "q.kind = 'owner' or (t.biz_parte is not null and q.partes && array['all', t.biz_parte]) as puede", 'true as puede', 'la dueña, o quien tiene la parte'],
  [MA, "(e.kind <> 'renter' and not (e.suyo and s.hay))", 'true', 'lo que lleva alguien, a esa persona y a la dueña'],
  [MA, 'p.member_id = e.member_id and p.pref = e.pref and p.off', 'p.pref = e.pref and p.off', 'lo que apagó ESA persona'],
  ['packages/db/migrations/1252_aviso_delicado_con_su_parte.sql', 'select 1 from equipo_hoy e join notif_templates t on t.key = p_tpl', 'select 1 from (select id as member_id, kind, panel_access as partes from business_members) e join notif_templates t on t.key = p_tpl', 'aviso_vive: sigue en el equipo'],
  [MI, "'evt_aprobado', 'evt_revision'", "'evt_aprobado', 'evt_bloqueado', 'evt_revision'", 'solo la dueña (sin biz_parte)'],
  [AV, 'from avisos_equipo($1, $2, $3, $4, $5::uuid)', "from (select user_id, id as member_id, true as duena, true as asignada, false as fuera from business_members where business_id = $1 and kind = 'owner') x", 'avisarNegocio reparte con avisos_equipo'],
  [AV, 'equipo: { member: u.member, sms: u.sms, fuera: u.fuera }', 'equipo: { member: u.member, sms: true, fuera: false }', 'por cuál persona llegó'],
  [AV, 'o.grupo?.actores ?? null, eq?.member ?? null]', 'o.grupo?.actores ?? null, null]', 'avisar guarda member_id'],
  [AV, '"apagado" : eq?.fuera ? "turno" : quiet ? "silencio" : r.pn', '"apagado" : quiet ? "silencio" : r.pn', 'fuera de su turno no suena'],
  [AV, '`(n.member_id is null or aviso_vive(n.member_id, n.tpl))`', '`true`', 'AVISO_SUYO es la regla de la base'],
  [AV, 'n.id < $2::bigint) and ${AVISO_SUYO} and', 'n.id < $2::bigint) and', 'misAvisos: mira que'],
  [AV, 'not n.held_digest and ${AVISO_SUYO} and', 'not n.held_digest and', 'noLeidos: mira que'],
  ['packages/db/migrations/1252_aviso_delicado_con_su_parte.sql', "in ('biz_sal_compa', 'biz_del_compa')", "in ('biz_sal_compa')", 'no lo ve quien lleva esa parte'],
  [AV, 'n.user_id = $1 and ${AVISO_SUYO} returning', 'n.user_id = $1 returning', 'abrirAviso: mira que'],
  [AV, "when not aviso_vive(n.member_id, n.tpl) then 'apagado' ", '', 'el SMS de respaldo mira'],
  [RU, 'and ${AVISO_SUYO} returning', 'returning', 'abrir el aviso desde el teléfono'],
  [CO, ' and not aviso_vive(member_id, tpl)', '', 'lo que ya no es suyo no entra a la cola'],
  [CO, 'if (!f.suyo) return', 'if (false) return', 'al enviar se vuelve a mirar'],
  [SM, 'if (pr && !suyo) return cerrar(', 'if (false) return cerrar(', 'el SMS que esperaba no sale'],
  [SM, 'suyo = !(await ajeno(id));', 'suyo = !(await ajeno(id).catch(() => false));', 'nunca sale por las dudas'],
  [SM, 'not aviso_vive(n.member_id, n.tpl) limit 1', 'false limit 1', 'ajeno mira aviso_vive'],
  [AC, 'from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid order by', 'from equipo_hoy e where e.business_id = $1 order by', 'solo la fila de quien actúa'],
  [AC, 'if (parte && !abreGrupo(a.partes, pref as keyof typeof GRUPOS_AVISO)) return no(', 'if (false) return no(', 'solo un grupo de una parte que tiene'],
  [PN, 'where p.member_id = (select e.member_id from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid', 'where p.member_id = (select e.member_id from equipo_hoy e where e.business_id = $1', 'lo que apagó quien mira'],
];
let bien = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: RZ, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(RZ, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar tiene que estar una vez en ${f}: ${a.slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let L; try { L = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = L.find((x) => x.includes(msg)); if (l) bien++;
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 170) : ' → ' + (L[0] ?? 'el guardián no falló').trim().slice(0, 170)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(RZ, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
