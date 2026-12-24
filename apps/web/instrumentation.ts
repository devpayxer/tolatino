/* 9f-3 · Al arrancar el proceso, lo editado de los textos de las pantallas (lib/cms.ts › edicionesE2) queda cargado antes de la primera página: dosIdiomas
   (lib/dos-idiomas.ts) lo ve desde la primera respuesta, en cualquier capa. Espera 3 s como mucho: sin base, la app arranca igual con el texto del código. */
export async function register() {
  /* 10 dic (LAUNCH «TOLATINO_ENTORNO sin valor cae a "local"») · El candado de arranque, ANTES que nada: un servidor sin un entorno
     conocido (pruebas, produccion o ensayo) no arranca; el proceso sale con el motivo (lib/entorno.ts › exigirEntorno). Guardián entornoUnaLectura. */
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    try { (await import("./lib/entorno")).exigirEntorno(); } catch (e) { console.error(String((e as Error)?.message ?? e)); process.exit(1); }
  }
  // Seguridad · S-75 · Lo que el proceso anota en su salida, con el motivo y sin los valores (lib/errores/salida.ts), desde antes de la primera consulta.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") (await import("./lib/errores/salida")).ponerSalida();
  // Seguridad · S-03 · En producción, sin la llave que firma quién pide (DB_ACCESO_LLAVE; lib/acceso-db.ts) la app no arranca.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    try {
      if ((await import("./lib/entorno")).entornoActual() === "produccion" && !/^[0-9a-f]{64,128}$/i.test(process.env.DB_ACCESO_LLAVE ?? "")) throw new Error("CANDADO: falta DB_ACCESO_LLAVE (la llave que firma quién pide para la base). La app no arranca.");
    } catch (e) { console.error(String((e as Error)?.message ?? e)); process.exit(1); }
  }
  // Misma forma que onRequestError: la condición con NEXT_RUNTIME la resuelve Next al compilar y el borde no arrastra la base.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build" && !!process.env.DATABASE_URL) {
    try {
      const { edicionesE2 } = await import("./lib/cms");
      // 23 nov · Las llaves de los proveedores que viven en el llavero (lib/llaves-proveedores.ts) quedan en memoria antes de la primera petición: los
      // «¿hay proveedor?» síncronos (pasarela, SMS, correo, El Compa) las ven desde el principio. Mismo tope de 3 s; sin base, el respaldo es el entorno.
      const { prepararLlaves } = await import("./lib/llaves-proveedores");
      await Promise.race([Promise.all([edicionesE2(), prepararLlaves()]), new Promise((r) => { const t = setTimeout(r, 3000); (t as unknown as { unref?: () => void }).unref?.(); })]);
    } catch {
      /* la primera página la vuelve a pedir */
    }
  }
}

/* 9j · Los errores del SERVIDOR (fase9-apertura.md §4 9j; 8f ya junta los de la web y las apps): Next llama a onRequestError cuando una página, una
   acción o una ruta se cae. Va a lib/errores/ingesta.ts (recibirErrorServidor): tapado (teléfonos, correos, tarjetas, valores entre comillas), con
   su huella y agrupado, en las mismas tablas que los demás (kind «servidor»). Sistema › Salud y Sistema › Apps › Salud los muestran; «Errores en
   vivo» avisa a los Admins. Nada de aquí puede tumbar la respuesta: si guardar falla, se ignora. Solo en el proceso de Node: la condición con
   NEXT_RUNTIME es la que Next resuelve al compilar, así el borde (middleware) no arrastra la base. */
export async function onRequestError(err: unknown, request: { path: string }) {
  if ((err as { digest?: unknown } | null)?.digest === "TL_SESION_TERMINO") return; // ADM-11 · una sesión que venció no es un fallo del servidor (lib/sesion-termino.ts)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { recibirErrorServidor } = await import("./lib/errores/ingesta");
      await recibirErrorServidor(err, typeof request?.path === "string" ? request.path.slice(0, 300) : null);
    } catch {
      /* sin base o con el tope lleno: el error ya salió en el registro del proceso */
    }
  }
}
