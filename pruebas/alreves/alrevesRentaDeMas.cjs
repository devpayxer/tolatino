// Prueba al revés del guardián rentaDeMasSeDevuelve (S-82, rentas, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'rentaDeMasSeDevuelve', CO = 'apps/web/lib/cobros.ts', CF = 'apps/web/lib/cobro-fuera.ts', RE = 'apps/web/lib/rentas.ts', UI = 'apps/web/app/(app)/renta/[num]/RentaEstado.tsx', PA = 'apps/web/app/panel/Rentas.tsx';
let bien = 0, total = 0;
const casos = [
  [CO, "(r.status in ('cancelled', 'expired') and r.out_at is null)", "(r.status in ('cancelled', 'expired', 'out'))", 'nadie se la llevó'],
  [CO, "r.late_days = 0 and r.late_cents = 0 and ", "", 'a tiempo y sin daño'],
  [CO, " and not (r.gap_cents > 0 and r.gap_decided_cents is null)", '', 'solo si llegó a tiempo y sin daño'],
  [CO, " and coalesce(r.late_status, '') not in ('asked', 'disputed', 'accepted')", '', 'solo si llegó a tiempo y sin daño'],
  [CO, "const DE_MAS_DIA = `(p.kind = 'rental' and ${RENTA_SIN_DEUDA})`", "const DE_MAS_DIA = `(p.kind = 'rental')`", 'el día de más vuelve solo si'],
  [CO, "q.hold_end is distinct from 'booked' and (q.status", "(q.status", 'el libro de la renta'],
  [CO, "(d.status in ('pending', 'done') or ${SU_LLAVE})", "${SU_LLAVE}", 'con otra devolución'],
  [CO, "or di.payment_intent = p.stripe_payment_intent) and di.status <> 'won'", "or di.payment_intent = p.stripe_payment_intent) and di.status = 'lost'", 'con una disputa abierta no'],
  [CO, "di.payment_intent = $1::text and di.status <> 'won'", "false", 'el depósito con una disputa'],
  [CO, "where stripe_payment_intent = $1::text for update`", "where stripe_payment_intent = $1::text`", 'antes de decidir'],
  [CO, "idem: `rdv-${id}`", "idem: `rdv-${id}-${Date.now()}`", 'la llave de la devolución'],
  [CO, "centavos: p.amt, por", "centavos: 1, por", 'lo que de verdad cobró'],
  [CO, 'return anotarRentaDeMas(c, pi, pago ? "siempre" : "deposito");', 'return null;', 'en UNA transacción'],
  [CO, "const hecha = await devolverDepositoDeMas(pi, cobrado, x.pago ?? null)", "const hecha = await Promise.resolve(true)", 'no devuelve el depósito'],
  [CO, "${sola ? SE_DEVUELVE_SOLO.es : ", "${false ? SE_DEVUELVE_SOLO.es : ", 'devolver a mano lo que vuelve solo'],
  [CO, 'Se le devuelve solo al cliente. No devuelvas nada a mano mientras tanto', 'Se le devuelve solo al cliente. Devuélveselo', 'devolver a mano lo que vuelve solo'],
  [CF, '${solo?.es ?? "Decide si se devuelve."}', 'Decide si se devuelve.', 'no dice que vuelve solo'],
  [CF, 'if (s.e === "cobrada" && s.falta) return;', '', 'se da por cerrada'],
  [RE, 'const sola = await anotarRentaDeMas(c, h.pi); ', 'const sola = null; ', 'cierreRecoger: el cobro'],
  [RE, 'const sola = await anotarRentaDeMas(c, pi, por);', 'const sola = null;', 'cobroNoAplica: el cobro'],
  [RE, 'const sola = await anotarRentaDeMas(c, pi, "tarde");', 'const sola = null;', 'cobroHuerfano: el cobro'],
  [RE, 'const sola = await anotarRentaDeMas(c, h.pi, "dia"); ', 'const sola = null; ', 'terminarCobroRenta: el cobro'],
  [RE, '(c, h) => cobroNoAplica(c, a, h.pi, "dia"));', 'async (c, h) => { if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" }); return pagoRenta(c, a, h.pi, null, null); });', 'no por pagoRenta a secas'],
  [RE, '      await terminarRentaDeMas(a.id);\n      return r ?', '      return r ?', 'se manda la devolución'],
  [RE, 'repararRentasDeMas({ negocio: f.negocio, numero: f.numero })', 'Promise.resolve()', 'no repara lo que quedó'],
  [RE, 'order by "deMas", p.seq desc', 'order by p.seq desc', 'como el de la renta'],
  [CO, '.rowCount ? "vuelve" : "no";', '.rowCount && id ? "vuelve" : "no";', 'en camino para siempre'],
  [CO, 'return "falta" as const; });', 'return "no" as const; });', 'en camino para siempre'],
  [CO, '...(hecha === "no" ? {} : { sola: true as const })', 'sola: true as const', 'no se dice que vuelve sola'],
  [CO, "(b.status in ('pending', 'done') or b.manual_at", "(b.status in ('pending', 'done', 'failed') or b.manual_at", 'contaría como que el dinero vuelve'],
  [CO, 'const que: Msg = !x.vuelve ? ', 'const que: Msg = false ? ', 'sin mirar lo que contestó Stripe'],
  [CO, '(await rentaDeMasDe(intencion))?.vuelve', '(await rentaDeMasDe(intencion))', 'lo que Stripe ya rechazó'],
  [CO, ' and not ${DEL_EQUIPO("$3")}', '', 'dos manos sobre el mismo dinero'],
  [RE, 'fin === "no" ? no(', 'false ? no(', 'quien tocó leería'],
  [RE, 'P.vuelve ? "devuelto" : "revisa"', '"devuelto"', 'se enseñaría como que vuelve'],
  [RE, '(await cobroDe(op, "cliente").catch(() => null)) ?? NADA_COBRADO;', 'NADA_COBRADO;', 'el aviso de la cancelación'],
  [RE, 'const n = ok ? await loCobrado(x.op) : null;', 'const n = ok ? NADA_COBRADO : null;', 'el aviso de la cancelación'],
  [UI, 'E2("Ya no la necesitas", "No longer needed"), nada],', 'E2("Ya no la necesitas", "No longer needed"), E2("No se cobró nada.", "Nothing was charged.")],', 'diría «No se cobró nada»'],
  [UI, 'r.cobro ? nm(r.cobro) : E2("No se cobró nada."', 'E2("No se cobró nada."', 'diría «No se cobró nada»'],
  [PA, 'x.cobro ? ', 'false ? ', 'diría «No se cobró nada»'],
  [RE, 'if (s.e === "cobrada" && s.sola) return', 'if (false) return', 'no se le dice que ese depósito'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
