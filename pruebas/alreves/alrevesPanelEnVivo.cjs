// Prueba al revés del guardián panelEnVivo (23 dic, A-2: el aviso del panel no lleva datos, no tumba un pedido y solo le llega a quien puede ver esa parte).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([panelEnVivo]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'panelEnVivo';
const M = 'packages/db/migrations/0568_panel_en_vivo.sql', L = 'apps/web/lib/panel-vivo.ts', RU = 'apps/web/app/api/panel/vivo/route.ts', P = 'apps/web/app/panel/[id]/[[...r]]/page.tsx';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (1) Solo negocio y parte.
  [M, "p_negocio || '|' || p_parte);", "p_negocio || '|' || p_parte || '|' || now()::text);", 'el aviso de la base lleva solo'],
  [M, "  perform panel_avisar_op(new.id, new.business_id, new.kind);\n", "  perform panel_avisar_op(new.id, new.business_id, new.kind);\n  perform pg_notify('panel', new.number);\n", 'el aviso de la base lleva solo'],
  [M, "perform panel_avisar(new.business_id, 'solicitudes');", "perform panel_avisar(new.business_id, new.reply::text);", 'recibe solo el id del negocio'],
  [M, "perform panel_avisar(p_negocio, 'encargos');", "perform panel_avisar(p_op::text, 'encargos');", 'recibe solo el id del negocio'],
  [M, "when 'shipment' then 'envios'", "when 'shipment' then 'otra'", 'panel_parte:'],
  // (2) Nunca tumba la escritura; el interruptor.
  [M, "  perform panel_avisar_op(new.id, new.business_id, new.kind);\n  return null;\nexception when others then\n  raise warning 'panel en vivo: sin aviso (%)', sqlstate;\n  return null;\n", "  perform panel_avisar_op(new.id, new.business_id, new.kind);\n  return null;\n", 'operations_panel_vivo: un fallo del aviso'],
  [M, "f.key = 'panel.en_vivo' and f.enabled) then return;", "f.key = 'panel.en_vivo') then return;", 'con el interruptor apagado la base no avisa'],
  [M, '  if pg_notification_queue_usage() > 0.5 then return; end if;\n', '', 'con la cola de avisos a la mitad'],
  [M, "('panel.en_vivo', false, false,", "('panel.en_vivo', true, false,", 'nace apagado'],
  [M, 'create trigger operations_panel_vivo_nueva after insert', 'create trigger operations_panel_vivo_nueva before insert', 'después de escribir'],
  [M, "  when (old.status is distinct from new.status) execute function request_targets_panel_vivo();", '  execute function request_targets_panel_vivo();', 'avisa solo si cambió'],
  // (3) La ruta: la puerta y la comprobación en cada envío.
  [RU, 'if (!u) return NO(401);', 'if (!u) return NO(200);', 'la puerta:'],
  [RU, '  try { if (!(await panelEnVivo())) return NO(404); } catch { return NO(503); }', '', 'la puerta:'],
  [RU, '  if (!(await accesoPanel(negocio))) return NO(403);\n', '', 'la puerta:'],
  [RU, 'dentroDelTope("panel_vivo", u.id, 60, 600)', 'dentroDelTope("panel_vivo", negocio, 6000, 600)', 'la puerta:'],
  [RU, 'if (!a || a.yo.id !== u.id) return null;', 'if (!a) return null;', '«puede» vuelve a leer'],
  [RU, '.filter((p) => puedeParte(a.partes, PERMISO_PARTE[p]))', '', '«puede» vuelve a leer'],
  [RU, 'if (!ve) { mandar("cerrada", {}); fin(); return; }', 'if (!ve) return;', 'antes de cada envío'],
  [RU, 'const ve = await puede();', 'const ve = ve0 ?? await puede();', 'antes de cada envío'],
  [RU, 'if (!(await panelEnVivo())) { mandar("apagada", {}); fin(); return; }', '', 'antes de cada envío'],
  [RU, '} catch { fin(); /* la base', '} catch { /* la base', 'si no se pudo comprobar'],
  [RU, 'cambiaron.add(x); pronto(); });', 'cambiaron.add(x); if (p) mandar("cambio", { partes: [p] }); pronto(); });', 'ningún otro envío'],
  [RU, 'void vuelta("revisar");', '', 'cada 30 s'],
  [L, "'panel.en_vivo'`)).rows[0]?.on === true", "'panel.en_vivo'`).catch(() => null))?.rows[0]?.on === true", 'no poder leer el interruptor'],
  [RU, 'if (antes !== null && antes !== `${ve.join()}|${todas}`) que = "listo";', '', 'le cambian el permiso'],
  // (4) Solo partes y cuentas, de lo que puede ver.
  [RU, 've.filter((p) => cambiaron.has(p))', '[...cambiaron]', 'sale solo {partes, esperan}'],
  [RU, 'esperanRespuesta(negocio, ve,', 'esperanRespuesta(negocio, Object.keys(PERMISO_PARTE) as ParteViva[],', 'sale solo {partes, esperan}'],
  [L, 'where x.parte = any($2::text[]) group by 1', 'where $2::text[] is not null group by 1', 'esperanRespuesta cuenta solo'],
  [L, "where t.business_id = $1 and t.status = 'sent'", "where t.status = 'sent'", 'esperanRespuesta cuenta solo'],
  // (5) El permiso de cada parte y el contexto.
  [L, 'envios: "dlv"', 'envios: "ord"', 'PERMISO_PARTE:'],
  [L, 'citas: "ord"', 'citas: "msg"', 'PERMISO_PARTE:'],
  [L, 'AsyncResource.bind(cb)', 'cb', 'en el contexto de la petición'],
  [P, 'ped: "ord", rsv: "ord", cita: "ord"', 'ped: "ord", rsv: "ord", cita: "cat"', 'el panel cambió el permiso'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
