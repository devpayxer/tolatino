// Prueba al revés del guardián intentoConTarjeta (ADM-50, 24 dic): cada intento de pagar con tarjeta lleva su llave y nunca se retiene dos veces.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([intentoConTarjeta]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'intentoConTarjeta', L = 'apps/web/lib/', I = L + 'pagos/intento-tarjeta.ts', P = L + 'pagos/pasarela.ts', N = 'apps/web/app/(app)/n/[id]/';
const casos = [
  [G, 'scripts/contrato-stripe/correr.sh', ' "$RAIZ/apps/web/lib/pagos/intento-tarjeta.ts"', ''],
  [G, I, 'new Set(["no", "soltado"])', 'new Set(["no", "soltado", "sin_respuesta"])'],
  [G, I, 'idem: f.n ? `${llave}-r${f.n}` : llave', 'idem: llave'],
  [G, I, 'on conflict (base_idem, n) do nothing', ''],
  [G, I, 'else if (r.definitivo || NADA_SALIO.has(r.codigo)) await cerrar', 'else if (!r.ok) await cerrar'],
  [G, I, 'for (const o of abiertos) if (!(await resolver(o, x.usuario!.id, m))) return espera;', ''],
  [G, I, 'if (!q.ok) return false;', 'if (!q.ok) return true;'],
  [G, I, 'if (!compras.includes(h.id) && !(await m.soltar(h.id, { monto: h.centavos, persona }))) return false;', 'if (!compras.includes(h.id)) await m.soltar(h.id, { monto: h.centavos, persona });'],
  [G, I, 'for (const h of vivos) if (!compras.includes(h.id)', 'if (!compras.length) for (const h of vivos) if (!compras.includes(h.id)'], // con una compra anotada, las otras retenciones quedaban vivas en la tarjeta
  [G, I, 'const HORAS_LLAVE = 23;', 'const HORAS_LLAVE = 72;'],
  [G, I, 'meta: { ...f.meta, tl_intencion', 'meta: { ...x.meta, tl_intencion'],
  [G, P, '![401, 403, 409, 429].includes(e.estado)', 'true'],
  [G, P, 'e.tipo === "idempotency_error" || e.estado >= 500', 'e.tipo === "idempotency_error"'],
  [G, P, 'await qAcceso({ sistema: "cobros" }, `select 1 from payments where stripe', 'await db().query(`select 1 from payments where stripe'],
  [G, P, 'union all select 1 from sponsorship_payments where pi = $1::text limit 1', 'limit 1'],
  [G, P, '=> soltarIntento(pi, x), simulada', '=> (await pasarela.liberar(pi)).ok, simulada'],
  [G, P, 'if (!a || a.monto === centavos ||', 'if (!a || a.monto > 0 ||'],
  [G, P, 'if (x.usuario && !x.fuera && !(await soltarPrevioDeOtroMonto(x.idem, x.centavos, x.usuario.id)))', 'if (false)'],
  [G, I, 'if (!st) return espera;', ''],
  [G, P, 'return (await C.soltarVerificacion(pi, k)).e', 'return (await C.soltarSuelta(pi, k)).e'],
  [G, I, "status in ('retenido', 'accion') and base_idem <> $2", "status in ('retenido') and base_idem <> $2"],
  [G, I, "not exists (select 1 from payments p where p.stripe_payment_intent = card_attempts.payment_intent)", "true"], // el segundo «Algo más» quería soltar lo que ya respalda el primero
  [G, I, 'if (!st || (st !== "canceled" && st !== "failed" && !(await m.soltar(', 'if (st && (st !== "canceled" && st !== "failed" && !(await m.soltar('],
  [G, L + 'llave-servidor.ts', "status not in ('no', 'soltado') and position", "status in ('enviado') and position"],
  [G, L + 'llave-servidor.ts', '&& !(await conElBanco(c, persona, como.no))', ''],
  [G, I, 'if (f && f.uid !== x.usuario!.id) return espera;', ''],
  [G, L + 'viajes.ts', 'usuario: { id: userId, negocio: x.id, ciudad: x.city }, meta: {', 'meta: {'],
  [G, P, 'const idem = I.i.idem; x = { ...x, meta: I.i.meta };', 'const idem = v?.idem ?? x.idem;'],
  [G, L + 'citas.ts', 'idem: `cita-${f.clave}-${pm.slice(-24)}`', 'idem: `cita-${f.clave}`'],
  [G, L + 'envios.ts', '-${clave}-${p.slice(-24)}`', '-${clave}`'],
  [G, L + 'envios.ts', '`precio-${numero}-${clave}', '`precio-${numero}-v${t.v}-${clave}'],
  [G, L + 'evento-privado.ts', '`evp-${numero}-', '`evp-${q.id}-'],
  [G, L + 'mercado.ts', 'idem: `merc-mas-${opId}-${linea}-', 'idem: `merc-mas-${opId}-${mas}-'],
  [G, L + 'estimados.ts', '-${linea}-${pm', '-${seq}-${pm'],
  [G, L + 'patrocinio.ts', 'idem: `${x.idem}-${x.pm.slice(-24)}`', 'idem: x.idem'],
  [G, L + 'patrocinio-evento.ts', 'from sponsorship_payments where idem_key = $1`, [idem]', 'from sponsorship_payments where idem_key = $1`, [idem + card.pm]'],
  [G, N + 'cita/Booking.tsx', 'setDeclinada(tarjeta.pm); //', 'setDeclinada(tarjeta.pm); clave.current = uuid(); //'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
