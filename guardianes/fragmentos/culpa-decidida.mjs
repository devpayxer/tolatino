// 23 dic (docs/diseno/plan/doordash-culpas.md) · Guardián culpaDecidida (dinero y permisos: CE, nace con su «al revés»).
// DoorDash recogió un pedido y no lo entregó: el equipo decide qué pasó y el dinero obedece esa decisión. Afirma:
//   (a) Las tres acciones del equipo miran permiso y ciudad y, después, que no sea su pedido ni su negocio ni haya una disputa, ANTES de tocar dinero; la disputa se lee con acceso declarado.
//   (b) Decidir: solo dos respuestas; con la entrega bloqueada antes que el pedido; los montos que vio se comparan ANTES de guardar; la auditoría va en la misma transacción.
//   (c) El cierre no acepta otra respuesta que la decidida, ni cierra con algo retenido; lo de más del mercado también vuelve.
//   (d) Lo recogido no se vuelve a pedir ni se cierra solo; lo decidido a medias lo termina el barrido.
//   (e) La referencia de un crédito no distingue mayúsculas, y repetida con otro monto o en otra entrega se rechaza.
//   (f) La base: solo un pedido en curso recogido y no entregado; decidido, ya no cambia.
// Al revés: pruebas/alreves/alrevesCulpaDecidida.cjs. Contra la base: pruebas/e2e/c6-culpas-base.cjs.
import { readFileSync } from "node:fs";
export const NOMBRE = "culpaDecidida";

export function culpaDecidida({ existsSync, falla, sinComent }) {
  const G = NOMBRE, ST = "apps/web/lib/drive-staff.ts", D = "apps/web/lib/drive-dinero.ts", DD = "apps/web/lib/drive-despacho.ts", M = "packages/db/migrations/0858_dd_decidido.sql", M2 = "packages/db/migrations/0861_dd_recogida_segura.sql";
  for (const f of [ST, D, DD, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la decisión de DoorDash");
  const fn = (t, n) => { const i = t.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = t.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? t.slice(i) : t.slice(i, i + 1 + j); };
  const enOrden = (t, ...P) => { let i = 0; for (const p of P) { const k = t.slice(i).search(p); if (k < 0) return false; i += k + 1; } return true; };
  const s = sinComent(ST), d = sinComent(D), dd = sinComent(DD);

  // (a)
  const pc = fn(s, "puedeCulpa");
  if (!/await qAcceso<[^>]*>\(\{ sistema: "drive" \}/.test(pc) || !/x\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)/.test(pc) || !/if \(d\.disputa\) return no\(/.test(pc)) falla(G, ST, 0, "puedeCulpa: con una disputa viva no se mueve dinero, y se lee con el acceso declarado (sin él la RLS la esconde)");
  if (!/if \(await esSuPersona\(db\(\), s\.id, d\.uid\)\) return no\(/.test(pc) || !/if \(await esSuNegocio\(db\(\), s\.id, d\.biz\)\) return no\(/.test(pc)) falla(G, ST, 0, "puedeCulpa: nadie del equipo resuelve su pedido ni el de su negocio");
  for (const [n, hace] of [["cerrarDriveStaff", /await tx\(/], ["creditoDoorDashStaff", /await creditoDoorDash\(/], ["devolverCulpaDoorDashStaff", /await devolverCulpaDoorDash\(/]])
    if (!enOrden(fn(s, n), /const p = await puede\(s, x\.entrega\);\n\s+if \(!p\.ok\) return p;/, /const k = await puedeCulpa\(s, x\.entrega\);\n\s+if \(!k\.ok\) return k;/, hace)) falla(G, ST, 0, `${n}: primero permiso y ciudad, después que no sea suyo ni esté en disputa, y después el dinero`);
  // (b)
  const c = fn(s, "cerrarDriveStaff");
  if (!/if \(!Object\.hasOwn\(DETALLE_CULPA, String\(x\.cierre\)\)\) return no\(/.test(c)) falla(G, ST, 0, "cerrarDriveStaff: el equipo solo responde «la perdió» o «fue por el cliente»");
  if (!enOrden(c, /from drive_deliveries where id = \$1::bigint for update`/, /from payments where operation_id = \$1::bigint and kind in \('full', 'extra'\) order by payments\.id for update`/, /from operations where id = \$1::bigint for update`/)) falla(G, ST, 0, "cerrarDriveStaff: primero la entrega, luego los cobros y el pedido (el orden del cierre: al revés, dos personas a la vez se traban)");
  if (!enOrden(c, /if \(!x\.visto \|\| x\.visto\.cliente !== v\.cliente \|\| x\.visto\.negocio !== v\.negocio \|\| x\.visto\.tolatino !== v\.tolatino\)\s+return \{ ok: false,/, /update operations set status = 'done'/, /await auditar\(c, \{ actor: s\.id, action: "drive\.decidir"/, /await cerrarDrive\(/)) falla(G, ST, 0, "cerrarDriveStaff: compara los montos que vio, guarda la decisión con su auditoría en la misma transacción y solo después cierra el dinero");
  if (!enOrden(c, /order by payments\.id for update`/, /from disputes|join disputes x on/, /rowCount\) return EN_DISPUTA;/, /update operations set status = 'done'/)) falla(G, ST, 0, "cerrarDriveStaff: la disputa se mira otra vez con los cobros ya bloqueados, antes de decidir");
  if (!enOrden(fn(s, "devolverCulpaDoorDashStaff"), /const antes = await lleva\(true\);\s+if \(antes > 0\) return no\(/, /await devolverCulpaDoorDash\(/)) falla(G, ST, 0, "devolverCulpaDoorDashStaff: una hoja, un monto (corregirlo tras una respuesta perdida no devuelve dos veces)");
  // (c)
  const k = fn(d, "cerrarDrive");
  if (!enOrden(k, /if \(decidido && decidido !== x\.cierre\) throw /, /if \(\(x\.cierre === "perdido" \|\| x\.cierre === "culpa_cliente"\) && extra\.retenido > 0\) throw /, /insert into drive_closures/)) falla(G, D, 0, "cerrarDrive: el cierre es el que se decidió, y con algo retenido todavía no se cierra");
  if (!enOrden(k, /const kinds = r\.cierre === "perdido" \? \["full", "extra"\] : \["full"\];/, /p\.kind = any\(\$3::text\[\]\)/, /: devolverOperacion\(\{ opId: r\.op, centavos: toca, kinds, por: "policy"/)) falla(G, D, 0, "cerrarDrive: un pedido perdido devuelve también lo de más que el cliente aceptó");
  if (!enOrden(k, /x\.cierre === "perdido" && \(await c\.query\(`select 1 from payments p join disputes x/, /hint: "drive_disputa"/, /if \(ya\) return \{/)) falla(G, D, 0, "cerrarDrive: la disputa se mira en cada intento de un pedido perdido, también en el del barrido");
  if (!enOrden(k, /r\.refund = Math\.min\(r\.refund, await quedaPorDevolver\(/, /await devolver\(\)/)) falla(G, D, 0, "cerrarDrive: de un pedido perdido se pide lo que queda (pedir de más no devolvería nada)");
  // (d)
  if (!enOrden(fn(dd, "mandarDrive"), /picked_up_at is not null`, \[opId\]\)\)\.rowCount\) return \{ no: "ya_recogida" as const \};/, /insert into drive_deliveries/)) falla(G, DD, 0, "mandarDrive: lo que el Dasher ya recogió no se pide otra vez");
  if (!enOrden(fn(dd, "cerrarSiFalta"), /CULPA_DE\[d\.detalle \?\? ""\]\) \{ await terminarDecidida\(/, /d\.soporte\) return;/, /if \(d\.status === "cancelled" && d\.recogida\) \{ await aSoporteTrasRecoger\(entrega\); return; \}/, /await cerrarDrive\(/)) falla(G, DD, 0, "cerrarSiFalta: lo decidido se termina con esa decisión, y lo cancelado después de recoger nunca se cierra solo");
  const b = fn(dd, "barridoDrive");
  if (!/o\.status_detail in \('dd_perdido', 'dd_cliente'\)/.test(b) || !/for \(const x of \[\.\.\.C, \.\.\.M\]\)/.test(b) || !/await anotarAbsorbidoAyuda\(\)/.test(b)) falla(G, DD, 0, "barridoDrive: termina lo decidido que quedó a medias y anota lo que Ayuda devolvió");
  if (!/if \(!r\?\.ok\) await avisarAtascada\(/.test(fn(dd, "terminarDecidida")) || !/alertar\("refund_stuck", `drive-decidido:/.test(fn(dd, "avisarAtascada"))) falla(G, DD, 0, "terminarDecidida: lo decidido que no se puede cerrar, el equipo de dinero lo sabe");
  // (d2) recogido = cualquier paso desde «recogió», también si se leyó tarde: si no, el sistema pediría solo otro viaje
  const r2 = readFileSync(M2, "utf8").replace(/--.*$/gm, "");
  if (!/if drive_estado_orden\(new\.status\) >= 5 then new\.picked_up_at := now\(\);/.test(r2) || !/elsif new\.status = 'cancelled' then\s+select min\(e\.received_at\) into new\.picked_up_at from drive_events e/.test(r2) || !/'DASHER_PICKED_UP'/.test(r2)
    || !/create trigger drive_deliveries_recogida before update of status on drive_deliveries/.test(r2)) falla(G, M2, 0, "la base: recogido cuenta desde cualquier paso posterior y desde el aviso de DoorDash");
  if (!/picked_up_at = coalesce\(picked_up_at, case when accepted_at is not null or \$2 = 'cancelled' then \$9::timestamptz end\)/.test(fn(dd, "sincronizarDrive"))) falla(G, DD, 0, "sincronizarDrive: guarda la hora de recogida que dice DoorDash");
  if (!enOrden(fn(dd, "efectos"), /if \(ahora === "cancelled"\) \{\s+if \(recogido\) \{/, /await aSoporteTrasRecoger\(entrega\);\s+return;/, /await mandarDrive\(/)) falla(G, DD, 0, "efectos: cancelada después de recoger va al equipo, nunca a otro viaje solo");
  if (!/update drive_deliveries set picked_up_at = new\.received_at where id = new\.delivery_id and picked_up_at is null/.test(r2) || !/create trigger drive_events_recogida after insert on drive_events/.test(r2)) falla(G, M2, 0, "la base: el aviso de que recogió cuenta aunque llegue después de «cancelada»");
  if (!/not drive_estado_final\(d\.status\) or d\.picked_up_at is not null\)\) then/.test(r2)) falla(G, M2, 0, "la base: otro repartidor no toma un pedido que DoorDash ya recogió");
  for (const [f, n] of [["apps/web/lib/repartidor.ts", 1], ["apps/web/lib/repartidor-ofertas.ts", 1], ["apps/web/lib/mercado.ts", 1]])
    if ((sinComent(f).match(/driveVivo\(c, o\.id, true\)/g) ?? []).length < n) falla(G, f, 0, "lo que DoorDash ya recogió no se asigna, no se ofrece ni lo lleva el negocio");
  if (!/dd\.operation_id = o\.id and \(not drive_estado_final\(dd\.status\) or dd\.picked_up_at is not null\)/.test(sinComent("apps/web/lib/repartidor-auto.ts"))) falla(G, "apps/web/lib/repartidor-auto.ts", 0, "la oferta sola no sale para lo que DoorDash ya recogió");
  // (e)
  const cr = fn(d, "creditoDoorDash");
  if (!/x\.ref\.trim\(\)\.toUpperCase\(\)/.test(cr) || !/if \(ya && \(ya\.entrega !== x\.entrega \|\| ya\.n !== n\)\) return no\(/.test(cr)) falla(G, D, 0, "creditoDoorDash: la referencia vale una vez en todo To'Latino, sin distinguir mayúsculas");
  // (f)
  const q = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  if (!/old\.status <> 'confirmed' or new\.status <> 'done'/.test(q) || !/d\.picked_up_at is null or d\.status not in \('cancelled', 'returned'\)/.test(q) || !/hint = 'dd_decidido'/.test(q) || !/create trigger operations_dd_decidido before update of status, status_detail, stage on operations/.test(q)) falla(G, M, 0, "la base: solo se decide un pedido en curso recogido y no entregado, y lo decidido no cambia");
}
