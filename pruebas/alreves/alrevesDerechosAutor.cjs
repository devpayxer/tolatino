// Prueba al revés de derechosDeAutor (24 dic, carril Confianza, pieza 2): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/derechos-autor.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'derechosDeAutor', L = 'apps/web/lib', AD = 'apps/web/app/admin', DM = 'packages/db/migrations';
const DE = `${L}/derechos.ts`, AC = `${AD}/acciones-colas.ts`, M6 = `${DM}/1226_derechos_avisos.sql`, M7 = `${DM}/1227_derechos_retencion.sql`, FA = 'apps/web/app/(app)/dmca/acciones.ts';
// [archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [M6, 'alter table dmca_private force row level security;', '', 'no tiene su RLS'],
  [`${DM}/1229_derechos_correo.sql`, "to_email = 'privado@tolatino.invalid' and", '', 'en claro un correo'],
  [`${L}/topes.ts`, '/* Suma uno', 'export const x = "dmca_private";\n/* Suma uno', 'fuera de lib/derechos.ts'],
  [DE, "[k.id, cifrar(d.nombre), cifrar(JSON.stringify(d))]", "[k.id, cifrar(d.nombre), JSON.stringify(d)]", 'entran sin cifrar'],
  [DE, 'idem: x.idem, privado: true }', 'idem: x.idem }', 'no va privado'],
  [FA, 'if (!(await mismoOrigen())) return FUERA;\n  const h', 'const h', 'no exige el mismo origen'],
  [DE, 'if (x.mio >= TOPES_DMCA.correoDia) return null;', '', 'antes de guardar'],
  [DE, 'if (n.n >= TOPES_DMCA.dia) {', 'if (false) {', 'antes de guardar'],
  [DE, 'if (typeof p?.web === "string" && p.web.trim())', 'if (false)', 'antes de guardar'],
  ['apps/web/app/(app)/dmca/confirmar/page.tsx', 'return <Confirmar', 'await (await import("@/lib/derechos")).confirmarAviso(String(sp.t)); return <Confirmar', 'tiene que ser el botón'],
  [AC, 'if (await D.esQuienAviso(c, s.id, av)) return MIO(E2);', '', 'alguien que es parte'],
  [AC, 'if (!(await D.deSusCiudades(c, s.cities, av)))', 'if (false)', 'alguien que es parte'],
  [`${L}/admin-colas.ts`, '!pk.desconocido && !parte && !otraCiudad;', '!pk.desconocido;', 'recibe los datos de la otra parte'],
  [DE, 'for (const x of L) if (await esParte(db(), s.id, x.id)) suyos.add(x.id);', '', 'recibe los datos de la otra parte'],
  [DE, 'if (await esQuienAviso(c, staff, aviso)) return "persona";', '', 'no cuenta como parte'],
  [DE, 'datos: datos ? await datosDe(', 'datos: true ? await datosDe(', 'con solo ver la cola'],
  [DE, "email_confirmed_at is not null or source <> 'formulario' as ok", 'true as ok', 'a un correo sin confirmar'],
  [AC, 'const sirve = accion === "pasar" || accion === "reenviar" ? await D.correoSirve(c, k.aviso) : "si";', 'const sirve: string = "si";', 'a un correo sin confirmar'],
  [`${AD}/acciones-derechos.ts`, 'if (await D.esQuienAviso(c, s.id, n.id)) return', 'if (false) return', 'no comprueba lo mismo'],
  [`${AD}/acciones-derechos.ts`, '...P.map((x) => x.user_id)', '...L.map((x) => x.user_id)', 'no comprueba lo mismo'],
  [DE, 'lado: x.negocio ? "negocio" : "persona", quien', 'lado: "persona", quien', 'hecho como negocio'],
  [DE, 'split("+")[0]!', 'split("+").join("+")', 'con +etiqueta'],
  [DE, 'const huellaCorreo =', 'export const X = "op_private";\nconst huellaCorreo =', 'cifrados de otra pieza'],
  [`${L}/correo/index.ts`, '?.[1] ?? "red" : r.error]', '?.[1] ?? r.error : r.error]', 'el texto del proveedor'],
  [`${L}/derechos-vuelta.ts`, "status = 'hidden' and hidden_reason ~ $2 and removed_at is null", "status = 'hidden' and $2 <> '' and removed_at is null", 'oculto por otra causa'],
  [`${L}/derechos-vuelta.ts`, 'if (await retenidoPor(c, x.kind, x.target_id)) return false;', '', 'oculto por otra causa'],
  [`${L}/derechos-vuelta.ts`, 'if (await reponer(c, x)) vuelven.push(x.id);', 'await reponer(c, x); vuelven.push(x.id); if (false) {}', 'de algo que sigue oculto'],
  [`${L}/derechos-vuelta.ts`, 'await V!.seguirVisitas(c, x.business_id!, x.target_id);', '', 'las visitas que esperaban no siguen'],
  [`${AD}/acciones-comunidad.ts`, ' && !(ocultar && (await soloPorAviso(c, "com_post", id)))', '', 'pubOcultar no deja ocultar por otra causa'],
  [`${L}/evt-revision.ts`, ' && !(ocultar && (await soloPorAviso(c, "event", id)))', '', 'ocultarEvento no deja ocultar por otra causa'],
  [`${L}/derechos-retencion.ts`, '  if (n) await (c as PoolClient).query(`select derechos_queda_por_aviso($1, $2)`, [kind, id]);', '', 'resuelta a favor no se anota'],
  [M7, 'count(distinct (i.kind, i.target_id))', 'count(distinct i.notice_id)', 'cuenta avisos en vez de cosas'],
  [M7, "k.status in ('received', 'sent'))", "k.status in ('sent'))", 'cuenta avisos en vez de cosas'],
  [AC, 'if (curso.length) return', 'if (false) return', 'cerrar un negocio por reincidencia'],
  [AC, 'await V.soltarNoAceptado(c, x.n.id);', '', 'lo que se alcanzó a ocultar'],
  [M6, 'new.until_on := derechos_mas_habiles(hoy, mx);', 'new.until_on := new.from_on;', 'no cuida los plazos'],
  [AC, 'update dmca_items set held = true', 'update dmca_items set detail = detail', 'aceptar no va en orden'],
  [AC, 'if (!s || s.role !== "admin") return no(E2("Esto lo decide solo', 'if (!s) return no(E2("Esto lo decide solo', 'solo de un Admin'],
  [M7, "('items', 'item', $q$new.", "('itemz', 'item', $q$new.", 'items no tiene el disparador'],
  [M7, 'create trigger derechos_no_purgar before update on media', 'create trigger derechos_no_purgar after update on media', 'no frena mostrar, purgar o apelar'],
  [`${AD}/acciones-comunidad.ts`, 'await noVuelve(c, "com_post", id, E2)', 'null', 'pubOcultar vuelve a mostrar'],
  [`${AD}/acciones-negocios.ts`, 'await noVuelve(c, "review", String(resena), E2)', 'null', 'resenaOcultar vuelve a mostrar'],
  [`${L}/evt-revision.ts`, 'ocultar ? null : await noVuelve(c, "event", id, E2)', 'null', 'vuelve a mostrar'],
  [`${L}/evt-revision.ts`, 'if (igual && !(ocultar && (await soloPorAviso(c, "event", id))))', 'if (igual)', 'no deja ocultar por otra causa'],
  [`${L}/puestos.ts`, 'update mercado_puestos set status = $2, hidden_reason = $3', 'update items set status = $2, hidden_reason = $3', 'ocultarDelMercado vuelve a mostrar'],
  [`${L}/apelaciones.ts`, 'await noVuelve(c, a.k, a.tid, E2)', 'null', 'decidirApelacion vuelve a mostrar'],
  [`${L}/fotos-revision-copia.ts`, '(await retenidoPor(c, "media", f.id))', 'false', 'devolverQuitada vuelve a mostrar'],
  [`${L}/ayuda-estafa.ts`, 'const queda = await P.levantarArticulo(c, h.business_id, h.ref);', "const queda = null; await c.query(`update items set status = 'live', updated_at = now() where id = $1::bigint`, [h.ref]);", 'quitarRevision vuelve a mostrar'],
  [`${L}/datos/purgar.ts`, 'and not derechos_retiene_cuenta(u.id)', '', 'la purga borra'],
  [M6, 'mn := least(14, greatest(10, cfg_int', 'mn := least(14, greatest(1, cfg_int', 'no cuida los plazos'],
  [`${L}/derechos-retencion.ts`, '  if (new RegExp(SOLO_AVISO).test(motivo.trim())) return true;\n', '', 'puedes apelar'],
  [`${L}/datos/fusionar.ts`, '  await (await import("../derechos")).alFusionarCuentas(c, o.desde, o.hacia);', '', 'se queda en la que se fue'],
  [DE, "decision = 'fusion', reason = 'La cuenta se juntó con otra que ya tiene su caso.'", "decision = 'x', reason = 'La cuenta se juntó con otra que ya tiene su caso.'", 'quedan dos casos de reincidencia'],
  ['apps/web/app/panel/acciones-menu.ts', 'ret = cual === "sin" ? []', 'ret = true ? []', 'el lote dice «listo»'],
  ['apps/web/app/panel/acciones-menu.ts', 'const der = nuevo ? null : await avisoPanel(c, "item", id);', 'const der = null;', 'dice que ya se ve'],
  [AC, 'anuncio: pausar ? "en pausa" : der ? "oculto por un aviso de derechos de autor" :', 'anuncio: pausar ? "en pausa" :', 'dice que no se pudo'],
  ['apps/web/lib/pausas.ts', 'if (aviso) capas.push({ reason: RAZON(aviso) });', '', 'dice que no se pudo'],
  [`${L}/barrido.ts`, '["derechos", async', '["derechosX", async', 'nadie corre los plazos'],
  // Dos avisos sobre lo mismo a la vez, y las copias.
  [`${L}/derechos-vuelta.ts`, '  await candadoCosas(c, L);\n  for (const x of enOrden(L)) {', '  for (const x of enOrden(L)) {', 'volverAMostrar suelta sin el candado'],
  [`${L}/derechos-vuelta.ts`, '  await candadoCosas(c, L);\n  await c.query(`update dmca_items set status = \'kept\'', '  await c.query(`update dmca_items set status = \'kept\'', 'soltarNoAceptado suelta sin el candado'],
  [AC, '    await candadoCosas(c, x.L); // si a la vez', '    // si a la vez', 'decidirDmca acepta sin el candado'],
  [`${L}/derechos-retencion.ts`, '.map((x) => `derechos:${x.kind}:${x.target_id}`))].sort();', '.map((x) => `derechos:${x.kind}:${x.target_id}`))];', 'no se toman todos en el mismo orden'],
  ['apps/web/app/panel/acciones-menu.ts', '    if (der.cosa) return no(der.cosa.es, der.cosa.en);\n', '', 'platoDuplicar copia algo que oculta un aviso'],
  ['apps/web/app/panel/acciones-menu.ts', '      if (der.fotos.length) return no(AVISO_PANEL.es, AVISO_PANEL.en);\n', '', 'un plato usa una foto que oculta un aviso'],
  [`${L}/evt.ts`, '  if (der.cosa) return no(der.cosa.es, der.cosa.en);\n', '', 'repetirEvento copia algo que oculta un aviso'],
  [`${L}/evt.ts`, ' and not (url = any ($4::text[]))', '', 'repetirEvento copia algo que oculta un aviso'],
  [`${L}/novedades.ts`, 'if (der.cosa || der.fotos.length) return', 'if (der.cosa) return', 'guardarNovedad copia algo que oculta un aviso'],
  [`${L}/jobs.ts`, 'id: !p.id && p.de ? String(p.de) : null', 'id: null', 'guardarVacante copia algo que oculta un aviso'],
  [`${L}/inmuebles.ts`, 'const der = await fotosPorAviso(c, ', 'const der = null && await fotosPorAviso(c, ', 'falta fotosPorAviso'],
  [`${L}/derechos-retencion.ts`, "\n    and derechos_retenido('media', m.id::text) is not null", '', 'noSeCopia ya no mira la marca'],
  ['apps/web/app/panel/JobsPanel.tsx', 'de: edita ? null : j0?.id ?? null, ', '', 'no dice de dónde sale'],
  [`${L}/fotos-catalogo.ts`, 'export async function fotosPorAviso(', 'export async function copiarFoto(c: PoolClient) { await c.query(`insert into media (id, url) select gen_random_uuid(), url from media`); }\nexport async function fotosPorAviso(', 'copiarFoto copia algo que oculta un aviso'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${f}: no encontré «${a.slice(0, 60)}»`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg} · ${a.trim().slice(0, 50)}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
