import "server-only";
import { auditar, type Staff } from "./admin";
import { normalizarTelefono } from "./cuenta";
import { db } from "./db";
import { sumarTope } from "./topes";

/* Seguridad · S-45 (23 dic) · Una búsqueda del Super Admin por un teléfono o un correo EXACTO que no encuentra a nadie deja su fila en audit_entries: quién,
   cuándo y dónde (`donde`: «sistema.equipo», «usuarios.lista»…). El dato va tapado: del teléfono, los últimos 4; del correo, su primera letra y el dominio.
   - Es la ÚNICA puerta de este rastro: la usan las acciones que buscan una cuenta y las cajas de búsqueda. Lo que no es un teléfono o un correo entero no se anota.
   - Escribe por su propia conexión: quien llama desde una transacción la usa al terminar (`.finally`), así queda aunque la transacción se deshaga y no se
     piden dos conexiones a la vez.
   - `alEscribir`: una caja que busca mientras se escribe (o que se vuelve a pintar) anota una vez cada 10 min por persona, sitio y dato, no una por tecla.
     Del correo cuenta lo de antes del primer punto del dominio («ana@correo.co» y «ana@correo.com» son la misma búsqueda). Si el contador no responde, se anota.
   - Nunca rompe la búsqueda: si no se pudo anotar, queda en el registro del servidor, sin el dato.
   Guardián respuestaIgualConOSinCuenta; prueba s45-respuestas. */
const CORREO = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/, SOLO_TEL = /^[\d\s()+.-]+$/;
export const VENTANA_BUSQUEDA_S = 600;

export async function rastroSinResultado(s: Pick<Staff, "id" | "cities">, entrada: string, donde: string, o: { ciudad?: string | null; alEscribir?: boolean } = {}): Promise<void> {
  try {
    const q = String(entrada ?? "").trim().toLowerCase(), tel = SOLO_TEL.test(q) ? normalizarTelefono(q) : null, correo = !tel && CORREO.test(q);
    if (!tel && !correo) return;
    const arroba = q.lastIndexOf("@");
    if (o.alEscribir) {
      const dato = tel ?? q.slice(0, arroba + 1) + q.slice(arroba + 1).split(".")[0];
      if ((await sumarTope("admin_busqueda", `${s.id}|${donde}|${dato}`, { ventanaS: VENTANA_BUSQUEDA_S }).catch(() => 1)) > 1) return;
    }
    const after = tel ? { telefono: `…${tel.slice(-4)}` } : { correo: `${q.slice(0, 1)}***@${q.slice(arroba + 1)}` };
    await auditar(db(), { actor: s.id, action: "busqueda.sin_resultado", targetKind: "search", targetId: donde, city: o.ciudad ?? (s.cities.length === 1 ? s.cities[0] : null), after });
  } catch (e) { console.error(`[admin] ${donde}: la búsqueda sin resultado no quedó en la auditoría (${(e as { code?: string })?.code ?? "error"})`); }
}
