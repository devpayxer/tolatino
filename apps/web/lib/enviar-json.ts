"use client";
/* Mandar un JSON al mismo sitio desde una pantalla que apaga su botón mientras espera (Entra y «Publica tu negocio»). NUNCA lanza: sin señal, con
   una respuesta que no es JSON (un 502 del proxy) o si el servidor no contesta en 20 s devuelve { ok: false, sinRed: true }, para que la pantalla
   vuelva a encender el botón y lo diga (CTA-4, revisión del 23 dic: el fallo sin atrapar dejaba el botón apagado y sin mensaje hasta recargar). */
export const ESPERA_MS = 20_000;
export async function enviarJson<T extends object>(url: string, cuerpo: unknown): Promise<{ ok: boolean; sinRed?: boolean } & Partial<T>> {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), ESPERA_MS);
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo), signal: ab.signal });
    return (await r.json()) as { ok: boolean } & Partial<T>;
  } catch {
    return { ok: false, sinRed: true } as { ok: boolean; sinRed?: boolean } & Partial<T>;
  } finally { clearTimeout(t); }
}
