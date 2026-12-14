// Prueba al revés del encargo 9w-9c (5 dic; lo sensible del servidor que dejaron las revisiones de 9w-4, 9w-5 y 9w-9). Solo textos (sin base): cada caso
// siembra el defecto y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
//   · sinRetornoTrasEscribir: las tres que confirmaban media operación (rsvRetener, bienvenida, reponerSop) vuelven a caer si regresan; una aceptada con un
//     «return no(» de más, o sin su porqué, también.
//   · retirarAntecedentesConfianza: antecedentes_cancelar sin su límite, antecedentes_retirar sin «nunca su persona», retirarAntecedentes sin auditoría o sin
//     esSuPersona, otro archivo que las llama.
//   · motivoAntecedentesSoloConfianza: una lectura nueva del motivo, el 360° sin la máscara, la máscara sin Confianza, la fila entera de driver_profiles.
//   · posicionSinHistorial (ampliado): la purga que toca más que el punto, la de eta_s sin plazo, el barrido sin la purga, una columna de punto nueva sin
//     clasificar, la marca puesta fuera de su función. tramoConEstadoValido: el trigger de los eventos con otra función.
//   · reasignarSoloQuitable: quitar un tramo ya recogido, sin mirar el estado, sin candado, con su propia lista o con el estado de antes de la tx.
// Lo que pasa en la base (el «no» que deshace, el retiro con permiso y auditoría, la máscara, la purga, la descarga y el conteo del 360°) está de punta a
// punta en pruebas/e2e/sens9w9c.cjs.
// Uso: node pruebas/alreves/alreves9w9c.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RS = 'apps/web/lib/reservas.ts', VE = 'apps/web/lib/vecinos.ts', AC = 'apps/web/app/admin/acciones-colas.ts', RE = 'apps/web/lib/resenas.ts';
const GU = 'guardianes/run.mjs', PA = 'apps/web/lib/repartidor-papeles.ts', RA = 'apps/web/lib/repartidor-admin.ts', CO = 'apps/web/lib/admin-colas.ts';
const OF = 'apps/web/lib/repartidor-ofertas.ts', BR = 'apps/web/lib/barrido.ts';
const M5 = 'packages/db/migrations/0275_antecedentes_retirar.sql', M84 = 'packages/db/migrations/0284_papeles_antecedentes_cierre.sql', M6 = 'packages/db/migrations/0276_posicion_indirecta_plazo.sql';
const M91 = 'packages/db/migrations/0391_rls_tablas_delicadas.sql'; // E5 · su última definición (exige quién pide al empezar; el resto igual)
const casos = [
  // ── sinRetornoTrasEscribir ──
  ['sinRetornoTrasEscribir', 'rsvRetener vuelve a devolver «no» tras soltar la retención', RS,
    '    if (!ar) throw new NoRsv(no("Esa mesa se acaba de ocupar. Elige otra hora.", "That table was just taken. Pick another time."));',
    '    if (!ar) return no("Esa mesa se acaba de ocupar. Elige otra hora.", "That table was just taken. Pick another time.");', true],
  ['sinRetornoTrasEscribir', 'bienvenida guarda la ciudad antes de mirar la zona', VE,
    '      if (p.zona) {\n        const z = (await c.query(`select 1 from zones',
    '      if (nueva) await c.query(`update users set home_city_id = $2 where id = $1`, [userId, home]);\n      if (p.zona) {\n        const z = (await c.query(`select 1 from zones', true],
  ['sinRetornoTrasEscribir', 'reponerSop devuelve «no» tras el pedido de $0', AC,
    '    if (!h.rowCount) throw new NoReponer(E2("Esta solicitud ya se resolvió."', '    if (!h.rowCount) return no(E2("Esta solicitud ya se resolvió."', true],
  ['sinRetornoTrasEscribir', 'una aceptada con un «return no(» de más (quitarResena)', RE,
    '    await c.query(`select reviews_stats($1)`, [negocio]);\n    return { ok: true, id: r.rows[0].id } as const;',
    '    await c.query(`select reviews_stats($1)`, [negocio]);\n    if (!negocio) return no("x", "x");\n    return { ok: true, id: r.rows[0].id } as const;', true],
  // Seguridad · S-02 · también dentro de una transacción con quién pide (txAcceso): compartirTelefono devuelve «no» tras escribir el mensaje del sistema.
  ['sinRetornoTrasEscribir', 'un «no» tras escribir dentro de txAcceso (compartirTelefono)', 'apps/web/lib/mensajes.ts',
    "    await c.query(`insert into chat_messages (thread_id, sender, sender_user_id, body) values ($1, 'system', $2, $3)`, [t.id, userId, txt]);\n",
    "    await c.query(`insert into chat_messages (thread_id, sender, sender_user_id, body) values ($1, 'system', $2, $3)`, [t.id, userId, txt]);\n    if (!txt) return no(\"x\", \"x\");\n", true],
  ['sinRetornoTrasEscribir', 'una aceptada sin su porqué', GU, '["apps/web/lib/jobs.ts|aplicar", [1, SIN_FILAS]],', '["apps/web/lib/jobs.ts|aplicar", [1, ""]],', true],
  ['sinRetornoTrasEscribir', 'control: un «no» ANTES de soltar la retención', RS,
    '    if (ii === 0 && hh < x.now + 60) return no(', '    if (pp > 40) return no("x", "x");\n    if (ii === 0 && hh < x.now + 60) return no(', false],
  // ── retirarAntecedentesConfianza ──
  ['retirarAntecedentesConfianza', 'antecedentes_cancelar cancela cualquier verificación', M91, "  if k.status <> 'invited' or k.invitation_ref is not null then\n", '  if false then\n', true],
  ['retirarAntecedentesConfianza', 'antecedentes_retirar sin «nunca su persona»', M91,
    "  if cuenta_que_queda(p_staff) = cuenta_que_queda(k.user_id) then raise exception 'antecedentes: nadie retira su propia verificación'; end if;\n", '', true],
  ['retirarAntecedentesConfianza', 'antecedentes_retirar sin la ciudad', M91, '(cardinality(m.cities) = 0 or k.city_id = any(m.cities))', 'true', true],
  ['retirarAntecedentesConfianza', 'retirarAntecedentes sin auditoría', PA, 'await auditar(c, { actor: s.id, action: "repartidor.antecedentes.retirar"', 'void ({ actor: s.id, action: "repartidor.antecedentes.retirar"', true],
  ['retirarAntecedentesConfianza', 'retirarAntecedentes sin esSuPersona', PA,
    'if (await esSuPersona(db(), s.id, k.user_id)) return no("Esa verificación es tuya, o de una cuenta que se juntó con la tuya: la retira', 'if (false) return no("Esa verificación es tuya, o de una cuenta que se juntó con la tuya: la retira', true],
  ['retirarAntecedentesConfianza', 'retirarAntecedentes con solo Confianza › ver', PA,
    'if (!s.puede("conf", "retirar")) return no("No tienes permiso para retirar verificaciones."', 'if (!s.puede("conf", "ver")) return no("No tienes permiso para retirar verificaciones."', true],
  ['retirarAntecedentesConfianza', 'retirarAntecedentes con Confianza › aprobar (no retirar)', PA,
    'if (!s.puede("conf", "retirar")) return no("No tienes permiso para retirar verificaciones."', 'if (!s.puede("conf", "aprobar")) return no("No tienes permiso para retirar verificaciones."', true],
  ['retirarAntecedentesConfianza', 'antecedentes_retirar con Confianza › aprobar (no retirar)', M91, "not equipo_puede(p_staff, 'conf', 'retirar')", "not equipo_puede(p_staff, 'conf', 'aprobar')", true],
  ['retirarAntecedentesConfianza', 'otro archivo llama antecedentes_retirar', RA, 'const ciudades = (s: Staff) =>', 'export const _sembrado = "select antecedentes_retirar($1, $2)";\nconst ciudades = (s: Staff) =>', true],
  ['retirarAntecedentesConfianza', 'control: un comentario nombra antecedentes_retirar', RA, 'const ciudades = (s: Staff) =>', '// antecedentes_retirar(…) es de Confianza\nconst ciudades = (s: Staff) =>', false],
  // ── motivoAntecedentesSoloConfianza ──
  ['motivoAntecedentesSoloConfianza', 'Colas lee el motivo de la pausa', CO, '/* El plazo de cada cola en horas', 'export const _sembrado = `select indep_status_reason as motivo from driver_profiles where user_id = $1`;\n/* El plazo de cada cola en horas', true],
  ['motivoAntecedentesSoloConfianza', 'el 360° devuelve el motivo crudo', RA, 'motivo: motivoIndep(s, p.crudo)', 'motivo: p.crudo as never', true],
  ['motivoAntecedentesSoloConfianza', 'la máscara deja ver «antecedentes» sin Confianza', RA, '    if (!conf) return { codigo: "papeles", texto: PAPELES };\n', '', true],
  ['motivoAntecedentesSoloConfianza', 'la máscara mira otro permiso', RA, 'const conf = s.puede("conf", "ver");', 'const conf = s.puede("dlv", "ver");', true],
  ['motivoAntecedentesSoloConfianza', 'una lectura de la fila entera de driver_profiles', OF, '/* 5 dic (9w-9c; revisión de 9w-4) · El historial', 'export const _sembrado = `select p.* from driver_profiles p where p.user_id = $1`;\n/* 5 dic (9w-9c; revisión de 9w-4) · El historial', true],
  ['motivoAntecedentesSoloConfianza', 'control: otro archivo ESCRIBE el motivo (update)', CO, '/* El plazo de cada cola en horas', 'export const _sembrado = `update driver_profiles set indep_status_reason = null where user_id = $1`;\n/* El plazo de cada cola en horas', false],
  // ── posicionSinHistorial (ampliado) ──
  ['posicionSinHistorial', 'la purga de los eventos deja cambiar más que el punto', M6, "     and (to_jsonb(new) - 'geom') = (to_jsonb(old) - 'geom') then return new; end if;", '     then return new; end if;', true],
  ['posicionSinHistorial', 'la purga de eta_s sin plazo', M6, "     and old.created_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))\n     and (to_jsonb(new) - 'eta_s')", "     and (to_jsonb(new) - 'eta_s')", true],
  ['posicionSinHistorial', 'el barrido sin la purga del historial indirecto', BR, '        ["posicionIndirecta", async () => (await import("./repartidor-ofertas")).purgarPosicionIndirecta()],\n', '', true],
  ['posicionSinHistorial', 'una columna de punto nueva sin clasificar', M6, 'commit;', 'create table if not exists delivery_paradas (\n  id bigint primary key,\n  punto geography(point, 4326)\n);\ncommit;', true],
  ['posicionSinHistorial', 'una llegada estimada nueva sin clasificar', M6, 'commit;', 'alter table delivery_legs add column if not exists eta_pickup_s integer;\ncommit;', true],
  ['posicionSinHistorial', 'la marca de la purga fuera de su función', OF, 'export async function purgarPosicionIndirecta(): Promise<number> {\n', "export async function purgarPosicionIndirecta(): Promise<number> {\n  await db().query(\"select set_config('tl.posicion_purga', '1', true)\");\n", true],
  ['posicionSinHistorial', 'control: un comentario en la migración', M6, 'commit;', '-- delivery_paradas geography(point) sería otra posición\ncommit;', false],
  // ── reasignarSoloQuitable: quitar un tramo solo en los pasos que vuelven a «buscando» ──
  ['reasignarSoloQuitable', 'PASO_ES deja quitar un tramo ya recogido', OF, 'at_pickup: "En la recogida" };', 'at_pickup: "En la recogida", picked_up: "Recogido" };', true],
  ['reasignarSoloQuitable', 'reasignarTramo sin mirar el estado', OF, '    if (!QUITABLE.has(estado)) {', '    if (false) {', true],
  ['reasignarSoloQuitable', 'el estado leído sin candado', OF, 'where id = $1::bigint for update`, [legId]', 'where id = $1::bigint`, [legId]', true],
  ['reasignarSoloQuitable', 'QUITABLE con su propia lista', OF, 'const QUITABLE = new Set(Object.keys(PASO_ES));', 'const QUITABLE = new Set(["searching", "picked_up"]);', true],
  ['reasignarSoloQuitable', 'decide con el estado de antes de la transacción', OF, 'if (["accepted", "at_pickup"].includes(estado))', 'if (["accepted", "at_pickup"].includes(l.estado))', true],
  ['reasignarSoloQuitable', 'control: otro texto para un paso', OF, 'at_pickup: "En la recogida" };', 'at_pickup: "Yendo a recoger" };', false],
  // ── tramoConEstadoValido: el trigger de los eventos, su ÚLTIMA definición ──
  ['tramoConEstadoValido', 'el trigger de los eventos del tramo con otra función', M6, 'execute function delivery_leg_events_antes();', 'execute function delivery_legs_antes();', true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
