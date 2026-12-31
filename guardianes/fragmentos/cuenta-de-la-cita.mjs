// 24 dic · Guardián cuentaDeLaCita (HGR-14; dinero: CE, nace con su «al revés»). Lo que queda por pagar en persona en una cita es UN número, el del servidor (lib/cita-cuenta-db.ts), y el cliente y el
// negocio leen el mismo, con la misma explicación (lib/cita-cuenta.ts cuentaTxt).
//   (1) Cerrada, cita_en_persona; abierta, lo que esa función daría al cerrar. (2) Las dos pantallas piden esa cuenta. (3) Ninguna resta el depósito del total por su cuenta. (4) Las dos lo explican.
// Al revés: pruebas/alreves/alrevesCuentaDeLaCita.cjs. De verdad: pruebas/e2e/cita-cuenta.cjs.
export const NOMBRE = "cuentaDeLaCita";
const DB = "apps/web/lib/cita-cuenta-db.ts", TX = "apps/web/lib/cita-cuenta.ts", PG = "apps/web/app/(app)/cita/[num]/page.tsx", ES = "apps/web/app/(app)/cita/[num]/Estado.tsx", EC = "apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx",
  CP = "apps/web/lib/citas-panel.ts", PC = "apps/web/app/panel/Citas.tsx";
export function cuentaDeLaCita({ falla, sinComent }) {
  const pide = (a, x, m) => { if (!sinComent(a).includes(x)) falla(NOMBRE, a, 0, m); };
  pide(DB, "case when x.cerrada then coalesce(cita_en_persona(x.id), 0) else greatest(0, x.total - x.deposito - x.tarjeta - x.retenido) end as persona", "lo que falta en persona no es el de cita_en_persona, o abierta no quita lo que ya se cobró en la app");
  pide(DB, "cita_deposito(o.id) + case when o.status <> 'done'", "el depósito que cuenta no es el de la base (lo cobrado menos lo devuelto antes de cerrar)");
  pide(DB, "in ('auto', 'hogar') then f.total else o.total_cents end as total", "el total abierto no es el que pondría el cierre");
  pide(PG, "cuentaCita({ usuario: u.id }, num)", "la cita del cliente no pide la cuenta del servidor");
  pide(CP, "cuentaCita({ negocio }, numero)", "el panel no pide la cuenta del servidor");
  pide(ES, "const rest = q ? q.persona : c.total", "la cita del cliente no enseña el número del servidor");
  pide(PC, "falta = mal ? 0 : faltaCon(x.cuenta, fin);", "al cerrar, el panel pregunta por otro monto que el que falta");
  if ((sinComent(PC).match(/money\(x\.cuenta\?\.persona \?\? x\.total\)/g) ?? []).length !== 2) falla(NOMBRE, PC, 0, "«Cobras en el local» no dice el número del servidor en los dos idiomas");
  for (const a of [ES, EC, PC]) if (/(?:total|siNoTot|fin|final)\s*-\s*(?:[cx]\.)?(?:dep|cobro|devuelto|deposito)\b/.test(sinComent(a))) falla(NOMBRE, a, 0, "la pantalla resta el depósito por su cuenta: el número sale de lib/cita-cuenta.ts");
  pide(TX, "Math.max(0, total - (q?.abono ?? 0))", "con otro total, lo que falta no quita lo que ya se cobró en la app");
  if (!/if \(!q \|\| !\(q\.devuelto \|\| q\.banco\) \|\| !q\.persona\) return "";/.test(sinComent(TX))) falla(NOMBRE, TX, 0, "la explicación sale siempre que algo volvió y queda algo por pagar");
  for (const a of [ES, EC, PC]) pide(a, "cuentaTxt(es, ", "la pantalla no explica lo cobrado, lo devuelto y lo que queda con la frase común");
  // La hoja del estimado, en la pantalla de siempre y en la nueva (cliente.limpio): la frase se pinta, no solo se consulta.
  pide(EC, '{cuentaTxt(es, q) && <div data-screen-label="Cita · la cuenta"', "la hoja del estimado no enseña la cuenta");
  pide("apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx", '{cuentaTxt(es, p.cuenta) && <p data-screen-label="Cita · la cuenta" className="ci-nota">{cuentaTxt(es, p.cuenta)}</p>}', "la hoja nueva del estimado no enseña la cuenta");
}
