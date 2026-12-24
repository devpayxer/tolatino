// Prueba al revés de mercadoCobraLoVisto (24 dic, Seguridad · S-48; guardianes/fragmentos/mercado-cobra-lo-visto.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/mer0-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mercadoCobraLoVisto', ME = 'apps/web/lib/mercado.ts', P = 'apps/web/app/(app)/mercado/[num]/';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [ME, 'const v = montoVisto(visto, { total: t.real,', 'const v = montoVisto({ total: t.real, deposito: t.mas }, { total: t.real,', 'mira el pedido bloqueado'],
  [ME, "  await tomarCobros(c, o.id);\n  return opDe(c, numero, filtro, true);", '  return opDe(c, numero, filtro);', 'mira el pedido bloqueado'],
  [ME, "'approved_total', $2::int)", "'aprobado', $2::int)", 'mira el pedido bloqueado'],
  [ME, 'if (o.det.ok_mas_no) return para(', 'if (false) return para(', 'mira el pedido bloqueado'],
  [ME, 'if (retenido) suelta = await marcarSoltadas(c, o.id);', '', 'lo de más se suelta'],
  [ME, '    m = await mirarYAprobar(userId, numero, visto, mas);\n', '', 'se vuelve a mirar'],
  [ME, 't.retenido + t.cobrado, tope ?? t.real)', 't.retenido + t.cobrado)', 'nunca se cobra más de lo que la persona aprobó'],
  [ME, "(details - 'ok_mas' - 'ok_mas_no' - 'weighed_at' - 'rec10')", "(details - 'rec10')", 'borra el OK de antes'],
  [ME, "p.kind = 'extra' and p.status = 'held' and not (o.details ? 'approved_at')", "p.kind = 'extra' and p.status = 'held'", 'solo se suelta lo retenido de más'],
  [ME, 'if (p.cambio) luego = await corregir(c, o, numero, { negocio });', '', 'pesarLinea: cambia un pedido'],
  [ME, 'luego = si ? await corregir(c, o, numero, { usuario: userId }) :', 'luego = si ? null :', 'decidirSustituto: cambia un pedido'],
  [ME, '    luego = await corregir(c, o, numero, { negocio });\n    return', '    return', 'noHay: cambia un pedido'],
  [ME, '`merc-mas-${opId}-${seq}-${mas}-', '`merc-mas-${opId}-${mas}-', 'su número y su llave'],
  [ME, 'if (ap || (await totales(c, opId)).mas !== mas)', 'if (ap)', 'su número y su llave'],
  [ME, "p.kind in ('full', 'extra') and p.status <> 'released') as ret,", "p.kind in ('full', 'extra')) as ret,", 'lo soltado no cuenta'],
  [`${P}MercadoEstado.tsx`, ', ...(v.okMas != null ? { deposito: v.okMas } : {}) })', ' })', 'la pantalla manda el total'],
  [`${P}acciones.ts`, '), visto);', '));', 'la acción pasa lo que la persona vio'],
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
