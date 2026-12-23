import "server-only";
import { createDecipheriv, createHash, createPrivateKey, pbkdf2Sync, X509Certificate, type KeyObject } from "node:crypto";
import { createSecureContext } from "node:tls";

/* Apps listas para tiendas, pieza A · El almacén PKCS12 de la llave de subida de Android, revisado ANTES de guardarlo (lo hace llavero.ts › guardar(),
   venga del CI o de un Admin). Node no trae cómo sacar el certificado de un PKCS12 y la imagen de la app no lleva openssl ni keytool, así que se lee aquí
   el DER, solo en la forma que escriben keytool 17+ y openssl 3 (PBES2: PBKDF2 y AES-CBC); cualquier otra forma no entra.
   Lo que se exige: abre con SU contraseña (el sello del archivo lo comprueba OpenSSL, dentro de Node), una sola entrada con su llave cifrada y su
   certificado (que es el de esa llave), alias «subida», RSA de 2048 bits o más y vigencia larga. Devuelve la huella SHA-256 del certificado, que es la
   que piden Google y assetlinks.json. Nunca lanza, y ningún motivo repite nada del archivo ni de la contraseña.
   Módulo autocontenido (sin la base). Prueba: pruebas/unidad/apps-tiendas.test.mjs. */
export const ALIAS_SUBIDA = "subida";
export const MAX_ALMACEN = 64 * 1024;
export const BITS_MIN = 2048;
/* Google pide que la llave dure hasta mucho después de publicar: el CI la hace de 30 años y aquí se piden 20 como mínimo. */
export const VIGENCIA_MIN_MS = 20 * 365 * 86_400_000;
const VUELTAS_MAX = 600_000;

export type MotivoAlmacen = "grande" | "forma" | "clave" | "entradas" | "alias" | "llave" | "certificado" | "vigencia";
export type Almacen = { ok: true; sha256: string } | { ok: false; motivo: MotivoAlmacen };
class No extends Error { constructor(readonly motivo: MotivoAlmacen) { super(motivo); } }

type Nodo = { tag: number; v: Buffer; todo: Buffer };
/* DER estricto: largo definido, de cuatro bytes como mucho, y nada se sale de su caja. */
function nodo(b: Buffer, i: number): Nodo {
  if (i + 2 > b.length) throw new No("forma");
  const tag = b[i]!;
  let largo = b[i + 1]!, j = i + 2;
  if (largo >= 0x80) {
    const n = largo & 0x7f;
    if (n < 1 || n > 4 || j + n > b.length) throw new No("forma");
    largo = b.readUIntBE(j, n); j += n;
  }
  if (j + largo > b.length) throw new No("forma");
  return { tag, v: b.subarray(j, j + largo), todo: b.subarray(i, j + largo) };
}
function hijos(b: Buffer): Nodo[] {
  const L: Nodo[] = [];
  for (let i = 0; i < b.length;) { const n = nodo(b, i); L.push(n); i += n.todo.length; if (L.length > 64) throw new No("forma"); }
  return L;
}
const es = (n: Nodo | undefined, tag: number): Nodo => { if (!n || n.tag !== tag) throw new No("forma"); return n; };
const SEC = 0x30, CONJ = 0x31, OCT = 0x04, OID = 0x06, ENT = 0x02, C0 = 0xa0;
const oid = (n: Nodo | undefined) => es(n, OID).v.toString("hex");
const entero = (n: Nodo | undefined) => { const v = es(n, ENT).v; if (!v.length || v.length > 5 || v[0]! >= 0x80) throw new No("forma"); return v.readUIntBE(0, v.length); };
const O = {
  datos: "2a864886f70d010701", cifrados: "2a864886f70d010706",
  bolsaLlave: "2a864886f70d010c0a0102", bolsaCert: "2a864886f70d010c0a0103", x509: "2a864886f70d01091601", nombre: "2a864886f70d010914",
  pbes2: "2a864886f70d01050d", pbkdf2: "2a864886f70d01050c",
} as const;
const RESUMEN: Record<string, string> = { "2a864886f70d0207": "sha1", "2a864886f70d0209": "sha256", "2a864886f70d020a": "sha384", "2a864886f70d020b": "sha512" };
const CIFRA: Record<string, [string, number]> = { "608648016503040102": ["aes-128-cbc", 16], "608648016503040116": ["aes-192-cbc", 24], "60864801650304012a": ["aes-256-cbc", 32] };

/* PBES2 (RFC 8018): los parámetros del algoritmo → sus datos en claro. */
function abrirPbes2(alg: Nodo | undefined, ct: Buffer, clave: string): Buffer {
  const [id, par] = hijos(es(alg, SEC).v);
  if (oid(id) !== O.pbes2) throw new No("forma");
  const [kdf, enc] = hijos(es(par, SEC).v), [kid, kpar] = hijos(es(kdf, SEC).v), [eid, iv] = hijos(es(enc, SEC).v);
  const [sal, vueltas, ...resto] = hijos(es(kpar, SEC).v), cifra = CIFRA[oid(eid)];
  if (oid(kid) !== O.pbkdf2 || !cifra) throw new No("forma");
  const prf = resto.find((x) => x.tag === SEC), resumen = prf ? RESUMEN[oid(hijos(prf.v)[0])] : "sha1", n = entero(vueltas);
  if (!resumen || n < 1 || n > VUELTAS_MAX || es(iv, OCT).v.length !== 16) throw new No("forma");
  const k = pbkdf2Sync(clave, es(sal, OCT).v, n, cifra[1], resumen);
  try { const d = createDecipheriv(cifra[0], k, iv!.v); return Buffer.concat([d.update(ct), d.final()]); } catch { throw new No("clave"); } finally { k.fill(0); }
}
const alias = (atributos: Nodo | undefined): string | null => {
  for (const a of atributos ? hijos(es(atributos, CONJ).v) : []) {
    const [id, vals] = hijos(es(a, SEC).v);
    if (oid(id) !== O.nombre) continue;
    const t = es(hijos(es(vals, CONJ).v)[0], 0x1e).v; // BMPString: UTF-16 de mayor a menor
    return t.length % 2 ? null : Buffer.from(t).swap16().toString("utf16le");
  }
  return null;
};

export function revisarAlmacen(b: Buffer, clave: string, ahora = Date.now()): Almacen {
  try {
    if (!b.length || b.length > MAX_ALMACEN) throw new No("grande");
    const raiz = nodo(b, 0);
    if (raiz.tag !== SEC || raiz.todo.length !== b.length) throw new No("forma");
    const [version, seguro, sello] = hijos(raiz.v);
    if (entero(version) !== 3 || !sello) throw new No("forma"); // sin sello no hay quien diga que está entero
    try { createSecureContext({ pfx: b, passphrase: clave }); } catch (e) { const m = String((e as Error)?.message); throw new No(/mac verify/i.test(m) ? "clave" : /key too small/i.test(m) ? "llave" : "forma"); }

    const contenido = (ci: Nodo | undefined): { tipo: string; v: Nodo } => { const [id, v] = hijos(es(ci, SEC).v); return { tipo: oid(id), v: es(hijos(es(v, C0).v)[0], id && oid(id) === O.cifrados ? SEC : OCT) }; };
    const fuera = contenido(seguro);
    if (fuera.tipo !== O.datos) throw new No("forma");
    const llaves: { der: Buffer; alias: string | null }[] = [], certs: Buffer[] = [];
    for (const ci of hijos(es(hijos(fuera.v.v)[0], SEC).v)) {
      const c = contenido(ci);
      let bolsas: Buffer;
      if (c.tipo === O.datos) bolsas = c.v.v;
      else if (c.tipo === O.cifrados) {
        const [, info] = hijos(c.v.v), [tipo, alg, ct] = hijos(es(info, SEC).v);
        if (oid(tipo) !== O.datos || !ct || (ct.tag !== 0x80 && ct.tag !== C0)) throw new No("forma");
        bolsas = abrirPbes2(alg, ct.tag === 0x80 ? ct.v : Buffer.concat(hijos(ct.v).map((x) => es(x, OCT).v)), clave);
      } else throw new No("forma");
      for (const bolsa of hijos(es(hijos(bolsas)[0], SEC).v)) {
        const [id, valor, atributos] = hijos(es(bolsa, SEC).v), k = oid(id), dentro = es(valor, C0).v;
        if (k === O.bolsaLlave) llaves.push({ der: dentro, alias: alias(atributos) });
        else if (k === O.bolsaCert) {
          const [tipo, der] = hijos(es(hijos(dentro)[0], SEC).v);
          if (oid(tipo) !== O.x509) throw new No("forma");
          certs.push(es(hijos(es(der, C0).v)[0], OCT).v);
        } else throw new No("entradas"); // una llave sin cifrar, un secreto u otra caja: no es una llave de subida
      }
    }
    if (llaves.length !== 1 || certs.length !== 1) throw new No("entradas");
    if (llaves[0]!.alias !== ALIAS_SUBIDA) throw new No("alias");
    let privada: KeyObject, cert: X509Certificate;
    try { privada = createPrivateKey({ key: llaves[0]!.der, format: "der", type: "pkcs8", passphrase: clave }); } catch { throw new No("clave"); }
    if (privada.asymmetricKeyType !== "rsa" || (privada.asymmetricKeyDetails?.modulusLength ?? 0) < BITS_MIN) throw new No("llave");
    try { cert = new X509Certificate(certs[0]!); } catch { throw new No("certificado"); }
    if (!cert.checkPrivateKey(privada)) throw new No("certificado");
    const desde = Date.parse(cert.validFrom), hasta = Date.parse(cert.validTo);
    if (!(desde <= ahora + 86_400_000) || !(hasta >= ahora + VIGENCIA_MIN_MS)) throw new No("vigencia");
    return { ok: true, sha256: createHash("sha256").update(cert.raw).digest("hex") };
  } catch (e) { return { ok: false, motivo: e instanceof No ? e.motivo : "forma" }; }
}

/* Cada motivo en palabras (lo ve el Admin al subirla y el CI en su registro). */
export const PORQUE_ALMACEN: Record<MotivoAlmacen, { es: string; en: string }> = {
  grande: { es: "El almacén está vacío o pasa de 64 KB.", en: "The keystore is empty or over 64 KB." },
  forma: { es: "No es un almacén PKCS12 de los que hace keytool.", en: "It is not a PKCS12 keystore like the ones keytool makes." },
  clave: { es: "El almacén no abre con la contraseña del servidor.", en: "The keystore does not open with the server’s password." },
  entradas: { es: "El almacén lleva una sola llave con su certificado, y nada más.", en: "The keystore holds a single key with its certificate, and nothing else." },
  alias: { es: "El alias de la llave es «subida».", en: "The key alias is «subida»." },
  llave: { es: "La llave es RSA de 2048 bits o más.", en: "The key is RSA, 2048 bits or more." },
  certificado: { es: "El certificado no es el de esa llave.", en: "The certificate does not match that key." },
  vigencia: { es: "El certificado vence demasiado pronto (mínimo 20 años).", en: "The certificate expires too soon (20 years minimum)." },
};
