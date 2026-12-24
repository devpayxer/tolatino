// Prueba al revés de sancionLevantada (23 dic, ADM-4; guardianes/fragmentos/sancion-levantada.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/sancion-levantada.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'sancionLevantada', L = 'apps/web/lib/', AP = L + 'apelaciones.ts', AU = 'apps/web/app/admin/acciones-usuarios.ts', AC = 'apps/web/app/admin/acciones-confianza.ts',
  EV = L + 'evt-revision.ts', FR = L + 'fotos-revision.ts', MG = 'packages/db/migrations/1160_apelacion_de_lo_que_ya_volvio.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [AP, '  await c.query(`select 1 from users where id = $1::uuid for update`, [x.userId]);\n', '', 'toma la cuenta y sus sanciones antes'],
  [AU, '    const L = await levantarSanciones(c, { userId: u.id, staffId: s.id, motivo: m });', "    const L: { id: string; kind: Sancion }[] = (await c.query(`update sanctions set lifted_at = now(), lifted_by = $2 where target_id = $1 returning id::text, kind`, [u.id, s.id])).rows;", 'una sanción se levanta solo con levantarSanciones()'],
  [AU, '    if (!L.length && u.estado === "active")', "    await c.query(`update users set status = 'active' where id = $1 and status in ('muted', 'suspended', 'banned')`, [u.id]);\n    if (!L.length && u.estado === \"active\")", 'la cuenta vuelve a activa solo con'],
  [AU, 'await cerrarApelacionesDe(c, "sanction", L.map((x) => x.id), s.id, m)', '[]', 'cierra las apelaciones de esas sanciones'],
  [AU, '  if (r.ok && hecho) await avisarLevantada(hecho);\n', '', 'avisa a la persona después de guardar'],
  [EV, '      await cerrarApelacionesDe(c as PoolClient, "event", [id], s.id, MOTIVO_VOLVIO.es);', '', '«ocultarEvento» devuelve algo y no cierra'],
  [EV, '      await cerrarApelacionesDe(c as PoolClient, "evt_org", [negocio], s.id, MOTIVO_ORG_VOLVIO.es);', '', '«organizadorPaso» devuelve algo y no cierra'],
  [AC, '      await cerrarApelacionesDe(c, q.subject_kind, [q.subject_id], s.id, MOTIVO_VOLVIO.es);\n', '', '«decidirRepCom» devuelve algo y no cierra'],
  [FR, '      await cerrarPedidoDeRevision(c, f.id, null);\n', '', 'cierra su pedido de revisión'],
  [FR, '  if (accion === "lifted" && !enApelacion) await cerrarPedidoDeRevision(c, mediaId, staffId);\n', '', 'cierra su pedido de revisión'],
  [AP, '  if (accion === "upheld" && a.volvio) return { err: textoYaVolvio(E2) };\n', '', 'no «mantiene» lo que ya se levantó'],
  [AP, '      await levantarSanciones(c, { userId: a.uid,', '      await levantarOtra(c, { userId: a.uid,', 'levanta la sanción con levantarSanciones()'],
  [MG, "    if new.status = 'upheld' and apelado_ya_volvio(old.target_kind, old.target_id) then raise", "    if false then raise", 'la base rechaza «mantener»'],
  [MG, "    if new.decided_by is null and not (new.status = 'lifted' and apelado_ya_volvio(old.target_kind, old.target_id)) then raise", "    if new.decided_by is null and new.status <> 'lifted' then raise", 'la base solo deja sin decidor'],
  [MG, 'returns trigger language plpgsql security definer set search_path = public, pg_temp as', 'returns trigger language plpgsql as', 'corre como su dueño'],
  [AC, '    await tomarLoApelado(c, id);\n', '', 'toma lo apelado antes de abrir el caso'],
  [AP, '    await tomarCosa(c, k as Apelable, id, userId);', '', 'apelar toma lo apelado antes'],
  [AP, '    if (a.por_suya || a.suya) decide = null;\n', '', 'no firma la decisión'],
  [AP, "and s.target_kind = 'user' and s.target_id = $1::text and s.kind in ('adv', 'mute7', 'nopub', 'susp14', 'ban')\n  union all", "and s.target_kind = 'user' and s.kind in ('adv', 'mute7', 'nopub', 'susp14', 'ban')\n  union all", 'se abre solo a su dueño'],
  [AP, "where $2::text <> 'sanction' and a.user_id = $1::uuid and a.target_kind", "where $2::text <> 'sanction' and a.target_kind", 'se abre solo a su dueño'],
  [AP, "case when a.target_kind = 'media' then null else a.hidden_reason end", 'a.hidden_reason', 'el motivo copiado de una foto'],
  [AP, '  return (await armar(userId, F))[0] ?? pasadoDe(userId, k, id);', '  return (await armar(userId, F))[0] ?? null;', 'se puede abrir'],
  ['apps/web/app/admin/ColasComunidad.tsx', 'export const plantCom =', 'export const OTRA = "Tenía razón: no rompe las reglas";\nexport const plantCom =', 'viven solo en lib/motivos-plantilla.ts'],
  [L + 'avisos.ts', 'return punto && /[.!?…]\\s*$/.test(s) ? s.trimEnd() : s + punto;', 'return s + punto;', 'no pone un punto después'],
  // (7) S-66 · (8) nunca baja · (9) la cuenta borrada
  [AP, '  if (a.oculta_hoy) a.por_suya = true;\n', '', 'S-66 en el servidor'],
  [AP, '        and coalesce(cuenta_que_queda(apelado_oculto_por(target_kind, target_id)) <> cuenta_que_queda($2::uuid), true)\n', '', 'S-66 al cerrar por el caso'],
  [MG, "    if cuenta_que_queda(new.decided_by) = cuenta_que_queda(apelado_oculto_por(old.target_kind, old.target_id)) then raise", '    if false then raise', 'S-66 en la base'],
  [L + 'admin-colas.ts', 'const mia = sanciono || hoy;', 'const mia = sanciono;', 'S-66 en la ficha'],
  [AP, '  await ponerCuentaAlDia(c, s.userId);', "  if (s.kind !== \"adv\") await c.query(`update users set status = $2, status_reason = $3 where id = $1`, [s.userId, k.estado, s.motivo]);", 'lo pone solo ponerCuentaAlDia()'],
  [AP, '  await ponerCuentaAlDia(c, s.userId);', '', 'aplicarSancion deja la cuenta con la sanción más fuerte viva'],
  [AP, 'levanta ? FUERZA.slice(nivel(r.kind)) : FUERZA.slice(0, nivel(r.kind) + 1)', 'FUERZA', 'nunca baja de estado'],
  [L + 'datos/purgar.ts', '  await c.query(`select appeals_cerrar_de_cuenta($1::uuid)`, [cuenta]);\n', '', 'la purga cierra las apelaciones abiertas'],
  [MG, "(u.status = 'deleted' or u.delete_at <= now())", 'true', 'solo cierra sin decidir la apelación de una cuenta borrada'],
  [MG, '      new.decided_by := null; new.decided_at := null; new.decision_reason := null;\n      return new;', '      return new;', 'no lleva decidor, fecha ni motivo'],
  [MG, "  update queue_items set status = 'decided', decision = 'cuenta_borrada'", "  update queue_items set priority = 'normal', decision = 'cuenta_borrada'", 'sale también su caso de la cola'],
  // (10) el motivo de «Levantar» y el organizador
  [AP, 'lift_reason = $3, lift_reason_visible = true where', 'lift_reason = $3 where', 'marca su motivo como escrito para la persona'],
  [AP, 'case when s.lifted_at is not null and s.lift_reason_visible then s.lift_reason end as porque', 's.lift_reason as porque', 'con su marca (lift_reason_visible)'],
  ['packages/db/migrations/1164_motivo_de_levantar_visible.sql', 'boolean not null default false', 'boolean not null default true', 'los motivos de antes se quedan sin enseñar'],
  [AP, "   where $2::text = 'evt_org' and b.id = $3::text and exists", "   where $2::text = 'evt_org' and b.id = $3::text and b.id is not null or exists", 'se abre solo a su dueño, y si lo recibió'],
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
