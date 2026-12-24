// Prueba al revés de inscripcionesReservadas (23 dic · Seguridad · S-36): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', G = 'inscripcionesReservadas', I = L + 'inscripciones.ts', N = L + 'ninos.ts', RS = L + 'puerta-insc.ts', NP = L + 'ninos-privado.ts', A = L + 'admin-tx.ts', X = L + 'datos/exportar.ts', M1 = 'packages/db/migrations/0815_inscripciones_reservadas.sql', M2 = 'packages/db/migrations/0816_avisos_inscripciones_reservadas.sql';
const casos = [
  [N, 'coalesce(l.expires_on, l.next_review) >= hoy_en_ciudad(b.city_id)', 'true', 'la fecha de la licencia no se mira'],
  [N, 'licencia_vale(l.id) and ', '', 'la fecha de la licencia no se mira con la cuenta común'],
  [RS, 'coalesce(l.expires_on, l.next_review) >= hoy_en_ciudad(b.city_id)', 'true', 'la puerta no mira la fecha de la licencia'],
  [RS, 'licencia_vale(l.id) and ', '', 'la puerta no mira la licencia con la cuenta común'],
  [I, 'await puertaInsc(negocio, s, c)', 'null', 'inscribirse sin mirar la regla'],
  [I, '?? { id: w.item, k: "clase" as KindInsc }', '', 'ofrecer un cupo de un servicio que ya no está, sin mirar la licencia'],
  [L + 'puerta-insc-comun.ts', 'x.cual === "licencia" || x.cual === "contacto"', 'x.cual === "contacto"', 'confirmar sin que cuente la licencia'],
  [I, 'alConfirmar(await puertaInsc(negocio, ', 'alConfirmar(await puertaLibre(negocio, ', 'confirmar sin mirar la regla'],
  [I, 'alConfirmar(await puertaInsc(o.biz, ', 'alConfirmar(await puertaLibre(o.biz, ', 'aceptar sin mirar la regla'],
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
  [A, "case when not ${OPERACION_DELICADA(\"o\")} then o.details->'group'->>'es' end", "o.details->'group'->>'es'", 'Transacciones dice el grupo'],
  [X, 'case when not ${OPERACION_DELICADA("o")} then o.customer_note end', 'o.customer_note', 'el archivo del negocio con la nota'],
  [X, 'chat_threads: "conversacion_reservada(chat_threads.business_id)",', '', 'el equipo lee la última línea de la conversación'],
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
