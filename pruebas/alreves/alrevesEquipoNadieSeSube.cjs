// Prueba al revés del guardián equipoNadieSeSubeSolo (Equipo E-2): cada caso quita una de las reglas de quién puede dar qué, y el guardián tiene que decirlo con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'equipoNadieSeSubeSolo';
const P = 'apps/web/lib/equipo-partes.ts', R = 'apps/web/lib/equipo-permisos.ts', A = 'apps/web/app/panel/acciones-equipo.ts', I = 'apps/web/lib/equipo-invitacion.ts', K = 'apps/web/app/panel/acciones-cobros.ts', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', M = 'packages/db/migrations/1246_equipo_cambio_de_dueno.sql';
const casos = [
  [P, 'export type Parte = "ord"', 'export type Parte = "all" | "ord"', 'no trae «all»'],
  [P, 'partes: ["ord", "msg", "cat", "page", "dlv", "evt"]', 'partes: ["ord", "msg", "cat", "page", "dlv", "evt", "pay"]', 'ningún puesto trae «pay»'],
  [R, '!x.every(esParte)) return null;', 'false) return null;', 'una desconocida se rechaza'],
  [R, 'x.every((k) => cubre(yo, k));', 'yo.length > 0;', 'solo da lo que él tiene (cabe)'],
  [R, 'select partes from equipo_hoy where', 'select panel_access as partes from business_members where', 'sale de equipo_hoy'],
  [R, 'p.includes("team")) ? p', 'p.includes("page")) ? p', 'solo maneja el equipo'],
  [R, '  if (m.kind === "owner") return no(', '  if (m.kind === "x") return no(', 'al dueño nadie le cambia el acceso'],
  [R, '  if (m.saliendo) return no(', '  if (!m) return no(', 'a quien está saliendo no se le toca nada'],
  [R, 'leaving is not null as saliendo', 'false as saliendo', 'ya está saliendo'],
  [R, '  if (m.user_id === a.yo.id) return no(', '  if (!m) return no(', 'nadie cambia lo suyo'],
  [R, '  if (!cabe(yo, m.partes)) return no(', '  if (!yo) return no(', 'una parte que a él le falta'],
  [R, '  if (partes && !cabe(yo, partes)) return no(', '  if (!yo) return no(', 'no da una parte que no tiene'],
  [R, 'return !yo ? SIN : cabe(yo, partes) ? null :', 'return !yo ? SIN : yo ? null :', 'al invitar tampoco'],
  [R, "where id = $1::uuid and kind <> 'owner'`, [miembro, partes, dicho, quien]", 'where id = $1::uuid`, [miembro, partes, dicho, quien]', 'al dueño no se le escriben partes'],
  [R, 'cabe(yo, m.partes) ? m.partes : []', 'yo ? m.partes : []', 'entra sin partes'],
  [A, 'accesoPanel(id, "team") : null;', 'accesoPanel(id, "page") : null;', 'piden «team»'],
  [A, 'const falta = await puedeInvitar(c, a, partes); if (falta) throw new NoToca(falta);', '', 'pasa por puedeInvitar'],
  [A, 'exige(await puedeTocar(c, a, mid, partes, ["active", "invited"]));', 'exige(await puedeTocar(c, a, mid, undefined, ["active", "invited"]));', 'con las partes que da'],
  [A, '{ antes, partes }', '{ partes }', 'el antes y el después'],
  [A, '    if (!propio) exige(await puedeTocar(c, a, m.id));\n', '', 'equipoGuardar: pasa por puedeTocar'],
  [A, '      exige(await puedeTocar(c, a, m.id));\n      await retirar(c, a, m.id, "owner");', '      await retirar(c, a, m.id, "owner");', 'equipoQuitar: pasa por puedeTocar'],
  [A, '        exige(await puedeTocar(c, a, m.id));\n        await empezarSalida(', '        await empezarSalida(', 'equipoQuitar: pasa por puedeTocar'],
  [A, 'await ponerPartes(c, m.id, partes, true, a.yo.id);', 'await c.query(`update business_members set panel_access = $2 where id = $1`, [m.id, partes]);', 'las partes se escriben con ponerPartes'],
  [R, '!estado.includes(m.status)', 'm.status === "removed"', 'sigue en el momento que se espera'],
  [R, 'coalesce($4::uuid, invited_by) else', 'invited_by else', 'queda como quien las dio'],
  [A, 'puedeTocar(c, a, m.id, undefined, ["requested"])', 'puedeTocar(c, a, m.id, undefined, ["requested", "active"])', 'equipoResponder: pasa por puedeTocar'],
  [I, 'if (bid) await candadoEquipo(c, bid);', '', 'el candado del equipo antes que la fila'],
  [I, 'await partesAlAceptar(c, m.id)', '[] as string[]', 'pasa por partesAlAceptar'],
  [K, "  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO }; // JT", "  // JT", 'cobrosConectar: la cuenta del banco'],
  [K, "  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO };\n  if (!acct)", "  if (!acct)", 'cobrosStripe: la cuenta del banco'],
  [PG, 'if (acc.kind === "owner" && ruta.det?.startsWith("per:"))', 'if (ruta.det?.startsWith("per:"))', 'quién cambió qué lo ve solo el dueño'],
  [A, 'exige(await puedeTocar(c, a, m?.id ?? "", undefined, ["invited"]));', '', 'equipoEnlace: pasa por puedeTocar'],
  [M, "invite_code = null, updated_at = now()\n   where business_id = new.id and status = 'invited'", "updated_at = now()\n   where business_id = new.id and status = 'invited'", 'se cancelan las invitaciones'],
  [M, "set panel_access = '{}', panel_said_at = null, partes_antes", "set panel_said_at = null, partes_antes", 'quedan vacías las partes'],
  [M, 'insert into audit_entries', 'insert into otra_tabla', 'lo que abría cada quien'],
  [M, 'after update of owner_user_id on businesses', 'after update of name on businesses', 'el disparador del cambio de dueño'],
  ['apps/web/lib/negocio-cambios.ts', 'await candadoEquipo(c, x.id); // S-71', '// S-71', 'transferir y unir toman el candado'],
  ['apps/web/lib/negocio-cambios.ts', 'await tomarTraspasos(c, [x.id]); // después', '// después', 'transferir y unir toman el candado'],
  ['apps/web/lib/traspaso.ts', 'import "server-only";\n', 'import "server-only";\nexport const otro = (c: { query: (s: string) => unknown }) => c.query(`update businesses set owner_user_id = null`);\n', 'por otro camino'],
  ['apps/web/app/admin/acciones-colas.ts', '.candadoEquipo(c, q.business_id!);', '.ponerNada(c, q.business_id!);', 'aprobar un reclamo toma el candado'],
  [R, '? await profesionalEspera(c, a.negocio.id, partes) : null;', '? null : null;', 'reservado, al dar partes'],
  [A, 'await sinEspera(c, a, hoy.partes);\n    await desdeDentro(c, a);\n    if (hoy.envios', 'await desdeDentro(c, a);\n    if (hoy.envios', 'en equipoReenviar'],
  [A, 'await sinEspera(c, a, hoy.partes);\n    await desdeDentro(c, a);\n    ruta =', 'await desdeDentro(c, a);\n    ruta =', 'en equipoEnlace'],
  [R, 'if (quedan.length && (await profesionalEspera(c, m.negocio, quedan as Parte[])))', 'if (false)', 'reservado, al aceptar'],
  [A, 'if (espera) throw new NoToca(espera);', '', 'reservado, al invitar'],
  // JT · Al cambiar de categoría o de especialidad
  [R, 'if (!b || !clienteReservado(b.cat, b.subs)) return [];', 'if (b) return [];', 'se mira si «Profesional» se puede dar ahí'],
  [R, '.rows.filter((m) => soloProfesional(m.partes));', '.rows.filter(() => false);', 'pierde el puesto al cambiar de categoría'],
  [R, 'for (const m of L) {\n    await ponerPartes(c, m.id, [], false);', 'for (const m of L) {', 'perder Profesional queda vacío'],
  [R, 'if (L.length && b.dueno) avisos.push(', 'if (!b) avisos.push(', 'tiene que elegir otro puesto'],
  ['apps/web/lib/equipo-partes.ts', 'partes.filter((k) => k !== "pac"));', '[...partes]);', 'lo lee solo quien tiene'],
  ['apps/web/lib/equipo-partes.ts', '(partes.includes("ord") && partes.includes("pac"));', 'partes.includes("pac");', 'lo lee solo quien tiene'],
  [R, 'if (pac && b?.cat !== CON_PACIENTE) return {', 'if (false) return {', 'se da fuera de Doctores'],
  ['apps/web/lib/equipo-partes.ts', 'k === "ord" || k === "pac" || k === "dlv"', 'k === "ord" || k === "dlv"', 'el permiso del motivo salta la espera'],
  [P, 'partes: ["ord", "msg"] }', 'partes: ["ord", "msg", "cli"] }', 'ningún puesto trae «cli»'],
  [P, '(k !== "cli" || n.cli) &&', '', 'se ofrece solo donde existe'],
  [P, '(k === "own" && yo.includes("ord"))', '((k === "own" || k === "cli") && yo.includes("ord"))', 'incluye solo «Mis citas»'],
  ['apps/web/lib/panel.ts', 'hayClientes: eq && b.cat === "NEG-FOOD" &&', 'hayClientes: eq || b.cat === "NEG-FOOD" &&', 'solo en Comida y con su interruptor'],
  [R, 'if (partes?.includes("cli") && !m.partes.includes("cli") && ', 'if (false && ', 'no se da donde no existe'],
  [R, 'partes.length && !partes.includes("cli") && antes.includes("cli")', 'false', 'no borra «Clientes»'],
  [R, 'if (yo && cabe(yo, partes) && partes.includes("cli")', 'if (false', 'al invitar, «Clientes» no se da'],
  [R, 'if (b && b.cat !== CON_PACIENTE) await c.query(', 'if (false) await c.query(', 'queda guardado y vuelve encendido'],
  ['apps/web/lib/equipo-partes.ts', 'PACIENTE_LISTO: boolean = false', 'PACIENTE_LISTO: boolean = true', 'va a la par de la ficha'],
  ['apps/web/lib/negocio-cambios.ts', 'avisos.push(...(await quitarProfesional(c, x.id)));', '', 'cambiar de categoría quita «Profesional»'],
  ['apps/web/lib/negocio-cambios.ts', 'await candadoEquipo(c, x.id); // JT', '// JT', 'cambiar de categoría quita «Profesional»'],
  ['apps/web/app/admin/acciones-negocios.ts', 'avisos = await EP.quitarProfesional(c, b.id);', '', 'cambiar las especialidades quita «Profesional»'],
  ['apps/web/app/admin/acciones-negocios.ts', 'false, null, (c) => EP.candadoEquipo(c, id));', 'false);', 'cambiar las especialidades quita «Profesional»'],
  [R, 'for (const n of L) await candadoEquipo(c, n.id);', '', 'fusionar o separar especialidades'],
  ['apps/web/app/admin/acciones-catalogo.ts', 'quitarProfesionalTras(c, suyos, async () => await conTipo(c, s, E2, id, "negocios"', 'nada(c, suyos, async () => await conTipo(c, s, E2, id, "negocios"', 'catalogo_fusionar: la especialidad'],
  ['apps/web/app/admin/acciones-catalogo.ts', 'quitarProfesionalTras(c, suyos, async () => await conTipo(c, s, E2, id, "fusion"', 'nada(c, suyos, async () => await conTipo(c, s, E2, id, "fusion"', 'catalogo_separar: la especialidad'],
  ['apps/web/app/admin/acciones-negocios.ts', 'primero?.(c)', 'null', 'cambiar las especialidades quita «Profesional»'],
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
