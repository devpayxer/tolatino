// Prueba al revés de puertaAparatoFuera (25 dic, Seguridad · S-147; guardianes/fragmentos/puerta-aparato-fuera.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/puerta-aparato-fuera.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaAparatoFuera', W = 'apps/web/', AP = W + 'lib/puerta-aparatos.ts', EV = W + 'lib/evt.ts', AE = W + 'app/panel/acciones-eventos.ts', AN = W + 'app/panel/acciones-noche.ts',
  PG = W + 'app/panel/[id]/[[...r]]/page.tsx', EP = W + 'app/panel/EventosPanel.tsx', NR = W + 'app/panel/NocheReservas.tsx', PP = W + 'app/panel/EventosPuerta.tsx', PA = W + 'app/admin/PuertaAdmin.tsx', ES = W + 'app/panel/EventosSeries.tsx';
const ENTRA = 'se cambia quién entra a un evento publicado', EDITOR = 'el editor ofrece cambiar', BAJA = '  const baja = await dadoDeBaja(a.negocio.id, a.yo.id); if (baja) return r2(baja); // S-147\n';
const sinBaja = (n) => { const t = fs.readFileSync(path.join(R, AN), 'utf8'), i = t.indexOf(`export async function ${n}(`), j = t.indexOf(BAJA, i); return [t.slice(i, j + BAJA.length), t.slice(i, j)]; };
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [AE, 'puertaFija: !!(await desdeFuera(a.negocio.id, a.yo.id))', 'puertaFija: false', 'no mira desde qué aparato'],
  [EV, 'if (e && vivo && o.puertaFija) {', 'if (e && !vivo && o.puertaFija) {', ENTRA],
  [EV, 'd.edad !== (espera?.edad ?? e.min_age) || ', '', ENTRA],
  [EV, 'd.entrada !== (espera?.entrada ?? e.entry) || ', '', ENTRA],
  [EV, '(d.entrada !== "tickets" && d.cupo !== e.rsvp_capacity)', 'false', ENTRA],
  [EV, ' || d.dcap !== (espera?.dcap ?? e.day_cap)', '', ENTRA],
  [EV, ' || cuantos(d.boletos, d.mesas) !== cuantos(espera?.boletos ?? e.tickets_cfg, espera?.mesas ?? e.tables_cfg)', '', ENTRA],
  [EV, '\n          || cuantasFechas(d, x.b.hoy) !== cuantasFechas(antes, x.b.hoy)', '', ENTRA],
  [EV, 'd.rep.n, d.dia,', '', ENTRA],
  [EV, 'e.pending_status === "review" && !org.verificado ? e.pending', 'e.pending ? e.pending', ENTRA],
  [EV, 'e.pending_status === "review" && !org.verificado ?', 'e.pending_status === "review" ?', ENTRA],
  [EV, '(!o.puertaFija || espera)', 'true', 'se borra el cambio devuelto'],
  [EP, '(noSale ? e0.vivo : e0.d)', 'e0.d', EDITOR],
  [AE, 'const fuera = saltar ? null : await', 'const fuera = !saltar ? null : await', 'se vuelve a abrir una fecha saltada'],
  [ES, ' || (sk && !!c.evt?.puertaFuera)', '', EDITOR],
  [EP, '...(fija ? [cuanto(E2("DURACIÓN"', '...(false ? [cuanto(E2("DURACIÓN"', EDITOR],
  [W + 'lib/evt-comun.ts', 'dh: HorarioDia[] | null; dcap: number;', 'dh: HorarioDia[] | null; dcap: number; reserva: number;', 'sin decidir si suben cuánta gente entra: reserva'],
  [EV, '[x.id, x.cap, x.dy ?? null, !!x.off]', '[x.id]', ENTRA],
  [EP, 'fija ? cuanto(E2("CUÁNTOS", "HOW MANY"), String(t.cap)) : numC(', 'numC(', EDITOR],
  [EP, 'if (d.span > 1 && fija) out.push(cuanto(', 'if (false) out.push(cuanto(', EDITOR],
  [EV, 'd.pideId = e.id_required; d.cupo = e.rsvp_capacity;', 'd.cupo = e.rsvp_capacity;', ENTRA],
  [EP, '.filter((v) => !fija || v === d.entrada)', '', EDITOR],
  [EP, 'F.ages.filter((a) => !fija || a === d.edad)', 'F.ages', EDITOR],
  [EP, '  if (fija) out.push(porFija);\n', '', EDITOR],
  [AP, '  if (e === "ok") return null;\n  if (e === "revocado")', '  if (e !== "revocado") return null;\n  if (e === "revocado")', 'se entra desde otro sin aprobar'],
  [AP, '  if ((await c.query(`select 1 from businesses where id = $1 and owner_user_id = $2::uuid`, [negocio, userId])).rowCount) return null;\n', '', 'se cierra a quien no toca'],
  [AP, "\n  or (equipo_hoy_puede($1, $2::uuid, '{ord}') and exists (select 1 from businesses b where b.id = $1 and b.category_id = 'NEG-NOCHE'))", '', 'sin poder pedir permiso'],
  [AP, " and b.category_id = 'NEG-NOCHE' and 'ord' = any(m.partes)", ' and false', 'sin poder pedir permiso'],
  [AP, "and o.que = 'revocado' order by", 'order by', 'no sabe que esa persona tiene otro de baja'],
  [PP, 'conOtro(E2, es, x.otroDeBaja)', 'conOtro(E2, es, null)', 'no sabe que esa persona tiene otro de baja'],
  [PA, 'x.otroDeBaja && E2(', 'null && E2(', 'no sabe que esa persona tiene otro de baja'],
  ...['nocheMarcar', 'nocheAdelantar', 'nocheDeshacer', 'nocheAclarar'].map((n) => [AN, ...sinBaja(n), `${n}: el teléfono dado de baja marca`]),
  [AN, 'export async function nocheCancelarNeg(', 'export async function nocheEntro(id: string, numero: string): Promise<Res> {\n  const a = await entrar(id); if (!a) return SIN_ACCESO;\n  return r2(await marcarNoche(a.negocio.id, numero, "llegaron", a.yo.id));\n}\nexport async function nocheCancelarNeg(', 'nocheEntro: el teléfono dado de baja marca'],
  [PG, '{ ...hoyN, dudas: [], mesas: [], lista: [] }', '{ ...hoyN, mesas: [] }', 'le llega quién va esta noche'],
  [PG, 'baja && detN && detN.st !== "pending" && detN.st !== "change_proposed" ? null : detN', 'detN', 'le llega quién va esta noche'],
  [NR, '  if (c.noc?.baja) out.push(notaBaja(c, c.noc.baja));\n', '', 'no sabe por qué no ve la noche'],
  [NR, '    ...ayudaCita(c, (c.ruta.det ?? "").slice(6)', '    ...[].concat(c, (c.ruta.det ?? "").slice(6)', 'la ayuda que espera respuesta no se contesta'],
  [W + 'app/(app)/noche/[num]/acciones.ts', 'aclararNoche({ usuario: u.id }', 'aclararNoche({ negocio: u.id }', 'fuera de acciones-noche.ts'],
  [W + 'app/(app)/eventos/publicar/acciones.ts', 'negocio: a.negocio.id }, null, d,', 'negocio: a.negocio.id }, String(d), d,', 'guarda un evento ya creado'],
  [PG, 'telefonos: fuera ? [] : await', 'telefonos: await', 'le llegan los teléfonos de la puerta'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = a ? orig.split(a).length - 1 : 0;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
