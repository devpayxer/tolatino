// Prueba al revés de maquetas9wSoloPruebas (9w-p1: las pantallas compuestas de 9w, /diseno-9w, solo en pruebas, con datos de ejemplo y funciones puras). Se inyecta cada
// defecto, el guardián debe fallar con SU mensaje; se restaura. 10 dic: también /diseno-puerta (las 44 pantallas de la Puerta, DECISIONES BK). 14 dic: también /diseno-alcohol (BQ).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const PG = 'apps/web/app/diseno-9w/page.tsx', AB = 'apps/web/app/repartidor/alta-bloques.ts', EB = 'apps/web/app/panel/envios-bloques.ts', RC = 'apps/web/app/_llamada/RepartidorContacto.tsx';
const M = 'maquetas9wSoloPruebas';
const AP = 'apps/web/app/diseno-alcohol/page.tsx', AM = 'apps/web/app/diseno-alcohol/EdadPago.tsx', AR = 'apps/web/app/diseno-alcohol/RevisarId.tsx', AE = 'apps/web/app/(app)/pago/EdadAlcohol.tsx';
const PP = 'apps/web/app/diseno-puerta/page.tsx', PM = 'apps/web/app/diseno-puerta/Maqueta.tsx', PA = 'apps/web/app/diseno-puerta/pantallas-panel.tsx', PT = 'apps/web/app/panel/PuertaPestanas.tsx';
const casos = [
  [PG, 'if (ENTORNO === "produccion") notFound();', '', 'la maqueta se sirve también en producción', M],
  [PG, 'if (ENTORNO === "produccion") notFound();', 'await searchParams; if (ENTORNO === "produccion") notFound();', 'la maqueta lee antes de comprobar el entorno', M],
  [PG, 'import { ENTORNO } from "@/lib/entorno";', 'import { ENTORNO } from "@/lib/entorno";\nimport { yo } from "@/lib/cuenta";', 'la maqueta importa la cuenta', M],
  [PG, 'import { ENTORNO } from "@/lib/entorno";', 'import { ENTORNO } from "@/lib/entorno";\nimport { listaEnvios } from "@/lib/reparto-envios";', 'la maqueta lee envíos reales', M],
  [AB, 'import type { MisPapeles } from "@/lib/repartidor-papeles";', 'import { misPapeles } from "@/lib/repartidor-papeles";', 'la pantalla del alta importa del servidor un valor', M],
  [EB, 'import type { Periodo } from "@/lib/repartidor-terminos";', 'import { proponerTerminos } from "@/lib/repartidor-terminos";', 'la pantalla de Envíos importa del servidor un valor', M],
  [RC, 'import { dosIdiomas } from "@/lib/dos-idiomas";', 'import { dosIdiomas } from "@/lib/dos-idiomas";\nimport { llamarAlRepartidor } from "./acciones";', 'el contacto con el repartidor llama a una acción', M],
  [EB, 'type Fn = () => void;', 'type Fn = () => void;\nconst x = () => fetch("/api/x");', 'la pantalla de Envíos llama al servidor', M],
  // 10 dic · /diseno-puerta (DECISIONES BK)
  [PP, 'if (ENTORNO === "produccion") notFound();', '', 'la maqueta de la Puerta se sirve también en producción', M],
  [PP, 'if (ENTORNO === "produccion") notFound();', 'await searchParams; if (ENTORNO === "produccion") notFound();', 'la maqueta de la Puerta lee antes de comprobar el entorno', M],
  [PM, 'import { dosIdiomas } from "@/lib/dos-idiomas";', 'import { dosIdiomas } from "@/lib/dos-idiomas";\nimport { monitorPuerta } from "@/lib/puerta-panel";', 'la maqueta de la Puerta lee el monitor real', M],
  [PA, 'import type { Ctx, Pantalla } from "./tipos";', 'import type { Ctx, Pantalla } from "./tipos";\nconst x = () => fetch("/api/puerta/escanear");', 'una pantalla de la maqueta llama al servidor', M],
  [PT, '"use client";', '"use client";\nimport { PANEL } from "@/app/diseno-puerta/pantallas-panel";', 'el panel real importa de la maqueta', M],
  // 14 dic · /diseno-alcohol (BQ)
  [AP, 'if (ENTORNO === "produccion") notFound();', '', 'la maqueta del alcohol se sirve también en producción', M],
  [AP, 'if (ENTORNO === "produccion") notFound();', 'await searchParams; if (ENTORNO === "produccion") notFound();', 'la maqueta del alcohol lee antes de comprobar el entorno', M],
  [AM, 'import { dosIdiomas } from "@/lib/dos-idiomas";', 'import { dosIdiomas } from "@/lib/dos-idiomas";\nimport { decidirAlcohol } from "@/lib/alcohol-venta";', 'la maqueta del alcohol importa la decisión real', M],
  [AR, 'import { dosIdiomas } from "@/lib/dos-idiomas";', 'import { dosIdiomas } from "@/lib/dos-idiomas";\nconst x = () => fetch("/api/alcohol");', 'una pantalla de la maqueta del alcohol llama al servidor', M],
  [AE, '"use client";', '"use client";\nimport { CLIENTE_ALC } from "@/app/diseno-alcohol/EdadPago";', 'el pago real importa de la maqueta del alcohol', M],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) || ''; return [true, l]; } };
for (const [f, a, b, que, g] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto no está una sola vez en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
