import "server-only";
import { auditar, type Staff } from "./admin";
import { db } from "./db";
import { cuentaTope, sumarTope, sumarTopes } from "./topes";
import { trasResponder } from "./tras-responder";

/* Seguridad · S-45 (23 dic) · Una búsqueda del Super Admin por teléfono o correo que no encuentra a nadie deja su fila en audit_entries: quién, cuándo y dónde
   (`donde`: «sistema.equipo», «usuarios.lista»…). Quien llama pasa lo MISMO que buscó su consulta: `tel`, los dígitos con que miró los teléfonos (de 7 en
   adelante se anota); `texto`, lo escrito en la caja (se anota todo lo que lleva «@»). El dato va tapado: los últimos 4 del número; del correo, su primera letra
   y la terminación del dominio.
   - Es la ÚNICA puerta de este rastro. Escribe por su propia conexión: quien llama desde una transacción la usa al terminar (`.finally`), así queda aunque la
     transacción se deshaga y no se piden dos conexiones a la vez.
   - Una acción (un botón) deja siempre su fila. `alEscribir`: una caja que busca mientras se escribe (o que se vuelve a pintar) deja una por persona, sitio y
     dato cada 10 min. Un número completo se anota al momento; lo que puede estar a medio escribir (un número de 7 a 9 dígitos, cualquier correo) espera
     ESPERA_MS sin que la respuesta lo espere: si la misma persona siguió escribiéndolo, la fila es la de lo que terminó de escribir.
   - Si los contadores no responden, se anota. Nunca rompe la búsqueda: si no se pudo anotar, queda en el registro del servidor, sin el dato.
   Guardián respuestaIgualConOSinCuenta; prueba s45-respuestas. */
export const VENTANA_BUSQUEDA_S = 600, MIN_DIGITOS = 7, ESPERA_MS = 5000;
const correoTapado = (q: string): string => {
  const i = q.lastIndexOf("@"), fin = /\.([a-z]{2,24})$/.exec(q.slice(i + 1))?.[1];
  return `${i > 0 ? q.slice(0, 1) : ""}***@***${fin ? `.${fin}` : ""}`;
};

export async function rastroSinResultado(s: Pick<Staff, "id" | "cities">, b: { tel?: string | null; texto?: string | null }, donde: string, o: { ciudad?: string | null; alEscribir?: boolean } = {}): Promise<void> {
  const falla = (e: unknown) => console.error(`[admin] ${donde}: la búsqueda sin resultado no quedó en la auditoría (${(e as { code?: string })?.code ?? "error"})`);
  try {
    const dig = String(b.tel ?? "").replace(/\D/g, ""), q = String(b.texto ?? "").trim().toLowerCase(), hayTel = dig.length >= MIN_DIGITOS, hayCorreo = q.includes("@");
    if (!hayTel && !hayCorreo) return;
    const after = { ...(hayTel ? { telefono: `…${dig.slice(-4)}` } : {}), ...(hayCorreo ? { correo: correoTapado(q) } : {}) };
    const anotar = () => auditar(db(), { actor: s.id, action: "busqueda.sin_resultado", targetKind: "search", targetId: donde, city: o.ciudad ?? (s.cities.length === 1 ? s.cities[0] : null), after });
    if (!o.alEscribir) return await anotar();
    const dato = hayCorreo ? q : dig, desde = hayCorreo ? q.indexOf("@") + 1 : MIN_DIGITOS, clave = (x: string) => `${s.id}|${donde}|${x}`;
    const unaVez = async () => { if ((await sumarTope("admin_busqueda", clave(dato), { ventanaS: VENTANA_BUSQUEDA_S }).catch(() => 1)) <= 1) await anotar(); };
    const antes = await cuentaTope("admin_busqueda_sigue", clave(dato), VENTANA_BUSQUEDA_S);
    // Esta búsqueda continúa a las que empezaban igual: las que siguen esperando ya no se anotan (se anota esta).
    // Un correo continúa también a los dígitos que lleva (los de antes de la «@» se buscaron como un teléfono).
    const previos = (x: string, de: number, a: number) => Array.from({ length: Math.max(0, a - de) }, (_, i) => clave(x.slice(0, de + i)));
    await sumarTopes("admin_busqueda_sigue", [...previos(dato, desde, dato.length), ...(hayCorreo ? previos(dig, MIN_DIGITOS, dig.length + 1) : [])], VENTANA_BUSQUEDA_S).catch(() => undefined);
    if (!hayCorreo && dig.replace(/^1/, "").length >= 10) return await unaVez();
    await trasResponder(`rastro ${donde}`, async () => {
      try {
        await new Promise((r) => setTimeout(r, ESPERA_MS));
        if ((await cuentaTope("admin_busqueda_sigue", clave(dato), VENTANA_BUSQUEDA_S)) > antes) return;
        await unaVez();
      } catch (e) { falla(e); }
    });
  } catch (e) { falla(e); }
}
