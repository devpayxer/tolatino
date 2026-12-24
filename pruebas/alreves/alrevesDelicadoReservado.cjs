// Prueba al revés de delicadoReservado (23 dic, Seguridad · S-36; guardianes/fragmentos/delicado-reservado.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y
// al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/compa-confidencial-s36.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'delicadoReservado', L = 'apps/web/lib/', D = L + 'delicado.ts', K = L + 'compa/conversacion.ts', RA = L + 'compa/respuesta-auto.ts', MS = L + 'mensajes.ts', PN = 'apps/web/app/panel/',
  M = 'packages/db/migrations/0805_subcategorias_delicadas.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, 'if not exists delicada boolean;', 'if not exists delicada boolean not null default false;', 'nacen sin valor'],
  [M, 'where s.id = p_subcategoria), true)', 'where s.id = p_subcategoria), false)', 'cuenta como delicada'],
  [M, 'where s.id = p_subcategoria), false)', 'where s.id = p_subcategoria), true)', 'o que no existe, El Compa no lee'],
  [M, "select b.category_id in ('NEG-SALUD', 'NEG-FE')\n", "select b.category_id in ('NEG-SALUD')\n", 'un negocio es delicado'],
  [M, "where not subcategoria_compa_lee(x.id))", "where false)", 'solo si puede en todas sus subcategorías'],
  [D, 'rows[0]?.v !== true; } catch { return true; }', 'rows[0]?.v === false; } catch { return false; }', 'ante la duda, El Compa no entra'],
  [K, '  if (await compaSinMensajes(negocio)) return false;', '', 'debeContestarAuto: donde'],
  [K, '  if (await compaSinMensajes(x.negocio.id)) return { off: true, porque: "delicado" };', '', 'respuestaAuto: donde'],
  [K, '  if (await compaSinMensajes(x.negocio.id)) return null;', '', 'respuestaAutoCanal: donde'],
  [K, '  if (await compaSinMensajes(String(x.negocio))) return { ok: false, msg: SIN_COMPA };\n', '', 'probarAuto: donde'],
  [K, '  if (await compaSinMensajes(negocio)) return { ok: false, msg: SIN_COMPA };\n', '', 'borradorNegocio: donde'],
  [RA, '  if (x.enabled === true && (await compaSinMensajes(negocio))) return no(SIN_COMPA.es, SIN_COMPA.en);\n', '', 'guardarAuto: donde'],
  [RA, ' || (await compaSinMensajes(negocio))) return false;', ') return false;', 'el botón no se ofrece'],
  [RA, 'on: !delicado && enabled', 'on: enabled', 'el panel recibe que está apagado'],
  [RA, ' and negocio_compa_lee(b.id) as enabled', ' as enabled', 'el Super Admin no lo ve encendido'],
  [PN + 'CompaPanel.tsx', '  if (a.reservado) {', '  if (false) {', 'el panel dice por qué está apagado'],
  [PN + 'MensajesPanel.tsx', 'tag: k.reservado ? null : ', 'tag: ', 'el panel dice por qué está apagado'],
  [D, '  hoy_guardado: ["sal_hoy", "del_hoy"],\n', '', 'hoy_guardado tiene su versión reservada'],
  [D, 'if (!b || b.cat === "NEG-SALUD" ', 'if (!b) return tpl; if (b.cat === "NEG-SALUD" ', 'sin saber de quién es, el neutro'],
  [D, ' || b.cat === "NEG-FE") return p[0];', ') return p[0];', 'Doctores, Iglesias o sin saber'],
  [D, 'b.cat === "NEG-PRO" || b.delicado !== false ? p[1] : tpl', 'b.cat === "NEG-PRO" ? p[1] : tpl', 'los delicados, sin el texto'],
  [MS, 'avisar(u.id, "biz_msg", v, { deNegocio: negocio, ', 'avisar(u.id, "biz_msg", v, { ', 'el aviso biz_msg dice de qué negocio es'],
  [L + 'canales/barrido.ts', '{ deNegocio: a.bid, ', '{ ', 'el aviso busqueda_hay dice de qué negocio es'],
  [L + 'novedades.ts', "n.tpl in ('sal_oferta', 'del_oferta') and ", "n.tpl in ('sal_oferta') and ", 'también cuenta para el tope'],
  [M, "('sal_msg', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{\"es\":\"Tienes un mensaje nuevo\"", "('sal_msg', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{\"es\":\"Mensaje de {negocio}\"", 'sin ninguna variable y privada'],
  [M, "('biz_sal_msg', 'biz', null, true, 'sin_push', true, true,", "('biz_sal_msg', 'biz', null, true, 'sin_push', true, false,", 'sin ninguna variable y privada'],
  [M, '{negocio} publicó algo nuevo. Míralo', '{negocio}: {titulo}. Míralo', 'puede decir el negocio, nunca el texto'],
  [L + 'fe-horario.ts', "w.kind in ('misa', 'culto', 'oracion')", "w.kind <> ''", 'su horario de misas o cultos, sin los grupos'],
  [L + 'fe-horario.ts', '" Nuestro horario de siempre:"', '" Hoy:"', 'nunca de hoy ni de una fecha'],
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
