# Las cuatro apps, listas para las tiendas (carril Pendientes, paquete 1)

_23 dic 2026. Construye el bloque **8b** (`fase8-apps.md` §3.2 y «8b»), que esperaba el dominio con HTTPS: `pruebas.tolatino.com` ya lo tiene y hoy
`/.well-known/assetlinks.json` responde 404. Suma lo que falta de 8h: L478, L581, L589, L591, L564 y L738 de LAUNCH. Migraciones 0803 (pieza D, hecha) y 0810-0814. Costo
estimado: 1,5 días; no se midió qué parte de los tokens de la semana será._

**Con quién se comparó (BU, de memoria, sin abrir sus páginas):** Uber y DoorDash abren el enlace de un pedido en su app si está instalada y, si no, en
la web, sin pantalla intermedia. Se toma eso: el mismo enlace sirve para los dos. De Uber, además, una app por público (cliente, conductor): cada ruta abre la suya.

## Piezas (en serie: A → B; C y D pueden ir a la vez)

**A · Llavero y tubería (sensible).**
- Tipo nuevo `firebase_android` en el llavero: el `google-services.json` que Firebase entrega. Se revisa al subirlo: JSON, un solo proyecto y los cuatro
  paquetes de `apps.json`; si falta uno, se dice cuál. Si ya hay cuenta de servicio, tiene que ser del mismo proyecto.
- El job de Android recibe **solo los cuatro datos de su app** (`google_app_id`, `gcm_defaultSenderId`, `project_id`, `google_api_key`), nunca el archivo.
  `ci.mjs` escribe `res/values/firebase.xml`. Sin ese dato, la app compila igual y sin avisos.
- Una app compilada sin Firebase se cierra si pide el token. Cada build guarda si lo llevaba (`app_builds.con_firebase`) y `avisosClave` contesta sí solo
  si el build que pregunta lo lleva. Un build desconocido = no.
- La llave de subida: si no existe, el job pide permiso para crearla (`POST /api/tiendas/llave`, mismo OIDC, un jti por pedido). El servidor da el número
  de versión y la contraseña derivada; el job corre `keytool` y la devuelve. Los cuatro jobs salen a la vez: gana uno, con candado, y los demás
  reciben la del ganador. **Nunca reemplaza una viva.**

**B · Enlaces, servidor.**
- `app_signing_certs` (app, sha256, origen `subida` | `play`, alta, retiro; no se borra). La huella de `subida` la anota el servidor al guardar la llave;
  la de `play`, el barrido con `huellaFirmaGoogle` cuando el .aab quede disponible.
- `/.well-known/apple-app-site-association` y `/.well-known/assetlinks.json`: 200, `application/json`, sin redirección, ≤ 128 KB, caché de 5 min, sin
  cookie. Salen de `apps.json`, del Team ID (meta de `apns_key`) y de la tabla. Sin Team ID o sin huellas: documento válido y vacío, no un 404.
- Exclusiones primero: `/admin`, `/api`, `/medios`, `/teselas`, `/.well-known`. Luego Negocios, Repartidor, Puerta y, al final, To'Latino. La
  regla sale de `duenoDe`, no de una lista nueva.
- Origen de las llaves de acceso de Android: se deriva de las mismas huellas. `llaves.activas` **sigue apagado**: encenderlo pide un teléfono real.

**C · Lo nativo y abrir el enlace.**
- `generar.mjs`: `intent-filter` con `autoVerify` por app y dominio asociado en iOS (`applinks:` y `webcredentials:`), con el host del sabor. Sube la versión.
- `appUrlOpen` y el arranque en frío: navega dentro de la cáscara solo a `https`, al host propio y a una ruta de su alcance; lo demás, a la vista del sistema.
- `enlace_app` y `enlace_web` en Analítica: solo familia de ruta y app.
- **Super Admin › Sistema › Apps › Enlaces:** qué se está sirviendo, huellas y «Probar un enlace». Con las piezas que ya usa `SistemaApps.tsx`.

**D · Más de 100 MB.** Cloudflare gratis corta el cuerpo a 100 MB. El video del negocio baja a 95 MB (servidor, nginx y texto) y avisa **antes** de subir.
El tope de los archivos de las tiendas baja a 95 y el CI falla con ese motivo. No se construye la subida por partes: no hay un build real que la pida.

## Reglas, cada una con su prueba

1. Ninguna respuesta del CI, registro ni pantalla lleva el archivo de Firebase entero ni la contraseña del almacén en claro.
2. Con una llave de subida viva, crear otra se rechaza; dos jobs a la vez dejan una sola versión viva.
3. El almacén que devuelve el job se abre con la contraseña derivada y su certificado da la huella que se anota; si no, no se guarda.
4. Los pedidos nuevos pasan por `autenticar()` con todos sus rechazos (rama, entorno, jti repetido, sin HTTPS).
5. `/admin` nunca aparece como ruta que abre una app; `/panel` solo en Negocios.
6. Una huella retirada desaparece de `assetlinks.json`.
7. Un enlace de otro host, con `http` o con usuario en la dirección no navega dentro de la app.
8. Abrir con GET un enlace de un uso no lo gasta (`enlaceUnUsoSinGet`).
9. Un build sin Firebase nunca recibe `fcm: true`.
10. Ver Enlaces pide `apps:ver`.

**Guardianes nuevos, con su «al revés»:** `llaveDeSubidaUnaVez` (2, 3, 4), `firebaseSoloLoDeSuApp` (1, 9), `aasaYAssetlinks` (5, 6), `enlaceUnUsoSinGet` (8).
**Pruebas:** `enl8b` (nueva) y `tien8h` ampliada.
**Queda de fuera, sin poder probarse aquí:** las cuentas de Apple, Google y Firebase; abrir un enlace en un teléfono real; el validador de Google y el de Apple.
**Sube así:** `.github/workflows/tiendas.yml` y `scripts/tiendas/ci.mjs` van solos en su turno; el resto, en otro. El servidor acepta el CI viejo y el nuevo.

## Cambios tras la revisión del plan (23 dic; mandan sobre lo de arriba)

- **Llavero desde el CI:** `store_secrets.uploaded_by` admite nulo y nace `uploaded_ci_run`; un check pide exactamente uno de los dos. La auditoría dice `system`. La
  creación toma el candado del almacén, comprueba y guarda en la misma transacción que sus filas de certificado.
- **El CI solo crea la primera llave.** Si existe cualquier versión anterior, viva o retirada, o si la viva no se puede leer: error, y lo resuelve un Admin. La que sube un
  Admin tiene que abrir con la contraseña derivada.
- **Al recibirla:** el servidor recalcula la versión (409 si cambió), ≤ 64 KB, una sola entrada con llave, alias `subida`, RSA de 2048 o más. Con qué se saca el
  certificado del almacén se decide probándolo en la imagen real, y queda su prueba.
- **Firebase es opcional:** su falta no cuenta como llave que falta ni para la compilación. «Mismo proyecto» se revisa en las dos direcciones.
- **`con_firebase`** se busca por app, plataforma y build, se escribe una sola vez y solo si el servidor entregó el dato a ese trabajo; con el CI viejo, falso.
- **Android no sabe excluir rutas:** To'Latino enumera las familias que abre; Negocios, Repartidor y Puerta usan la ruta exacta y su prefijo con barra.
- **iOS evalúa cada app por su cuenta:** la entrada de To'Latino lleva sus propias exclusiones, cada una como `/x` y `/x/*`: admin, sistema, api, medios, teselas,
  .well-known, _next, assets, fuentes, panel, repartidor y puerta. Las rutas comunes (/entrar, /soporte…) las abre To'Latino en el teléfono; las otras tres, desde dentro.
- **Huellas:** una fila por app, únicas por app, huella y origen, en mayúsculas con «:» al servirlas. Retirar la llave retira sus filas en la misma transacción. La de Play
  la busca un barrido que reintenta mientras falte.
- **Llaves de acceso:** su origen de Android sale solo de la huella `play`, y solo con `llaves.activas`.
- **`/.well-known/`** no pasa por el middleware, no deja cookie, y contesta un documento válido y vacío sin Team ID (`^[A-Z0-9]{10}$`) o sin huellas.
- **Arranque en frío:** el enlace se consume una vez. La dirección se valida ya normalizada: puerto, `/\`, `%2F` y `..`.
- **Un enlace de un uso** no se gasta al abrirse en la app. Un build que se queda en `compilando` vence.
- **CI (su turno, solo):** `ci.mjs` mira el tamaño antes de subir.
- **Fuera de este paquete, dicho aquí:** el `return_url` de Stripe Connect (es de cobro), la regla de Cloudflare para `/.well-known/*` (va con la preparación del dominio)
  y las pruebas en emulador.
