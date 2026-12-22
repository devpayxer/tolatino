// Prueba al revés de alcoholPanelYAdmin (9al-7 · plan alcohol.md §7.1, §7.2, §7.6; BQ y CA): el paso doble de la licencia, las reglas y las zonas (otra
// persona del equipo, en 72 h, sin cambiar lo propuesto, confirmado ANTES de escribir), que la cola general y la ficha 360 no decidan una licencia de licor,
// que «Lo recogió» de un pedido con alcohol pida la revisión en regla, que pausas y casos sean de solo inserción, que el panel entre con su parte, clasifique
// solo con licencia vigente y no escriba nada de la identificación, que F4 nazca fija, la RLS de las tres tablas y las puertas de cada acción
// (revisión de Fable: los diez defectos que el guardián no cazaba). Cada caso mete UN defecto en lo que cuida y el guardián tiene que
// fallar con SU mensaje (y solo ese); después se restaura y vuelve a quedar limpio. De punta a punta: pruebas/e2e/alc9al7recoger.cjs, alc9al7rls.cjs y alc9al7pausa.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholPanelYAdmin) si ya está en run.mjs; si no, el fragmento.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholPanelYAdmin';
const M = 'packages/db/migrations/0444_alcohol_avisos_colas.sql';
const CONF = archivoUltimaFn('alcohol_confirmaciones_antes'), MOS = archivoUltimaFn('operations_alcohol_mostrador'), BLO = archivoUltimaFn('alcohol_bloqueos_antes');
const AA = 'apps/web/app/admin/acciones-alcohol.ts', PA = 'apps/web/app/panel/acciones-alcohol.ts';
// (9) Las pausas en la decisión de venta (su última definición) y el mostrador del mercado.
const ART = archivoUltimaFn('alcohol_articulo_ok'), NV = archivoUltimaFn('alcohol_negocio_venta'), PV = archivoUltimaFn('alcohol_puede_vender'), AB = archivoUltimaFn('alcohol_bloqueado');
const PL = 'apps/web/lib/panel-alcohol.ts', MP = 'apps/web/app/panel/MercadoPanel.tsx', ME = 'apps/web/lib/mercado.ts';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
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
  ['apps/web/app/panel/acciones-pedidos.ts', '.catch((e: unknown) => { if (["sin_revision", "alcohol_entrega"].includes((e as { hint?: string })?.hint ?? "")) return null; throw e; });', '.catch(() => null);', 'tragar cualquier error del paso', 'pedidoPaso solo traduce los hints del mostrador'],
  // (4) Solo inserción y quién pausa.
  [M, 'create trigger alcohol_bloqueos_inmutable before update or delete on alcohol_bloqueos', 'create trigger alcohol_bloqueos_inmutable before delete on alcohol_bloqueos', 'dejar cambiar una pausa', 'alcohol_bloqueos no se cambia ni se borra'],
  [M, 'create trigger alcohol_casos_inmutable before update or delete on alcohol_casos', 'create trigger alcohol_casos_inmutable before delete on alcohol_casos', 'dejar cambiar un caso', 'alcohol_casos no se cambia ni se borra'],
  [CONF, 'if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.proposed_by) then', 'if new.decided_by = old.proposed_by then', 'comparar la misma cuenta a secas (una fusionada confirmaría)', 'la confirma OTRA persona'],
  [BLO, 'cuenta_que_queda(uuid_o_nulo(new.subject_id)) = cuenta_que_queda(new.by_staff)', 'new.subject_id = new.by_staff::text', 'quitarse el alcohol con una cuenta fusionada', 'nunca sobre su negocio ni sobre sí misma'],
  [BLO, '  if new.business_id is not null and es_su_negocio(new.by_staff, array[new.business_id]) then', '  if false then', 'pausar su propio negocio', 'nunca sobre su negocio ni sobre sí misma'],
  // (5) El panel.
  [PA, 'x: ArtAlcIn): Promise<Res> {\n  const a = await entrar(id, "cat");\n', 'x: ArtAlcIn): Promise<Res> {\n  const a = await entrar(id, "page");\n', 'clasificar con la parte de Tu página', 'alcArticulo entra con su parte'],
  [PA, "    if (v && !(await licenciaAlcoholVigente(c, a.negocio.id))) return SIN_LICENCIA;", "    if (v && false) return SIN_LICENCIA;", 'clasificar sin licencia vigente', 'alcArticulo clasifica alcohol solo con la licencia vigente'],
  [PA, '  if (!r.ok) return { ok: false, mensaje: r.msg };\n  // Su renglón', '  if (!r.ok) return { ok: false, mensaje: r.msg };\n  await db().query(`insert into audit_entries (actor_kind, actor_id, action, after) values (\'user\', $1, \'x\', $2::jsonb)`, [a.yo.id, JSON.stringify(e)]);\n  // Su renglón', 'guardar la identificación tecleada', 'alcRevisar pasa por revisarId como «equipo»'],
  [PA, 'resultado: r.resultado, ref: { revision: r.id } }', 'resultado: r.resultado, e, ref: { revision: r.id } }', 'meter lo tecleado en la auditoría', 'alcRevisar pasa por revisarId como «equipo»'],
  [PA, 'nacimiento: dia(e.nacimiento), vence: dia(e.vence)', 'nacimiento: e.nacimiento, vence: e.vence', 'pasar las fechas MM/DD/AAAA sin convertir', 'alcRevisar pasa por revisarId como «equipo»'],
  [PA, 'resultado?: string }> {\n  const a = await entrar(id, "ord");\n  if (!a) return SIN_ACCESO;\n  if (a.soloVer) return SIN_ACCESO;\n', 'resultado?: string }> {\n  const a = await entrar(id, "ord");\n  if (!a) return SIN_ACCESO;\n', 'revisar con el panel de solo mirar', 'alcRevisar: quien solo mira el panel'],
  [PA, "where business_id = $1 and number = $2 and kind in ('order', 'market_order') and alcohol`, [a.negocio.id, numero]", "where number = $2 and kind in ('order', 'market_order') and alcohol and $1::text is not null`, [a.negocio.id, numero]", 'buscar el pedido en cualquier negocio', 'alcRevisar busca el pedido SOLO en su negocio'],
  // (7) RLS.
  [M, 'alter table alcohol_bloqueos force row level security;\n', '', 'RLS sin forzar en las pausas', 'alcohol_bloqueos: RLS encendida y forzada'],
  [M, 'revoke delete on alcohol_confirmaciones from tolatino_app;\n', '', 'dejar a la app borrar propuestas', 'la app no borra propuestas'],
  [M, 'revoke insert on alcohol_casos from tolatino_app;\n', '', 'dejar a la app escribir casos', 'la app no escribe casos'],
  ['apps/web/lib/panel-alcohol.ts', "from alcohol_pausa_de('business', $1) p`", "from alcohol_bloqueos p where p.subject_kind = 'business' and p.subject_id = $1 order by p.id desc limit 1`", 'el panel abre la tabla del equipo', 'el panel no abre las tablas del equipo'],
  // (8) Las puertas.
  [AA, 'const CASOS = (s: Staff) => s.puede("colas", "aprobar") && colasVisibles(s).includes("alc");', 'const CASOS = (s: Staff) => s.puede("colas", "ver") && colasVisibles(s).includes("alc");', 'cerrar casos sin colas:aprobar', 'alcCasoCerrar exige CASOS'],
  [AA, 'const LICENCIAS = (s: Staff) => s.puede("colas", "aprobar") && colasVisibles(s).includes("lic");', 'const LICENCIAS = (s: Staff) => !!s;', 'cualquier rol decide licencias', 'LICENCIAS = colas:aprobar'],
  [AA, 'const enCiudad = (s: Staff, ciudad: string | null) => !s.cities.length || (!!ciudad && s.cities.includes(ciudad));', 'const enCiudad = (s: Staff, ciudad: string | null) => !!s || !!ciudad;', 'la ciudad siempre vale', 'enCiudad: todas solo sin ciudades'],
  [AA, '    await auditar(c, { actor: s.id, action: `alcohol.${item', '    void ({ actor: s.id, action: `alcohol.${item', 'pausar sin auditoría', 'hacer: cada pausa'],
  [AA, "and kind = 'licencia_verificar' and status = 'open' for update", "and kind = 'licencia_verificar' for update", 'confirmar una propuesta ya decidida', 'licAlcConfirmar lee solo la propuesta ABIERTA'],
  [AA, '      if (!p || !enCiudad(s, p.ciudad)) return E2("Ese paso ya no existe.", "That step no longer exists.");\n      if (await esSuPersona(c, s.id, p.propuso)) return E2("Tú hiciste el paso 1', '      if (!p) return E2("Ese paso ya no existe.", "That step no longer exists.");\n      if (await esSuPersona(c, s.id, p.propuso)) return E2("Tú hiciste el paso 1', 'confirmar una licencia de otra ciudad', 'licAlcConfirmar lee solo la propuesta ABIERTA'],
  [AA, 'if (!mismaHuella(p.payload.huella, await huellaDe(c, l.id))) {', 'if (false) {', 'confirmar una licencia que cambió desde el paso 1', 'el paso 2 confirma lo mismo que comparó el paso 1'],
  [AA, '    if (await esSuNegocio(c, s.id, neg)) return E2("Este negocio es tuyo: lo decide otra persona del equipo.", "This business is yours: another team member decides it.");\n', '', 'cancelar el paso 1 de su propio negocio', 'alcPropuestaCancelar: una licencia de su negocio'],
  [CONF, "where m.user_id = new.proposed_by and m.status = 'active'", 'where m.user_id = new.proposed_by', 'que proponga alguien dado de baja', 'lo propone una persona del equipo activa'],
  [CONF, "if new.status = 'cancelled' and pg_trigger_depth() < 2 and not exists", "if false and not exists", 'que cancele quien no es del equipo', 'cancelar también es del equipo activo'],
  [M, "for each row when (new.kind = 'enviada' and new.actor_id is not null)", "for each row when (new.kind = 'verificada' and new.actor_id is not null)", 'un envío nuevo no cancela el paso 1', 'un envío nuevo de la licencia cancela su paso 1'],
  [M, 'create trigger alcohol_casos_sin_truncate before truncate on alcohol_casos', 'create trigger alcohol_casos_sin_truncate before delete on alcohol_casos', 'vaciar los casos con truncate', 'alcohol_casos no se vacía con truncate'],
  [MOS, '     and alcohol_revision_ok(new.id, null) is null then', "     and new.kind = 'order' and alcohol_revision_ok(new.id, null) is null then", 'la regla del mostrador solo para Comida', 'no se limita por kind'],
  [MOS, "new.mode is distinct from 'delivery'", "new.mode = 'pickup'", 'un pedido sin modo se entrega sin revisión', 'no se entrega sin una revisión en regla'],
  // (6) F4.
  [M, "    false, '{\"es\":\"Pregunta F4 abierta: queda igual que hoy hasta la respuesta del abogado. Solo una migración aprobada por el fundador la cambia.\",\"en\":\"Open question F4: it stays as today until the lawyer answers. Only a migration approved by the founder changes it.\"}', null, 2406)",
    "    true, null, null, 2406)", 'cargo de servicio editable', 'alcohol_servicio nace fija'],
  // (9) La venta respeta las pausas; el mostrador también en el mercado.
  [ART, "    and not alcohol_bloqueado('item', p_item::text)\n", '', 'vender un artículo pausado', 'alcohol_articulo_ok no da un artículo que el equipo pausó'],
  [NV, "  if alcohol_bloqueado('business', bz.id) then return; end if;\n", '', 'el catálogo de un negocio pausado', 'alcohol_negocio_venta no da un negocio que el equipo pausó'],
  [NV, "  if alcohol_bloqueado('business', bz.id) then return; end if;\n  regla := r.id;", "  regla := r.id;\n  if alcohol_bloqueado('business', bz.id) then return; end if;", 'mirar la pausa después de dar la fila', 'alcohol_negocio_venta no da un negocio que el equipo pausó'],
  [PV, "  if alcohol_bloqueado('business', b.id) then\n", "  if false and alcohol_bloqueado('business', b.id) then\n", 'pedir a un negocio pausado', 'el negocio pausado por el equipo no vende'],
  [PV, "  if alcohol_bloqueado('user', p_user::text) then\n", "  if alcohol_bloqueado('user', null) then\n", 'pedir con la cuenta pausada', 'la cuenta a la que el equipo le quitó el alcohol no pide'],
  [AB, "select cuenta_que_queda(uuid_o_nulo(p_id))", "select uuid_o_nulo(p_id)", 'la pausa que no sigue a la cuenta que queda', 'alcohol_bloqueado de una cuenta sigue a cuenta_que_queda'],
  [AB, "                                                      union select u.id from users u join f on u.merged_into = f.id)\n", ")\n", 'olvidar las cuentas fusionadas', 'alcohol_bloqueado de una cuenta sigue a cuenta_que_queda'],
  [AB, "                    order by b.id desc limit 1), false)", "                    order by b.id limit 1), false)", 'mandar la primera fila y no la última', 'alcohol_bloqueado de una cuenta sigue a cuenta_que_queda'],
  [PL, "o.number = $2 and o.kind in ('order', 'market_order') and o.alcohol", "o.number = $2 and o.kind = 'order' and o.alcohol", 'el detalle del mercado sin su alcohol', 'pedidoAlc) es de comida y del mercado'],
  [MP, "  if (alc) out.push(...alcoholPedido(c, alc));\n", '', 'el mercado sin la revisión de identificación', 'el pedido del mercado con alcohol muestra la revisión'],
  [MP, 'off: c.pending || (!!alc && alc.modo !== "delivery" && !alc.ok), onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "entregado")', 'off: c.pending, onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "entregado")', '«Lo recogió» encendido sin revisión en el mercado', 'el pedido del mercado con alcohol muestra la revisión'],
  [ME, '    if (["sin_revision", "alcohol_entrega"].includes((e as { hint?: string })?.hint ?? "")) return no("Antes de entregarlo, revisa la identificación de quien recoge.", "Before handing it over, check the pickup person’s ID.");\n    throw e;', '    return no("Antes de entregarlo, revisa la identificación de quien recoge.", "Before handing it over, check the pickup person’s ID.");', 'tragar cualquier error del paso del mercado', 'pasoMercado traduce los hints del mostrador'],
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
