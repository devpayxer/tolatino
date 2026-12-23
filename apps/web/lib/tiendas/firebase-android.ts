import { DEF_APPS, type ClaveApp } from "../app-nativa-comun";

/* Apps listas para tiendas, pieza A · El google-services.json que entrega Firebase (tipo `firebase_android` del llavero), revisado al subirlo: JSON, un
   solo proyecto y los cuatro paquetes de apps.json, cada uno una vez. El archivo se queda cifrado en el servidor: el trabajo de Android de una app recibe
   SOLO sus cuatro datos (los que Firebase espera en res/values), nunca el archivo ni los de otra app. Sin la base ni secretos: lo prueba
   pruebas/unidad/apps-tiendas.test.mjs. */
export const DATOS_FIREBASE = ["google_app_id", "gcm_defaultSenderId", "project_id", "google_api_key"] as const;
export type DatosFirebase = Record<(typeof DATOS_FIREBASE)[number], string>;
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

export function revisarFirebase(b: Buffer): { ok: true; proyecto: string; apps: Record<ClaveApp, DatosFirebase> } | { ok: false; msg: Bi } {
  let j: unknown;
  try { j = JSON.parse(b.toString("utf8")); } catch { return no("No es un archivo JSON válido.", "It is not a valid JSON file."); }
  const r = obj(j), info = obj(r.project_info), proyecto = info.project_id, numero = info.project_number, clientes = lista(r.client);
  if (r.type === "service_account") return no("Eso es la cuenta de servicio de Firebase: aquí va el google-services.json de las apps de Android.", "That is the Firebase service account: the Android apps’ google-services.json goes here.");
  if (typeof proyecto !== "string" || !/^[a-z][a-z0-9-]{4,29}$/.test(proyecto) || typeof numero !== "string" || !/^\d{6,20}$/.test(numero) || !clientes.length)
    return no("No es el google-services.json de Firebase (faltan project_info o client).", "It is not Firebase’s google-services.json (project_info or client is missing).");
  const apps = {} as Record<ClaveApp, DatosFirebase>, faltan: string[] = [];
  for (const a of DEF_APPS) {
    const suyos = clientes.map(obj).filter((c) => obj(obj(c.client_info).android_client_info).package_name === a.android);
    if (!suyos.length) { faltan.push(a.android); continue; }
    const c = suyos[0]!, id = obj(c.client_info).mobilesdk_app_id, llave = obj(lista(c.api_key)[0]).current_key;
    if (suyos.length > 1) return no(`El paquete ${a.android} está más de una vez en el archivo.`, `The package ${a.android} is in the file more than once.`);
    if (typeof id !== "string" || !/^1:\d{6,20}:android:[0-9a-f]{8,64}$/.test(id) || typeof llave !== "string" || !/^[A-Za-z0-9_.-]{20,200}$/.test(llave))
      return no(`A ${a.android} le faltan datos en el archivo: bájalo otra vez de Firebase.`, `${a.android} has missing data in the file: download it from Firebase again.`);
    if (id.split(":")[1] !== numero) return no(`El archivo mezcla dos proyectos de Firebase (${a.android} es de otro).`, `The file mixes two Firebase projects (${a.android} is from another one).`);
    apps[a.key] = { google_app_id: id, gcm_defaultSenderId: numero, project_id: proyecto, google_api_key: llave };
  }
  if (faltan.length) return no(`Falta en Firebase: ${faltan.join(", ")}. Agrega esa app de Android al proyecto y baja el archivo otra vez.`, `Missing in Firebase: ${faltan.join(", ")}. Add that Android app to the project and download the file again.`);
  return { ok: true, proyecto, apps };
}
