// Prueba al revés de direccionDelCliente (22 dic: la dirección de un cliente y cómo entrar llegan al negocio solo con su cita confirmada, y cómo entrar se
// borra a los días de Configuración). Se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/';
const LA = L + 'lugar-auto.ts', CP = L + 'citas-panel.ts', S = L + 'solicitudes.ts', F = L + 'fiestas-reservas.ts', V = L + 'viajes.ts', VI = L + 'visitas-inm.ts', AP = L + 'apartados.ts', CF = L + 'citas-flujo.ts',
  IX = 'packages/db/migrations/0581_operations_entrada_idx.sql', PC = 'apps/web/app/panel/Citas.tsx';
const G = 'direccionDelCliente';
const casos = [
  [L + 'disputas.ts', 'sinChat: o.dom || o.neutro,', 'sinChat: o.neutro,', 'puede llevar al banco la dirección'],
  [L + 'disputas.ts', '...(e.sinChat ? [] : [', '...(false ? [] : [', 'puede llevar al banco la dirección'],
  [L + 'disputas.ts', 'neutro ? `${SIN_SERVICIO.en} / ${SIN_SERVICIO.es}` : x.n', 'x.n', 'puede llevar al banco la dirección'],
  ['apps/web/lib/garantia-plan.ts', '...copiaDeLugar(d, s) };', '...copiaDeLugar(d, s), accesoNota: d.accesoNota };', 'fuera de la lista cerrada'], // HGR-3: la copia vive en planes
  [LA, 'const puede = !soloLectura(), id =', 'const puede = true, id =', 'la vista del equipo recibe la dirección'],
  [LA, "v.status = 'active' and (v.kind = 'owner' or v.id = o.member_id)", "v.status = 'active'", 'cualquiera del equipo vuelve a ver la dirección de Belleza a domicilio'],
  [LA, "($3::boolean and o.status = 'confirmed' and ${VA_O_DUENO}) as ok, b.geo as bgeo", "($3::boolean and o.status in ('confirmed', 'done') and ${VA_O_DUENO}) as ok, b.geo as bgeo", 'la dirección sigue saliendo con la cita terminada'],
  [LA, "and o.status in ('pending', 'change_proposed', 'confirmed')),\n", '),\n', 'una cita que ya no sigue dice su zona'],
  [LA, '($3::boolean and o.id is not null and o.status = \'confirmed\') as ok', '$3::boolean as ok', 'una solicitud sin cita confirmada'],
  [LA, 'and exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2)', '', 'un negocio que no la recibió'],
  [LA, 'case when x.ok then x.dir end as dir, case when x.ok and', 'x.dir as dir, case when x.ok and', 'la dirección sale de la base sin condición'],
  [LA, "case when x.ok and x.d->>'acceso' = 'llave' then x.d->>'accesoNota' end as entrada", "x.d->>'accesoNota' as entrada", 'cómo entrar sin condición'],
  [LA, "x.ok and x.d->>'acceso' = 'llave' then x.d->>'accesoNota'", "x.ok then x.d->>'accesoNota'", 'cómo entrar aunque la persona va a estar'],
  [LA, '${MILLAS_ZONA("x.g", "x.bgeo")} as millas', '(st_distance(x.g, x.bgeo) / 1609.344) as millas', 'las millas desde el punto'],
  [LA, 'case when x.ok then x.nota end as ref,', 'x.nota as ref,', 'la referencia de una cita de Belleza sin condición'],
  [LA, "and not (o.details ? 'rubro'))`;", ')`;', 'la regla de Belleza alcanza a otras citas'],
  [CP, 'casaDom: d.dom === true && !d.rubro ? await direccionCita(db(), { negocio, opId: r.id, mira: actorId }) : null,', 'casaDom: null,', 'Belleza a domicilio no pasa por la puerta'],
  [CP, "coalesce(o.details->>'dom' = 'true', false) as dom,", "coalesce(o.details->>'dom' = 'true', false) as dom, o.address_text as calle,", 'el panel lee la dirección de la cita'],
  [CP, 'casa: d.casa ? await direccionCita(db(), { negocio, opId: r.id }) : null,', 'casa: (d.casa as never) ?? null,', 'el detalle de la cita trae la copia'],
  [CP, 'hogar: !!d.casa,', 'hogar: !!d.casa, entrada: (r.det as { accesoNota?: string }).accesoNota,', 'el detalle de la cita trae cómo entrar'],
  [S, 'const casa = r.hogar ? await direccionCita(db(), { negocio, solicitudId: r.id }) : null;', 'const casa = null;', 'el detalle de la solicitud no pasa por la puerta'],
  [S, "then r.form - 'casa' - 'acceso' end as form", 'then r.form end as form', 'el formulario con la casa'],
  [S, '${millasCasa(1)} as millas', "r.form#>>'{casa,dir}' as millas", 'la lista trae la dirección'],
  [F, 't: casa?.exacto ? casa.dir : null,', 't: d.t ?? null,', 'la fiesta sin confirmar trae la dirección'],
  [F, 'donde: dondePanel(o.det.donde as DondeFiesta | null | undefined, casa),', 'donde: o.det.donde as never,', 'la fiesta trae la copia'],
  [V, 'pickup: lugar?.exacto ? lugar.dir : null,', 'pickup: (d.pickup as { t: string } | null)?.t ?? null,', 'el viaje trae la recogida'],
  [V, 'dest: d.k === "caja" && exacto ?', 'dest: d.k === "caja" ?', 'el destinatario antes de confirmar'],
  [V, 'drop: exacto ? drop : dropZona,', 'drop,', 'el destino de la mudanza antes de confirmar'],
  [VI, 'const confirmada = o.status === "confirmed";', 'const confirmada = o.status === "confirmed" || o.status === "done";', 'la prueba en casa ya terminada'],
  [AP, 'to: x.st === "confirmed" && !soloLectura() ? x.to : null,', '', 'el apartado con envío sin confirmar'],
  [PC, '...(o.casa?.exacto ? [', '...((x as never as { accesoNota?: string }).accesoNota ? [', 'una pantalla nombra la copia'],
  [PC, '...(o.casa?.exacto ? [', '...((x as never as { det: { casa: { dir: string } } }).det.casa.dir ? [', 'una pantalla lee la copia por su propiedad'],
  [CF, ' await borrarEntradas().catch(() => undefined);', '', 'nadie borra cómo entrar'],
  [CF, "z.status in ('done', 'cancelled', 'expired', 'declined')", 'true', 'se borra la de una cita viva'],
  [CF, "from p where r.number = p.num and r.form ? 'acceso'", 'from p where false', 'la copia de la urgencia se queda'],
  [CF, "where s.status = 'cancelled' and s.access is not null", 'where s.access is not null', 'se borra la de un plan vivo'],
  [IX, "where details->>'accesoNota' is not null and status", 'where status', 'el índice no es el de la purga'],
];
let bien = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 140) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
