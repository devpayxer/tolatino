// Prueba al revés de marcasDelCatalogo (22 dic, CA-7a P-0, 0535; guardianes/fragmentos/marcas-del-catalogo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje;
// se restaura y al final todo queda limpio. Un caso con «crea» crea una migración y después la quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'marcasDelCatalogo', L = (n) => `apps/web/lib/marcas/${n}.ts`, M = 'packages/db/migrations/0535_plantilla_lleva_lo_que_pide_su_motor.sql', NUEVA = 'packages/db/migrations/9999_alreves_marcas.sql', GEN = 'scripts/catalogo/generar.mjs', M71 = 'packages/db/migrations/0571_plantillas_de_producto.sql';
const por = (a, b) => (t) => { const n = t.split(a).length - 1; if (n !== 1) throw new Error(`el lugar a cambiar aparece ${n} veces`); return t.replace(a, () => b); };
const mig = (s) => ({ crea: `begin;\n${s}\ncommit;\n` });
const casos = [
  // (1) y (2)
  [L('food'), por('  nombres: {', '  nombres: {\n    zz_nueva: { es: "Nueva", en: "New" },'), 'una marca con nombre y sin su insert', 'la marca «zz_nueva» no está en catalog_marks'],
  [NUEVA, mig(`insert into catalog_marks (key, name) values ('zz_base', '{"es":"De la base","en":"From base"}') on conflict (key) do nothing;`), 'una marca en la base sin nombre en la app', 'la marca «zz_base» de catalog_marks no tiene nombre en lib/marcas'],
  [L('food'), por('es: "Picante"', 'es: "Pica mucho"'), 'dos nombres para la misma marca', '«pica» se llama distinto en catalog_marks'],
  [L('merc'), por('  nombres: {', '  nombres: {\n    pica: { es: "Picante", en: "Spicy" },'), 'dos categorías nombran la misma marca', 'la marca «pica» ya la nombra'],
  [L('noche'), por('privado: "espacio_privado"', 'privado: "pica"'), 'una palabra que va a la marca de otra categoría', 'palabras: «privado» va a «pica»'],
  [L('indice'), por('BELL, ', ''), 'una categoría fuera de la lista', 'indice.ts junta todos los archivos de lib/marcas'],
  ['apps/web/lib/catalogo-sub-comun.ts', por('export { MARCA_ETIQ } from "./marcas/indice";', 'export const MARCA_ETIQ: Record<string, Bi2> = {};'), 'la lista de nombres vuelve a escribirse aparte', 'MARCA_ETIQ sale entera de lib/marcas/indice.ts'],
  [NUEVA, mig(`insert into catalog_marks select 'zz_x', '{"es":"Una","en":"One"}'::jsonb;`), 'un insert que no se puede leer', 'va como en la receta'],
  // (3)
  [L('merc'), por('  nombres: {', '  nombres: {\n    ebt: { es: "EBT", en: "EBT" },'), 'una regla de marca', '«ebt» es una regla (reglas.ts) y está de marca'],
  [L('reglas'), por('  tabaco:', '  zz_otro:'), 'el tabaco deja de ser una regla', '«tabaco» es una regla que la app hace cumplir'],
  [L('reglas'), por('"18+": 18', '"18+": 21'), 'la edad equivocada', '18+, 21+ y edad21 son la edad'],
  [GEN, por('else if (regla) mal(', 'else if (false) mal('), 'el generador carga una regla como marca', 'el generador lleva la edad a age_min'],
  // (4)
  [M, por('from unnest(new.marks) as x(k)', "from unnest('{}'::text[]) as x(k)"), 'el disparador deja de mirar las marcas', 'service_templates_marcas() ya no comprueba lo suyo'],
  [M, por('before insert or update of marks on service_templates', 'before insert on service_templates'), 'una marca inventada al editar', 'falta el disparador service_templates_marcas'],
  [M, por('revoke insert, update, delete on catalog_marks from tolatino_app;', ''), 'la app escribe la lista', 'la app puede escribir catalog_marks'],
  [NUEVA, mig(`alter table service_templates add constraint zz_marcas check (marks <@ array['pica']::text[]) not valid;`), 'el check con la lista a mano', 'la lista de marcas vuelve a escribirse en un check'],
  [NUEVA, mig('drop trigger catalog_marks_fija on catalog_marks;'), 'una marca que se puede borrar', 'falta el disparador catalog_marks_fija'],
  // (5)
  [NUEVA, mig(`insert into catalog_age_ready (category_id) values ('NEG-NOCHE') on conflict do nothing;`), 'una categoría que dice exigir la edad sin su prueba', 'NEG-NOCHE entra en catalog_age_ready sin la prueba'],
  [NUEVA, mig('insert into catalog_age_ready (category_id) select id from categories;'), 'todas las categorías de golpe', 'catalog_age_ready solo suma categorías'],
  [M, por('revoke insert, update, delete on catalog_age_ready from tolatino_app;', ''), 'la app dice quién exige la edad', 'la app puede escribir catalog_age_ready'],
  [NUEVA, mig('drop trigger if exists categories_edad_en_espera on categories;'), 'encender una categoría con edad que nadie exige', 'falta el disparador categories_edad_en_espera'],
  [M, por('new.age_min > 0 and new.status', 'new.age_min > 18 and new.status'), 'un sugerido de 18 en una categoría encendida', 'falta el disparador service_templates_edad_en_espera'],
  [M, por("t.status = 'on' and t.age_min > 0;", "t.status = 'on' and t.age_min > 21;"), 'la cuenta de sugeridos con edad deja de contar', 'catalogo_edad_en_espera() ya no comprueba lo suyo'],
  // (6) · 0571
  [M71, por("restricted is distinct from 'tabaco' or (age_min = 21 and in_store_only)$c$),\n    -- Alcohol", "restricted is distinct from 'tabaco' or age_min = 21$c$),\n    -- Alcohol"), 'un sugerido de tabaco fuera de la tienda', 'la base ya no hace cumplir service_templates_tabaco'],
  [NUEVA, mig('alter table service_templates drop constraint service_templates_ebt;'), 'EBT en cualquier producto', 'la base ya no hace cumplir service_templates_ebt'],
  [NUEVA, mig('alter table items drop constraint if exists items_tabaco_en_tienda;'), 'un artículo de tabaco que se pide en línea', 'la base ya no hace cumplir items_tabaco_en_tienda'],
  [M71, por("hold_reason is null or (status = 'off' and ", "hold_reason is null or ("), 'lo que está en espera se enciende', 'la base ya no hace cumplir service_templates_en_espera'],
  [NUEVA, mig('alter table items disable trigger items_de_su_plantilla;'), 'la fila baja la edad de su plantilla', 'falta el disparador items_de_su_plantilla'],
  [M71, por('new.age_min := greatest(new.age_min, t.age_min);', 'new.age_min := coalesce(new.age_min, t.age_min);'), 'el disparador deja de subir la edad', 'items_de_su_plantilla() ya no comprueba lo suyo'],
  [L('reglas'), por('tienda: tabaco || clases', 'tienda: clases'), 'el tabaco de la lista no queda en la tienda', 'columnasDeReglas(tabaco) ya no da'],
  [GEN, por('  if (c.mala) mal(q, ', '  if (false) mal(q, '), 'el generador carga una regla que no conoce', 'el generador ya no lleva las reglas de un producto'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, cambio, que, msg] of casos) {
  const ruta = path.join(R, f), crea = typeof cambio !== 'function', orig = crea ? null : fs.readFileSync(ruta, 'utf8');
  let nuevo, l;
  try { if (crea && fs.existsSync(ruta)) throw new Error('el archivo a crear ya existe'); nuevo = crea ? cambio.crea : cambio(orig); } catch (e) { console.log(`  ✗ «${que}»: ${e.message} (${f})`); continue; }
  fs.writeFileSync(ruta, nuevo);
  try { l = correr(); } finally { if (crea) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
