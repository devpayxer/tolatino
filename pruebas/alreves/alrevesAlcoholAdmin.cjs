// Prueba al revés de alcoholPanelYAdmin (9al-7 · plan alcohol.md §7.1, §7.2, §7.6; BQ y CA): el paso doble de la licencia, las reglas y las zonas (otra
// persona del equipo, en 72 h, sin cambiar lo propuesto, confirmado ANTES de escribir), que la cola general y la ficha 360 no decidan una licencia de licor,
// que «Lo recogió» de un pedido con alcohol pida la revisión en regla, que pausas y casos sean de solo inserción, que el panel entre con su parte, clasifique
// solo con licencia vigente y no escriba nada de la identificación, y que F4 nazca fija. Cada caso mete UN defecto en lo que cuida y el guardián tiene que
// fallar con SU mensaje (y solo ese); después se restaura y vuelve a quedar limpio. De punta a punta: pruebas/e2e/alc9al7recoger.cjs y alc9al7rls.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholPanelYAdmin) si ya está en run.mjs; si no, el fragmento.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholPanelYAdmin';
const M = 'packages/db/migrations/0444_alcohol_avisos_colas.sql';
const CONF = archivoUltimaFn('alcohol_confirmaciones_antes'), MOS = archivoUltimaFn('operations_alcohol_mostrador'), BLO = archivoUltimaFn('alcohol_bloqueos_antes');
const AA = 'apps/web/app/admin/acciones-alcohol.ts', PA = 'apps/web/app/panel/acciones-alcohol.ts';
const integrado = new RegExp(`\\n  ${G}\\(\\) \\{`).test(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-admin.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, qué es, mensaje que tiene que salir]
const casos = [
  // (1) Paso doble en la base.
  [CONF, "    if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.proposed_by) then raise exception 'alcohol_confirmaciones: la confirma otra persona del equipo' using errcode = '23514'; end if;\n", '', 'que la confirme quien la propuso', 'la confirma OTRA persona'],
  [CONF, "    if old.proposed_at < now() - interval '72 hours' then", "    if old.proposed_at < now() - interval '72 days' then", 'confirmar a los 72 días', 'se confirma dentro de 72 horas'],
  [CONF, "    if not exists (select 1 from staff_members m where m.user_id = new.decided_by and m.status = 'active') then", "    if not exists (select 1 from staff_members m where m.user_id = new.decided_by) then", 'que confirme alguien dado de baja', 'la confirma una persona del equipo activa'],
  [CONF, ' or new.payload <> old.payload', '', 'cambiar lo propuesto al confirmar', 'lo propuesto no cambia'],
  [M, 'create trigger alcohol_confirmaciones_antes before insert or update or delete on alcohol_confirmaciones', 'create trigger alcohol_confirmaciones_antes before insert or update on alcohol_confirmaciones', 'dejar borrar una propuesta', 'nada se borra'],
  // (1) Paso doble en la acción.
  [AA, "      await c.query(`update alcohol_confirmaciones set status = 'confirmed', decided_by = $2::uuid where id = $1::bigint`, [propuesta, s.id]);\n      const d = p.payload",
    '      const d = p.payload', 'verificar sin marcar la confirmación', 'licAlcConfirmar marca la confirmación'],
  [AA, 'verificarLicenciaAlcohol(c, { licencia: p.licencia, staff: s.id,', 'verificarLicenciaAlcohol(c, { licencia: p.licencia, staff: p.propuso,', 'verificar con el id de quien propuso', 'licAlcConfirmar marca la confirmación'],
  [AA, '        ? await nuevaVersionRegla(c, { staff: s.id,', '        ? await nuevaVersionRegla(c, { staff: p.propuso,', 'escribir la regla a nombre de quien propuso', 'alcCatalogoConfirmar marca la confirmación'],
  ['apps/web/app/admin/acciones-colas.ts', '    if (l.alcohol) return E2("Es una licencia de licor: se verifica en dos pasos', '    if (false) return E2("Es una licencia de licor: se verifica en dos pasos', 'la cola general decide una licencia de licor', 'decidirLicencia no decide una licencia de licor'],
  ['apps/web/app/admin/acciones-negocios.ts', '    if (l.alcohol) return E2("Es una licencia de licor: se verifica en Colas', '    if (l.alcohol && accion !== "valid") return E2("Es una licencia de licor: se verifica en Colas', 'la ficha 360 verifica una licencia de licor', 'licencia no decide una licencia de licor'],
  // (3) El mostrador.
  [MOS, '     and alcohol_revision_ok(new.id, null) is null then', '     and false then', 'entregar sin revisión', 'no se entrega sin una revisión en regla'],
  [M, 'create trigger operations_alcohol_mostrador before update of stage on operations', 'create trigger operations_alcohol_mostrador before update of status on operations', 'disparador sobre otra columna', 'el disparador operations_alcohol_mostrador sigue en operations'],
  ['apps/web/app/panel/acciones-pedidos.ts', '.catch((e: unknown) => { if ((e as { hint?: string })?.hint === "sin_revision") return null; throw e; });', '.catch(() => null);', 'tragar cualquier error del paso', 'pedidoPaso solo traduce el hint sin_revision'],
  // (4) Solo inserción y quién pausa.
  [M, 'create trigger alcohol_bloqueos_inmutable before update or delete on alcohol_bloqueos', 'create trigger alcohol_bloqueos_inmutable before delete on alcohol_bloqueos', 'dejar cambiar una pausa', 'alcohol_bloqueos no se cambia ni se borra'],
  [M, 'create trigger alcohol_casos_inmutable before update or delete on alcohol_casos', 'create trigger alcohol_casos_inmutable before delete on alcohol_casos', 'dejar cambiar un caso', 'alcohol_casos no se cambia ni se borra'],
  [CONF, 'if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.proposed_by) then', 'if new.decided_by = old.proposed_by then', 'comparar la misma cuenta a secas (una fusionada confirmaría)', 'la confirma OTRA persona'],
  [BLO, 'cuenta_que_queda(uuid_o_nulo(new.subject_id)) = cuenta_que_queda(new.by_staff)', 'new.subject_id = new.by_staff::text', 'quitarse el alcohol con una cuenta fusionada', 'nunca sobre su negocio ni sobre sí misma'],
  [BLO, '  if new.business_id is not null and es_su_negocio(new.by_staff, array[new.business_id]) then', '  if false then', 'pausar su propio negocio', 'nunca sobre su negocio ni sobre sí misma'],
  // (5) El panel.
  [PA, '  const a = await entrar(id, "cat");\n', '  const a = await entrar(id, "page");\n', 'clasificar con la parte de Tu página', 'alcArticulo entra con su parte'],
  [PA, "    if (v && !(await licenciaAlcoholVigente(c, a.negocio.id))) return no(", "    if (v && false) return no(", 'clasificar sin licencia vigente', 'alcArticulo clasifica alcohol solo con la licencia vigente'],
  [PA, '  const r = await revisarId(a.yo.id, "equipo", op, e);\n', '  const r = await revisarId(a.yo.id, "equipo", op, e);\n  await db().query(`insert into audit_entries (actor_kind, actor_id, action, after) values (\'user\', $1, \'x\', $2::jsonb)`, [a.yo.id, JSON.stringify(e)]);\n', 'guardar la identificación tecleada', 'alcRevisar pasa por revisarId como «equipo» y no escribe nada más'],
  // (6) F4.
  [M, "    false, '{\"es\":\"Pregunta F4 abierta: queda igual que hoy hasta la respuesta del abogado. Solo una migración aprobada por el fundador la cambia.\",\"en\":\"Open question F4: it stays as today until the lawyer answers. Only a migration approved by the founder changes it.\"}', null, 2406)",
    "    true, null, null, 2406)", 'cargo de servicio editable', 'alcohol_servicio nace fija'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
