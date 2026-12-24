// 23 dic (Seguridad · S-53) · Guardián tapadoEnLaPuerta: lo que una persona escribe con un dato que no se guarda se tapa en las dos puertas.
//   (1) la única salida al proveedor de IA (bloques, lib/compa/modelo.ts) pasa los datos, los trozos y cada mensaje por taparDato;
//   (2) la nota de un reporte, de una reseña o de un mensaje, y el motivo del equipo en Soporte, pasan por tapar() antes de guardarse;
//       y lo que se cuenta en «Tengo un problema» y al apelar;
//   (3) la base mira las mismas formas claras (texto_con_secretos, 1220);
//   (4) el tapar() real cubre las formas que se pasaban y no tapa teléfonos, precios ni números de pedido.
// Al revés: pruebas/alreves/alrevesConfianza.cjs. Prueba: pruebas/e2e/tapar-formas.cjs.
import { createRequire } from "node:module";
const G = "tapadoEnLaPuerta";
export const NOMBRE = G;
const T = "apps/web/lib/compa/tapar.ts", MO = "apps/web/lib/compa/modelo.ts", M = "packages/db/migrations/1220_tapado_en_la_base.sql";
const NOTAS = [
  ["apps/web/lib/moderacion.ts", /insert into content_reports/], ["apps/web/lib/resenas.ts", /insert into content_reports/], ["apps/web/lib/mensajes.ts", /insert into content_reports/],
  ["apps/web/lib/mensajes-vecinos.ts", /insert into content_reports/], ["apps/web/lib/reportar-contenido.ts", /insert into content_reports/], ["apps/web/app/(app)/acciones.ts", /insert into photo_reports/],
];
const TEXTOS = [
  ["apps/web/lib/ayuda.ts", /const txt = tapar\(/], ["apps/web/lib/ayuda-cita.ts", /const body = tapar\(/], ["apps/web/lib/apelaciones.ts", /const t = tapar\(/],
];
const SI = ["123 45 6789", "123.45.6789", "mi social es 123456789", "A 123 456 789", "A-123-456-789", "482913 es mi código", "me llegó un mensaje con el código y dice 482913", "4242.4242.4242.4242"];
const NO = ["llámame al 570-555-0199", "570 555 0199", "pedido 1368", "son $1,250.00", "a las 3:30 del 12/28", "pedidos 1001 1002 1003 1004", "Precios: 1200 1500 1800 2000", "ref 123456789", "+52 1 55 1234 5678"];

export function tapadoEnLaPuerta({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [T, MO, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del tapado");
  const mo = sinComent(MO), i = mo.indexOf("function bloques("), b = i < 0 ? "" : mo.slice(i, mo.indexOf("\n}", i));
  if ((b.match(/taparDato\(/g) ?? []).length < 3) falla(G, MO, 0, "lo que sale al proveedor de IA (datos, trozos y mensajes) no pasa entero por taparDato");
  for (const [f, re] of NOTAS) { const t = sinComent(f); if (re.test(t) && !/\btapar\(/.test(t)) falla(G, f, 0, "guarda la nota de un reporte sin tapar()"); }
  for (const [f, re] of TEXTOS) if (!re.test(sinComent(f))) falla(G, f, 0, "guarda lo que escribe la persona sin tapar()");
  const m = readFileSync(M, "utf8");
  if (!/seguro social\|social security/.test(m) || !/\[0-9\]\{4\}' \|\| s \|\| '\{1,3\}\[0-9\]\{4\}'/.test(m)) falla(G, M, 0, "la base ya no mira las formas claras (seguro social junto a su nombre, tarjeta con otros separadores)");
  try {
    const ts = createRequire(import.meta.url)("typescript"), mod = { exports: {} };
    new Function("module", "exports", ts.transpileModule(readFileSync(T, "utf8").replace(/^import "server-only";\n/, ""), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports);
    for (const v of SI) if (!mod.exports.tapar(v).tapado) falla(G, T, 0, `tapar() deja pasar «${v}»`);
    for (const v of NO) if (mod.exports.tapar(v).tapado) falla(G, T, 0, `tapar() tapa de más: «${v}»`);
  } catch (e) { falla(G, T, 0, `no pude probar tapar(): ${String(e.message).slice(0, 80)}`); }
}
