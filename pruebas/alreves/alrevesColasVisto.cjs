// Prueba al revés del guardián colasDecideLoQueVio (Seguridad · S-141, 25 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'colasDecideLoQueVio', V = 'apps/web/lib/visto-colas.ts', AC = 'apps/web/app/admin/acciones-colas.ts', RE = 'apps/web/lib/rentas.ts', CO = 'apps/web/lib/admin-colas.ts', UI = 'apps/web/app/admin/Colas.tsx', AY = 'apps/web/lib/ayuda-cita.ts';
let bien = 0, total = 0;
const casos = [
  [AC, '    if (t.cambio) return E2(V.AYUDA_CAMBIO.es, V.AYUDA_CAMBIO.en);\n', '', 'decidirSop mueve dinero'], // el fallo de origen
  [AC, 'ayuda: q.hid, visto });', 'ayuda: q.hid, visto: q.hid });', 'decidirSop mueve dinero'],
  [AC, '    if ((await V.tomarSolicitud(c, { op: q.op, ayuda: q.subject_id, visto })).cambio) return no(E2(V.AYUDA_CAMBIO.es, V.AYUDA_CAMBIO.en));', '', 'reponerSop repone'],
  [AC, 'if (hoy?.ampliada !== ampliada) {', 'if (false) {', 'mientras salía el dinero'],
  [AC, 'visto: d?.visto ?? null }, s.id,', 'visto: null }, s.id,', 'decidirRenta deja caer'],
  [RE, '?.v !== d?.visto) return { ok: false, msg: RENTA_CAMBIO };', '?.v === null) return { ok: false, msg: RENTA_CAMBIO };', 'resolverDano decide'],
  [V, 'for update nowait`', 'for update`', 'sin esperar por la última'], // con el cobro en la mano, se trabaría con quien termina una devolución
  [V, 'typeof x.visto === "string" && x.visto === h.visto', '(x.visto == null || x.visto === h.visto)', 'algo que no se miró'], // una pantalla vieja decidiría a ciegas
  [V, '${h}.updated_at)::text`', '${h}.created_at)::text`', 'es su updated_at'],
  [AC, '(3) El cierre del caso con lo que de verdad salió.\n  return V.sinTrabarse(() => tx(', '(3) El cierre del caso con lo que de verdad salió.\n  return (0, V.nada)(() => tx(', 'se cruza con otro camino'],
  [UI, 'if (err) refrescar(alDia); onBack();', 'onBack();', 'deja el caso como se abrió'],
  ['apps/web/lib/cobros.ts', 'await guardar().catch((e) => { if ((e as { code?: string })?.code !== "40P01") throw e; return guardar(); })', 'await guardar()', 'cerrarDevolucionPago no se repite'],
  [AY, 'await guardar().catch((e) => { if ((e as { code?: string })?.code !== "40P01") throw e; return guardar(); })', 'await guardar()', 'pedirAyudaCita no se repite'],
  [V, '${r}.said_photo, ', '', 'no mira said_photo'],
  [AY, '            ${SIN_RESPUESTA}, updated_at = now()\n', '            ${SIN_RESPUESTA}\n', 'sin mover su updated_at'],
  [AY, 'h.escalated_by end, ${SIN_RESPUESTA}, updated_at = now()\n', 'h.escalated_by end, ${SIN_RESPUESTA}\n', 'sin mover su updated_at'],
  ['apps/web/lib/citas-no-atendida.ts', 'plazo_ayuda(business_id, now()), updated_at = now() where', 'plazo_ayuda(business_id, now()) where', 'sin mover su updated_at'],
  [CO, '${VISTO_AYUDA_SQL("h")} as visto', "'' as visto", 'la ficha de la ayuda'],
  [CO, '${VISTO_RENTA_SQL("r")} as visto', "'' as visto", 'la ficha de la renta'],
  [UI, 'decidirSop(k.id, m, v, clave, cp?.id ?? null, null, h.visto)', 'decidirSop(k.id, m, v, clave, cp?.id ?? null)', '«Resolver» no manda'],
  [UI, 'reponerSop(k.id, m, h.visto)', 'reponerSop(k.id, m)', '«Reponer» no manda'],
  [AC, 'typeof visto !== "string" || (await EM.vistoEscrito(', '(await EM.vistoEscrito(', 'decidirMano decide'], // sin decir qué se miró, y con el artículo sin ficha, null sería igual a null
  [AC, 'q.business_id)) !== visto) return E2(V.ESCRITO_CAMBIO.es', 'q.business_id)) === null) return E2(V.ESCRITO_CAMBIO.es', 'decidirMano decide'],
  ['apps/web/lib/escrito-a-mano.ts', '${i}.name, ${i}.descr, ', '${i}.name, ', 'no mira .descr'],
  ['apps/web/lib/escrito-a-mano.ts', '${VISTO_ESCRITO_SQL("i")} as visto', "'' as visto", 'la ficha de lo escrito a mano'],
  [UI, 'decidirMano(k.id, true, t, m.visto)', 'decidirMano(k.id, true, t)', 'lo escrito a mano no manda'],
  [UI, 'decidirRenta(k.id, { visto: r.visto, asunto: "volvio"', 'decidirRenta(k.id, { asunto: "volvio"', 'la renta no manda'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `falló por otra cosa: ${Z[0] ?? String(e.stderr).slice(0, 160)}`]; }
  finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
let limpio = true; try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { limpio = false; console.log(String(e.stderr).slice(0, 900)); }
console.log(`${G} al revés: ${bien}/${total} · limpio después: ${limpio ? 'sí' : 'NO'}`); process.exit(bien === total && limpio ? 0 : 1);
