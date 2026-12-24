import "server-only";
import { CLAVES_APP, type ClaveApp } from "../app-nativa-comun";
import { db, tx } from "../db";
import { ALIAS_SUBIDA, PORQUE_ALMACEN, revisarAlmacen } from "./almacen";
import { candadoLlave, claveAlmacen, guardar, LlaveNoSirve } from "./llavero";
import type { Claims } from "./oidc";
import { anotar } from "./tuberia";

/* Apps listas para tiendas, pieza A · La PRIMERA llave de subida de Android la crea el CI (POST /api/tiendas/llave; la ruta ya pasó por autenticar()):
   1 · paso «pedir»: el servidor dice qué versión toca y le da la contraseña DERIVADA de esa versión (nunca se guarda ni se escribe).
   2 · el trabajo hace el almacén con keytool en su directorio temporal.
   3 · paso «guardar»: lo devuelve. El servidor vuelve a calcular la versión, abre el almacén, lo revisa entero (almacen.ts) y, con el candado del tipo
       puesto, comprueba que no haya ninguna y lo guarda junto a las huellas de su certificado, en la misma transacción.
   Los cuatro trabajos salen a la vez y los cuatro pueden pedir: guarda uno. A los demás se les dice `ya_hay` y piden la llave viva por
   /api/tiendas/oidc, como en cualquier corrida: esta ruta NUNCA entrega un almacén ni reemplaza uno. Si hubo una y está retirada, `admin`: Google tiene
   anotada la anterior y qué hacer lo decide un Admin. */
const TIPO = "android_upload_keystore";
type Res = { status: number; json: Record<string, unknown> };
type Hay = "ninguna" | "ya_hay" | "admin";
const deHay = (r: { rows: { viva: boolean }[] }): Hay => (!r.rows.length ? "ninguna" : r.rows.some((x) => x.viva) ? "ya_hay" : "admin");
const HAY = `select retired_at is null as viva from store_secrets where kind = $1`;
const YA: Record<Exclude<Hay, "ninguna">, string> = {
  ya_hay: "Ya hay una llave de subida: pídela por /api/tiendas/oidc.",
  admin: "Hubo una llave de subida y está retirada: la siguiente la decide un Admin.",
};
const ya = (h: Exclude<Hay, "ninguna">): Res => ({ status: 409, json: { ok: false, motivo: h, msg: YA[h] } });

export async function llaveDeSubida(c: Claims, b: unknown): Promise<Res> {
  const x = (b ?? {}) as { app?: unknown; paso?: unknown; version?: unknown; archivo?: unknown }, app = x.app as ClaveApp, run = String(c.run_id);
  const mal = async (status: number, motivo: string, msg: string, detalle: string): Promise<Res> => { await anotar(false, "pedido_invalido", "llave", c, detalle); return { status, json: { ok: false, motivo, msg } }; };
  if (!CLAVES_APP.includes(app) || (x.paso !== "pedir" && x.paso !== "guardar")) return mal(400, "pedido", "app y paso (pedir | guardar)", "app o paso");
  const hay = deHay(await db().query<{ viva: boolean }>(HAY, [TIPO]));
  if (hay !== "ninguna") return ya(hay);
  const version = 1, clave = claveAlmacen(TIPO, version);
  if (!clave) { await anotar(false, "error", "llave", c, "falta la llave del llavero"); return { status: 503, json: { ok: false, motivo: "llavero", msg: "Falta la llave del llavero en el servidor." } }; }
  if (x.paso === "pedir") {
    await anotar(true, "ok", "llave", c, `contraseña de la versión ${version} para crearla · ${app}`);
    return { status: 200, json: { ok: true, version, alias: ALIAS_SUBIDA, clave } };
  }
  if (x.version !== version) return mal(409, "version", "La versión cambió: empieza otra vez.", "otra versión");
  if (typeof x.archivo !== "string" || !/^[A-Za-z0-9+/]{100,88000}={0,2}$/.test(x.archivo)) return mal(400, "pedido", "El almacén va en base64 (64 KB como mucho).", "archivo");
  const contenido = Buffer.from(x.archivo, "base64");
  try {
    // Antes de abrir la transacción: un almacén que no sirve no espera turno ni toma el candado.
    const a = revisarAlmacen(contenido, clave);
    if (!a.ok) return mal(422, a.motivo, PORQUE_ALMACEN[a.motivo].es, `almacén: ${a.motivo}`);
    const r = await tx(async (cx) => {
      await candadoLlave(cx, TIPO);
      const h = deHay(await cx.query<{ viva: boolean }>(HAY, [TIPO]));
      if (h !== "ninguna") return h;
      return guardar(cx, { tipo: TIPO, contenido, meta: {}, vence: null, actor: null, ci: { run }, motivo: `Creada por el CI de las tiendas (run ${run}, ${app})` });
    });
    if (typeof r === "string") return ya(r);
    await anotar(true, "ok", "llave", c, `guardada la versión ${r.version} · ${app}`);
    return { status: 201, json: { ok: true, version: r.version, huella: r.huella, certificado: a.sha256 } };
  } catch (e) {
    if (e instanceof LlaveNoSirve) return mal(422, e.codigo, e.msg.es, `almacén: ${e.codigo}`);
    throw e;
  } finally { contenido.fill(0); }
}
