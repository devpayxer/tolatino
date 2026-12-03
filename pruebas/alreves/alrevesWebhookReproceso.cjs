// Prueba al revés de 0267 (3 dic) · El webhook de Stripe que falla se vuelve a procesar (guardián webhookSeReprocesa; LAUNCH 9t «el webhook de Stripe que
// falla no se vuelve a procesar», revisión de Fable de 546e024). Cada caso deshace un arreglo a propósito y el guardián tiene que fallar con SU mensaje;
// después se restaura y los guardianes quedan limpios:
//   la ruta que responde 200 a «ocupado» o a «error»; procesarEvento que vuelve a «returning id» / «repetido» sin reclamar; el reclamo sin mirar
//   processed_at, sin tomar el de un proceso que murió, que no suelta al fallar o que dice «aplicado»; el barrido solo de los que anotaron error, sin su
//   tope o sin su fin, y fuera del barrido central; las verificaciones ya 'verificada' que no siguen (los dos eventos); la devolución fallida repetida
//   que no vuelve a mirar su alerta, o la alerta que se traga su error; webhook_stuck sin su cierre, su nombre, la base o la ayuda.
// Con la base: pruebas/e2e/webhook9t.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const RO = 'apps/web/app/api/stripe/webhook/route.ts', L = 'apps/web/lib/stripe-eventos.ts', BA = 'apps/web/lib/barrido.ts', CB = 'apps/web/lib/cobros.ts';
const DA = 'apps/web/lib/dinero-alertas.ts', PL = 'apps/web/app/admin/Planes.tsx', MG = 'packages/db/migrations/0267_webhook_se_reprocesa.sql', DOC = 'docs/ayuda/admin-conciliacion.md';
const G = 'webhookSeReprocesa';
const casos = [
  // La ruta: 200 solo con el evento aplicado (o ya aplicado).
  [RO, "if (r === \"ocupado\") return new NextResponse(\"ocupado\", { status: 409 });", "if (r === \"ocupado\") return NextResponse.json({ ok: true, repetido: true });", "el webhook responde 200 solo cuando el evento quedó aplicado"],
  [RO, "if (r === \"error\") return new NextResponse(\"error\", { status: 500 });", "if (r === \"error\") return NextResponse.json({ ok: true });", "el webhook responde 200 solo cuando el evento quedó aplicado"],
  // Anotar y reclamar (el defecto de antes: «on conflict do nothing returning id» y 200 «repetido» sin mirar processed_at).
  [L, "on conflict (id) do nothing`, [ev.id", "on conflict (id) do nothing returning id`, [ev.id", "procesarEvento: anota el evento una vez y SIEMPRE pasa por el reclamo"],
  [L, "  return reclamarYAplicar(ev);\n}", "  return \"repetido\";\n}", "procesarEvento: anota el evento una vez y SIEMPRE pasa por el reclamo"],
  [L, "where id = $1 and processed_at is null and (claimed_at is null or", "where id = $1 and (claimed_at is null or", "reclamarYAplicar: reclama con un update atómico"],
  [L, "(claimed_at is null or claimed_at < now() - make_interval(mins => $2::int)) returning attempts as intentos", "(claimed_at is null) returning attempts as intentos", "reclamarYAplicar: reclama con un update atómico"],
  [L, "return e?.hecho ? \"repetido\" : \"ocupado\";", "return \"repetido\";", "reclamarYAplicar: reclama con un update atómico"],
  [L, "update stripe_events set error = $2, claimed_at = null where id = $1 and processed_at is null", "update stripe_events set error = $2 where id = $1", "reclamarYAplicar: reclama con un update atómico"],
  [L, "    return \"error\";\n  }", "    return \"aplicado\";\n  }", "reclamarYAplicar: reclama con un update atómico"],
  // El barrido: los pendientes (no solo los que anotaron un error: un proceso que murió no anota nada), su tope y su alerta; la tarea en el barrido central.
  [L, "where processed_at is null and received_at <", "where error is not null and processed_at is null and received_at <", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "if ((e?.intentos ?? 0) >= TOPE_INTENTOS) await", "if ((e?.intentos ?? 0) >= TOPE_INTENTOS * 1000) await", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "  B.fin();\n  return n;", "  return n;", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "      order by attempts, received_at, id limit 50`", "      order by received_at, id limit 50`", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "        and not (id = any($3::text[]))\n", "", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [BA, "        [\"stripeEventos\", async () => { await (await import(\"./stripe-eventos\")).barrerEventos(); }],\n", "", "el barrido central no aplica los eventos de Stripe pendientes"],
  // aplicar idempotente: la verificación que una entrega anterior dejó 'verificada' sigue igual.
  [L, "select biz, kind from u union all\n           select business_id, kind from payment_actions where pi = $1::text and status = 'verificada' and kind in ('renovacion', 'renta', 'plan', 'patrocinio') limit 1", "select biz, kind from u", "aplicar (payment_intent.succeeded)"],
  [L, "select kind from u union all select kind from payment_actions where pi = $1::text and status = 'verificada' and kind in ('en_sesion', 'renta') limit 1", "select kind from u", "aplicar (payment_intent.amount_capturable_updated)"],
  // La devolución fallida repetida: vuelve a mirar su alerta; y la alerta no se traga su error.
  [CB, "    await avisarFallida({ ...ya, bol: await boletosDeFallida(db(), ya.lineas) }, why, true);\n", "", "devolucionFallidaEnStripe: la entrega repetida de una devolución ya fallida"],
  [CB, "} });\n    // 0209 · Era la devolución de otra vez", "} }).catch(() => false);\n    // 0209 · Era la devolución de otra vez", "no se traga su error"],
  [CB, "it is still owed, refund it again.` } });", "it is still owed, refund it again.` } }).catch(() => undefined);", "no se traga su error"],
  [CB, "check it in Stripe.` } });\n  return \"fuera\";", "check it in Stripe.` } }).catch(() => undefined);\n  return \"fuera\";", "no se traga su error"],
  // La alerta webhook_stuck: su tipo, su nombre, su cierre sola (en el acto y en el barrido de las alertas), la base y la ayuda.
  [DA, "case when e.processed_at is not null then 'evento_aplicado'", "case when e.error is null then 'evento_aplicado'", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [DA, "'refund_failed', 'webhook_stuck', 'notice_stuck'", "'refund_failed', 'notice_stuck'", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [DA, "  webhook_stuck: { es: \"un evento de Stripe que no se pudo aplicar\", en: \"a Stripe event that could not be applied\" },\n", "", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [L, "  if (r.intentos > 1) await (await import(\"@/lib/dinero-alertas\")).cerrarAlertaSola(\"webhook_stuck\", ev.id, CERRADA_EVENTO).catch(() => false);\n", "", "cierra su alerta webhook_stuck en el acto"],
  [PL, ", webhook_stuck: E2(\"Evento de Stripe sin aplicar\", \"Unapplied Stripe event\")", "", "la alerta webhook_stuck sin su nombre en el Super Admin"],
  [MG, "'account_missing', 'webhook_stuck')) not valid;", "'account_missing')) not valid;", "stripe_events con su reclamo (claimed_at, attempts)"],
  [MG, "on stripe_events (received_at, id) where processed_at is null;", "on stripe_events (received_at, id);", "stripe_events con su reclamo (claimed_at, attempts)"],
  [MG, "alter table stripe_events add column if not exists claimed_at timestamptz;\n", "", "stripe_events con su reclamo (claimed_at, attempts)"],
  [DOC, "**Unapplied Stripe event**", "**Unapplied event**", "la ayuda del equipo no explica la alerta"],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
const informe = (que, msg, lineas) => {
  total++;
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${que}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { informe(path.basename(f), msg, correr(G)); } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
