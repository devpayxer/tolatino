// 24 dic (Doctores · DO-3) · Guardián saludOculta: con «Ocultar lo de Doctores en Mi cuenta», la portada no nombra consultorios.
//   (1) lo decide la base, en resumen(): toda consulta de la portada que saca el nombre de un negocio (o el título de su evento) desde un pedido, una reserva, una cita, un boleto o un mensaje lleva la condición; así ni viaja a la
//       pantalla;
//   (2) lo que espera una respuesta sale sin nombre, sin texto y sin enlace a esa cita o a ese consultorio: no se pierde, y no se delata;
//   (3) el interruptor lo cambia solo su dueño, y borrar la cuenta lo apaga; al fusionar dos cuentas, si una ocultaba, la que queda también.
// Al revés: pruebas/alreves/alrevesSaludOculta.cjs. Prueba: pruebas/e2e/doc-ocultar.cjs.
const G = "saludOculta";
export const NOMBRE = G;
const MC = "apps/web/lib/mi-cuenta.ts", AC = "apps/web/app/(app)/cuenta/acciones-perfil.ts", MAPA = "packages/db/mapa-de-datos.json", FU = "apps/web/lib/datos/fusionar.ts";

export function saludOculta({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [MC, AC, MAPA, FU]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de ocultar lo de Doctores");
  const t = sinComent(MC), i = t.indexOf("export async function resumen("), r = t.slice(i, t.indexOf("export type Resumen", i));
  if (!/const OCULTO = `\(b\.category_id = 'NEG-SALUD' and \(select health_hidden from users where id = \$1\)\)`;/.test(t)) falla(G, MC, 0, "la condición OCULTO mira la categoría del negocio y lo que eligió la persona");
  for (const q of r.split(/union all|q\.query|qAcceso/)) if (/b\.name|e\.title/.test(q) && /from (operations o|chat_threads t|tickets t|rsvps r) /.test(q) && !/details->>'rubro' = 'auto'/.test(q) && !q.includes("and not ${OCULTO}"))
    falla(G, MC, 0, `una consulta de la portada saca el nombre del negocio sin mirar OCULTO: ${q.replace(/\s+/g, " ").trim().slice(0, 90)}`);
  for (const [k, h, d] of [["salc", "/cuenta/citas", "operations o"], ["salm", "/cuenta/mensajes", "chat_threads t"]])
    if (!new RegExp(`select '${k}', '', '', '${h}', '', '', null from ${d} [^)]*and \\$\\{OCULTO\\}`).test(r)) falla(G, MC, 0, "lo oculto que espera respuesta sale sin nombre, sin texto y sin su enlace");
  if (!/export async function saludOcultar\(on: boolean\): Promise<ResP> \{\s*const u = await quien\(\);\s*if \(!u\) return NO;\s*await db\(\)\.query\(`update users set health_hidden = \$2 where id = \$1`, \[u\.id, on === true\]\);\s*revalidatePath\("\/cuenta"\);/.test(sinComent(AC)))
    falla(G, AC, 0, "ocultar lo cambia solo su dueño");
  if (!/"users": \{ "fn": "usuario"[\s\S]{0,700}?"health_hidden": "false"/.test(readFileSync(MAPA, "utf8"))) falla(G, MAPA, 0, "borrar la cuenta apaga ocultar lo de Doctores");
  if (!/set health_hidden = true where id = \$2::uuid and not health_hidden and exists \(select 1 from users x where x\.id = \$1::uuid and x\.health_hidden\)/.test(sinComent(FU))) falla(G, FU, 0, "al fusionar dos cuentas, si una ocultaba, la que queda también");
}
