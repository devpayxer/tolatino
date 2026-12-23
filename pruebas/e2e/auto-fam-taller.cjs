// E-4 · Familia «taller» (Mecánico general, 01): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio de cada servicio → el botón de la familia en la
// ficha → «Tu carro» con «¿Qué le pasa?» y VIN opcional → cita → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): Yelp/RepairPal (cita con el síntoma y el vehículo) y YourMechanic (precio antes de la cita). Ayudante y aislamiento: pruebas/lib/auto-familia.cjs
// (ciudad rdg, su dueño y su cliente, el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    await H.cicloReservar(br, fin, { nombre: 'Taller Fam', subs: ['Mecánico general'], op: 'local', ciudad: 'rdg', picks: [{ sub: 'NEG-AUTO-01', k: ['fijo'], cents: 6500, nota: 'Rechina al frenar', vin: '1HGCM82633A004352' }] });
    console.log('  ✓ auto-fam-taller: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
