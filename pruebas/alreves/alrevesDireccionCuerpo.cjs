// Prueba al revés de direccionEnElCuerpo (23 dic · Seguridad · S-75): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'direccionEnElCuerpo';
const RU = 'apps/web/app/api/direcciones/route.ts', C = 'apps/web/app/_dir/DireccionCampo.tsx', T = 'apps/web/lib/contar-toque.ts', V = 'apps/web/app/api/vivo/route.ts';
const casos = [
  // La ruta.
  [RU, 'export async function POST(', 'export async function PUT(', 'sin POST'],
  [RU, 'const MAX = 1024;', 'const MAX = 1024 * 1024;', 'el cuerpo sin su tope'],
  [RU, 'if (t === null) return mal(413);', '', 'lo que pasa del tope no se dice'],
  [RU, 'dentroDelTope("dir", quien, 120)', 'dentroDelTope("dir", quien, 12000)', 'otro tope'],
  [RU, 'dentroDelTope("dir", quien, 120)', 'dentroDelTope("lista", quien, 120)', 'otra clave del tope'],
  [RU, 'const quien = u?.id ?? (await ipCliente()) ?? "sin-ip";', 'const quien = String(Math.random());', 'el tope no es por persona'],
  [RU, 'if (typeof b.q !== "string") return mal(400);', '', 'el texto sin revisar'],
  [RU, ' && Math.abs(lat) <= 90', '', 'el punto fuera del mapa'],
  [RU, 'export function GET() {', 'export function GET(req: NextRequest) {', 'el GET recibe la petición'],
  [RU, 'const q = b.q.slice(0, 120)', 'const q = (req.nextUrl.searchParams.get("q") ?? b.q).slice(0, 120)', 'vuelve a leer la dirección'],
  // La pantalla.
  [C, 'fetch("/api/direcciones", { method: "POST"', 'fetch(`/api/direcciones?${new URLSearchParams(cuerpo as never)}`, { method: "POST"', 'algo detrás de la dirección'],
  [C, 'fetch("/api/direcciones", { method: "POST"', 'fetch("/api/direcciones", { method: "GET"', 'por GET'],
  [C, 'const j = (await r.json()) as { items?: Sug[] };', 'void fetch("/api/otra"); const j = (await r.json()) as { items?: Sug[] };', 'otra llamada en la pantalla'],
  // La misma pregunta, desde otro archivo.
  [T, 'export function ', 'export const zzF = (x: string) => fetch(`/api/direcciones?q=${x}`);\nexport function ', 'otro archivo, con el texto detrás'],
  [T, 'export function ', 'export const zzG = (p: URLSearchParams) => fetch(`/api/direcciones?${p}`);\nexport function ', 'otro archivo, con una variable cualquiera'],
  [T, 'export function ', 'export const zzH = (p: string) => fetch("/api/direcciones" + p, { method: "POST" });\nexport function ', 'otro archivo, sumando textos'],
  [T, 'export function ', 'export const zzI = (B: string, x: string) => fetch(`${B}/direcciones?q=${x}`);\nexport function ', 'la base en una variable'],
  [T, 'export function ', 'export const zzJ = (x: string) => fetch("/api/" + "direcciones?q=" + x);\nexport function ', 'en dos trozos'],
  [T, 'export function ', 'export const zzK = (p: URLSearchParams) => fetch("/api/" + `direcciones?${p}`);\nexport function ', 'en dos trozos, con una variable'],
  [T, 'export function ', 'export const zzL = (x: string) => fetch("api/direcciones" + x);\nexport function ', 'sin la barra del principio'],
  // La clase, en otros archivos.
  [T, 'export function ', 'export const zzA = (a: number, b: number) => fetch(`/api/cerca?x=1&lat=${a}&lng=${b}`);\nexport function ', 'otra petición con el punto'],
  [T, 'export function ', 'export const zzB = (t: string) => fetch("/api/quien?tel=" + t);\nexport function ', 'con el teléfono, sumando textos'],
  [T, 'export function ', 'export const zzC = (t: string) => { const zp = new URLSearchParams(); zp.set("email", t); return zp; };\nexport function ', 'con el correo, por set'],
  [T, 'export function ', 'export const zzD = (lat: string) => new URLSearchParams({ lat });\nexport function ', 'con el punto, en un objeto'],
  [V, 'export async function GET(', 'export const zzE = (req: Request) => new URL(req.url).searchParams.get("phone");\nexport async function GET(', 'una ruta que lo lee de su dirección'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (f) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}] ${f}`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(f); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
