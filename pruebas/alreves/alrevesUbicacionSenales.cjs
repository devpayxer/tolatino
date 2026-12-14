// Prueba al revés de ubicacionConSenales (Seguridad · S-10: las señales de ubicación de una entrega y la prueba que piden para cerrarla).
// Se mete cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const MG = 'packages/db/migrations/0463_senales_de_ubicacion.sql', L = 'apps/web/lib/ubicacion-senales.ts', RU = 'apps/web/lib/ruta.ts', TU = 'apps/web/app/repartidor/turno.ts',
  RE = 'apps/web/lib/repartidor.ts', JV = 'apps/mobile/plugins/tl-ruta/android/com/tolatino/plugins/TLRutaServicio.java', AC = 'apps/web/lib/admin-colas.ts', AR = 'apps/web/app/admin/Repartidores.tsx',
  UI = 'apps/web/app/repartidor/Repartidor.tsx';
const G = 'ubicacionConSenales';
const casos = [
  [G, MG, "  valor         real check", "  geom          geography(Point, 4326),\n  valor         real check", 'la tabla de señales guarda una posición'],
  [G, MG, 'create trigger delivery_location_signals_inmutable before update or delete', 'create trigger delivery_location_signals_inmutable before insert', 'la tabla de señales deja editar o borrar'],
  [G, MG, 'create index if not exists delivery_location_signals_entrega on delivery_location_signals (operation_id, rider_user_id);', '', 'sin el índice por entrega que lee cada cierre'],
  [G, MG, 'select * into o from operations where id = p_op for update;', 'select * into o from operations where id = p_op;', 'ubicacion_anotar sin bloquear la entrega'],
  [G, MG, "x.at > now() - interval '1 minute'", 'false', 'sin el tope de una por minuto'],
  [G, MG, 'x.rider_user_id = p_rider) >= 100 then return null', 'x.rider_user_id = p_rider) >= 100000000 then return null', 'sin tope total por entrega'],
  [G, MG, "'accidente', 'codigo', 'reclamo', 'otro', 'ubicacion'", "'accidente', 'codigo', 'reclamo', 'otro'", 'la incidencia «ubicacion» no se admite'],
  [G, MG, "and ubicacion_con_senales(new.id, (select d.user_id from delivery_drivers d where d.id = new.driver_id and (d.business_id is not null or d.kind = 'independent')))", "and false", 'el cierre no mira las señales'],
  [G, MG, "and p.kind in ('foto', 'codigo') and p.driver_id = new.driver_id) then\n    raise exception 'entrega con señales", "and p.kind in ('foto', 'codigo')) then\n    raise exception 'entrega con señales", 'con señales vale la prueba de otro'],
  [G, MG, '  if quien is null or not (quien is not distinct from p_rider) then return null; end if;\n', '', 'ubicacion_anotar sin comprobar que es la persona de la entrega'],
  [G, MG, '    if leg_op is distinct from p_op then return null; end if;\n', '', 'ubicacion_anotar acepta un tramo de otra entrega'],
  [G, MG, 'returns bigint\n  language plpgsql security definer set search_path = public, pg_temp as $$', 'returns bigint\n  language plpgsql as $$', 'ubicacion_anotar sin security definer ni search_path'],
  [G, MG, "  perform acceso_exigir_persona(p_rider, 'ubicacion_anotar');\n", '', 'ubicacion_anotar sin exigir quién la llama'],
  [G, MG, 'grant execute on function ubicacion_anotar(bigint, bigint, uuid, text, jsonb) to tolatino_app;', '', 'ubicacion_anotar sin su grant'],
  [G, MG, 'revoke execute on function ubicacion_anotar(bigint, bigint, uuid, text, jsonb) from public;', '', 'ubicacion_anotar abierta a public'],
  [G, L, '({ usuario: rider }, `select ubicacion_anotar(', '({ sistema: "ubicacion" }, `select ubicacion_anotar(', 'anotarSenales no declara a la persona'],
  [G, L, 'if (x.sim === true) sim++;', '', 'no se mira la marca de simulada'],
  [G, L, 'if (x.vel != null && x.vel > vmax)', 'if (false)', 'no se mira la velocidad declarada'],
  [G, L, 'if (x.acc === 0) cero++; else if (x.acc > PRECISION_MALA_M) malas++;', '', 'no se mira la precisión'],
  [G, L, '(maxIgual >= CONSTANTE_N ? maxIgual : 0)', '0', 'no se mira la precisión siempre igual'],
  [G, L, 'if (m >= SALTO_MIN_M && v > vmax) { saltos++;', 'if (false) { saltos++;', 'no se mira el salto de lugar'],
  [G, L, 'if (inc) await (await import("./repartidor-admin")).incidenciaACola(inc, true);', '', 'la incidencia no llega a la cola del Super Admin'],
  [G, RU, 'sim: x?.sim === true', 'sim: false', 'la ruta no lee la marca de simulada'],
  [G, RU, '  if (senales.length) await anotarSenales(t.op, null, t.rider, fuente, senales).catch(() => undefined);\n', '', 'las señales del lote no se anotan'],
  [G, TU, '  const r = await miPunto(userId, { lat, lng });\n  if (r.ok && antes)', '  if (antes)', 'el punto se guarda sin mirar el anterior'],
  [G, RE, '    if (o.senales && !probada) return no(', '    if (false) return no(', 'una entrega con señales se cierra sin prueba'],
  [G, RE, 'pidePrueba: x.pide_prueba || x.pide_ubic,', 'pidePrueba: x.pide_prueba,', 'la pantalla no pide la prueba por las señales'],
  [G, UI, 'x.pruebaUbicacion ? E2("PRUEBA DE ENTREGA · OBLIGATORIA EN ESTA ENTREGA", "PROOF OF DELIVERY · REQUIRED FOR THIS DELIVERY") : ', '', 'la pantalla no dice por qué la prueba es obligatoria'],
  [G, JV, 'if (simulada(l)) p.put("sim", true);', '', 'el nativo no manda la marca de Android'],
  [G, AC, ', ubicacion: "Ubicación que no cuadra"', '', 'Colas no nombra la incidencia'],
  [G, AR, ', ubicacion: E2("UBICACIÓN", "LOCATION")', '', 'Repartidores no nombra la incidencia'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
