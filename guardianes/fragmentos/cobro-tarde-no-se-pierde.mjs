// 24 dic (0829) · Guardián cobroTardeNoSePierde (dinero y permisos: CE, nace con su «al revés»). El efectivo que un repartidor dice que cobró y sube tarde. Afirma:
//   (a) «Entregado» que ya no se puede hacer se guarda y se contesta «guardado», nunca «listo» ni un «no» sin rastro; la cola del teléfono solo suelta un paso con «hecho» o «guardado».
//   (b) Mientras espera, el pedido no pasa a otro, no se cobra, no se cierra ni se cancela: lo impide la base, y quien asigna, ofrece o toma lo dice en palabras.
//   (c) Lo decide una persona que no es el repartidor (ni su cuenta juntada), con «Hoy y pedidos» o del equipo; con alcohol sin revisar, solo el equipo; con su auditoría en la misma transacción.
//   (d) Hay UN cierre de la entrega y es el mismo para el paso y para la decisión. El barrido avisa y nunca decide.
// Al revés: pruebas/alreves/alrevesCobroTarde.cjs. Contra la base: pruebas/e2e/cobro-tardio.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "cobroTardeNoSePierde";

export function cobroTardeNoSePierde({ existsSync, falla, sinComent, archivos }) {
  const G = NOMBRE, W = "apps/web", R = `${W}/lib/repartidor.ts`, C = `${W}/lib/cobro-tardio.ts`, O = `${W}/lib/repartidor-ofertas.ts`, U = `${W}/lib/repartidor-auto.ts`, B = `${W}/lib/barrido.ts`,
    P = `${W}/app/repartidor/Repartidor.tsx`, Q = `${W}/app/repartidor/sin-conexion/local.ts`, AP = `${W}/app/panel/acciones-repartidores.ts`, AA = `${W}/app/admin/acciones-repartidores.ts`, D = "packages/db/migrations", M = `${D}/0829_cobro_tardio.sql`;
  for (const f of [R, C, O, U, B, P, Q, AP, AA, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del cobro que sube tarde");
  const no = (f, t) => falla(G, f, 0, t), r = sinComent(R), c = sinComent(C), o = sinComent(O), p = sinComent(P), l = sinComent(Q);
  const de = (t, n) => { const i = t.search(new RegExp(`function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (a)
  const paso = de(r, "pasoRepartidor"), g = de(c, "guardarTarde");
  if (!/if \(!o\) return paso === "entregado" \? guardar\(op\)/.test(paso) || !/tomarSuyo\(c, userId, numero\)/.test(paso)) no(R, "«Entregado» de quien ya no tiene el pedido se guarda");
  if (!/if \(o\.status !== "confirmed"\) return paso === "entregado" \? guardar\(o\.id\)/.test(paso)) no(R, "«Entregado» de un pedido que se canceló se guarda");
  if (!antes(paso, "if (dejado?.n !== Number(efectivo)) return guardar(o.id);", "if (ya) return { ok: true }")) no(R, "un efectivo que no quedó en el pedido cerrado no se contesta «listo»: se guarda");
  if (!/from delivery_assignments a join operations o/.test(g) || !/if \(!a\) return \{ ok: false \};/.test(g) || !/on conflict \(operation_id, driver_user\) do nothing/.test(g) || !/set other_cents = \$2::int/.test(g)) no(C, "se guarda solo de quien tuvo el pedido, una fila por persona, y un segundo monto queda al lado");
  const cola = p.slice(p.indexOf("const enviarCola ="), p.indexOf("}, [router, iniciar, es]);"));
  if (!/if \(!r\.guardado && !\(r\.fin && x\.efectivo === undefined\)\) \{ resto\.push\(x\); continue; \}/.test(cola)) no(P, "la cola suelta un paso solo con «hecho» o «guardado» (lo que lleva efectivo, siempre)");
  if (!antes(cola, "if (Date.now() - enviando.current < 90000) return;", "c = await leerCola();")) no(P, "no corren dos envíos de la cola a la vez");
  if (/guardarCola/.test(p + l) || !antes(de(l, "reemplazarPaso"), "await ponerPaso(x);", "await quitarPaso(y)")) no(Q, "la cola se cambia paso por paso, nunca se vacía para volver a escribirla");

  // (b) La última definición de cada función, no la del día en que nació.
  const sql = readdirSync(D).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort().map((f) => readFileSync(`${D}/${f}`, "utf8"));
  const ultima = (n) => { const t = [...sql].reverse().find((x) => x.includes(`create or replace function ${n}(`)) ?? "", i = t.lastIndexOf(`create or replace function ${n}(`); return i < 0 ? "" : t.slice(i, t.indexOf("$$;", i)).replace(/--.*$/gm, ""); };
  const ab = ultima("operations_cobro_abierto"), por = ultima("op_cobro_por_aclarar"), an = ultima("delivery_late_steps_antes"), m = readFileSync(M, "utf8");
  if (!/o\.status = 'confirmed' and \(s\.status = 'open' and s\.blocks or s\.outcome = 'cobro' and not s\.in_order\)/.test(por) || !/volatile/.test(por)) no(M, "op_cobro_por_aclarar: un cobro abierto, o ya dado por cobrado sin cerrar el pedido, lo para");
  if (!/new\.driver_id is not null and new\.driver_id is distinct from old\.driver_id then\s+raise exception/.test(ab)) no(M, "con un cobro por aclarar el pedido no pasa a otro repartidor");
  if (!/new\.cash_collected_cents is distinct from old\.cash_collected_cents then\s+raise exception/.test(ab)) no(M, "con un cobro por aclarar no se cobra otra vez");
  if (!/new\.cancelled_by is not distinct from 'admin' then return new/.test(ab) || !/raise exception 'cobro por aclarar: el pedido no se cierra ni se cancela'/.test(ab)) no(M, "con un cobro por aclarar solo cancela el equipo");
  if (!/create trigger operations_cobro_abierto before update of driver_id, status, cash_collected_cents on operations/.test(m) || !/create trigger drive_deliveries_aclarar_cobro before insert on drive_deliveries/.test(m)) no(M, "los disparadores que paran el pedido y a DoorDash");
  if (sql.some((x) => /drop trigger if exists (operations_cobro_abierto|drive_deliveries_aclarar_cobro|operations_asignaciones|delivery_late_steps_antes|delivery_assignments_antes) on/.test(x) && !/create trigger (operations_cobro_abierto|drive_deliveries_aclarar_cobro|operations_asignaciones|delivery_late_steps_antes|delivery_assignments_antes) /.test(x))) no(D, "una migración quita un disparador del cobro que sube tarde");
  if (!/driverId !== null && \(await cobroPorAclarar\(c, o\.id\)\)/.test(de(r, "asignarRepartidor")) || !/await cobroPorAclarar\(c, o\.id\)/.test(de(o, "ofrecer")) || !/await cobroPorAclarar\(c, op\)/.test(de(o, "aceptarOferta"))) no(R, "asignar, ofrecer y tomar un pedido miran si hay un cobro por aclarar");
  if (!/not op_cobro_por_aclarar\(o\.id\)/.test(sinComent(U))) no(U, "«Ofrecer solo» se salta los pedidos con un cobro por aclarar");

  // (c)
  if (!/cuenta_que_queda\(x\.driver_user\) = cuenta_que_queda\(new\.resolved_by\)/.test(an) || !/old\.disputed_at is not null and new\.resolved_as <> 'admin'/.test(an)) no(M, "la base no deja que decida el repartidor ni una cuenta juntada con la suya; lo que no aceptó, solo el equipo");
  const pd = de(c, "puedeDecidir"), rs = de(c, "resolverCobro");
  if (!/if \(await esSuPersona\(c, quien, \.\.\.f\.uids\)\) return/.test(pd) || !/esSuNegocio\(c, quien, f\.biz\)/.test(pd)) no(C, "nadie decide lo suyo");
  if (!/if \(!equipo && f\.caso === "alcohol"\) return \{ puede: \["no_cobro", "sin_efecto"\]/.test(pd)) no(C, "con alcohol sin la identificación revisada, «ya cobró» es solo del equipo");
  if (!antes(rs, "select 1 from operations where id = $1::bigint for update", "select 1 from delivery_late_steps where id = $1::bigint for update") || !/if \(!p\.puede\.includes\(decision\)\) return/.test(rs)) no(C, "se decide con el pedido y la fila tomados, y con la misma regla que ve la pantalla");
  if (!/await auditar\(c, \{/.test(rs) || !/await c\.query\(`insert into audit_entries/.test(rs)) no(C, "la decisión y su auditoría van en la misma transacción");
  const dec = de(sinComent(AP), "repCobroDecidir"), ver = de(sinComent(AP), "repCobros"), da = de(sinComent(AA), "dlvCobroDecidir");
  if (![dec, ver].every((x) => /await entrar\(id, "ord"\);\s*if \(!a\) return/.test(x))) no(AP, "en el panel, ver y decidir un cobro pide «Hoy y pedidos»; «Entrega» sola no alcanza");
  if (!/!s\.puede\("dlv", "editar"\)\) return/.test(da)) no(AA, "en el Super Admin, decidir pide Repartidores › editar");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && x !== C)) if (/(?:update|insert into|delete from) (?:delivery_late_steps|delivery_assignments)\b/.test(sinComent(f))) no(f, "un cobro que sube tarde se guarda y se decide solo en lib/cobro-tardio.ts");

  // (d)
  if (!/await cerrarEntrega\(c, o, dado, ef,/.test(paso) || !/await cerrarEntrega\(c, \{ id: f\.op \}, monto, ef,/.test(rs) || !/repartirEfectivo\(monto, f\.total, f\.tip\)/.test(rs)) no(C, "el paso y la decisión cierran con la misma función y la misma cuenta");
  if (/set status = 'done'/.test(c)) no(C, "otro cierre de la entrega: es el de cerrarEntrega");
  const ba = de(c, "barrerCobrosTarde");
  if (!/barrerCobrosTarde\(\)/.test(sinComent(B)) || !/interval '2 hours'/.test(ba) || !/interval '24 hours'/.test(ba) || !/interval '72 hours'/.test(ba)) no(B, "el plazo de 2, 24 y 72 horas corre en el barrido");
  if (/resolverCobro|outcome|'resolved'/.test(ba)) no(C, "el barrido avisa: nunca decide un cobro");
}
