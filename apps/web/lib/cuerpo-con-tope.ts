import "server-only";

/* 5 dic (9w-12d; revisión 9w-5) · Leer el cuerpo de una petición CON TOPE, por partes. `req.text()` y `req.arrayBuffer()` juntan el cuerpo ENTERO en
   memoria antes de que se pueda medir: una petición sin content-length (o que miente) llegaba completa aunque pesara cientos de MB. Aquí el aviso de
   content-length se mira primero y, mientras llega, en cuanto pasa del tope se corta (cancel) y se devuelve null (la ruta contesta 413). Es para cuerpos
   chicos (webhooks, JSON de una pantalla): los formularios de subida van por leerFormulario/recibirArchivo (lib/subida.ts). Guardián cuerpoConTope. */
export async function leerCuerpo(req: Request, tope: number): Promise<Buffer | null> {
  if (Number(req.headers.get("content-length") ?? 0) > tope) return null;
  const r = req.body?.getReader();
  if (!r) return Buffer.alloc(0);
  const partes: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.byteLength;
    if (n > tope) { await r.cancel().catch(() => undefined); return null; }
    partes.push(value);
  }
  return Buffer.concat(partes);
}
export async function leerTexto(req: Request, tope: number): Promise<string | null> {
  const b = await leerCuerpo(req, tope);
  return b === null ? null : b.toString("utf8");
}
