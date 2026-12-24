// Prueba al revés de la zona al elegir (20 dic): zonaAlElegir. El fundador vio en el sandbox «Queda fuera de la zona» al tocar «Enviar solicitud», después de poner
// la tarjeta: ahora la zona se comprueba al elegir el lugar del carro. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base ni navegador). Lo que pasa de verdad en el servidor y en la pantalla está en pruebas/e2e/zona-al-elegir.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const LA = 'apps/web/lib/lugar-auto.ts', LC = 'apps/web/app/_dir/LugarCarro.tsx', V = 'apps/web/app/(app)/n/[id]/visita', P = 'apps/web/app/(app)/n/[id]/preestimado', G = 'zonaAlElegir';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  [G, LA, 'const z = await zonaNegocio(c, negocio, lat, lng); if (!z.ok) return { ok: false, msg: z.msg };', 'const z = { ok: true };'], // el envío deja de mirar la zona por la regla
  [G, LA, 'return z.ok ? { ok: true } : { ok: false, msg: z.msg, fuera: z.fuera !== false };', 'return z.ok ? { ok: true, lugar: l.lugar } as never : { ok: false, msg: z.msg, fuera: z.fuera !== false };'], // la lectura devuelve el punto
  [G, LA, '  if (!publico) return { ok: false, msg: NO_NEGOCIO, fuera: false };\n', ''], // contesta por cualquier negocio
  [G, LA, "b.status = 'active' and b.category_id in ('NEG-AUTO', 'NEG-HOGAR')", "b.category_id in ('NEG-AUTO', 'NEG-HOGAR')"], // también por uno que no está a la vista
  [G, LA, 'zip: d.zip, conPunto, enZona });', 'zip: d.zip, conPunto, enZona, lat: d.lat } as never);'], // la guardada sale con su punto
  [G, LA, 'async function zonaNegocio(', 'const otraZona = "st_dwithin(a, b, 1)";\nasync function zonaNegocio('], // una segunda regla de zona
  [G, `${V}/acciones.ts`, 'return zonaLugar(db(), u.id, entradaLugar(lugar), negocio);', 'return zonaLugar(db(), u.id, lugar as never, negocio);'], // la entrada sin su forma cerrada
  [G, `${P}/acciones.ts`, 'return zonaLugar(db(), u.id, entradaLugar(lugar), negocio);', 'return zonaLugar(db(), String((lugar as { u?: string })?.u), entradaLugar(lugar), negocio);'], // la persona, la que diga la pantalla
  [G, `${V}/acciones.ts`, ' || !(await dentroDelTope("zona_ip", (await ipCliente()) ?? "sin-ip", 120, 600))', ''], // S-36 · sin tope por conexión
  [G, `${P}/acciones.ts`, 'dentroDelTope("zona_usuario", u.id, 30, 600)', 'dentroDelTope("zona_usuario", u.id, 3000, 600)'], // S-36 · un tope que no frena
  [G, `${P}/acciones.ts`, 'if (!(await dentroDelTope("zona_usuario"', 'if (false && !(await dentroDelTope("zona_usuario"'], // S-36 · el tope que nunca corre
  [G, `${V}/page.tsx`, 'await dirsCarro(db(), u.id, id, await misDirecciones(u.id))', '(await misDirecciones(u.id)) as never'], // las guardadas, sin pasar por la zona
  [G, `${V}/Visita.tsx`, 'okLugar = !dom || !!pre?.lugar || zonaOk', 'okLugar = !dom || !!pre?.lugar || !!lugar'], // el paso 1 deja seguir sin comprobar
  [G, `${P}/PreEstimado.tsx`, 'if (!zona || zona.k !== claveLugar(lugar) || zona.e === "comprobando") return', 'if (zona?.e === "comprobando") return'], // el pre-estimado acepta una respuesta de otro lugar
  [G, LC, 'if (n !== seq.current) return;', ''], // una respuesta vieja pisa a la nueva
  [G, LC, '}, [conZona, sel, kNueva, es, otraVez]);', '}, [conZona, sel, kNueva, es]);'], // «Reintentar» no repite nada
  [G, LA, 'export async function zonaLugar(', '// zonaLugar: solo dice si queda dentro; st_dwithin( vive en zonaNegocio\nexport async function zonaLugar(', false], // control: un comentario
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
