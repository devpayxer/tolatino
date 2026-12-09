import "server-only";
import { auditar } from "../admin";
import { db, tx } from "../db";
import { ENTORNO } from "../entorno";
import { llave, olvidarLlaves, origenes } from "../llaves-proveedores";
import { DE_CONNECT, DE_PLATAFORMA } from "../stripe-eventos";
import { guardarTexto } from "../tiendas/llavero";
import { ErrorStripe, stripe } from "./stripe";

/* whconn · «Conectar los avisos de Stripe» (Super Admin › Sistema › Integraciones › Proveedores › Stripe): con la llave secreta que ya usa el servidor,
   el SERVIDOR deja listos los DOS endpoints del webhook en Stripe y guarda sus secretos de firma en el llavero, sin que nadie copie nada.
   - El de la cuenta (connect=false, DE_PLATAFORMA) y el de «Connected accounts» (connect=true, DE_CONNECT), los dos a `${TOLATINO_URL}/api/stripe/webhook`,
     con la lista EXACTA de lib/stripe-eventos.ts. Cada uno lleva metadata[tolatino] = su tipo del llavero; el id del endpoint queda en la meta (pública)
     de su llave del llavero.
   - Reusar: si el endpoint cuya llave está viva en el llavero existe con esta dirección, se reusa; si tiene otros eventos o está apagado, se actualiza.
   - Si no (no hay llave, o su endpoint ya no está): Stripe solo da el secreto al CREAR (no hay llamada para leerlo ni para rotarlo: «Roll secret» es solo
     del Dashboard), así que se crea uno nuevo, su secreto va al llavero por guardarTexto (cifrado, versión, la anterior retirada, auditoría con quién y
     cuándo) y después se APAGAN (disabled, no se borran) los demás endpoints con esta dirección: Stripe dejaría de firmar con un secreto que ya no tenemos.
   - El secreto nunca sale de esta función: ni respuesta, ni registro, ni auditoría (solo la huella corta que anota guardarTexto).
   - Dos toques a la vez: un candado de la base (pg_advisory_lock) los pone en fila; el segundo encuentra todo hecho y solo reusa. Si soltarlo falla,
     la conexión se descarta (release(true)): el candado muere con ella y nunca queda tomado.
   - Fuera de producción solo con una llave de PRUEBA (sk_test_/rk_test_); en producción solo con la real. Siempre con TOLATINO_URL explícita (en
     producción, https): un servidor local con sk_test_ no registra endpoints a nombre de pruebas.tolatino.com.
   - Revisión de whconn (BLOQUEA 1) · Si CUALQUIERA de las dos firmas viene del ENTORNO del servidor (sus secretos: servir.sh, el sobre sellado), no se
     crea ni se apaga nada: el secreto nuevo quedaría tapado por el del entorno y apagar el viejo mataría el webhook que hoy verifica. Se dice y ya.
   - Todo lo que se puede saber sin Stripe (revisarAntes) se mira ANTES de gastar el código del teléfono (la ruta lo llama primero).
   - Connect activado: GET /v1/accounts?limit=1 (solo lectura). 200 = activado; un error que habla de Connect = no activado; otra cosa = no se sabe
     (Stripe no tiene una lectura que lo diga directamente). Guardián webhookConnectConSuSecreto; prueba stripe9conn. */
export type Firma = "stripe_webhook_secret" | "stripe_webhook_secret_connect";
export const FIRMAS: { tipo: Firma; connect: boolean; eventos: () => string[] }[] = [
  { tipo: "stripe_webhook_secret", connect: false, eventos: () => [...DE_PLATAFORMA].sort() },
  { tipo: "stripe_webhook_secret_connect", connect: true, eventos: () => [...DE_CONNECT].sort() },
];
type Endpoint = { id: string; url: string; status: string; enabled_events: string[]; metadata?: Record<string, string>; secret?: string };
export type EstadoConnect = "activado" | "no_activado" | "no_se_sabe";
export type ResultadoConectar =
  | { ok: true; pasos: { tipo: Firma; accion: "creado" | "reusado" | "actualizado"; endpoint: string }[]; apagados: number; connect: EstadoConnect }
  | { ok: false; error: ErrorAntes | "stripe"; detalle?: string };
export type ErrorAntes = "falta_llave" | "llave_de_otro_entorno" | "sin_servidor" | "firma_del_entorno";

/* La dirección de los avisos. Para CREAR (conectar) hace falta TOLATINO_URL explícita en todos los entornos (y https en producción); «Probar» (solo
   lectura) compara con la del sandbox si no hay ninguna. */
export function urlAvisos(paraCrear = true): string | null {
  const u = (process.env.TOLATINO_URL || (paraCrear || ENTORNO === "produccion" ? "" : "https://pruebas.tolatino.com")).trim().replace(/\/$/, "");
  if (!u || !/^https?:\/\/[^\s/]+/.test(u) || (ENTORNO === "produccion" && !u.startsWith("https://"))) return null;
  return `${u}/api/stripe/webhook`;
}
/* Lo que se mira ANTES de gastar el código y antes de llamar a Stripe. */
export async function revisarAntes(): Promise<{ error: ErrorAntes; detalle?: string } | null> {
  const key = await llave("STRIPE_SECRET_KEY");
  if (!key) return { error: "falta_llave" };
  if (!llaveDelEntorno(key)) return { error: "llave_de_otro_entorno" };
  const env = (await origenes()).filter((o) => FIRMAS.some((f) => f.tipo === o.tipo) && o.origen === "entorno").map((o) => o.tipo as Firma);
  if (env.length) return { error: "firma_del_entorno", detalle: env.sort().join(",") };
  if (!urlAvisos(true)) return { error: "sin_servidor" };
  return null;
}
const mismos = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
function llaveDelEntorno(k: string): boolean { return (ENTORNO === "produccion" ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(k); }

export async function estadoConnect(): Promise<EstadoConnect> {
  try { await stripe("GET", "/v1/accounts", { limit: 1 }); return "activado"; }
  catch (e) { return e instanceof ErrorStripe && e.estado >= 400 && e.estado < 500 && /connect/i.test(e.message) ? "no_activado" : "no_se_sabe"; }
}
async function listar(url: string): Promise<Endpoint[]> {
  const r = await stripe<{ data: Endpoint[] }>("GET", "/v1/webhook_endpoints", { limit: 100 });
  return (r.data ?? []).filter((e) => e.url === url);
}
async function endpointVivo(tipo: Firma): Promise<string | null> {
  return (await db().query<{ e: string | null }>(`select meta->>'endpoint' as e from store_secrets where kind = $1 and retired_at is null`, [tipo])).rows[0]?.e ?? null;
}

export async function conectarAvisos(actor: string): Promise<ResultadoConectar> {
  const antes = await revisarAntes();
  if (antes) return { ok: false, ...antes };
  const url = urlAvisos(true)!;
  const c = await db().connect();
  let descartar = false;
  try {
    await c.query(`select pg_advisory_lock(hashtext('tl:stripe-avisos'))`);
    try {
      // Con el candado: otra vez, por si la firma pasó al entorno entretanto (nada se crea ni se apaga con una firma del entorno).
      const otra = await revisarAntes();
      if (otra) return { ok: false, ...otra };
      const connect = await estadoConnect();
      const todos = await listar(url), quedan = new Set<string>(), pasos: { tipo: Firma; accion: "creado" | "reusado" | "actualizado"; endpoint: string }[] = [];
      for (const f of FIRMAS) {
        const ev = f.eventos(), vivo = await endpointVivo(f.tipo), e = vivo ? todos.find((x) => x.id === vivo) : undefined;
        if (e) {
          const cambia = !mismos(e.enabled_events, ev) || e.status !== "enabled";
          if (cambia) await stripe("POST", `/v1/webhook_endpoints/${encodeURIComponent(e.id)}`, { enabled_events: ev, disabled: false });
          quedan.add(e.id); pasos.push({ tipo: f.tipo, accion: cambia ? "actualizado" : "reusado", endpoint: e.id });
          continue;
        }
        const n = await stripe<Endpoint>("POST", "/v1/webhook_endpoints", { url, enabled_events: ev, connect: f.connect, description: `To'Latino · ${f.connect ? "cuentas conectadas" : "cuenta"}`,
          metadata: { tolatino: f.tipo } });
        let secreto = typeof n.secret === "string" ? n.secret : "";
        if (!/^whsec_[A-Za-z0-9+/=]{20,200}$/.test(secreto) || typeof n.id !== "string") { secreto = ""; return { ok: false, error: "stripe", detalle: "sin_secreto" }; }
        try {
          await tx((t) => guardarTexto(t, { tipo: f.tipo, valor: secreto, meta: { endpoint: n.id.slice(0, 100), modo: ENTORNO === "produccion" ? "real" : "prueba" }, actor,
            motivo: `Conectar los avisos de Stripe: endpoint ${n.id.slice(0, 60)}` }));
        } finally { secreto = ""; n.secret = undefined; }
        quedan.add(n.id); pasos.push({ tipo: f.tipo, accion: "creado", endpoint: n.id });
      }
      // Los demás con esta dirección se apagan (no se borran): firmarían con secretos que el llavero ya no tiene.
      let apagados = 0;
      for (const e of todos) if (!quedan.has(e.id) && e.status === "enabled") { await stripe("POST", `/v1/webhook_endpoints/${encodeURIComponent(e.id)}`, { disabled: true }); apagados++; }
      olvidarLlaves();
      await tx((t) => auditar(t, { actor, action: "llavero.stripe_avisos", targetKind: "store_secret", targetId: null, after: { url, pasos, apagados, connect } }));
      return { ok: true, pasos, apagados, connect };
    } finally {
      // Si no se pudo soltar, la conexión no vuelve al pool: se cierra y el candado (de sesión) muere con ella.
      await c.query(`select pg_advisory_unlock(hashtext('tl:stripe-avisos'))`).catch(() => { descartar = true; });
    }
  } catch (e) {
    return { ok: false, error: "stripe", detalle: e instanceof ErrorStripe ? (e.codigo ?? (e.estado ? `http_${e.estado}` : e.tipo)) : "error" };
  } finally { c.release(descartar); }
}

/* «Probar» de las dos firmas: no hay lectura que use el secreto, así que se comprueba su ENDPOINT (el de la meta de la llave viva; si la llave llega por
   el entorno, el que lleva metadata[tolatino] = su tipo): existe, está encendido, apunta a esta dirección y escucha exactamente sus eventos. La firma
   misma se comprueba con el primer aviso. En la de Connect, además, que Connect esté activado. */
export async function probarAvisos(tipo: Firma): Promise<{ ok: boolean; resultado: string }> {
  const f = FIRMAS.find((x) => x.tipo === tipo)!, url = urlAvisos(false);
  if (!(await llave("STRIPE_SECRET_KEY"))) return { ok: false, resultado: "falta_llave_secreta" };
  if (!url) return { ok: false, resultado: "sin_servidor" };
  try {
    const id = await endpointVivo(tipo), todos = (await stripe<{ data: Endpoint[] }>("GET", "/v1/webhook_endpoints", { limit: 100 })).data ?? [];
    const e = id ? todos.find((x) => x.id === id) : todos.find((x) => x.metadata?.tolatino === tipo && x.status === "enabled");
    if (!e) return { ok: false, resultado: "endpoint_falta" };
    if (e.status !== "enabled") return { ok: false, resultado: "endpoint_apagado" };
    if (e.url !== url) return { ok: false, resultado: "endpoint_otra_url" };
    if (!mismos(e.enabled_events, f.eventos())) return { ok: false, resultado: "endpoint_eventos" };
    if (f.connect && (await estadoConnect()) === "no_activado") return { ok: false, resultado: "connect_no_activado" };
    return { ok: true, resultado: "sirve" };
  } catch (e) {
    if (e instanceof ErrorStripe) return { ok: false, resultado: e.estado === 401 ? "rechazada" : e.estado === 403 ? "sin_permiso" : e.estado ? `http_${e.estado}` : "sin_conexion" };
    return { ok: false, resultado: "sin_conexion" };
  }
}
