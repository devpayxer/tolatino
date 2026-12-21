// E-4 · Familia «estetica» (Papel ahumado 20, detallado 22 y lavado 23): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio de cada servicio → el botón de la familia en la
// ficha → «Tu carro» con precio por tamaño → cita → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): Mister Car Wash (paquetes con precio por tamaño) y Spiffy (reserva con hora). Ayudante y aislamiento: pruebas/lib/auto-familia.cjs
// (ciudad alw, su dueño y su cliente, el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    await H.cicloReservar(br, fin, { nombre: 'Estetica Fam', subs: ['Papel ahumado', 'Detallado y cerámico', 'Lavado de autos'], op: 'local', ciudad: 'alw', picks: [{ sub: 'NEG-AUTO-20', k: ['lav'], cents: 9000 }, { sub: 'NEG-AUTO-22', k: ['lav'], cents: 12000 }, { sub: 'NEG-AUTO-23', k: ['lav'], cents: 2500 }] });
    console.log('  ✓ auto-fam-estetica: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
