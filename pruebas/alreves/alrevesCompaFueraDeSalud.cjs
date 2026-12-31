// Prueba al revés de compaFueraDeSalud (23 dic): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/compa-salud.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'compaFueraDeSalud', L = 'apps/web/lib/compa/', I = L + 'interruptores.ts', C = L + 'conversacion.ts', A = L + 'respuesta-auto.ts', H = 'apps/web/app/(app)/cuenta/mensajes/[negocio]/Chat.tsx';
// [guardián, archivo, texto, defecto, mensaje que tiene que salir, varias]
const casos = [
  [G, I, 'SIN_COMPA_EN_MENSAJES = ["NEG-SALUD"', 'SIN_COMPA_EN_MENSAJES = ["NEG-OTRA"', 'lleva Doctores y Medicina'],
  ...['01', '02', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13'].map((n) => [G, I, `, "NEG-PRO-${n}"`, '', `(falta NEG-PRO-${n})`]),
  [G, I, 'COMPA_SOLO_BORRADOR = ["NEG-PRO"]', 'COMPA_SOLO_BORRADOR = ["NEG-PRO-15"]', 'lleva Profesionales entero'],
  [G, I, "category_id = any (${sin}::text[]) then 'salud'", "id = any (${sin}::text[]) then 'salud'", 'lee la categoría del negocio en la base'],
  [G, I, 'subcategory_ids && ${sin}::text[]', 'subcategory_ids[1] = any (${sin}::text[])', 'mira TODAS las subcategorías'],
  [G, I, " or (${b}.category_id = any (${solo}::text[]) and cardinality(${b}.subcategory_ids) = 0)", '', 'sin subcategoría cuenta como abogado'],
  [G, I, 'coalesce((select b.compa_mensajes_desde from businesses b', 'coalesce((select null::timestamptz from businesses b', 'corta en businesses.compa_mensajes_desde'],
  [G, C, 'm.hidden_at is null and ${DESDE_COMPA_SQL("m", "$2")}', 'm.hidden_at is null', 'llevan DESDE_COMPA_SQL'],
  [G, C, "'auto') and ${DESDE_COMPA_SQL(\"m\", \"$2\")}", "'auto')", 'llevan DESDE_COMPA_SQL'],
  [G, I, 'SIN_COMPA_EN_MENSAJES, COMPA_SOLO_BORRADOR];', 'SIN_COMPA_EN_MENSAJES, []];', 'pregunta a la base con las dos listas'],
  [G, I, "when negocio_compa_lee(${b}.id) is not true then 'reservado'", "", 'casoSql() dice «reservado»'],
  [G, I, 'borrador && caso === "profesionales" ? null : caso;', 'borrador && caso !== "salud" ? null : caso;', 'el borrador solo se permite en el resto de Profesionales'],
  [G, I, 'let caso: CasoMensajes | null = "reservado";', 'let caso: CasoMensajes | null = null;', 'ante la duda'],
  [G, C, '  if (await frenoMensajes(t.negocio, false, t.id)) return comoAntes(t, "ya_no");', '', 'antes de leer el hilo'],
  [G, 'apps/web/app/panel/CompaPanel.tsx', 'a.caso === "reservado"', 'false', 'el panel dice por qué en cada caso'],
  [G, 'apps/web/app/admin/N360.tsx', 'a.caso === "reservado"', 'false', '(360) dice por qué en cada caso'],
  [G, 'apps/web/app/admin/ElCompaAdmin.tsx', 'APAGADAS · CONFIDENCIAL', 'APAGADAS', 'El Compa › Negocios dice por qué'],
  [G, I, 'return borrador && caso === "profesionales" ? null : caso;', 'return borrador ? null : caso;', 'el borrador solo se permite en el resto de Profesionales'],
  [G, I, '(x.uso === "auto_reply" || x.mensajes) && x.negocio ?', 'x.mensajes && x.negocio ?', 'antes de mirar los interruptores'],
  [G, C, 'const freno = await frenoMensajes(x.negocio.id, x.borrador, x.donde ?? null);', 'const freno = null as string | null;', 'respuestaAuto() empieza por mirar'],
  [G, C, '(await frenoMensajes(negocio, false, donde)) || !esCrisisCompa(texto)', '!esCrisisCompa(texto)', 'tampoco entra en el hilo de un consultorio'],
  [G, L + 'canales.ts', ' || (await frenoMensajes(negocio))', '', 'por WhatsApp o SMS'],
  [G, C, 'const freno = await frenoMensajes(negocio, true, b.hilo);', 'const freno = null as "salud" | null;', 'el borrador pedido a mano se rechaza'],
  [G, C, 'const freno = await frenoMensajes(String(x.negocio), false, "ajustes");', 'const freno = null as "salud" | null;', '«Pruébalo como cliente» se rechaza'],
  [G, C, 'ciudad, negocio, mensajes: true, donde: b.hilo });', 'ciudad, negocio, donde: b.hilo });', 'dice que lee los mensajes'],
  [G, A, 'ciudad: r.ciudad, negocio, mensajes: true, donde: hilo })', 'ciudad: r.ciudad, negocio, donde: hilo })', 'no se ofrece a un consultorio'],
  [G, A, 'x.enabled === true ? await frenoMensajes(negocio, false, "ajustes") : null;', 'null as "salud" | null;', 'se rechaza en el servidor'],
  [G, A, 'enabled = !!s?.enabled && !caso;', 'enabled = !!s?.enabled;', 'reciben el caso del negocio'],
  [G, 'apps/web/app/panel/CompaPanel.tsx', 'a.caso === "abogados"', 'false', 'el panel dice por qué en cada caso'],
  [G, 'apps/web/app/admin/N360.tsx', 'a.caso === "abogados"', 'false', '(360) dice por qué en cada caso'],
  [G, 'apps/web/app/admin/ElCompaAdmin.tsx', 'APAGADAS · PROFESIONALES', 'APAGADAS', 'El Compa › Negocios dice por qué'],
  [G, 'apps/web/app/panel/MensajesPanel.tsx', '!c.msj.compa.caso ?', 'c.msj.compa ?', 'Mensajes no ofrece'],
  [G, 'apps/web/lib/mensajes.ts', '.lineaEmergencia(b.id, t?.id ?? null).catch(() => true);', '.lineaEmergencia(b.id, t?.id ?? null).catch(() => false);', 'sale en todos los negocios donde El Compa no contesta solo'],
  [G, A, 'return !!(await frenoMensajes(negocio)) ||', 'return !!(await frenoMensajes(negocio, true)) ||', 'sale en todos los negocios donde El Compa no contesta solo'],
  [G, A, ' || (!!hilo && !!(await frenoMensajes(negocio, false, hilo)))', '', 'sale en todos los negocios donde El Compa no contesta solo'],
  [G, I, ' and ${m}.created_at >= compa_hilo_desde(${m}.thread_id)', '', 'corta también en chat_threads.compa_origen_at'],
  [G, H, 'if (c.emergencia) B.unshift(', 'if (c.emergencia && msjs.length) B.unshift(', 'el chat lleva la línea fija'],
  [G, H, 'Emotional crisis: 988.', 'Emotional crisis: 911.', 'el chat lleva la línea fija'],
  [G, H, 'className="sticky ', 'className="', 'el chat lleva la línea fija'],
  [G, 'apps/web/app/panel/CompaPanel.tsx', 'if (a.caso) {', 'if (false) {', 'el panel del consultorio dice'],
  [G, 'apps/web/app/admin/N360.tsx', 'if (a.caso) return [', 'if (false) return [', 'el Super Admin ve'],
  [G, L + 'noticias.ts', 'import "server-only";', 'import "server-only";\nexport const X = "select body from chat_messages";', 'lee los mensajes con un negocio y habla con el modelo'],
];
let bien = 0;
for (const [g, f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, varias ? orig.split(a).join(b) : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
