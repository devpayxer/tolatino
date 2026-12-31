// 24 dic · Seguridad · S-133 · Lo que el banco ya le devolvió a la persona de su depósito no cuenta como pagado en una cita que no terminó, y es una sola cuenta en la base y en la app.
//   (1) La última cita_deposito resta cita_banco; la última cita_banco mira las disputas con la cita abierta y, terminada, lo anotado al terminar (depBanco), que pone la base.
//   (2) lib/estimados.ts resta lo mismo y no promete devolver lo que ya devolvió el banco; lo que se cobra a la tarjeta no pasa de lo retenido. (3) El cliente y el negocio lo leen.
// Al revés: pruebas/alreves/alrevesDepositoDelBanco.cjs. De verdad: pruebas/e2e/deposito-del-banco.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "depositoDelBanco";
const M = "packages/db/migrations/", L = "apps/web/lib/", P = "apps/web/app/";
export function depositoDelBanco({ falla, sinComent }) {
  const pide = (a, x, m) => { if (!sinComent(a).includes(x)) falla(NOMBRE, a, 0, m); };
  const F = readdirSync(M).filter((f) => /^\d+_.*\.sql$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
  const ultima = (n) => { for (const f of [...F].reverse()) { const t = readFileSync(M + f, "utf8").replace(/--.*$/gm, ""), i = t.lastIndexOf(`create or replace function ${n}(`); if (i >= 0) return [M + f, t.slice(i, t.indexOf("$$;", i)).replace(/\s+/g, " ")]; } return [M, ""]; };
  const [fd, dep] = ultima("cita_deposito"), [fb, ban] = ultima("cita_banco"), [ft, tr] = ultima("operations_dep_banco");
  if (!dep.includes("- coalesce(cita_banco(p_op), 0))::integer")) falla(NOMBRE, fd, 0, "cita_deposito cuenta como pagado lo que el banco ya devolvió");
  if (!/o\.status in \('pending', 'change_proposed', 'confirmed'\) then coalesce\(\(select sum\(least\(cobro_al_banco\(p\.id\), greatest\(0, p\.amount_cents - p\.refunded_cents\)\)\) from payments p where p\.operation_id = o\.id and p\.kind = 'deposit'/.test(ban)) falla(NOMBRE, fb, 0, "cita_banco no mira las disputas perdidas de una cita abierta");
  if (!ban.includes("when o.status = 'done' then coalesce((o.details->>'depBanco')::int, 0) else 0 end")) falla(NOMBRE, fb, 0, "una cita terminada no se queda con lo anotado al terminar");
  if (!/v := cita_banco\(new\.id\);.*jsonb_build_object\('depBanco', v\)/.test(tr)) falla(NOMBRE, ft, 0, "al terminar no se anota lo que devolvió el banco");
  const disp = F.map((f) => readFileSync(M + f, "utf8").replace(/--.*$/gm, "")).join("\n"), i = disp.lastIndexOf("create or replace trigger operations_dep_banco ");
  if (!disp.slice(i, i + 400).replace(/\s+/g, " ").includes("create or replace trigger operations_dep_banco before update of status on operations for each row when (new.kind = 'appointment' and new.status = 'done' and old.status is distinct from 'done') execute function operations_dep_banco();")) falla(NOMBRE, ft, 0, "el disparador del cierre no está en toda cita que termina");
  pide(L + "estimados.ts", "select cita_banco($1::bigint) as n", "la app no pregunta a la base lo que devolvió el banco");
  pide(L + "estimados.ts", "n + p.amount - p.refunded, 0) - banco);", "la hoja y lo que se cobra cuentan como pagado lo que el banco ya devolvió");
  pide(L + "estimados.ts", "greatest(0, o.surplus_cents - ${PERDIDO})", "el historial promete devolver lo que ya devolvió el banco");
  pide(L + "cuenta-cita.ts", "Math.min(x.vivo,", "al cerrar se le cobra a la tarjeta más de lo que aprobó");
  pide(L + "cita-cuenta-db.ts", "coalesce(cita_banco(o.id), 0) as banco", "la cuenta de la cita no dice lo que devolvió el banco");
  pide(L + "cita-cuenta-db.ts", "x.dep_cobrado - x.deposito - x.banco as despues", "lo que devolvió el banco esconde una devolución de después de terminar");
  pide(L + "cita-cuenta.ts", "if (q.banco) return `", "ni el cliente ni el negocio leen por qué el depósito ya no se descuenta");
  pide(P + "(app)/cita/[num]/EstimadoCliente.tsx", "{bancoL && !cuentaTxt(es, q) && <div", "la hoja del estimado no explica por qué el total va sin descuento");
  pide(P + "(app)/cita/[num]/limpio/Estimado.tsx", "{T.bancoL && !cuentaTxt(es, p.cuenta) && <p", "la hoja nueva del estimado (cliente.limpio) no explica por qué el total va sin descuento");
  if (/disable trigger (?:operations_dep_banco|all|user)|drop trigger (?:if exists )?operations_dep_banco/i.test(disp.slice(i))) falla(NOMBRE, ft, 0, "una migración apaga el disparador del cierre");
  pide(P + "(app)/cita/[num]/Estado.tsx", "descDep = !!c.dep && !(q?.banco && !q.deposito)", "la cita del cliente dice que se resta un depósito que ya le devolvió el banco");
  pide(P + "(app)/cita/[num]/Estado.tsx", "? 0 : q?.deposito ?? c.dep;", "la cita del cliente dice que se resta un depósito que ya le devolvió el banco");
  pide(P + "panel/Citas.tsx", "!porQue && !x.cuenta?.banco && (x", "el panel dice que está pagado el depósito que devolvió el banco");
  pide(L + "admin-tx.ts", "0)::int else 0 end)::int as \"sobra\"", "el Super Admin deja de decir lo que ya había vuelto de la sobra");
  pide(L + "admin-tx.ts", "greatest(0, coalesce(o.surplus_cents, 0) - coalesce((select sum(cobro_al_banco(p5.id))", "el Super Admin enseña como sobrante por volver lo que ya devolvió el banco");
  pide(P + "panel/Estimado.tsx", "...(d.banco ? [{ k: E2(", "el negocio no ve en el estimado que el banco devolvió el depósito");
}
