// Prueba al revés de repartidorSeNiegaARecoger, cuentaPagosConTope, fotoMandaoConInterruptor y topeFotosAtomico (la ruta de la foto del viaje, clase «entrega»)
// (9w-12k3: auditoría de 9w, B-2, C-10, C-11 y C-12). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const AC = 'apps/web/app/repartidor/acciones.ts', TR = 'apps/web/lib/repartidor-tramo.ts', UI = 'apps/web/app/repartidor/turno-bloques.ts', RV = 'apps/web/app/repartidor/Repartidor.tsx';
const RM = 'apps/web/app/api/mandao/foto/route.ts', RR = 'apps/web/app/api/repartidor/foto/route.ts', TF = 'apps/web/lib/tope-fotos.ts';
const casos = [
  // B-2 · «No puedo recogerlo».
  ['repartidorSeNiegaARecoger', AC, '  const r = await negarseARecoger(u.id, String(tramo ?? ""), String(motivo ?? ""));', '  const r = await negarseARecoger(String(tramo ?? ""), String(tramo ?? ""), String(motivo ?? ""));', 'la acción no manda la sesión del repartidor'],
  ['repartidorSeNiegaARecoger', TR, '  if (nota.length < 3) return no("Escribe por qué no puedes recogerlo."', '  if (false) return no("Escribe por qué no puedes recogerlo."', 'se niega sin decir por qué'],
  // Revisión Opus de 9w-12k3 · nunca lo de un tramo entregado; solo en la ida.
  ['repartidorSeNiegaARecoger', TR, "where operation_id = $1::bigint and status = 'cancelled' order by seq", "where operation_id = $1::bigint order by seq", 'suelta también lo del tramo entregado'],
  ['repartidorSeNiegaARecoger', TR, '  if (Number(x.seq) !== 1) return no(', '  if (false) return no(', 'se niega en la vuelta (la ida ya se cobró)'],
  ['repartidorSeNiegaARecoger', UI, 'if (v.vuelta.seq !== 1) { /* la vuelta: «Problema» (revisión Opus de 9w-12k3) */ }\n    else if (!a.negando)', 'if (!a.negando)', 'el botón sale en la vuelta'],
  ['repartidorSeNiegaARecoger', TR, 'await moverTramo({ userId, papel: "driver" }, legId, "cancelled", { nota:', 'await moverTramo({ userId, papel: "system" }, legId, "cancelled", { nota:', 'lo cancela como sistema (se salta que sea el repartidor del tramo)'],
  ['repartidorSeNiegaARecoger', TR, '  for (const t of cancelados) await soltarTramoConCandado(t, { esperaMs: SOLTAR_ESPERA_WEB_MS }).catch(falla(`soltar ${t}`));\n', '', 'lo retenido no se suelta'],
  ['repartidorSeNiegaARecoger', TR, 'incidenciaACola(incId, true)', 'incidenciaACola(incId, false)', 'la incidencia no va en alta'],
  ['repartidorSeNiegaARecoger', TR, '"biz_env_no_recogido"', '"biz_env_nadie_origen"', 'al negocio le llega otro aviso'],
  ['repartidorSeNiegaARecoger', TR, '  return { ok: true };\n}\n\n/* Lo que la pantalla del viaje necesita', '  await (await import("./repartidor-dinero")).cobrarAlRepartidor({ tramo: legId } as never);\n  return { ok: true };\n}\n\n/* Lo que la pantalla del viaje necesita', 'se niega y además se cobra'],
  ['repartidorSeNiegaARecoger', UI, '    else if (!a.negando) B.push({ type: "acts", items: [{ l: E2("No puedo recogerlo"', '    else if (true) B.push({ type: "acts", items: [{ l: E2("No puedo recogerlo"', 'la pantalla nunca ofrece el motivo'],
  ['repartidorSeNiegaARecoger', RV, 'run(() => repTramoNegarse(viaje.id, motivoS)', 'run(() => repTramoNegarse(viaje.id, "")', 'la pantalla no manda el motivo'],
  // C-10 · El enlace de la cuenta de pagos con tope.
  ['cuentaPagosConTope', AC, '  if (!(await dentroDelTope("ruta_pos", `cuenta-pagos:${u.id}`, TOPE_CUENTA_PAGOS))) return { ok: false', '  if (false) return { ok: false', 'cada toque crea un enlace de Stripe sin tope'],
  ['cuentaPagosConTope', AC, 'TOPE_CUENTA_PAGOS = 5', 'TOPE_CUENTA_PAGOS = 5000', 'el tope no limita nada'],
  // C-11 · La foto del viaje, con el tope atómico.
  ['topeFotosAtomico', RR, 'const anotada = await conTopeDeFotos(me.id, "entrega", (c) => c.query(`insert into media', 'const anotada = await db().query(`insert into media', 'la foto del viaje anota fuera del candado'],
  ['topeFotosAtomico', RR, '  if ((await fotosEnLaHora(me.id, "entrega")) >= TOPE_FOTOS.entrega) return MUCHAS();\n', '  const n = (await db().query(`select count(*)::int as n from media where uploaded_by = $1`, [me.id])).rows[0]?.n ?? 0;\n', 'la ruta cuenta sus fotos por su cuenta'],
  ['topeFotosAtomico', RR, 'conTopeDeFotos(me.id, "entrega",', 'conTopeDeFotos(me.id, "mandao",', 'la foto del viaje cuenta con el tope de otra clase'],
  // C-12 · La foto del Mandao con el interruptor por ciudad.
  ['fotoMandaoConInterruptor', RM, '  if (!on) return err(403,', '  if (false) return err(403,', 'se sube la foto con el Mandao apagado en su ciudad'],
  ['fotoMandaoConInterruptor', RM, "flag_en_ciudad('reparto.mandao', $1)", "flag_en_ciudad('reparto.envios', $1)", 'mira el interruptor de los Envíos, no el del Mandao'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
