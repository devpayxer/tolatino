import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { llaveDerivada } from "./cifrado";
import { esNumeroDeAlgo } from "./numero-de-algo";

/* 24 dic (S-75) · Lo que alguien busca (un nombre, un teléfono, un correo) no va en la dirección: las direcciones quedan en registros y en el historial del navegador.
   La UNA forma de todos los buscadores del Super Admin y del panel: la pantalla manda lo escrito en el cuerpo (app/_buscar/acciones.ts llaveBusqueda) y recibe una llave corta
   (?b=…) que solo el servidor sabe abrir, solo para esa cuenta y por 12 horas. Recargar, volver atrás y pasar de página conservan la búsqueda, porque la llave la lleva dentro
   (AES-256-GCM con una llave derivada por persona): no se guarda nada en la base. Va rellena a un largo fijo: tampoco dice cuánto se escribió.
   Un enlace con el número de una operación o de un caso sí puede ir en ?q= (no es un dato de nadie). Guardián busquedaSinDecirla. */
const HORAS = 12, LARGO = 240, FORMA = /^[A-Za-z0-9_-]{40,900}$/;
const llave = (uid: string) => llaveDerivada("busqueda", uid);

export function sellarBusqueda(texto: string, uid: string): string {
  let t = texto.trim().slice(0, LARGO);
  while (Buffer.byteLength(t) > LARGO) t = t.slice(0, -1);
  const claro = Buffer.alloc(4 + 2 + LARGO), n = Buffer.byteLength(t);
  claro.writeUInt32BE(Math.floor(Date.now() / 1000) + HORAS * 3600, 0); claro.writeUInt16BE(n, 4); claro.write(t, 6);
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", llave(uid), iv), ct = Buffer.concat([c.update(claro), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url");
}
/* Lo buscado, o null si la llave no es suya, cambió o caducó. */
export function abrirBusqueda(b: string, uid: string): string | null {
  if (!FORMA.test(b)) return null;
  const x = Buffer.from(b, "base64url");
  if (x.length !== 12 + 16 + 6 + LARGO) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", llave(uid), x.subarray(0, 12)); d.setAuthTag(x.subarray(12, 28));
    const claro = Buffer.concat([d.update(x.subarray(28)), d.final()]);
    return claro.readUInt32BE(0) * 1000 < Date.now() ? null : claro.subarray(6, 6 + Math.min(LARGO, claro.readUInt16BE(4))).toString("utf8");
  } catch { return null; }
}

type Sp = Record<string, string | undefined>;
/* Los filtros de la dirección con lo buscado ya abierto en `campo`. Para una acción (exportar), que no puede mandar a otra dirección.
   null: la llave venció o no es suya. Quien llama lo dice y no sigue: sin lo buscado saldría la lista entera. */
export function filtrosConBusqueda(sp: Sp, uid: string, campo = "q"): Sp | null {
  const { b, ...r } = sp;
  if (typeof b === "string" && b) { const v = abrirBusqueda(b, uid); return v === null ? null : { ...r, [campo]: v }; }
  return typeof r[campo] === "string" && !esNumeroDeAlgo(r[campo]!.trim()) ? { ...r, [campo]: undefined } : r;
}
export const BUSQUEDA_VENCIDA = { es: "Tu búsqueda venció. Vuelve a buscar y exporta otra vez.", en: "Your search expired. Search again and export once more." };
/* Lo mismo para una página: un enlace viejo con lo buscado a la vista cambia solo a su llave (la dirección de antes no queda en el historial); una llave vencida o ajena se
   quita y la pantalla lo dice (?bv=1 · app/_buscar/AvisoBusqueda.tsx). */
export function conBusqueda(ruta: string, sp: Sp, uid: string, campo = "q"): Sp {
  const v = sp[campo], f = filtrosConBusqueda(sp, uid, campo);
  if (!f) {
    const u = new URLSearchParams(); for (const [k, x] of Object.entries(sp)) if (typeof x === "string" && k !== campo && k !== "b" && k !== "antes") u.set(k, x);
    u.set("bv", "1"); redirect(`${ruta}?${u}`);
  }
  if (!sp.b && typeof v === "string" && v.trim() && !esNumeroDeAlgo(v.trim())) {
    const u = new URLSearchParams(); for (const [k, x] of Object.entries(sp)) if (typeof x === "string" && k !== campo) u.set(k, x);
    u.set("b", sellarBusqueda(v, uid)); redirect(`${ruta}?${u}`);
  }
  return f;
}
