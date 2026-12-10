import "server-only";

/* Entorno y candados. Si algo de aquí está mal configurado, la app NO arranca (mejor caída que insegura).
   10 dic (LAUNCH «TOLATINO_ENTORNO sin valor cae a "local"») · LA lectura de TOLATINO_ENTORNO: nadie más la lee (guardián entornoUnaLectura; solo se
   admite fuera de aquí la comparación que falla cerrada, «=== "pruebas"», en lib/origen-pruebas.ts, lib/db.ts y el middleware). Falla CERRADA:
   - «pruebas», «produccion» y «ensayo» son los valores de un servidor. «ensayo» (infra/ensayo, el ensayo de producción en máquinas desechables) se
     comporta como producción: es su mismo paquete y ahí no existen simuladores ni el modo pruebas; su nombre se ve en /api/salud (ENTORNO_NOMBRE).
   - Sin valor (o «local») solo es «local» fuera de un servidor construido: el servidor de desarrollo (next dev) y las pruebas de Node que cargan lib/.
   - En un servidor construido (NODE_ENV=production: next start, la imagen) sin valor, con «local» o con uno que no se conoce, es PRODUCCIÓN (ningún
     simulador, ningún atajo) y además la app se niega a arrancar (exigirEntorno, en instrumentation.ts › register).
   - Mientras `next build` arma la app (NEXT_PHASE=phase-production-build) no se sirve nada: «local», como siempre (la misma imagen sirve al sandbox y a
     producción; el entorno se lee al arrancar). Lo que una página decide por el entorno es dinámico (robots.ts: force-dynamic). */
export type Entorno = "pruebas" | "produccion" | "local";
export type EntornoNombre = Entorno | "ensayo";
const DE_SERVIDOR: Record<string, Entorno> = { pruebas: "pruebas", produccion: "produccion", ensayo: "produccion" };

export function entornoDe(valor: string | undefined, nodeEnv: string | undefined, fase: string | undefined): { entorno: Entorno; nombre: EntornoNombre; problema: string | null } {
  const v = String(valor ?? "").trim();
  if (Object.prototype.hasOwnProperty.call(DE_SERVIDOR, v)) return { entorno: DE_SERVIDOR[v]!, nombre: v as EntornoNombre, problema: null };
  if (fase === "phase-production-build") return { entorno: "local", nombre: "local", problema: null };
  if (nodeEnv !== "production" && (v === "" || v === "local")) return { entorno: "local", nombre: "local", problema: null };
  return {
    entorno: "produccion", nombre: "produccion",
    problema: v === "" ? "TOLATINO_ENTORNO sin valor en un servidor" : `TOLATINO_ENTORNO=«${v.slice(0, 20)}» no es un entorno de servidor (pruebas, produccion o ensayo)`,
  };
}
const leer = () => entornoDe(process.env.TOLATINO_ENTORNO, process.env.NODE_ENV, process.env.NEXT_PHASE);

/* El entorno al leerlo AHORA (las pruebas de Node cambian la variable entre casos); ENTORNO es el del arranque del proceso. */
export function entornoActual(): Entorno { return leer().entorno; }
export const ENTORNO: Entorno = entornoActual();
export const ENTORNO_NOMBRE: EntornoNombre = leer().nombre;

/* El candado de arranque: un servidor sin un entorno conocido no arranca. Lo llama instrumentation.ts › register, antes que nada. */
export function exigirEntorno(): void {
  const r = leer();
  if (r.problema) throw new Error(`CANDADO: ${r.problema}. La app no arranca: se trataría como producción sin saberlo.`);
}

/* Cómo se entrega el código de entrada (decisión E2). «pruebas» = se muestra en pantalla; solo fuera de producción. */
export type ModoSms = "pruebas" | "telnyx";
export const MODO_SMS: ModoSms = (process.env.TOLATINO_SMS_MODO as ModoSms) || "pruebas";
if (ENTORNO === "produccion" && MODO_SMS === "pruebas") {
  throw new Error("CANDADO: el modo pruebas del código de entrada no puede existir en producción.");
}

export function secretoAuth(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (ENTORNO === "local") return "solo-local-nunca-en-servidor-0123456789abcdef"; // GUARDIAN-OK: solo dev local
    throw new Error("Falta AUTH_SECRET (mínimo 32 caracteres)");
  }
  return s;
}
