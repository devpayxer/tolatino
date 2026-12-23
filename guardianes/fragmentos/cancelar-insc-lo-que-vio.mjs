// Seguridad · S-62 (23 dic) · Guardián cancelarInscLoQueVio (dinero): cancelar una inscripción hace lo que la hoja enseñó, o no hace nada y vuelve a preguntar.
//   (4) si la matrícula cambió después de que el banco verificó, esa retención se suelta y no se reusa.
//   (1) UNA cuenta (inscripciones-comun › alCancelarInsc) para la hoja y para el servidor;  (2) el servidor la compara con lo que mandó la hoja, con la fila bloqueada y antes
//   de escribir, y lo que se queda la escuela sale de ella;  (3) la hoja manda lo que enseña y, si cambió, sigue abierta con el costo nuevo.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCancelarInscLoQueVio.cjs. Lo que pasa de verdad: pruebas/e2e/insc-lo-que-vio.cjs.
const G = "cancelarInscLoQueVio";
export const NOMBRE = G;
const I = "apps/web/lib/inscripciones.ts", C = "apps/web/lib/inscripciones-comun.ts", A = "apps/web/app/(app)/insc/[num]/acciones.ts", E = "apps/web/app/(app)/insc/[num]/InscEstado.tsx", P = "pruebas/e2e/insc-lo-que-vio.cjs";

export function cancelarInscLoQueVio({ existsSync, falla, sinComent }) {
  for (const f of [I, C, A, E, P]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de cancelar una inscripción");
  const c = sinComent(C), t = sinComent(I), i = t.indexOf("export async function inscCliente("), b = t.slice(i, t.indexOf("\nexport ", i + 10)), e = sinComent(E);
  if (!c.includes('if (o.k === "mes" || o.k === "semana") return { cents: 0, baja: true };') || !c.includes('cents: o.empezo && o.mat > 0 && (o.pago === "captured" || o.pago === "partially_refunded") ? Math.max(0, o.monto - o.devuelto) : 0')) falla(G, C, 0, "la cuenta de lo que se pierde al cancelar cambió");
  const cmp = b.indexOf("if (!k.vale) { cambio = true; return no(k.msg.es, k.msg.en); }"), w = b.search(/(?<!for )\bupdate operations /), hoy = b.indexOf("const hoy = alCancelarInsc({");
  if (hoy < 0 || cmp < hoy || w < cmp || !b.slice(hoy, cmp).includes("const k = cargoVisto(v.cents, hoy.cents);")) falla(G, I, 0, "inscCliente cancela sin comparar antes lo que la hoja enseñó");
  if (!/if \(hoy\.baja && v\.baja !== true\) \{ cambio = true; [^\n]*return no\(/.test(b.slice(hoy, cmp))) falla(G, I, 0, "pedir la baja se dice antes de hacerlo");
  if (!b.includes("const pierde = hoy.cents > 0;") || !b.includes("if (hoy.baja) {")) falla(G, I, 0, "lo que se queda la escuela (y pedir la baja) sale de la misma cuenta que vio la hoja");
  // (4) al inscribirse: la verificación del banco hecha con otro monto se suelta antes de retener, nunca se reusa
  const y = t.slice(t.indexOf("export async function inscribirme(")), so = y.indexOf("if (!(await soltarOtroMonto(c, { base: idem, monto: mat,"), re = y.indexOf("pasarela.retener(");
  if (so < 0 || re < so) falla(G, I, 0, "inscribirme reusa la verificación del banco de otro monto");
  if (!sinComent(A).includes('return inscCliente(u.id, String(numero ?? ""), que, visto);')) falla(G, A, 0, "la acción no pasa lo que la hoja enseñó");
  if (!e.includes('que === "cancelar" ? costoCx : undefined') || !e.includes("const costoCx = alCancelarInsc({") || !e.includes("costoCx.cents > 0 ? E2(")) falla(G, E, 0, "la hoja enseña y manda la misma cuenta");
  if (!/"cambio" in r && r\.cambio\) \{ setAviso\([^;]*\); refrescar\(router\); return; \}/.test(e)) falla(G, E, 0, "si cambió, la hoja sigue abierta y enseña el costo nuevo");
}
