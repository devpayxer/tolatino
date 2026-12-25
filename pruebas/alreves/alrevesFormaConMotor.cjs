// Prueba al revés de formaConMotor (22 dic, contrato de formas de cobro; guardianes/fragmentos/forma-con-motor.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Un caso con «crea» crea el archivo (una migración o un módulo nuevo) y después lo quita.
// Ningún caso depende de qué formas hay HOY en lib/cobro/<categoría>.ts (los carriles las cambian): la lista se lee del contrato, los defectos se inyectan por
// el lugar («dentro de kinds», «al entrar al validador») y las claves de más son inventadas (NADIE) o una que esa categoría no tiene (ajena).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'formaConMotor', NADIE = 'zz_alreves';
const leer = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const C = (n) => `apps/web/lib/cobro/${n}.ts`, MU = (n) => `pruebas/cobro/${n}.json`, SV = 'apps/web/lib/servicios.ts', OF = 'apps/web/lib/oficios.ts', CK = 'apps/web/lib/catalogo-kinds.ts';
const VP = 'apps/web/lib/visible-publico.ts', VJ = 'apps/web/lib/viajes.ts', ED = 'apps/web/lib/edu.ts', Z = 'apps/web/lib/zz-alreves-formas.ts', FR = 'guardianes/fragmentos/forma-con-motor.mjs';
const M5 = 'packages/db/migrations/0525_formas_de_cobro.sql', M7 = 'packages/db/migrations/0527_formas_de_cobro_sin_checks.sql', NUEVA = 'packages/db/migrations/9999_alreves_formas.sql';
const TX = (s) => `begin;\n${s}\ncommit;\n`;
// Un cambio que tiene que encontrar su lugar UNA vez (texto) o la primera (expresión regular).
const por = (a, b) => (t) => { const n = typeof a === 'string' ? t.split(a).length - 1 : a.test(t) ? 1 : 0; if (n !== 1) throw new Error(`el lugar a cambiar aparece ${n} veces`); return t.replace(a, typeof b === 'function' ? b : () => b); };
const masKind = (...ks) => por(/^(  kinds: \[)([^\]]*)(\],)$/m, (_, a, l, z) => `${a}${[l.trim().replace(/,$/, ''), ...ks.map((k) => JSON.stringify(k))].filter(Boolean).join(', ')}${z}`);
const masNombre = (s) => por(/^  etiquetas: \{/m, (m) => `${m} ${s},`);
// Código que corre al ENTRAR al validador (su firma es una línea): vale diga lo que diga el resto de la función. Parámetros: k0, cents, a0 y rub.
const alEntrar = (fn, cod) => por(new RegExp(`^export function ${fn}\\([^\\n]*\\{\\n`, 'm'), (m) => `${m}  ${cod}\n`);
const OK = (k = 'String(k0)', cents = 'cents') => `return { ok: true, k: ${k}, a: {}, cents: ${cents} };`;
const alFinal = (s) => (t) => `${t}\n${s}\n`;
const muestra = (f, cambia) => (t) => { const M = JSON.parse(t); cambia(M); return JSON.stringify(M, null, 2) + '\n'; };
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };

(async () => {
  const P = (await import('../../scripts/catalogo/cobro.mjs')).cargarCobro(R).porArchivo;
  const SIEMBRA = [...leer(M5).matchAll(/^  \('([a-z0-9_]+)', '\{.*\}', true\)[,\n]/gm)].map((m) => m[1]);
  const ajena = (n) => SIEMBRA.find((k) => !P[n].kinds.includes(k)); // una forma del catálogo que esa categoría no tiene
  const conRegla = (n, cero) => { const M = JSON.parse(leer(MU(n))), k = P[n].kinds.find((x) => M[x]?.cero === cero); if (!k) throw new Error(`${n} ya no tiene una forma con «${cero}»: el caso no sembraría nada`); return k; };
  const deEdu = Object.keys(P.edu.etiquetas)[0], deSalud = P.salud.kinds[0], dePro = P.pro.kinds.find((k) => SIEMBRA.includes(k)), nombreTrans = Object.keys(P.trans.etiquetas)[0];
  const TR = JSON.stringify(P.trans.kinds), trSql = P.trans.kinds.map((k) => `'${k}'`).join(', '), LISTA = 'vuelve a escribir la lista de formas';
  // [archivo, cambio (texto → texto) o { crea }, qué defecto, mensaje que tiene que salir ]
  const casos = [
    // (1) los archivos
    [C('indice'), por(/(\[[^\]\n]*)\bNINOS, /, (_, a) => a), 'una categoría fuera del índice', 'indice.ts junta todos los archivos'],
    [C('auto'), por('import type { CobroCat } from "./tipo";', 'import type { CobroCat } from "./tipo";\nimport { db } from "../db";\nvoid db;'), 'un archivo de formas que importa código', 'no cargan'],
    [C('trans'), por(/^  motor: "[^"]*"/m, '  motor: null'), 'formas sin motor que las cobre', 'tiene motor si y solo si tiene formas'],
    [C('auto'), masKind(P.auto.kinds[0]), 'una forma repetida', 'una forma repetida'],
    [C('trans'), por(/#\w+"/, '#limpiarViaje"'), 'un motor que no existe', 'no exporta limpiarViaje'],
    // (2) charge_kinds y el nombre
    [C('pro'), masKind(NADIE), 'una forma sin su insert', `«${NADIE}» no está en charge_kinds`],
    [M5, por(new RegExp(`^  \\('${dePro}', .*\\n`, 'm'), ''), 'quitar una forma de la siembra', `«${dePro}» no está en charge_kinds`],
    [M5, por(new RegExp(`^(  \\('${dePro}', .*), true\\)`, 'm'), (_, a) => `${a}, false)`), 'ofrecer una forma que no es del catálogo', `«${dePro}» no es del catálogo`],
    [C('trans'), por(new RegExp(`\\b${nombreTrans}: \\{ es: "`), (m) => `${m}Otro `), 'un nombre distinto al de la base', `«${nombreTrans}» se llama distinto en charge_kinds`],
    [C('ninos'), masNombre(`${deEdu}: { es: "Otra vez", en: "Again" }`), 'el nombre en dos archivos', `«${deEdu}» ya la nombra`],
    [C('trans'), por(/^  etiquetas: \{[\s\S]*?\n\}/m, '  etiquetas: {},\n}'), 'una forma sin nombre', `«${nombreTrans}» no tiene etiqueta`],
    [C('ninos'), masNombre(`${NADIE}: { es: "De nadie", en: "Nobody" }`), 'nombrar una forma ajena', `etiqueta de «${NADIE}»`],
    [NUEVA, { crea: TX(`insert into charge_kinds (key, name) select '${NADIE}', '{"es": "De nadie"}' on conflict (key) do nothing;`) }, 'un insert que el guardián no sabe leer', 'un insert en charge_kinds va como en la receta'],
    // (3) el motor la acepta, con su regla de dinero
    [SV, alEntrar('limpiarSP', `if (k0 === "${deSalud}") return { ok: false, es: "no", en: "no" };`), 'el motor no acepta una forma declarada', `limpiarSP no acepta «${deSalud}»`],
    [C('pro'), masKind(ajena('pro')), 'una forma nueva que cae en la regla genérica del validador', `«${ajena('pro')}» no tiene su muestra`],
    [SV, alEntrar('limpiarSP', `if (k0 === "${conRegla('pro', 'no')}" && cents === 0) ${OK()}`), 'el motor deja de exigir precio', `«${conRegla('pro', 'no')}» sin regla de dinero clara`],
    [MU('salud'), muestra(MU('salud'), (M) => { delete M[conRegla('salud', 'si')].por; }), 'una forma a $0 sin decir por qué', `«${conRegla('salud', 'si')}» puede guardarse a $0`],
    [SV, alEntrar('limpiarFiesta', `if (k0 === "unid" && cents > 0) ${OK()}`), 'el motor deja de exigir los datos de la forma', '«unid»: limpiarFiesta acepta una muestra que tiene que rechazar'],
    [SV, alEntrar('limpiarFiesta', `if (k0 === "${conRegla('fiesta', 'siempre')}") ${OK(undefined, '777')}`), 'el motor guarda con precio lo que es gratis', `«${conRegla('fiesta', 'siempre')}»: limpiarFiesta guarda 777`],
    // (3) `pide`: exactamente lo que el validador exige a un sugerido (P-0, 0535)
    [C('noche'), por('mesa: ["pax", "dep"]', 'mesa: ["pax"]'), 'un sugerido sin un dato que su motor exige', 'pide.mesa dice «pax» y limpiarNoche exige «dep, pax»'],
    [C('trans'), por(/^  pide: .*\n/m, ''), 'nadie dice qué pide el motor', 'pide.asiento dice «nada» y limpiarTrans exige'],
    [C('deporte'), por('curso: ["sem", "dep"]', 'curso: ["sem", "dep", "team"]'), 'pedir un dato que el motor no exige', 'pide.curso dice «sem, dep, team» y limpiarInsc exige'],
    [SV, por('const sem = n(x.sem, 1, 104), hrs', 'const sem = n(x.sem, 1, 104) ?? 1, hrs'), 'el motor deja de exigir las semanas', 'pide.curso dice'],
    [C('fiesta'), por('unid: ["u"]', 'unid: ["unidad"]'), 'un dato que la base no deja llevar a una plantilla', 'pide.unid: una forma de esta categoría con datos de attrs-plantilla.ts'],
    [C('fe'), por(', curso: "curso"', ''), 'una forma de Iglesias que nadie sabe pedir', 'formas: cada palabra que recibe el motor'],
    // (4) nada más
    [SV, alEntrar('limpiarInsc', `if (rub === "ninos" && k0 === "${ajena('ninos')}") ${OK()}`), 'el motor acepta una forma que su categoría no declara', 'limpiarInsc acepta en NEG-NINOS formas que no están'],
    [SV, alEntrar('limpiarInsc', `if (rub === "dep" && k0 === "${ajena('deporte')}") ${OK()}`), 'una forma de otro motor en Deporte', 'limpiarInsc acepta en NEG-DEPORTE formas que no están'],
    // (5) una sola lista, se llame como se llame y esté donde esté
    [SV, por(/(export const KINDS_TRANS\b[^=]*= )TRANS\.kinds;/, (_, a) => `${a}${TR};`), 'la lista otra vez en el validador', `KINDS_TRANS ${LISTA}`],
    [OF, por(/hogar: HOGAR\.kinds\b/, `hogar: ${JSON.stringify(P.hogar.kinds)}`), 'la lista de Hogar otra vez en oficios.ts', `KINDS ${LISTA}`],
    [SV, alFinal(`export const SILLAS = ${TR};`), 'la lista con un nombre cualquiera', `SILLAS ${LISTA}`],
    [SV, alFinal(`export const SILLAS = [...${JSON.stringify(P.trans.kinds.slice(0, 2))}, ...OTRAS] as const;`), 'un pedazo de la lista, sin su motivo', `SILLAS ${LISTA}`],
    [Z, { crea: `export const aceptadas = new Set<string>(${TR});\n` }, 'la lista en un archivo nuevo', `aceptadas ${LISTA}`],
    ['apps/web/app/zz-alreves-formas.tsx', { crea: `export const NOMBRES = { ${P.trans.kinds.map((k) => `${k}: "x"`).join(', ')} };\n` }, 'la lista como claves de un objeto, en una pantalla nueva', `NOMBRES ${LISTA}`],
    [Z, { crea: `export const OPC = [${P.trans.kinds.map((k) => `["${k}", "x"]`).join(', ')}, ["otra", "x"]];\n` }, 'la lista entera en pares, con una palabra de más', `OPC ${LISTA}`],
    [Z, { crea: `export type Silla = ${P.trans.kinds.map((k) => `"${k}"`).join(' | ')};\n` }, 'la lista como un tipo', `Silla ${LISTA}`],
    [Z, { crea: `export const FILTRO = (i: string) => \`\${i}.svc_kind in (${trSql})\`;\n` }, 'la lista en una consulta', `FILTRO ${LISTA}`],
    [Z, { crea: `export const ES = /^(${P.trans.kinds.join('|')})$/;\n` }, 'la lista en una expresión regular', `ES ${LISTA}`],
    ['scripts/catalogo/zz-alreves.mjs', { crea: `export const sillas = "${P.trans.kinds.join(' ')}".split(" ");\n` }, 'la lista en un script del catálogo, como texto', `sillas ${LISTA}`],
    [Z, { crea: `import { A, B } from "./iconos";\nexport const ICONOS = { ${P.trans.kinds.map((k, i) => `${k}: ${i % 2 ? 'A' : 'B'}`).join(', ')} };\n` }, 'la lista como un mapa a íconos', `ICONOS ${LISTA}`],
    [Z, { crea: `import * as I from "./iconos";\nexport const ICONOS = { ${P.trans.kinds.map((k) => `${k}: I.${k}`).join(', ')} };\n` }, 'la lista como un mapa a valores leídos de otro sitio', `ICONOS ${LISTA}`],
    [Z, { crea: `export const ORDEN = { ${P.trans.kinds.map((k, i) => `${k}: ${i}`).join(', ')} };\n` }, 'la lista como un orden que empieza en 0', `ORDEN ${LISTA}`],
    [Z, { crea: `export const PENDIENTE = { ${P.trans.kinds.slice(0, 2).map((k) => `${k}: null`).join(', ')} };\n` }, 'un pedazo de la lista, a null', `PENDIENTE ${LISTA}`],
    [Z, { crea: `export const COBRA = { ${P.trans.kinds.map((k) => `${k}(c: number) { return c; }`).join(', ')} };\n` }, 'la lista como métodos de un objeto', `COBRA ${LISTA}`],
    [Z, { crea: `export enum Silla { ${P.trans.kinds.map((k, i) => `F${i} = "${k}"`).join(', ')} }\n` }, 'la lista como un enum', `Silla ${LISTA}`],
    [Z, { crea: `export type Precios = { ${P.trans.kinds.map((k) => `${k}: number`).join('; ')} };\n` }, 'la lista como los campos de un tipo', `Precios ${LISTA}`],
    [Z, { crea: `export interface Precios { ${P.trans.kinds.map((k) => `${k}?: number`).join('; ')} }\n` }, 'la lista como una interfaz', `Precios ${LISTA}`],
    [Z, { crea: `export function cuenta(k: string) {\n  switch (k) { ${P.trans.kinds.map((k) => `case "${k}": return 1;`).join(' ')} default: return 0; }\n}\n` }, 'la lista en un switch', `cuenta ${LISTA}`],
    [Z, { crea: `export const guiones = "${P.trans.kinds.join('-')}".split("-");\n` }, 'la lista en un texto con guiones', `guiones ${LISTA}`],
    // una excepción que repite la lista ENTERA está atada a su categoría, y vale para las veces que dice
    [C('ninos'), masKind(NADIE), 'una forma nueva de Niños que la página pública y Buscar no enseñan', `«#CURSO_INSC=edu+ninos+deporte» repite la lista de edu, ninos, deporte y no dice «${NADIE}»`],
    [C('trans'), masKind(NADIE), 'una forma nueva de Transporte que el panel no nombra', new RegExp(`Servicios\\.tsx — «#KT=trans» repite la lista de trans y no dice «${NADIE}»`)],
    [VP, por(/(CURSO_INSC = [^\n]* in \()'\w+', /, (_, a) => a), 'una forma menos en la página pública', '«#CURSO_INSC=edu+ninos+deporte» repite la lista de edu, ninos, deporte y no dice'],
    [VJ, alFinal(`export const OTRA = "k in ('asiento', 'priv', 'caja', 'cotiza')";`), 'otra copia de la lista en un archivo que ya tiene su excepción', 'vale para 1 y en el archivo hay 2'],
    [FR, por('"#KT=trans"', '"#KT"'), 'una excepción que es la lista entera y no dice de qué categoría', `es hoy la lista entera de ${C('trans')}`],
    [FR, por('"#KT=trans"', '"#KT=nadie"'), 'una excepción atada a una categoría que no existe', 'nombra una categoría que no está en lib/cobro: nadie'],
    [ED, alFinal(`export const CURSOS = "k in (${P.edu.kinds.map((k) => `'${k}'`).join(', ')})";`), 'la lista otra vez en las consultas de Grupos y cupos', `CURSOS ${LISTA}`],
    [VP, por('export const CURSO_INSC', 'export const CURSO_OTRO'), 'una excepción que ya no existe', 'la excepción «#CURSO_INSC=edu+ninos+deporte» de LEGITIMAS ya no está'],
    [FR, por(/(const LEGITIMAS = \[\n  \[)"[^"]*"/, (_, a) => `${a}""`), 'una excepción sin su motivo', 'de LEGITIMAS no dice su motivo'],
    [CK, por('= Object.fromEntries(COBROS.map((c) => [c.cat, c.kinds]));', '= { ...Object.fromEntries(COBROS.map((c) => [c.cat, c.kinds])), "NEG-BELL": ["fijo"] };'), 'una categoría a mano en catalogo-kinds.ts', 'KINDS_CAT sale entera'],
    [NUEVA, { crea: TX("alter table items add constraint items_svc_kind_check check (svc_kind = any (array['fijo', 'silla'])) not valid;") }, 'rehacer el check con la lista', 'una lista de formas en un check'],
    // (6) la base
    [NUEVA, { crea: TX('alter table items drop constraint items_svc_kind_fk;') }, 'quitar la llave de items', 'quita o cambia lo que hace cumplir'],
    [NUEVA, { crea: TX('drop trigger if exists subcategory_profiles_formas on subcategory_profiles;') }, 'quitar el disparador de los perfiles', 'quita o cambia lo que hace cumplir'],
    [NUEVA, { crea: TX('grant insert on charge_kinds to tolatino_app;') }, 'dejar que la app agregue formas', 'quita o cambia lo que hace cumplir'],
    [M5, por('revoke insert, update, delete on charge_kinds from tolatino_app;\n', ''), 'la app escribe charge_kinds', 'falta que la app no escriba charge_kinds'],
    [M7, por('create trigger service_templates_forma before insert or update of svc_kind on service_templates', 'create trigger service_templates_forma before insert on service_templates'), 'una plantilla que cambia de forma sin comprobarla', 'falta el disparador de las plantillas'],
  ];
  let bien = 0;
  for (const [f, cambio, que, msg] of casos) {
    const ruta = path.join(R, f), crea = typeof cambio !== 'function', orig = crea ? null : fs.readFileSync(ruta, 'utf8');
    let l, nuevo;
    try { if (crea && fs.existsSync(ruta)) throw new Error('el archivo a crear ya existe'); nuevo = crea ? cambio.crea : cambio(orig); if (nuevo === orig) throw new Error('el cambio no cambia nada'); } catch (e) { console.log(`  ✗ «${que}»: ${e.message} (${f})`); continue; }
    fs.writeFileSync(ruta, nuevo);
    try { l = correr(); } finally { if (crea) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
    const suya = l.some((x) => (typeof msg === 'string' ? x.includes(msg) : msg.test(x)));
    if (suya) bien++;
    console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
  }
  const limpio = require('../lib/alreves-fin.cjs')(R);
  console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien === casos.length && limpio ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
