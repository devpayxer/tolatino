// Al revés del guardián nocheCuentas (23 dic, No-1): cada caso devuelve uno de los fallos de las cuentas de la noche; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'nocheCuentas';
const N = 'apps/web/lib/noche-reservas.ts', C = 'apps/web/lib/noche-comun.ts', P = 'apps/web/lib/noche-publico.ts', K = 'apps/web/lib/cobros.ts';
const X = 'apps/web/lib/datos/exportar.ts', A = 'apps/web/app/admin/acciones-colas.ts', Q = 'apps/web/app/admin/Colas.tsx';
const E = 'apps/web/app/(app)/noche/[num]/NocheEstado.tsx', RV = 'apps/web/app/(app)/n/[id]/noche/Reservar.tsx';
const casos = [
  // «cobrado» sin mirar el cobro
  [N, 'if (p?.st === "captured") return { cobro: "cobrado"', 'if (p) return { cobro: "cobrado"'],
  // aceptar la otra hora ya no lee el cobro
  [N, 'dinero: (await cobroDicho(o)).local', 'dinero: ""'],
  // la mesa por hora no guarda su precio
  [N, '...(s.hr ? { hr_cents: s.cents } : {})', '...{}'],
  // lo que se envió se dice de otra manera que lo que se vio
  [RV, ': mesaPuertaL(mesa, es)', ': "Sin mínimo"'],
  // la que nadie marcó se cierra sola
  [N, "when ${DUDA_SQL} then 'por_aclarar' else", 'else'],
  // con una Ayuda abierta se mueve solo
  [N, ', true, x.ayuda, ', ', true, false, '],
  // una Ayuda ya resuelta detiene la devolución
  [N, "h.status in ('open', 'answered', 'escalated')", 'true'],
  // la devolución no vuelve a mirar
  [N, '`select ${PENDE_SQL} and not exists (', '`select not exists ('],
  // la que ya existía no entra en la cola
  [N, "on conflict (operation_id) do update set status = 'escalated',", "on conflict (operation_id) do update set updated_at = now(),"],
  // resuelta, sigue «en revisión»
  [N, "set status_detail = 'resuelta',", "set status_detail = 'en_ayuda',"],
  // el barrido cobra lo que falta aclarar
  [K, "in ('por_aclarar', 'en_ayuda'))", "in ('ninguna'))"],
  // el barrido cobra lo que vuelve al cliente
  [K, 'if (!x.suelta && (x.st', 'if ((x.st'],
  // lo que no se soltó se da por devuelto
  [N, 'if (d.e === "retenida" || d.e === "cobrada") return;', 'if (d.e === "cobrada") return;'],
  // el local recibe la respuesta del cliente
  [N, 'lineaDe(o.id, o.detail, "night_said")', 'lineaDe(o.id, null, "night_said")'],
  // el cliente recibe la del local
  [N, 'lineaDe(o.id, o.detail, "night_biz_said")', 'lineaDe(o.id, null, "night_biz_said")'],
  // el cover sin contestar sale «aparte»
  [C, 'm.cov === false ? c * m.pax : 0', 'm.cov === true ? 0 : c * m.pax'],
  // S-46
  [N, "(i.sell or $4::boolean) and i.status = 'live' and", '(i.sell or $4::boolean) and'],
  [N, 'bloquea ? `${sql} for share of i` : sql', 'sql'],
  [N, 'paso === "nohay" ? null : await sinVigencia(', 'paso !== "otra" ? null : await sinVigencia('],
  [N, 'que === "aceptar" ? await sinVigencia(', 'false ? await sinVigencia('],
  [N, 'if (enPausa(b.off)) return "articulo";', ''],
  [N, 'base: idem, monto: dep, userId', 'base: idem, monto: 0, userId'],
  // S-48
  [N, 'if (!w.vale || otra) {', 'if (false) {'],
  [RV, 'visto: montosNoche(mesa, dep, lista ? { hasta: b.listaHasta } : undefined), ', ''],
  [N, '|| f.m !== p.m) {', ') {'],
  // S-62
  [E, '"Done: cancelled"), cargo)', '"Done: cancelled"))'],
  [E, 'const cargo = costo ?? pierdeAlCancelar(', 'const cargo = costo ?? ((x: unknown) => 0)('],
  // el depósito retenido se decide sin permiso, sin elegir, sin auditar o al revés de lo ya decidido
  [A, 'if (!s.puede("tx", "aprobar")) return E2("El depósito de esta mesa', 'if (false) return E2("El depósito de esta mesa'],
  [A, 'if (destino !== "cliente" && destino !== "local") return E2(', 'if (false) return E2('],
  [A, 'destino === "cliente" ? "transacciones.devolver" : "transacciones.cobrar"', '"soporte.resolver"'],
  [A, 'if (decidido && mesa.favor !== destino) return E2(', 'if (false) return E2('],
  [Q, '.filter((z) => !h.mesa!.a || z.k === h.mesa!.a) }', '.filter((z) => !h.mesa!.a || z.k === h.mesa!.a), ini: "local" }'],
  // la que va a caducar no sube en la cola
  [N, 'HORAS_VIVE - 48])', 'HORAS_VIVE * 48])'],
  // el archivo del cliente trae la respuesta del local
  [X, 'f.status_detail === "por_aclarar" ? sinLoDelLocal(v) : v', 'false ? sinLoDelLocal(v) : v'],
  // S-83
  [C, '(cliente === null && local === false && !avisado)', 'false'],
  [N, 'x.ayuda, x.llego && o.det.neg_aviso_at != null)', 'x.ayuda, true)'],
  [N, 'if (!x?.vencio) return null;', ''],
  [N, "n.push_status in ('enviado', 'pruebas')", "n.push_status <> 'x'"],
  [N, 'if (!x?.llego) return;', ''],
  [N, '{ dinero: await dineroSiCalla(o) }', '{}'],
  [N, `espera ? "(details - 'duda_vence')" : "details"`, '"details"'],
  [N, 'if (r.ok && espera) await avisarNoLlego(numero)', 'if (false) await avisarNoLlego(numero)'],
  [N, `if (!cli && !(await c.query<{ si: boolean }>`, `if (false && !(await c.query<{ si: boolean }>`],
  [E, 'x.detalle === "por_aclarar" && noL ?', 'x.detalle === "otra" && noL ?'],
  [N, 'no: dijo(d.fue_neg) === false && dijo(d.fue_cli) === null ?', 'no: false ?'],
  // la devolución pierde su llave
  [N, 'idem: `nduda-${numero}`', 'idem: `n-${Date.now()}`'],
  // se puede cambiar la respuesta
  [N, 'if (dijo(o.det[yo]) !== null) return no(', 'if (false) return no('],
  // la sin marcar vuelve a decir «Buena noche»
  [E, 'x.detalle === "sin_marcar" ?', 'x.detalle === "otra" ?'],
  // confirmada tarde, sin minutos para arrepentirse
  [C, 'Math.max(corte, Math.min(ahora + ARREPENTIRSE_MIN + 1, llega))', 'corte'],
  // la página anuncia un depósito que no se puede cobrar
  [P, 'b.cobra && !s.gratis ? s :', 'true ? s :'],
  // el total no dice que faltan impuesto y propina
  [C, 'Aproximado: no incluye impuesto ni propina.', 'Total.'],
  // con depósito dice «hoy pagas»
  [RV, 'payK = dep ? E2("HOY SE RETIENE", "HELD TODAY")', 'payK = dep ? E2("HOY PAGAS", "TODAY YOU PAY")'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
