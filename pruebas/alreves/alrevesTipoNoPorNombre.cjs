// Prueba al revés del catálogo abierto, pieza CA-3 (21 dic): tipoNoPorNombre (el tipo de negocio de las 9 categorías sale de la base, nunca del nombre
// de la subcategoría; los lectores lo traen en su consulta con el forzado delante; el tipo forzado del Super Admin valida, audita y avisa). Un caso por
// cada uno de los 9 mapas que había (vuelve el mapa nombre → tipo a su archivo), más los lectores y la acción. Se inyecta el defecto, el guardián debe
// fallar; se restaura. Solo textos (sin base). Lo que pasa de verdad en el servidor y en la base: pruebas/e2e/cat-tipos-lectores.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const L = (f) => `apps/web/lib/${f}.ts`, AN = 'apps/web/app/admin/acciones-negocios.ts';
const G = 'tipoNoPorNombre';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // Los 9 mapas por nombre (o por id) vuelven
  [G, L('salud-pro-comun'), 'export const KINDS_PRO', 'const PK = [[1, 2, "inm"], [3, 3, "doc"], [4, 4, "law"], [19, 24, "tax"]];\nexport const KINDS_PRO'], // Profesionales por rango de id
  [G, L('salud-pro-comun'), 'export const KINDS_PRO', 'const esPro = (s: string) => /^NEG-PRO-(\\d{2})$/.exec(s);\nexport const KINDS_PRO'], // Profesionales por el id NEG-PRO-NN
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst KS = [["Karaoke", "karaoke"], ["Billar", "billar"], ["Discoteca", "club"]];'], // KS de Noche
  [G, L('inmuebles-comun'), 'export const KINDS_INM', 'export const KS_INM = [["Cuartos en renta", "cuarto"], ["Casas en venta", "venta"], ["Avalúo", "serv"]];\nexport const KINDS_INM'], // KS_INM
  [G, L('fe-comun'), 'export const KINDS_FE', 'export const KS_FE = [["Parroquia católica", "misa"], ["Funeraria", "fun"], ["Despensa de alimentos", "ayuda"]];\nexport const KINDS_FE'], // KS_FE
  [G, L('inscripciones-comun'), 'export const KINDS_EDU', 'const KS_EDU = [["Ayuda con tareas", "tutor"], ["Oratoria", "coach"], ["Clases de música", "arte"]];\nexport const KINDS_EDU'], // KS_EDU
  [G, L('transporte'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst KS = [["Chofer privado", "air"], ["Grúas", "grua"], ["Viajes locales", "taxi"]];'], // KS de Transporte
  [G, L('autos-comun'), 'export const KINDS_AUTOS', 'export const KS_AUTOS = [["Sin crédito", "bhph"], ["Motocicletas", "moto"], ["Autos de lujo", "lux"]];\nexport const KINDS_AUTOS'], // KS_AUTOS
  [G, L('deporte-comun'), 'export const KINDS_DEP', 'export const KS_DEP: Record<string, string> = { "Gimnasio": "gym", "Liga de fútbol": "liga", "Yoga": "clase" };\nexport const KINDS_DEP'], // KS_DEP (como objeto)
  [G, L('ninos-comun'), 'export const KINDS_NINOS', 'export const KS_NINOS = [["Guardería", "guard"], ["Niñera por horas", "ninera"], ["Campamento de verano", "camp"]];\nexport const KINDS_NINOS'], // KS_NINOS
  [G, 'apps/web/app/panel/Panel.tsx', 'import ', 'const T = [["Karaoke", "karaoke"], ["Cantina", "banda"], ["Lounge", "lounge"]];\nimport ', ], // un mapa nuevo en una pantalla
  // Revisión de CA-3 (22 dic) · la CLASE «tipo por nombre», en otras formas (antes pasaban limpias)
  [G, L('noche'), 'type Q = Pool | PoolClient;', "type Q = Pool | PoolClient;\nconst KS = [['Karaoke', 'karaoke'], ['Billar', 'billar']];"], // comillas simples y solo 2 pares
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst KS = [[`Karaoke`, `karaoke`], [`Billar`, `billar`]];'], // comillas invertidas
  [G, L('noche'), 'type Q = Pool | PoolClient;', "type Q = Pool | PoolClient;\nconst KS = [{ nombre: 'Karaoke', tipo: 'karaoke' }, { nombre: 'Billar', tipo: 'billar' }];"], // objetos { nombre, tipo }
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst KS = [{ kind: "karaoke", name: "Karaoke" }, { kind: "billar", name: "Billar" }];'], // objetos al revés { kind, name }
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst KS: Record<string, string> = { Karaoke: "karaoke", Billar: "billar" };'], // propiedades sin comillas
  [G, L('noche'), 'type Q = Pool | PoolClient;', "type Q = Pool | PoolClient;\nconst kindDe = (subs: string[]) => (subs.includes('Karaoke') ? 'karaoke' : 'bar');"], // includes(nombre) ? tipo
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst kindDe = (subs: string[]) => subs.some((s) => s === "Billar") && "billar";'], // === nombre && tipo
  [G, L('transporte'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nfunction kindDe(n: string) { if (n === "Grúas") return "grua"; return "taxi"; }'], // if (=== nombre) return tipo
  [G, L('transporte'), 'type Q = Pool | PoolClient;', "type Q = Pool | PoolClient;\nfunction kindDe(n: string) { switch (n) { case 'Grúas': return 'grua'; default: return 'taxi'; } }"], // switch (nombre) case
  [G, L('transporte'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nfunction kindDe(n: string) { let k = "taxi"; if (n === "Grúas") k = "grua"; return k; }'], // === nombre → asigna el tipo
  // Los lectores
  [G, L('salud-pro'), 'proKind(b.tipo)', 'proKind(null)'], // Profesionales sin el tipo de la base
  [G, L('noche'), 'kind_override as ov, ${TIPO_SQL()} as tipo', 'kind_override as ov, null as tipo'], // Noche no lo trae en su consulta
  [G, L('fe'), 'kindFeDe(b.tipo, b.ov)', 'kindFeDe(b.tipo, null)'], // Iglesias ignora el forzado
  [G, L('inscripciones'), 'kindFeDe(x.tipo, x.ovFe)', 'kindFeDe(x.tipo, x.ov)'], // la inscripción de Iglesias lee el forzado de insc_settings (no tiene filas)
  [G, L('tipo-negocio-comun'), '  if (forzado && (validos as readonly string[]).includes(forzado)) return forzado as K;\n', ''], // el forzado deja de ganar
  // La acción del Super Admin
  [G, AN, "where category_id = $1 and key = $2 and status = 'on' for share`, [x.cat, kind]", "where key = $2 and $1::text is not null for share`, [x.cat, kind]"], // un tipo de otra categoría o apagado
  [G, AN, 'before: { categoria: x.cat, tipo: ov ??', 'antes: { categoria: x.cat, tipo: ov ??'], // sin el antes en la auditoría
  [G, AN, "texto: `To'Latino ajustó el tipo de tu negocio: ahora es", "texto: `To'Latino cambió algo: ahora es"], // el dueño no se entera
  [G, AN, 'const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {\n    // El negocio ya está bloqueado', 'const r = await hacer(id, "editar", "sin motivo", async (c, s, b, m) => {\n    // El negocio ya está bloqueado'], // sin el motivo de quien actúa
  // control: una lista [clave, etiqueta] (como KINDS_LOCAL) no es un mapa nombre → tipo
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst ETQ = [["karaoke", "Karaoke"], ["billar", "Billar"], ["club", "Discoteca"]];', false],
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst ETQ = [{ key: "karaoke", label: "Karaoke" }, { key: "billar", label: "Billar" }];', false], // etiquetas en objetos
  [G, L('noche'), 'type Q = Pool | PoolClient;', 'type Q = Pool | PoolClient;\nconst esCat = (c: string) => (c === "NEG-NOCHE" ? "bar" : "club");', false], // un id de categoría no es un nombre
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
