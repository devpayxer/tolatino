// Prueba al revés del encargo COD (11 dic; QA de Mandao): el código de entrega bloqueado se DICE a cada parte (el link de quien recibe, la app de quien pide,
// el panel del negocio, el repartidor y el Super Admin) y nunca se enseña; y «{de} canceló» solo si de verdad canceló quien pidió (guardián
// codigoBloqueadoSeDice). Solo textos (sin base): cada caso siembra el defecto de la clase cazada y el guardián lo caza ([guardián] en la salida); los
// controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa de verdad (la base, la librería, las pantallas servidas)
// está en pruebas/e2e/mdo9w12cod.cjs.
// Uso: node pruebas/alreves/alrevesCodigoBloqueado.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const L = 'apps/web/lib/reparto-envios.ts', TU = 'apps/web/app/repartidor/turno.ts', TB = 'apps/web/app/repartidor/turno-bloques.ts', EL = 'apps/web/app/envio/[token]/EnvioLink.tsx',
  MC = 'apps/web/lib/mandao-cliente.ts', MV = 'apps/web/lib/mandao-vista.ts', M = 'apps/web/app/(app)/mandao/Mandao.tsx', PB = 'apps/web/app/panel/envios-bloques.ts',
  AD = 'apps/web/lib/admin-reparto-9w.ts', RV = 'apps/web/app/admin/Reparto9w.tsx', PG = 'apps/web/app/admin/transacciones/envios/page.tsx';
const A = 'codigoBloqueadoSeDice';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // La base lo dice, sin el código.
  [A, 'el bloqueo lee el código', L, "then 'agotado' else 'bloqueado' end end\n    from delivery_leg_codes k", "then 'agotado' else 'bloqueado' || k.code end end\n    from delivery_leg_codes k", true],
  [A, 'un código ya verificado se dice bloqueado', L, 'case when k.verified_at is null and k.locked_at is not null then', 'case when k.locked_at is not null then', true],
  [A, 'sin distinguir el que ya se abrió una vez (agotado)', L, "case when exists (select 1 from delivery_leg_code_opens o where o.leg_id = k.leg_id) then 'agotado' else 'bloqueado' end", "'bloqueado'", true],
  [A, 'los tramos no llevan el bloqueo', L, `    'bloqueo', case when l.status in ('at_dropoff', 'returning', 'returned') then \${BLOQUEO_SQL("l.id")} end,\n`, '', true],
  [A, 'el bloqueo solo en la entrega (de vuelta no se explica)', L, "'bloqueo', case when l.status in ('at_dropoff', 'returning', 'returned') then", "'bloqueo', case when l.status in ('at_dropoff') then", true],
  [A, 'los tramos no dicen quién canceló', L, "    'cancelo', case when l.status = 'cancelled' then (select e.actor_role from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'cancelled' order by e.id desc limit 1) end)\n    order by l.seq)\n  from delivery_legs l left join", "    'cancelo', null)\n    order by l.seq)\n  from delivery_legs l left join", true],
  [A, 'el código sale aunque esté bloqueado', L, "(select k.code from delivery_leg_codes k where k.leg_id = l.id and k.locked_at is null)", "(select k.code from delivery_leg_codes k where k.leg_id = l.id)", true],
  [A, '«Compartir» lleva el bloqueo', L, "    'cancelo', case when l.status = 'cancelled' then (select e.actor_role from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'cancelled' order by e.id desc limit 1) end)\n    order by l.seq)\n  from delivery_legs l where", "    'bloqueo', ${BLOQUEO_SQL(\"l.id\")},\n    'cancelo', null)\n    order by l.seq)\n  from delivery_legs l where", true],
  [A, 'el repartidor no sabe qué hacer al bloquearse', L, 'Toca «Problema» para que nuestro equipo lo revise', 'Espera', true],
  // El repartidor.
  [A, 'el viaje del repartidor no lleva el bloqueo', TU, `            case when l.status = 'at_dropoff' then \${BLOQUEO_SQL("l.id")} end as bloqueo,\n`, '', true],
  [A, 'el viaje lee el bloqueo pero no lo pasa', TU, 'contacto, bloqueo: f.bloqueo ?? null };', 'contacto, bloqueo: null };', true],
  [A, 'con el código bloqueado se sigue pidiendo el código', TB, '    } else if (v.modo === "hand") {', '    }\n    if (v.modo === "hand") {', true],
  [A, 'con el código bloqueado sigue «Entregado»', TB, '    if (!bloq) pasoSigue(E2("Entregado", "Delivered")', '    pasoSigue(E2("Entregado", "Delivered")', true],
  [A, 'con el código bloqueado no queda «Problema»', TB, '    if (bloq) probl();\n', '', true],
  // El link.
  [A, 'el link no mira el bloqueo', EL, '? tramo.bloqueo ?? null : null;', '? null : null;', true],
  [A, 'el link calcula el bloqueo pero sigue diciendo «Dale tu código»', EL, '  if (POR_BLOQUEO) T[e] = POR_BLOQUEO;\n', '', true],
  [A, 'el link sin la etiqueta CÓDIGO BLOQUEADO', EL, '{bloq && e === "at_dropoff" ? E2("CÓDIGO BLOQUEADO", "CODE LOCKED") : etiqueta[e]}', '{etiqueta[e]}', true],
  [A, 'el link dice «{de} canceló» aunque cancelara el repartidor', EL, 'if (cancelo && POR_CANCELO[cancelo] && canc)', 'if (false && cancelo && canc)', true],
  // Quien pide y el negocio.
  [A, 'el seguimiento de quien pide no lleva el bloqueo', MC, 'bloqueo: t.bloqueo ?? null, cancelo: ', 'bloqueo: null, cancelo: ', true],
  [A, 'la vista no pasa el bloqueo a la pantalla', MV, 'bloqueo: s.bloqueo, cancelo: s.cancelo,', 'bloqueo: null, cancelo: null,', true],
  [A, 'quien pide sigue viendo «En camino»', M, 'if (bloq === "bloqueado") { titulo.en_camino = E2("El código se bloqueó"', 'if (false) { titulo.en_camino = E2("El código se bloqueó"', true],
  [A, 'quien pide sin la etiqueta', M, '{bloq ? E2("CÓDIGO BLOQUEADO", "CODE LOCKED") : tag[s.fase]}', '{tag[s.fase]}', true],
  [A, 'quien pide no sabe quién canceló', M, 'if (s.fase === "cancelado" && s.cancelo && CANCELO[s.cancelo])', 'if (false)', true],
  [A, 'el negocio no ve el bloqueo', PB, 'const bloq = e.tramos.find((t) => t.bloqueo && ', 'const bloq = e.tramos.find((t) => false && ', true],
  // El Super Admin.
  [A, 'la fila de la lista no dice el bloqueo', AD, "and k3.locked_at is not null and k3.verified_at is null) as bloqueado", "and k3.locked_at is not null) as bloqueado", true],
  [A, 'la lista lee el código', AD, "exists (select 1 from delivery_legs l3 join delivery_leg_codes k3", "(select k3.code from delivery_legs l3 join delivery_leg_codes k3 limit 1) is null and exists (select 1 from delivery_legs l3 join delivery_leg_codes k3", true],
  [A, 'el conteo sin «Transacciones › ver»', AD, '  if (!s.puede("tx", "ver")) return 0;\n', '', true],
  [A, 'el conteo de todas las ciudades', AD, "and ($1::text[] is null or l.city_id = any($1::text[]))`;\nexport async function conteoCodigosBloqueados", "`;\nexport async function conteoCodigosBloqueados", true],
  [A, 'la lista cuenta operaciones cerradas (el chip no)', AD, "\n              and exists (select 1 from operations o2 where o2.id = l.operation_id and o2.status in ('pending', 'change_proposed', 'confirmed'))`;", "`;", true],
  [A, 'el conteo con su propia condición (el chip y la lista se separan)', AD, "where ${TRAMO_CON_CODIGO_BLOQUEADO} and ($1::text[]", "where l.status = 'at_dropoff' and ($1::text[]", true],
  [A, 'la fila sin la etiqueta', RV, 'tag: f.bloqueado ? E2("CÓDIGO BLOQUEADO", "CODE LOCKED") : ', 'tag: ', true],
  [A, 'sin el filtro «Código bloqueado»', RV, '["codigo", `${E2("Código bloqueado", "Code locked")}${cuenta.codigo ? ` · ${cuenta.codigo}` : ""}`], ', '', true],
  [A, 'la página no cuenta los bloqueados', PG, 'conteoCodigosBloqueados(s)]', 'Promise.resolve(0)]', true],
  // Controles: no deben caer.
  [A, 'control: otra palabra en la nota del repartidor', TB, 'te avisamos cuando puedas escribirlo otra vez.', 'te avisamos en cuanto puedas escribirlo otra vez.', false],
  [A, 'control: otra palabra en el link', EL, 'que lo abra (se abre una sola vez); cuando se abra, tu código vuelve a salir aquí.', 'que lo abra (se abre una sola vez); cuando lo abra, tu código vuelve a salir aquí.', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nEl guardián caza cada defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
