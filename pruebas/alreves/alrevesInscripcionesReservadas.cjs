// Prueba al revés de inscripcionesReservadas (23 dic · Seguridad · S-36): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', G = 'inscripcionesReservadas', I = L + 'inscripciones.ts', N = L + 'ninos.ts', NP = L + 'ninos-privado.ts', A = L + 'admin-tx.ts', X = L + 'datos/exportar.ts', M1 = 'packages/db/migrations/0815_inscripciones_reservadas.sql', M2 = 'packages/db/migrations/0816_avisos_inscripciones_reservadas.sql';
const casos = [
  [N, "l.status = 'valid' and licencia_vale(l.id)", 'licencia_vale(l.id)', 'la licencia del cuidado sin mirar su estado'],
  [N, 'licencia_vale(l.id) and ', '', 'la licencia del cuidado sin la cuenta común'],
  [N, 'estado: L.vigente ? "valid" :', 'estado: L.status === "valid" ? "valid" :', 'la herramienta enseña vigente una licencia con su fecha pasada'],
  [N, 'coalesce(l.expires_on, l.next_review) >= hoy_en_ciudad(b.city_id)', 'true', 'la fecha de la licencia no se mira'],
  [I, 'await noRecibeNinos(c, x.id, x.kn)', 'null', 'inscribirse sin mirar la regla'],
  [I, 'await negocioNoRecibeNinos(c, negocio)', 'null', 'confirmar sin mirar la regla'],
  [I, 'await negocioNoRecibeNinos(c, o.biz)', 'null', 'aceptar sin mirar la regla'],
  [NP, "b.status = 'closed' and", "b.status in ('closed', 'suspended') and", 'el negocio suspendido borra'],
  [L + 'inscripciones-publico.ts', '!porque', 'true', 'la ficha ofrece el botón'],
  [I, ' || rubro === "fe" || x.delicado', ' || x.delicado', 'una solicitud de Iglesias sin reservar'],
  [I, 'para === "yo" && x.rubro !== "fe" ? nota : ""', 'nota', 'la nota en claro'],
  [I, 'await guardarNotaFe(c, op, nota, "otro");', '', 'la nota de otra persona se pierde'],
  [I, '...(r ? { num: numero } : {', '...(false ? { num: numero } : {', 'el aviso al negocio dice quién'],
  [M2, 'Tienes una solicitud nueva ({num})', '{cliente} hizo una solicitud ({num})', 'la plantilla neutra nombra a la persona'],
  [NP, "(g.status = 'cancelled' and", "(g.status in ('cancelled', 'finished') and", 'el grupo terminado por fecha borra'],
  [NP, 'n = await cifrarNotasViejas();', 'n = 0;', 'lo de antes se queda en claro'],
  [NP, 'if (fallo) throw fallo.e;', '', 'el fallo al cifrar no se dice'],
  [NP, "(p.reason = 'fe' and o.details->>'k' in", "(o.details->>'k' in", 'el niño que va cada mes pierde sus datos'],
  [NP, 'greatest(o.scheduled_at, o.confirmed_at) <', 'o.updated_at <', 'la solicitud de Iglesias sin su final'],
  [NP, "coalesce(details->>'neutro', '') <> 'true'))`", "details->>'neutro' is null))`", 'el índice y el barrido, distintos'],
  [I, 'let nota = soloLectura() ? null : (await', 'let nota = (await', 'la vista del equipo abre la nota'],
  [I, 'guardian_v: TUTOR.v, ', '', 'el tutor sin versión'],
  [L + 'operacion-delicada.ts', 'or negocio_delicado(${o}.business_id)', '', 'sin la lista de la base'],
  [X, 'help_requests: "operacion_reservada_equipo(help_requests.operation_id)",', '', 'el equipo lee la ayuda de una operación delicada'],
  [X, '"items", "first_version"', '', 'lo que pidió en una ayuda no está en la lista'],
  [X, 'compa_messages: "compa_conversacion_reservada_equipo(compa_messages.conversation_id)",', '', 'el equipo lee la copia de El Compa'],
  [X, 'compa_handoffs: "compa_conversacion_reservada_equipo(compa_handoffs.conversation_id)",', '', 'el equipo lee el resumen de El Compa'],
  [L + 'compa/admin-compa.ts', 'case when not compa_conversacion_reservada_equipo(conversation_id) then text end as t', 'text as t', 'la ficha de El Compa enseña el texto'],
  [L + 'compa/admin-compa.ts', 'q: reservada ? null : x.q, ', '', 'lo que no supo enseña la pregunta'],
  [L + 'admin-negocio-oper.ts', 'case when ${OPERACION_DELICADA("o")} then null when o.details', 'case when false then null when o.details', 'Negocio 360 dice el monto'],
  [A, "case when not ${OPERACION_DELICADA(\"o\")} then o.details->'group'->>'es' end", "o.details->'group'->>'es'", 'Transacciones dice el grupo'],
  [X, 'case when not ${OPERACION_DELICADA("o")} and ${VE_LA_NOTA("o")} then o.customer_note end', 'case when ${VE_LA_NOTA("o")} then o.customer_note end', 'el archivo del negocio con la nota'],
  [X, '"promised_reply", "reply", "chips"', '"promised_reply"', 'el equipo lee la respuesta de una ayuda y los botones de El Compa'],
  [X, 'chat_threads: "hilo_reservado(chat_threads.id)",', '', 'el equipo lee la última línea de la conversación'],
  [X, 'user_insurances: "true",', '', 'el equipo lee el seguro'],
  [M1, 'where h.id = p_hilo), true)', 'where h.id = p_hilo), false)', 'un hilo que no se ve sale entero'],
  [X, 'paraElEquipo(await datosDeCuenta(userId))', 'await datosDeCuenta(userId)', 'el archivo del equipo, entero'],
];
let malos = 0;
for (const [f, de, a, que] of casos) {
  const p = path.join(R, f), antes = fs.readFileSync(p, 'utf8');
  if (!antes.includes(de)) { malos++; console.log(`✗ ${que}: no encuentro el trozo en ${f}`); continue; }
  let fallo = false;
  try {
    fs.writeFileSync(p, antes.replace(de, () => a));
    try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { fallo = String(e.stdout) .includes(G) || String(e.stderr).includes(G); }
  } finally { fs.writeFileSync(p, antes); }
  console.log(`${fallo ? '✓' : '✗'} ${que}`); if (!fallo) malos++;
}
console.log(malos ? `${malos} mal` : `${G}: los ${casos.length} defectos los caza`); process.exit(malos ? 1 : 0);
