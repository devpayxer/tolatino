// S-46 (23 dic, decisión IY) · Guardián frenarPorSeguridad: un evento que el equipo oculta por seguridad se cancela con su devolución total y congela los pagos de
// eventos del organizador en la MISMA transacción; mientras estén congelados la base no paga, y solo los suelta una persona del equipo con su motivo.
// Al revés: pruebas/alreves/alrevesFrenarPorSeguridad.cjs. Prueba: pruebas/e2e/s46-evento.cjs.
const G = "frenarPorSeguridad";
export const NOMBRE = G;

export function frenarPorSeguridad({ existsSync, falla, sinComent, codigo, ultimaFn }) {
  const una = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const fn = (f, n) => una(f).split(`export async function ${n}(`)[1]?.split(" export ")[0] ?? "";
  const ER = "apps/web/lib/evt-revision.ts", CX = "apps/web/lib/evt-cambios.ts", FR = "apps/web/lib/frenar.ts", LQ = "apps/web/lib/evt-liquidacion.ts", AC = "apps/web/app/admin/acciones-eventos.ts", M = "packages/db/migrations";
  const pide = (texto, reglas, f) => { for (const [re, msg] of reglas) if (!re.test(texto)) falla(G, f, 0, msg); };

  pide(fn(ER, "ocultarEvento"), [
    [/const seguridad = ocultar && causa === "seguridad";/, "ocultarEvento: solo «seguridad» frena; «otra» no cancela ni congela nada"],
    [/if \(seguridad\) await \(await import\("\.\/frenar"\)\)\.congelarPagosEvt\(c, \{ negocio: e\.business_id/, "ocultarEvento: los pagos se congelan con la misma conexión que oculta (la misma transacción)"],
    [/if \(seguridad && \(await \(await import\("\.\/frenar"\)\)\.tieneSinEmpezar\(id\)\)\) \{.*cancelarEvento\(\{ tipo: "admin", userId: s\.id, cities: s\.cities \}, id, "event", null, "admin", "", async \(c, g\) => \{ x = await hacer\(c, g\.porDevolver\); if \(x\.err\) throw new NoSePuede\(\); \}, true\)/, "ocultarEvento: lo que no ha empezado se cancela por cancelarEvento, con ocultar y congelar dentro, y si no se puede ocultar tampoco se cancela"],
  ], ER);
  pide(fn(CX, "cancelarEvento"), [
    [/\(not \$2::boolean or starts_at > now\(\)\) order by starts_at for update`, \[eventoId, porSeguridad\]/, "cancelarEvento: por seguridad, una fecha que ya empezó no se cancela sola"],
  ], CX);
  const t = una(FR);
  if (/insert into refunds|update refunds|pasarela\./.test(t)) falla(G, FR, 0, "las devoluciones van por la vía de siempre de cada motor (una sola llave), nunca desde aquí");
  pide(fn(FR, "previoEvento"), [
    [/not exists \(select 1 from disputes x where x\.payment_id = p\.id and x\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)\)/, "previoEvento: un cobro en disputa no se cuenta como devolución"],
    [/r\.status in \('pending', 'done'\)/, "previoEvento: lo ya devuelto no se cuenta otra vez"],
  ], FR);
  pide(fn(FR, "congelarPagosEvt"), [[/insert into queue_items .*'evtpago', 'business'/, "congelar deja el caso en la cola del equipo"]], FR);
  pide(fn(FR, "soltarPagosEvt"), [
    [/if \(m\.length < 4\) return/, "soltar los pagos pide el motivo"], [/auditar\(c, \{ actor: s\.id, action: "evento\.pagos\.soltar"/, "soltar los pagos queda en la auditoría, en su transacción"],
  ], FR);
  for (const f of codigo) if (f !== FR && /pay_frozen_at = (?:null|now)/.test(una(f))) falla(G, f, 0, "los pagos se congelan y se sueltan solo en lib/frenar.ts");
  pide(fn(AC, "evtPagosCongelados"), [[/await requerir\("tx", "aprobar"\)/, "soltar o mantener los pagos congelados pide tx:aprobar"]], AC);
  pide(fn(AC, "evtPrevioOcultar"), [[/await requerir\("evt", "retirar"\)/, "lo que se devolvería lo lee solo quien puede ocultar"]], AC);

  // La base y el pago.
  const dis = ultimaFn("event_settlements_congelados").replace(/\s+/g, " ");
  pide(dis, [
    [/new\.status = 'paying' and old\.status is distinct from 'paying'/, "event_settlements_congelados: mira el paso a 'paying'"],
    [/select o\.pay_frozen_at into f from event_organizers o where o\.business_id = new\.business_id for share;/, "event_settlements_congelados: lee al organizador con «for share» (quien congela a la vez no se cuela)"],
    [/if f is not null then raise exception 'evt_liq_congelada:/, "event_settlements_congelados: congelado, no se paga"],
  ], M);
  const li = fn(LQ, "liquidar");
  if ((li.match(/case when x\.seg then 'seguridad'/g) ?? []).length !== 2 || !/evt_liq_congelado\(s\.business_id\) as seg/.test(li) || !/\(not x\.seg and /.test(li) || !/const hold = s\.seg \? "seguridad"/.test(li)) falla(G, LQ, 0, "liquidar: un organizador congelado se retiene por 'seguridad' antes que por nada y no se paga");
  // Una ya en camino: nunca mandada, vuelve a retenida; y antes de marcarla como mandada se mira otra vez, con el candado que toma quien congela.
  const pu = fn(LQ, "pagarUna");
  if (!/if \(s\.nueva\) \{ const vuelta = await tx\(async \(c\) => \{ if \(!\(await sigueCongelado\(c, id\)\)\) return false; .*hold_kind = 'seguridad'/.test(pu) || !/const m = await tx\(async \(c\) => \(await sigueCongelado\(c, id\)\) \? undefined :/.test(pu)) falla(G, LQ, 0, "pagarUna: con los pagos congelados no se transfiere, tampoco lo que ya estaba en camino");
  for (const [f, t] of [[LQ, una(LQ).split("async function sigueCongelado(")[1]?.split("const VIEJA_LLAVE")[0] ?? ""], [FR, fn(FR, "congelarPagosEvt")]]) if (!/pg_advisory_xact_lock\(hashtext\('evt-liq:' \|\| \$1\)\)/.test(t)) falla(G, f, 0, "congelar y pagar toman el candado de las liquidaciones del negocio");
  pide(fn(LQ, "soltarLiquidacion"), [[/if \(x\.hk === "seguridad"\) return `congelados:\$\{x\.biz\}`;.*evt_liq_congelado\(\$1\)/, "soltarLiquidacion: con los pagos congelados no se suelta una liquidación suelta"]], LQ);
  if (!/e\.hidden_cause is distinct from 'seguridad'/.test(una("apps/web/lib/evt-avisos.ts"))) falla(G, "apps/web/lib/evt-avisos.ts", 0, "un evento oculto por seguridad no manda recordatorios");

  // Iglesias e inscripciones: un reporte frena los recordatorios; confirmado, lo pendiente se cancela en la transacción de quien decide y su aviso lo termina el barrido.
  const IN = "apps/web/lib/inscripciones.ts", ES = "apps/web/lib/ayuda-estafa.ts", ti = una(IN);
  if (!/and not \$\{EN_REVISION\} and not exists \(select 1 from operation_events e where e\.operation_id = o\.id and e\.kind = 'insc_remind'\)/.test(ti)) falla(G, IN, 0, "con la iglesia en revisión no sale «Es mañana»");
  if (!/if \(!w\.length\) n \+= \(await esperarRevision\(\)\.catch\(falloSeg\)\) \+ \(await terminarInscSeguridad\(\)\.catch\(falloSeg\)\);/.test(ti)) falla(G, IN, 0, "el barrido avisa a quien espera y termina lo cancelado por seguridad");
  if ((ti.match(/and not \$\{EN_REVISION\} and not \$\{EN_ESPERA\}\$\{y\} returning/g) ?? []).length < 2) falla(G, IN, 0, "lo que está en revisión o en espera no empieza ni termina solo");
  if (!/if \(d\.e === "cobrada"\) throw [^;]+;[^]{0,200}?if \(\(await avisarCliente\(x\.num, [^;]*`isg:\$\{x\.num\}`\)\) === false\) throw [^;]+; n \+= \(await db\(\)\.query\(`update operations set details = details \|\| jsonb_build_object\('segAt', now\(\)\)/.test(ti) || !/idem: `isg-\$\{x\.num\}`, por: "admin"/.test(ti)) falla(G, IN, 0, "lo cancelado por seguridad se devuelve con una sola llave, se avisa una vez y solo entonces se da por terminado");
  if (!/\)\)\.rowCount\) \{ canceladas = await \(await import\("\.\/inscripciones"\)\)\.cortarInscSeguridad\(c, h\.business_id, staffId\); \}/.test(una(ES))) falla(G, ES, 0, "sancionar cancela lo pendiente en la misma transacción");
}
