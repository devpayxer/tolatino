// Prueba al revés de visitaDePlanSeRepone y avisoSinHueco (24 dic, S-88; guardianes/fragmentos/): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/plan-visita-repuesta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, V = 'visitaDePlanSeRepone', H = 'avisoSinHueco', L = 'apps/web/lib/', P = L + 'planes.ts', W = 'apps/web/app/(app)/';
// [guardián, archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [V, P, 'where o.number = $1 for update of s`, [plan]', 'where o.number = $1`, [plan]', 'dos reposiciones'],
  [V, P, '  if (v.repuesta) return', '  if (false) return', 'dos reposiciones'],
  [V, P, "o.details->>'repuestaPor' = 'nadie'", 'true', 'no cuenta una reposición por mes'],
  [V, P, 'v.por === "nadie" || !!(await', '!!(await', 'no cuenta una reposición por mes'],
  [V, L + 'citas-flujo.ts', 'P ? await P.reponerVisita(c, o.id, "nadie") : null', 'null', 'no la repone'],
  [V, L + 'citas-flujo.ts', 'if (!nadie && !lic && typeof o.det?.plan === "string") { const delPlan', 'if (false) { const delPlan', 'que ya se pagó'],
  [V, P, ', ...await pagadasPorVenir(c, numero)]', ']', 'quita una visita ya pagada'],
  [V, P, 'salta = suya ? visitaOtroMes(s.next, s.dow, s.nth, s.meses) : s.next;', 'salta = s.next;', 'en vez de valer desde el siguiente'],
  [V, P, 'while (enPie.has(next.slice(0, 7)))', 'while (false)', 'en vez de valer desde el siguiente'],
  [V, P, 'if (!sd) for (', 'if (false) for (', 'con un cobro sin visita'],
  [V, P, 'p.st === "paused" && !p.pausaMes ? null : p.next', 'p.st === "paused" ? null : p.next', 'enseña la visita que se acaba de quitar'],
  [V, P, 'if (p.fijo) { quedan++; continue; }', '', 'se cuentan visitas por cobros'], [V, P, 'if (T.length && x.cobros && ultimo) T.push(ultimo.texto);', '', 'se calla el cobro que llegó tarde'],
  [V, P, 'const dinero = await dineroDelPlan(x.numero, ultimo);', 'const dinero = ultimo?.texto ?? DC.dineroAlCancelar({ e: "nada", monto: 0 });', 'no sale de la misma cuenta'], // el fallo real
  [V, P, 'x.cobros ? { e: "hecha", monto: 0 } : { e: "nada", monto: 0 }', '{ e: "nada", monto: 0 }', 'se le dice que no se cobró nada'], [V, P, 'Math.min(abierto, resto)', 'abierto', 'más de lo que se pagó'],
  [V, P, '[subId, !v]', '[subId, false]', 'un cobro sin visita no le llega'],
  [V, L + 'citas-salidas.ts', 'if (o.plan) rep = await', 'if (false) rep = await', 'no la repone'],
  // La pantalla de siempre y la nueva (cliente.limpio), cada una por separado.
  [V, W + 'cita/[num]/Estado.tsx', ') : hoja === "cx" && pagada ? (', ') : false ? (', 'no dice que la visita del plan ya se pagó'],
  [V, W + 'cita/[num]/Estado.tsx', 'hoja === "cx" && pagada ? <HojaCita', 'false ? <HojaCita', 'no dice que la visita del plan ya se pagó'],
  [V, L + 'citas-negocio.ts', 'reponerVisita(c, o.id, "negocio")', 'planVista("", "")', 'no la repone'],
  [V, P, '.anotarNuevaEnTx(c, "plan_visit_lost", `visita:${opId}`', '.anotarNuevaEnTx(c, "served_unbilled", `visita:${opId}`', 'no le llega al equipo de dinero'],
  [V, L + 'cambio-cita.ts', ' && !det?.repone && !det?.mes) return "plan"', ') return "plan"', 'no puede escoger la hora'],
  [V, L + 'citas-negocio.ts', 'avisarReposicion(numero, rep, "negocio", dinero)', 'planVista("", "")', 'el aviso no dice'],
  [V, W + 'cita/[num]/Estado.tsx', 'if (dePlan && c.st === "done" && c.noshow)', 'if (false)', 'No se cobró nada'],
  [V, L + 'ayuda-cita.ts', '(conDep || o.plan)', 'conDep', 'pide un depósito'],
  [V, W + 'n/[id]/plan/Plan.tsx', 'una vez al mes sin costo. La siguiente cuenta como hecha.', 'cuando se pueda.', 'no se dice antes'],
  [V, P, 'await quitarProxima(!!sd);', 'await quitarProxima(true);', 'pierde una ya pagada'],
  [V, P, "and p.kind = 'plan' and p.status in ('captured', 'partially_refunded')\n        and not exists", "and p.kind = 'plan'\n        and not exists", 'pierde una ya pagada'],
  [V, P, 'number <> all($2::text[])`, [y.num, await repuestasPagadas(c, y.num)]', "not (details ? 'repone')`, [y.num]", 'pierde una ya pagada'],
  [V, P, 'de: v.de ?? v.ymd', 'de: v.ymd', 'cuenta en el mes en que cae'],
  [V, P, '    await candadoCitas(c, subId);\n    const n = (await c.query<{ plan: string;', '    const n = (await c.query<{ plan: string;', 'esperaCuenta toma el plan antes que las citas'],
  [V, L + 'citas-flujo.ts', 'avisarReposicion(numero, rep, "otro")', 'planVista("", "")', 'no le llega a la persona con su fecha'],
  [V, 'apps/web/app/admin/acciones-colas.ts', 'avisarReposicion(r.num, r.visita, "otro")', 'planVista("", "")', 'no le llega a la persona con su fecha'],
  [V, P, '[plan, opId, s.tz, v.de ?? v.ymd]', '[plan, opId, s.tz, v.ymd]', 'no cuenta una reposición por mes'],
  [V, 'apps/web/app/admin/Colas.tsx', 'h.visitaPlan ? [{', 'false ? [{', 'no ve el botón de poner otra visita'],
  [V, P, '  await volverRepuestas(x);\n', '', 'y la visita no vuelve'],
  [V, P, 'numero)]]).then(() => soltarRepuestas(c, numero, false)', 'numero)]]).then(() => soltarRepuestas(c, numero, true)', 'vuelve una visita que la persona quitó'],
  [V, P, '        await soltarRepuestas(c, numero, false);\n', '        await soltarRepuestas(c, numero, true);\n', 'vuelve una visita que la persona quitó'],
  [V, P, 'if (aplicado) await volverRepuestas({ id: a.ref, numero: p.num }).catch(repuestaTarde);\n    else', 'if (!aplicado)', 'y la visita no vuelve'],
  [V, P, 'if (await pagadaSegun(c, v.num, () => pagado(v.de))) {', 'if (true) {', 'y la visita no vuelve'],
  [V, P, "scheduled_at <= now() and not (details ? 'repuestaPor')", 'scheduled_at <= now()', 'cuenta como dada'],
  [V, P, "and not v.repuesta and case when s.filas then v.mes = p.desde else v.dia >= p.desde", 'and case when s.filas then v.mes = p.desde else v.dia >= p.desde', 'cuenta como dada'],
  [V, P, "and ($2::date is null or (o.details->>'reponeDe')::date < $2::date)`, [deOtroMes, v?.desde ?? null, subId])).rows)\n      await (await import(\"./dinero-alertas\")).anotarNuevaEnTx(c, \"plan_visit_lost\"", "and false`, [deOtroMes])).rows)\n      await (await import(\"./dinero-alertas\")).anotarNuevaEnTx(c, \"otra\"", 'el equipo frena un negocio'],
  [V, P, 'if (sd && deOtroMes.length) for', 'if (sd && false) for', 'se pierde sin que nadie lo sepa'],
  [V, L + 'ayuda-cita.ts', "    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);\n    await ponerAcceso(c, { negocio });", '    await ponerAcceso(c, { negocio });', 'responderAyudaCita repone una visita sin el candado'],
  [V, 'apps/web/app/admin/acciones-colas.ts', "hashtext('cita:' || business_id)", "hashtext('otra:' || business_id)", 'reponerSop repone una visita sin el candado'],
  [V, 'apps/web/app/admin/acciones-colas.ts', 'dia = diaLargo(r.visita.dia!);\n    await avisarDecisionAlNegocio(', 'dia = diaLargo(r.visita.dia!);\n    await Promise.resolve(', 'el negocio no se entera'],
  [H, P, '{ plan: a.plan, negocio: a.nombre, dia: diaL }', '{ plan: a.plan, negocio: "", dia: diaL }', '«plan_activo» sale con el hueco {negocio}'],
  [H, L + 'evt-cambios.ts', 'codigo: { es: "Tu boleto", en: "Your ticket" }', 'codigo: ""', '«bol_anulado» sale con el hueco {codigo}'],
  [H, L + 'ayuda.ts', 'cliente: h.cliente ?? { es: "Un cliente", en: "A customer" }', 'cliente: h.cliente ?? ""', '«biz_help» sale con el hueco {cliente}'],
];
let bien = 0;
for (const [G, f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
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
