// Seguridad · S-47 · Abre una copia conservada aparte (por la entrada) y dice si es la misma: apps/web/lib/cifrado.ts › cifrarAparte, igual aquí para poder
// recuperarla sin la app. Lo usa restaurar-prueba.sh --conservado. Nunca escribe el contenido: solo «igual», o termina en 1.
// Uso: DATOS_SECRET=… node abrir-conservado.mjs <id de la retención> <sha256 esperado> < copia
import { createDecipheriv, createHash, hkdfSync } from "node:crypto";
import { readFileSync } from "node:fs";
const [id, sha] = process.argv.slice(2), b = readFileSync(0), d = process.env.DATOS_SECRET ?? "";
const no = (t) => { console.error(t); process.exit(1); };
if (d.length < 32) no("falta la llave de los datos");
if (!/^[0-9a-f-]{36}$/.test(id ?? "") || !/^[0-9a-f]{64}$/.test(sha ?? "")) no("faltan el id y la huella");
if (b.length < 30 || b[0] !== 1) no("versión desconocida");
const base = createHash("sha256").update(`op_private:${d}`).digest(), llave = Buffer.from(hkdfSync("sha256", base, Buffer.from("tl:conservado:v1"), Buffer.from("S-47"), 32));
try {
  const c = createDecipheriv("aes-256-gcm", llave, b.subarray(1, 13));
  c.setAAD(Buffer.concat([b.subarray(0, 1), Buffer.from(id)]));
  c.setAuthTag(b.subarray(13, 29));
  const claro = Buffer.concat([c.update(b.subarray(29)), c.final()]);
  if (createHash("sha256").update(claro).digest("hex") !== sha) no("no es la misma");
  console.log("igual");
} catch { no("no abre"); }
