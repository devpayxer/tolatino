// 23 dic (Hogar H-1a, P3; decisión DS) · Guardián loQueSobraVuelve: en Auto y Hogar el cliente nunca paga más que el total final. El fallo real: con $50 de depósito y nada aprobado, la cuenta
// subía el total hasta el depósito y el negocio se quedaba con dinero que nadie aprobó.
//   (1) el piso del depósito sale de las dos cuentas a la vez (cita_total_final, la última versión, y dineroDe) y solo en Auto y Hogar;
//   (2) la sobra la escribe solo la base, al cerrar, sin la parte de la rebaja acordada ni lo que ya va de vuelta;
//   (3) se devuelve por devolverOperacion, con la llave de la cita, nunca más de lo que queda cobrado, y espera si hay otra devolución en camino o una disputa que no ganó el negocio;
//   (4) la piden el cierre y el barrido;  (5) una visita «Lista» se cierra sola por el mismo camino que las demás, nunca con una Ayuda sin resolver ni con el carro en el taller.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesLoQueSobra.cjs. Lo que pasa de verdad: pruebas/e2e/deposito-sobra.cjs.
const G = "loQueSobraVuelve";
export const NOMBRE = G;
const D = "apps/web/lib/deposito-sobra.ts", E = "apps/web/lib/estimados.ts", S = "apps/web/lib/citas-salidas.ts", A = "apps/web/lib/ayuda-acuerdo.ts", B = "apps/web/lib/barrido.ts", M = "packages/db/migrations/0587_deposito_que_sobra.sql";

export function loQueSobraVuelve({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [D, E, S, A, B, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de lo que sobra del depósito");
  const t = Object.fromEntries([D, E, S, B].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t[f].slice(i, t[f].indexOf("\n}", i)); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  const ultima = (re) => { const f = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && re.test(readFileSync(x, "utf8"))).sort().at(-1) ?? M; return [f, readFileSync(f, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ")]; };
  // (1)
  const [ft, qt] = ultima(/create or replace function cita_total_final\(/);
  if (!/\+ l\.fin, case when coalesce\(o\.details->>'rubro', ''\) in \('auto', 'hogar'\) then 0 else cita_deposito\(o\.id\) end\)::integer/.test(qt)) falla(G, ft, 0, "cita_total_final: en Auto y Hogar el total no sube hasta el depósito; en lo demás, sí");
  if (!/oficio = \["auto", "hogar"\]\.includes\(o\.det\?\.rubro \?\? ""\), piso = oficio \? 0 : Number\(/.test(t[E])) falla(G, E, 0, "dineroDe pone el mismo piso que cita_total_final");
  // (2)
  const [fs, qs] = ultima(/create or replace function operations_sobra\(\)/), [, qc] = ultima(/create or replace function cita_sobra\(/); // la cuenta, desde la 0612, en cita_sobra
  if (!/new\.surplus_cents := cita_sobra\(new\.id, new\.total_cents\);/.test(qs) || !/greatest\(0, greatest\(0, coalesce\(sum\((?:cobro_queda\(p\.id\)|greatest\(0, p\.amount_cents - cobro_devuelto\(p\.id\)\))\), 0\) - p_total\) - \(select coalesce\(sum\(case when h\.agreed_state = 'agreed' then h\.agreed_cents else greatest\(0, coalesce\(h\.agreed_due_cents, 0\) - coalesce/.test(qc)) falla(G, fs, 0, "la sobra no cuenta la parte de la rebaja acordada ni lo que ya va de vuelta");
  const [ftr, qtr] = ultima(/create trigger operations_sobra /);
  if (!/before update of status on operations for each row when \(new\.kind = 'appointment' and new\.status = 'done' and new\.status_detail = 'done' and old\.status is distinct from 'done' and coalesce\(new\.details->>'rubro', ''\) in \('auto', 'hogar'\)\)/.test(qtr)) falla(G, ftr, 0, "la sobra se anota una vez, al cerrar una cita de Auto o de Hogar que se dio");
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x)))
    if (/\bset\b[^`]*\bsurplus_cents\s*=/.test(sinComent(f))) falla(G, f, 0, "la sobra la escribe solo la base, al cerrar");
  // (2b) lo que vuelve por la rebaja tampoco cuenta lo que ya va en camino, y ninguna pantalla dice «volvió» sin leer lo que salió
  if (!/agreed_due_cents = least\(h\.agreed_cents, greatest\(0, coalesce\(\(select sum\(cobro_queda\(p\.id\)\) from payments p[^`]*?\), 0\) - o\.total_cents\)\)::integer/.test(sinComent(A))) falla(G, A, 0, "la rebaja descuenta lo que ya va en camino");
  if (!/r\.status = 'done'\s+and \(r\.idem_key like 'dsb-'/.test(t[E]) || !/\+ v\.due - v\.perdido\)/.test(t[E]) || !/\["pending", "change_proposed", "confirmed"\]\.includes\(o\.status\)/.test(t[E])) falla(G, E, 0, "lo que «volvió» sale de las devoluciones hechas; una cancelada o una disputa perdida no prometen nada");
  // (3)
  const dv = fn(D, "devolverSobra"), fal = t[D].slice(t[D].indexOf("const FALTA"), t[D].indexOf("export async function devolverSobra"));
  if (!/Math\.min\(o\.sobra, o\.ya \+ Math\.max\(0, o\.libre\)\)/.test(dv) || !/devolverOperacion\(\{[^}]*idem: `dsb-\$\{opId\}`/.test(dv)) falla(G, D, 0, "devolverSobra: por devolverOperacion, con la llave de la cita y nunca más de lo que queda cobrado");
  if (!/r\.status = 'pending'/.test(fal) || !/from disputes d [^`]*d\.status in \('needs_response', 'under_review'\)/.test(fal) || !/split_part\(r\.idem_key, '~fallida-', 1\)/.test(fal) || (t[D].match(/\$\{FALTA\}/g) ?? []).length < 3 || !/surplus_cents - \$\{PERDIDO\} as sobra/.test(dv)) falla(G, D, 0, "la sobra espera a la devolución en camino y a la disputa, y una que Stripe rechazó no se repite sola");
  // (4)
  if (!orden(fn(E, "cobrarLiquidacion"), "await devolverRebaja(opId)", "await devolverSobra(opId)", ".length) return")) falla(G, E, 0, "cobrarLiquidacion devuelve la sobra aunque no quede nada por cobrar");
  if (!/"depositoSobra", async \(\) => \(await import\("\.\/deposito-sobra"\)\)\.barrerSobras\(\)/.test(t[B])) falla(G, B, 0, "el barrido termina las que se cortaron a la mitad");
  // (5)
  const li = t[S].slice(t[S].indexOf("const LISTA = `"), t[S].indexOf("async function cerrarListas("));
  if (!/o\.status_detail = 'ready' and \$\{DOM_SQL\}/.test(li) || !/from help_requests h where h\.operation_id = o\.id and h\.status <> 'resolved'/.test(li) || !/e\.kind = 'ready'/.test(li)) falla(G, S, 0, "una visita «Lista» se cierra sola solo a domicilio, contando desde que se marcó y sin una Ayuda abierta");
  if (!orden(fn(S, "cerrarLista"), "pg_advisory_xact_lock(hashtext('cita:' || $1))", "${LISTA} for update of o", "depositoPendiente(c, x.id)", "cerrarCita(c, x.id)", "planLiquidar(c, x.id", "cobrarLiquidacion(x.id)")) falla(G, S, 0, "cerrarLista cierra como los demás cierres: con el candado, el total final y la liquidación");
}
