// 24 dic · Guardián gratisSinDeposito (HGR-40, sobre la decisión DS; dinero: CE, nace con su «al revés»). Una visita a $0 se dice con UNA frase (lib/oficios-texto.ts visitaCero) en la ficha, la
// reserva, el presupuesto, la cita y el panel: «Gratis» solo si el negocio la marcó y no lleva depósito; si no, «Sin cargo de visita», con el depósito que de verdad se cobra (depositoDe).
//   (1) visitaCero, con cada caso. (2) Ninguna de esas pantallas escribe «Gratis» por su cuenta para un total de $0. (3) El depósito que se dice es el de depositoVer / depositoDe.
//   (4) Un servicio no queda en $0 callado al crearlo o al quitarle el precio.
// Al revés: pruebas/alreves/alrevesGratisSinDeposito.cjs. De verdad: pruebas/e2e/visita-sin-cargo.cjs.
export const NOMBRE = "gratisSinDeposito";
const TX = "apps/web/lib/oficios-texto.ts", FI = "apps/web/app/(app)/n/[id]/Oficios.tsx", VI = "apps/web/app/(app)/n/[id]/visita/Visita.tsx", PR = "apps/web/app/(app)/n/[id]/presupuestos/Presupuestos.tsx",
  SO = "apps/web/app/(app)/pre/[num]/Solicitud.tsx", ES = "apps/web/app/(app)/cita/[num]/Estado.tsx", EC = "apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx", SQ = "apps/web/lib/solicitudes.ts",
  PS = "apps/web/app/panel/Solicitudes.tsx", PC = "apps/web/app/panel/Citas.tsx", AO = "apps/web/app/panel/acciones-oficios.ts", DB = "apps/web/lib/cita-cuenta-db.ts";
export function gratisSinDeposito({ falla, sinComent }) {
  const pide = (a, x, m) => { if (!sinComent(a).includes(x)) falla(NOMBRE, a, 0, m); };
  // (1) La frase.
  const t = sinComent(TX), i = t.indexOf("export function visitaCero("), f = i < 0 ? "" : t.slice(i, t.indexOf("\n}\n", i));
  if (!f.includes('if (v.gratis && !dep) { const t = E2("Gratis", "Free");')) falla(NOMBRE, TX, 0, "«Gratis» es solo lo que el negocio marcó y no lleva depósito");
  if (!f.includes('E2("Sin cargo de visita", "No visit charge")') || !f.includes("depósito de ${money(dep)}, vuelve si no apruebas nada") || !f.includes("${money(dep)} deposit, refunded if you approve nothing")) falla(NOMBRE, TX, 0, "la visita a $0 con depósito dice cuánto es y que vuelve, en los dos idiomas");
  if ((t.match(/"Gratis"/g) ?? []).length !== 1) falla(NOMBRE, TX, 0, "la palabra «Gratis» sale de visitaCero, no de otra línea");
  // (2) Nadie lo escribe por su cuenta.
  for (const a of [FI, VI, PR, SO, ES, EC, PS]) {
    const s = sinComent(a), m = s.match(/"(?:Gratis|gratis|Visita gratis| · VISITA GRATIS|La visita es gratis)"|0 = GRATIS|«Visita gratis»/g) ?? [];
    const vale = a === ES && s.includes('cero?.gratis) plata.push(["check", E2("La visita es gratis"') ? 1 : 0;
    if (m.length > vale) falla(NOMBRE, a, 0, "la pantalla escribe «Gratis» por su cuenta: una visita a $0 se dice con visitaCero");
  }
  if (sinComent(SQ).includes("«Visita gratis»")) falla(NOMBRE, SQ, 0, "el negocio leería «Visita gratis» de una que el cliente vio «Sin cargo de visita»");
  // (3) El depósito que se dice es el que se cobra.
  pide(FI, "const cero = visitaCero({ gratis: s0.gratis, dep, siNo: siNoDe(s, total) }, es);", "la ficha no dice el depósito de depositoVer, o da por marcada una visita que no lo está");
  pide(FI, 'depositoVer(op, s, 0, auto ? null : casa)', "la lista de servicios no dice el depósito que se cobra");
  pide(VI, "gratis: !warr && op.servicios.some((x) => x.id === svcId && x.gratis), dep, siNo }, es);", "la reserva no dice el depósito que va a cobrar, o da por marcada una visita que no lo está");
  pide(SQ, "d.diag.dep = op && v ? depositoDe(op.pol, v, 0,", "la respuesta del presupuesto dice un depósito que no sale de la cuenta que lo cobra");
  pide(SO, "visitaCero({ gratis: d.diag.gratis, dep: d.diag.dep, siNo: d.diag.alt }, es)", "la respuesta del presupuesto no dice el depósito de la visita");
  pide(DB, "case when x.deposito > 0 then x.dep else 0 end as dep", "la cita no dice el depósito que se cobró");
  pide(ES, "visitaCero(q.visita, es)", "la cita del cliente no usa la frase común");
  pide(PC, "visitaCero(x.cuenta.visita, es)", "el panel del negocio no usa la frase común");
  // (4) Un $0 callado no se guarda.
  pide(AO, 'if (v.v.cents === 0 && !gratis && !["visita", "pres", "diag"].includes(v.v.k) && (!antes || antes.cents > 0 || antes.gratis || antes.k !== v.v.k))', "un servicio nuevo, o uno al que le quitan el precio, quedaría en $0 sin que el negocio lo marque «Gratis»");
}
