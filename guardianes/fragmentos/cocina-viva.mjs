// 24 dic (C-4a, Cocina viva, K1; plan docs/diseno/plan/comida-c4a.md) · Guardián cocinaViva (dinero: decide si un pedido se cobra al enviarlo; CE, nace con su «al revés»).
//   (1) La primera promesa la escribe la base al nacer el pedido y nadie la reescribe: ni otra migración quita sus disparadores ni la app la escribe.
//   (2) «Aceptar al instante» se decide en un solo sitio (lib/aceptar-solo.ts): lo usan crearPedido y la pantalla de pagar, y nadie más arma esa cuenta.
//   (3) «Más minutos» toma el pedido en su propia sentencia, lo lee después y no pasa del tope; avisa una vez y no le habla a DoorDash.
//   (4) Rechazar pide un motivo de la lista en Comida y en Mercados, antes de escribir.
//   (5) «Cerrar por hoy» toma el candado de pedir antes de cerrar.
//   (6) Cobrar al crear depende de `auto`, y las cuentas que lo encienden (enciendeAuto, topeAuto) son exactamente las suyas.
// Al revés: pruebas/alreves/alrevesCocinaViva.cjs. De punta a punta: pruebas/e2e/c4a-minutos, c4a-rechazo, c4a-cerrar, c4a-grande y c4a-cola.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "cocinaViva";

export function cocinaViva({ existsSync, falla, sinComent, archivos, ultimaFn }) {
  const G = NOMBRE, L = "apps/web/lib/", AS = L + "aceptar-solo.ts", PE = L + "pedir.ts", PG = "apps/web/app/(app)/n/[id]/pagar/Pagar.tsx", PM = L + "pedido-minutos.ts", PS = L + "pedidos.ts", ME = L + "mercado.ts", CH = L + "cerrar-hoy.ts",
    AC = "apps/web/app/panel/acciones.ts", DIR = "packages/db/migrations/", S = DIR + "0704_minutos_y_primera_promesa.sql", SD = DIR + "0705_validar_minutos.sql";
  for (const f of [AS, PE, PG, PM, PS, ME, CH, AC, S, SD]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de Cocina viva");
  const no = (f, t) => falla(G, f, 0, t), enOrden = (t, ...P) => { let k = -1; for (const p of P) { const j = t.indexOf(p, k + 1); if (j < 0) return false; k = j; } return true; };
  const de = (t, n) => { const i = t.search(new RegExp(`(?:export )?(?:async )?function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  // (1)
  const fn = ultimaFn("operations_promesa"), sql = (f) => readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
  if (!/if tg_op = 'UPDATE' then\s+if new\.promised_at is distinct from old\.promised_at then\s+raise exception [^;]*errcode = '23514', hint = 'promesa_fija';/.test(fn)) no(S, "la base no deja reescribir la primera promesa");
  if (!/new\.promised_at := null;/.test(fn)) no(S, "la primera promesa la calcula la base, no quien inserta");
  if (!/before insert on operations for each row execute function operations_promesa\(\);/.test(sql(SD)) || !/before update of promised_at on operations for each row execute function operations_promesa\(\);/.test(sql(SD))) no(SD, "los dos disparadores de la primera promesa: al nacer y al reescribirla");
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".sql") && x > "0704_")) {
    const q = sql(DIR + f);
    if (/(?:drop trigger|disable trigger)[^;]*operations_promesa/i.test(q) || /alter table (?:only )?(?:public\.)?operations\b[^;]*disable trigger (?:user|all)\b/i.test(q)) no(DIR + f, "quita el disparador de la primera promesa");
    if (/drop (?:function|routine)[^;]*\boperations_promesa\b/i.test(q)) no(DIR + f, "borra la función de la primera promesa");
    for (const m of q.matchAll(/create (?:or replace )?(?:constraint )?trigger\s+(operations_promesa\w*)\s+([^;]*);/gi)) {
      const cual = { operations_promesa_nace: "before insert", operations_promesa_fija: "before update of promised_at" }[m[1].toLowerCase()];
      if (m[2].replace(/\s+/g, " ").trim().toLowerCase() !== `${cual} on operations for each row execute function operations_promesa()`) no(DIR + f, `el disparador ${m[1]} solo puede ser «${cual ?? "ninguno más"}»`);
    }
  }
  for (const f of archivos.filter((x) => /^(?:apps\/web|services|packages)\/.*\.(?:tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const crudo = readFileSync(f, "utf8"); if (!/promised_at|auto_accept|decideAceptarSolo/.test(crudo)) continue; const t = sinComent(f);
    if (/\bpromised_at\s*=(?!=)/.test(t) || /insert into operations\b[^)]*\bpromised_at\b/.test(t)) no(f, "la app no escribe la primera promesa");
    // (2)
    if (/\bauto_accept\s*&&|&&\s*\w*\.?auto_accept\b/.test(t.replace("b.auto_accept && b.open && !b.pause_until", f === PE ? "" : "$&"))) no(f, "si un pedido se acepta solo lo decide lib/aceptar-solo.ts");
  }
  const pe = sinComent(PE), cr = de(pe, "crearPedido"), pg = sinComent(PG), as = sinComent(AS);
  if (!/if \(!x\.enciende \|\| x\.encargo \|\| x\.programado\) return \{ auto: false, grande: false \};\s+const grande = \[\.\.\.x\.cantidades\]\.some\(\(q\) => q > x\.tope\.platos\) \|\| x\.sub > x\.tope\.cents;\s+return \{ auto: !grande, grande \};/.test(as)) no(AS, "un pedido grande (por platos o por monto) no se acepta solo");
  if (!/const solo = decideAceptarSolo\(\{ enciende: enciendeAuto\(b\), encargo: !!E, programado: programado != null, cantidades: cuenta\.values\(\), sub, tope: topeAuto\(b\) \}\), grande = solo\.grande;\s+const auto = PCM \? !pa\.peticion : !E && solo\.auto && !pa\.peticion;/.test(cr)) no(PE, "crearPedido usa decideAceptarSolo con lo que sumó el servidor");
  if (!pe.includes("const enciendeAuto = (b: Pick<Base, \"auto_accept\" | \"open\" | \"pause_until\">) => b.auto_accept && b.open && !b.pause_until;")) no(PE, "enciendeAuto: solo con «Aceptar al instante» encendido, el local abierto y sin pausa");
  if (!pe.includes("const topeAuto = (b: Pick<Base, \"auto_max_cents\" | \"grande_platos\">): TopeAuto => ({ platos: b.grande_platos, cents: b.auto_max_cents });")) no(PE, "topeAuto: el monto del negocio y los platos de Configuración");
  if (!/auto \? "confirmed" : "pending"/.test(cr) || (cr.match(/"confirmed"/g) ?? []).length !== 1) no(PE, "el pedido nace aceptado solo si `auto`");
  if (!/if \(ret\?\.ok && auto\) await cobrarOperacion\(opId\);/.test(cr) || (cr.match(/cobrarOperacion\(/g) ?? []).length !== 1) no(PE, "al crear se cobra solo lo que se aceptó solo");
  if (!/const auto = decideAceptarSolo\(/.test(pg)) no(PG, "la pantalla de pagar dice si se cobra ya con la misma función");
  // (3)
  const pm = de(sinComent(PM), "pedirMinutos");
  if (!enOrden(pm, "not o.mayoreo for update`", "(await c.query<{ status: string;", "if (o.status !== \"confirmed\") return no(", "if (!o.puede) return no(", "if (!o.aTiempo) return no(", "if (o.extra + x.min > o.tope) return", "`update operations o set extra_min = o.extra_min + $2::int")) no(PM, "más minutos: el candado en su sentencia, leer después, aceptado, no listo y antes de la hora prometida, hasta el tope, y entonces escribir");
  if (!/const A_TIEMPO = `coalesce\(\$\{PROMETE\} > clock_timestamp\(\), false\)`;/.test(sinComent(PM)) || !/and \$\{NO_ENCARGO\} and \$\{A_TIEMPO\}`/.test(de(sinComent(PM), "masMinDe"))) no(PM, "el panel no ofrece más minutos pasada la hora prometida");
  if (!/const PROMETE = VIGENTE_SQL;/.test(sinComent(PM))) no(PM, "más minutos usa el mismo reloj que «Proponer otra hora» (pedido-tarde-comun › VIGENTE_SQL): un botón a la vez");
  if ((pm.match(/avisarMinutos\(/g) ?? []).length !== 1 || !/if \(r\.ok\) await avisarMinutos\(/.test(pm)) no(PM, "un aviso por cambio, después de guardar");
  if (/drive-(?:despacho|dinero|staff)|respaldoDrive|mandarDrive/.test(sinComent(PM))) no(PM, "más minutos no le habla a DoorDash");
  // (4)
  const AP = "apps/web/app/panel/acciones-pedidos.ts", UI = "apps/web/app/panel/Pedidos.tsx";
  if (!enOrden(de(sinComent(AP), "pedidoPaso"), "leerMotivoCxNeg(porQue.m, porQue.t)", "if (mo && !mo.ok) return", "cambiarPaso(") || !/if \(paso === "rechazar" && x\.motivo\) await c\.query\(`update operations set details = details \|\| jsonb_build_object\('cxNeg'/.test(de(sinComent(PS), "cambiarPaso"))) no(PS, "Comida: el motivo al rechazar es de la lista y se guarda con el pedido");
  if (!/off: c\.pending \|\| !h\.m \|\| !tOk/.test(de(sinComent(UI), "rechazarBloques"))) no(UI, "Comida: el panel no deja rechazar sin motivo");
  if (!enOrden(de(sinComent(ME), "pasoMercado"), "mo = leerMotivoCxNeg(x.m, x.t);", "if (!mo.ok) return mo;", "SOLO_ENTREGA_CX.includes(mo.m)", "set status = 'declined', details = details || jsonb_build_object('cxNeg'")) no(ME, "Mercados: sin un motivo de la lista no se rechaza");
  // (5)
  if (!enOrden(de(sinComent(CH), "ponerCierreDeHoy"), "select pg_advisory_xact_lock(hashtext('pedido:' || $1))", "update businesses b set closed_on")) no(CH, "cerrar por hoy toma el candado de pedir antes de cerrar");
  if (!/await ponerCierreDeHoy\(c, a\.negocio\.id, !!cerrar\);/.test(de(sinComent(AC), "cerrarPorHoy"))) no(AC, "cerrarPorHoy usa ponerCierreDeHoy");
}
