// Prueba al revés de formaConMotor (22 dic, contrato de formas de cobro; guardianes/fragmentos/forma-con-motor.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Un caso con texto original null crea el archivo (una migración nueva) y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'formaConMotor';
const C = (n) => `apps/web/lib/cobro/${n}.ts`, MU = (n) => `pruebas/cobro/${n}.json`, SV = 'apps/web/lib/servicios.ts', OF = 'apps/web/lib/oficios.ts', CK = 'apps/web/lib/catalogo-kinds.ts';
const M5 = 'packages/db/migrations/0525_formas_de_cobro.sql', M7 = 'packages/db/migrations/0527_formas_de_cobro_sin_checks.sql', NUEVA = 'packages/db/migrations/9999_alreves_formas.sql';
const TX = (s) => `begin;\n${s}\ncommit;\n`;
// [archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  // (1) los archivos
  [C('indice'), 'EDU, NINOS, DEPORTE', 'EDU, DEPORTE', 'una categoría fuera del índice', 'indice.ts junta todos los archivos'],
  [C('auto'), 'import type { CobroCat } from "./tipo";', 'import type { CobroCat } from "./tipo";\nimport { db } from "../db";\nvoid db;', 'un archivo de formas que importa código', 'no cargan'],
  [C('bell'), 'kinds: []', 'kinds: ["fijo"]', 'una forma sin motor que la cobre', 'tiene motor si y solo si tiene formas'],
  [C('auto'), '"insp", "grua"]', '"insp", "grua", "grua"]', 'una forma repetida', 'una forma repetida'],
  [C('trans'), '#limpiarTrans', '#limpiarViaje', 'un motor que no existe', 'no exporta limpiarViaje'],
  // (2) charge_kinds y el nombre
  [C('pro'), '"walk", "cotiza"]', '"walk", "cotiza", "iguala"]', 'una forma sin su insert', '«iguala» no está en charge_kinds'],
  [M5, `  ('pct', '{"es":"% solo si ganas","en":"% only if you win"}', true),\n`, '', 'quitar una forma de la siembra', '«pct» no está en charge_kinds'],
  [C('auto'), '"insp", "grua"]', '"insp", "grua", "renta"]', 'ofrecer una forma que no es del catálogo', '«renta» no es del catálogo'],
  [C('fiesta'), 'es: "Paquete"', 'es: "Combo"', 'un nombre distinto al de la base', '«pack» se llama distinto en charge_kinds'],
  [C('ninos'), 'etiquetas: {}', 'etiquetas: { mes: { es: "Por mes", en: "Per month" } }', 'el nombre en dos archivos', '«mes» ya la nombra'],
  [C('pro'), '    pct: { es: "% solo si ganas", en: "% only if you win" },\n', '', 'una forma sin nombre', '«pct» no tiene etiqueta'],
  [C('ninos'), 'etiquetas: {}', 'etiquetas: { goma: { es: "Por llanta", en: "Per tire" } }', 'nombrar una forma ajena', 'etiqueta de «goma»'],
  [NUEVA, null, TX(`insert into charge_kinds (key, name) select 'silla', '{"es": "Por silla"}' on conflict (key) do nothing;`), 'un insert que el guardián no sabe leer', 'un insert en charge_kinds va como en la receta'],
  // (3) el motor la acepta, con su regla de dinero
  [SV, 'if (!KINDS_SP[rubro].includes(k)) return', 'if (!KINDS_SP[rubro].includes(k) || k === "proc") return', 'el motor no acepta una forma declarada', 'limpiarSP no acepta «proc»'],
  [C('pro'), '"walk", "cotiza"]', '"walk", "cotiza", "tele"]', 'una forma nueva que cae en la regla genérica del validador', '«tele» no tiene su muestra'],
  [SV, '      if (cents <= 0) return { ok: false, es: "Ponle el honorario.", en: "Set the fee." };\n', '', 'el motor deja de exigir precio', '«fijo» sin regla de dinero clara'],
  [MU('salud'), ',"por":"la consulta puede ser gratis"', '', 'una forma a $0 sin decir por qué', '«cons» puede guardarse a $0'],
  [SV, 'if (ue.length < 2) return', 'if (false) return', 'el motor deja de exigir los datos de la forma', '«unid»: limpiarFiesta acepta una muestra que tiene que rechazar'],
  [SV, '    if (k === "free") cents = 0;\n    else if', '    if', 'el motor guarda con precio lo que es gratis', '«free»: limpiarSP guarda 5000'],
  // (4) nada más
  [SV, 'if (!KINDS_INSC_RUB[rub].includes(k)) return', 'if (!KINDS_INSC_RUB[rub].includes(k) && k !== "pack") return', 'el motor acepta una forma que su categoría no declara', 'limpiarInsc acepta en NEG-NINOS formas que no están'],
  [SV, 'if (!KINDS_INSC_RUB[rub].includes(k)) return', 'if (![...KINDS_INSC_RUB[rub], "fecha"].includes(k)) return', 'una forma de otro motor en Deporte', 'limpiarInsc acepta en NEG-DEPORTE formas que no están'],
  // (5) una sola lista
  [SV, 'export const KINDS_TRANS: readonly string[] = TRANS.kinds;', 'export const KINDS_TRANS: readonly string[] = ["asiento", "priv", "caja", "cotiza"];', 'la lista otra vez en el validador', 'KINDS_TRANS vuelve a escribir la lista'],
  [OF, 'export const KINDS: Record<Rubro, readonly string[]> = { auto: AUTO.kinds, hogar: HOGAR.kinds };', 'export const KINDS: Record<Rubro, readonly string[]> = { auto: AUTO.kinds, hogar: ["visita", "fijo", "hora", "area", "pres", "emer", "plan"] };', 'la lista de Hogar otra vez en oficios.ts', 'KINDS vuelve a escribir la lista'],
  [CK, '= Object.fromEntries(COBROS.map((c) => [c.cat, c.kinds]));', '= { ...Object.fromEntries(COBROS.map((c) => [c.cat, c.kinds])), "NEG-BELL": ["fijo"] };', 'una categoría a mano en catalogo-kinds.ts', 'KINDS_CAT sale entera'],
  [NUEVA, null, TX("alter table items add constraint items_svc_kind_check check (svc_kind = any (array['fijo', 'silla'])) not valid;"), 'rehacer el check con la lista', 'una lista de formas en un check'],
  // (6) la base
  [NUEVA, null, TX('alter table items drop constraint items_svc_kind_fk;'), 'quitar la llave de items', 'quita o cambia lo que hace cumplir'],
  [NUEVA, null, TX('drop trigger if exists subcategory_profiles_formas on subcategory_profiles;'), 'quitar el disparador de los perfiles', 'quita o cambia lo que hace cumplir'],
  [NUEVA, null, TX('grant insert on charge_kinds to tolatino_app;'), 'dejar que la app agregue formas', 'quita o cambia lo que hace cumplir'],
  [M5, 'revoke insert, update, delete on charge_kinds from tolatino_app;\n', '', 'la app escribe charge_kinds', 'falta que la app no escriba charge_kinds'],
  [M7, 'create trigger service_templates_forma before insert or update of svc_kind on service_templates', 'create trigger service_templates_forma before insert on service_templates', 'una plantilla que cambia de forma sin comprobarla', 'falta el disparador de las plantillas'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  try { l = correr(); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
