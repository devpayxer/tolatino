// E-4 · Familia «rapido» (Cambio de aceite 03 e inspección estatal 36): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio de cada servicio → el botón de la familia en la
// ficha → «Tu carro» y la hora → cita (precio fijo e inspección) → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): Jiffy Lube (precio fijo del cambio, sin esperas) y Valvoline (cita corta por servicio). Ayudante y aislamiento: pruebas/lib/auto-familia.cjs
// (ciudad rdg, su dueño y su cliente, el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    await H.cicloReservar(br, fin, { nombre: 'Rapido Fam', subs: ['Cambio de aceite', 'Inspección estatal y emisiones'], op: 'local', ciudad: 'rdg', picks: [{ sub: 'NEG-AUTO-03', k: ['fijo'], cents: 4900 }, { sub: 'NEG-AUTO-36', k: ['insp'], cents: 3500 }] });
    console.log('  ✓ auto-fam-rapido: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
