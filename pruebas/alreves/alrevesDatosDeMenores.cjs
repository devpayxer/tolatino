// Prueba al revés de datosDeMenores (24 dic, Niños y Deporte · Ni-1; guardianes/fragmentos/datos-de-menores.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/ninos-datos.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'datosDeMenores', W = 'apps/web/', L = W + 'lib/', NP = L + 'ninos-privado.ts', CI = L + 'citas.ts', SG = L + 'ninos-sigue.ts', EX = L + 'datos/exportar.ts', BK = W + 'app/(app)/n/[id]/cita/Booking.tsx', VM = W + 'app/admin/sistema/VistasMenores.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [CI, 'f.tutor !== true || f.tutorV !== TUTOR.v', 'f.tutorV !== TUTOR.v', 'sin que su tutor lo confirme'],
  [CI, 'const n = limpiarNinoCita({ nombre, rango: f.edad, nota });', 'const n = { ok: true as const, v: { nombre, edad: null, grado: null, escuela: null, nota } };', 'se comprueban después de retener'],
  [CI, '...(nino ? { guardian_v: tutorV,', 'nombre, ...(nino ? { guardian_v: tutorV + "",', 'van a la operación en claro'],
  [CI, 'P.buf, nino ? "" : nota,', 'P.buf, nota,', 'la nota sobre el niño va a la operación'],
  [CI, 'await (await import("./ninos-privado")).guardarNinoCita(c, op, { ...nino, resp: R.v }); }', '}', 'no se guardan en su sitio cifrado'],
  [NP, "values ($1::bigint, 'nino', $2)`, [operacion, cifrar(JSON.stringify(v))]);\n}\n\n/* Leer", "values ($1::bigint, 'nino', $2)`, [operacion, Buffer.from(JSON.stringify(v))]);\n}\n\n/* Leer", 'se guardan sin cifrar'],
  [CI, 'nino ? null : R.v ? JSON.stringify(R.v) : null]', 'R.v ? JSON.stringify(R.v) : null]', 'lo que se contesta sobre el niño'],
  [L + 'citas-panel.ts', 'nombre: d.para === "kid" ? nino?.nombre ?? null : d.nombre ?? null', 'nombre: nino?.nombre ?? d.nombre ?? null', 'sin anotar quién mira'],
  [NP, "from operations o left join op_private p", "from operations o join op_private p", 'no queda anotado'],
  ['packages/db/migrations/1201_datos_de_menores.sql', "('biz_inscn_sigue_fin',", "('biz_inscx_sigue_fin',", 'no tiene su forma neutra'],
  [BK, '18 años o más · tú recibes los avisos', 'Tú recibes los avisos', 'un menor entraría por ahí'],
  [BK, 'tutor, tutorV: TUTOR.v', 'tutor: true, tutorV: TUTOR.v', 'no manda lo que el tutor confirmó'],
  [NP, 'if (r && !soloLectura() && !("usuario" in quien) && (t || "cola" in quien)) await anotarVista(r, quien, !!t);', '', 'antes de anotar quién los mira'],
  [NP, 'await db().query(`insert into audit_entries', 'await db().query(`insert into audit_nada', 'ya no se anota quién ve'],
  [L + 'inscripciones.ts', 'leerNino(o.id, { negocio, actor: actorId });', 'leerNino(o.id, { negocio } as never);', 'sin decir quién mira'],
  [L + 'citas-panel.ts', 'leerNino(r.id, { negocio, actor: actorId })', 'leerNino(r.id, { negocio, actor: "" })', 'el detalle de la cita no dice quién'],
  [L + 'resenas.ts', 'export async function quitarResena(', "const FUGA = `select note_enc from op_private where reason = 'nino'`;\nexport async function quitarResena(", 'sin pasar por leerNino'],
  [L + 'barrido.ts', 'ninosP.cifrarCitasDeNinos()', '0', 'ya no pasan a su sitio cifrado'],
  [NP, "set customer_note = null, customer_answers = null, details = details - 'nombre' - 'edad' where kind = 'appointment' and id = any", "set customer_note = null where kind = 'appointment' and id = any", 'se queda con los datos en claro'],
  [NP, 'make_interval(days => ${CITA_SIN_CERRAR_DIAS})', "interval '9 years'", 'para siempre'],
  [NP, 'if (!["done", "cancelled", "expired", "declined"].includes(o.status)) return no(', 'if (!o.status) return no(', 'borra los datos de algo en curso'],
  [NP, 'if (o.caso) return no(', 'if (false) return no(', 'no espera a que se cierre un caso'],
  [L + 'barrido.ts', '(await import("./ninos-sigue")).barrerSigue()', '0', 'nadie pregunta si un niño sigue'],
  [SG, "const cerrar = (id: string, negocio: string) => tx(async (c): Promise<Tocada | null> => {\n  await lockN(c, negocio);", 'const cerrar = (id: string, negocio: string) => tx(async (c): Promise<Tocada | null> => {', 'no usa el candado'],
  [SG, "where id = $1::bigint and kind = 'enrollment' and ${VENCIO} returning", "where id = $1::bigint and kind = 'enrollment' returning", 'no vuelve a mirar la inscripción'],
  [SG, "coalesce(status_detail, '') <> 'cancel_req'`", 'true`', 'con la baja pedida'],
  [SG, 'await soltarCupo(c, o.det);', '', 'no devuelve el cupo'],
  [SG, "make_interval(months => coalesce((details->>'contract_m')::int, 0))", "interval '0 days'", 'con un contrato corriendo'],
  [EX, 'marcadas(todas.filter((q) => !q.privado))', 'marcadas(todas)', 'la copia que arma el equipo'],
  [EX, 'siHay: true, privado: async', 'siHay: true, otro: async', 'no va marcado en su copia'],
  [L + 'resenas.ts', "(kind = 'appointment' and details->>'para' = 'kid')", 'false', 'la reseña de una cita'],
  [W + 'app/admin/sistema/page.tsx', '<VistasMenores />', '', 'ya no enseña quién vio'],
  [VM, 'b.name as negocio\n', 'b.name as negocio, o.details\n', 'enseña algo del niño'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), malo = orig.split(a).length === 2 ? orig.replace(a, () => b) : orig;
  if (malo === orig) { console.log(`  ✗ no encuentro el lugar a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, malo);
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
