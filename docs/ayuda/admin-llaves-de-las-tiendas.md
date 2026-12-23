# Super Admin: Llaves de las tiendas · Super Admin: Store keys

_Pantallas: **Super Admin › Sistema › Integraciones** (`/admin/sistema/integraciones`; la lista «Llaves de las tiendas»; subir, reemplazar,
comprobar y retirar) y su pestaña **Proveedores** (`/admin/sistema/integraciones?tab=proveedores`; poner, rotar, probar y retirar las llaves de
Stripe, Telnyx, WhatsApp, Amazon SES, Anthropic, Cloudflare y DoorDash Drive). Teléfono y escritorio. Ver y cambiar: **solo un Admin**. Versión: 11 dic 2026. Audiencia:
equipo. Tema: equipo._

## Qué hace
- Guarda las **llaves que Apple y Google entregan solo al dueño de la cuenta**: la llave de la API de App Store Connect, la llave de avisos de
  Apple (APNs), las cuentas de servicio de Firebase, Google Play y Google Wallet, la llave de subida de Android y los certificados de Apple
  (distribución y Apple Wallet), y el **token de GitHub** con el que se pide un build (un archivo .txt de una línea). Diez tipos; una viva por
  tipo.
- **La llave de subida de Android no hace falta subirla:** la primera la crea el propio build y se guarda sola aquí (la fila dice «la creó el CI»). Con
  una ya guardada no crea otra; si se retira, la siguiente la decide un Admin.
- **Firebase lleva dos archivos, del mismo proyecto:** la cuenta de servicio (manda los avisos) y el **google-services.json** (para que las apps de
  Android los reciban). El segundo es opcional: sin él las apps se compilan igual, sin avisos.
- **El certificado de Apple Wallet no se sube como .p12:** su llave **nace en el servidor**. En Integraciones › **Wallet** se genera la
  solicitud (CSR), se baja y se sube a developer.apple.com; el .cer que da Apple se sube aquí y el servidor lo junta con su llave y el
  intermedio de Apple (lo comprueba: si el .cer no es de esa solicitud, no entra). Vence cada año: aviso al equipo 30 días antes. Ver
  `admin-eventos-y-boletos` (Wallet). La cuenta de Google Wallet se sube con el **ID del emisor**.
- Cada archivo se **cifra en el servidor** con la llave de los secretos del entorno (nunca en el repositorio, que es público, ni en GitHub).
  Después solo se ve su **huella** (SHA-256), quién la subió, cuándo, cuándo vence, sus datos públicos (el id de la llave, el Team ID, el correo
  de la cuenta de servicio) y cuántas veces se leyó. **El contenido no se vuelve a mostrar nunca**, a nadie.
- Cada lectura queda anotada (la del servidor y la del CI de las tiendas), y no se puede borrar. Debajo de las llaves, **LECTURAS DEL CI**: qué
  llave leyó el build, con su número de corrida (run) y su commit; e **INTENTOS DE LA TUBERÍA**: cada vez que alguien se presentó como el CI,
  si entró o por qué se rechazó (otro repositorio, otra rama, token repetido, llegó sin HTTPS…). El CI nunca guarda una llave: se identifica
  con el token de GitHub de ese momento (ver «Super Admin: la tubería de las apps»).

## Cómo se usa
1. En la fila del tipo, **Subir archivo** (o **Reemplazar** si ya hay una).
2. **Mandar el código**: te llega un código de 6 números al teléfono de tu cuenta de Admin (se vuelve a pedir aunque ya hayas entrado).
3. Escribe el código, los datos que pida ese tipo (Team ID de Apple, Issuer ID de App Store Connect), si quieres
   la fecha de vencimiento, y el **motivo**.
4. **Elegir el archivo** (desde Archivos o Descargas del teléfono) y **Guardar en el llavero**. Sale «Guardada · SHA-256 …».
- **Comprobar**: el servidor abre el sobre y compara la huella; dice si está bien (queda anotado como una lectura).
- **Retirar**: con motivo; deja de usarse al instante y el registro queda.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Código equivocado | «El código no es correcto.» No se guarda nada. Pasados los intentos: «Demasiados intentos: pide otro código.» |
| Código vencido (10 minutos) | «El código venció: pide otro.» |
| Pedir otro código muy seguido | «Espera 30 s para pedir otro código.» |
| Un archivo que no es de ese tipo | Por ejemplo «No es una llave .p8 de Apple» o «No es una cuenta de servicio de Google». No se guarda y no se repite su contenido. |
| Un google-services.json sin una de las cuatro apps | «Falta en Firebase: com.tolatino…»: agrega esa app de Android al proyecto y baja el archivo otra vez. |
| Los dos archivos de Firebase de proyectos distintos | «Es de otro proyecto de Firebase…» No se guarda. Si cambiaste de proyecto, retira primero el que ya está. |
| Subir a mano una llave de subida de Android | Solo entra si abre con la contraseña del servidor, con una sola llave de alias «subida»; si no, dice por qué. |
| Más de 64 KB | «El archivo es demasiado grande (64 KB).» |
| Ya había una del mismo tipo | La nueva queda viva y la anterior se retira sola con «Reemplazada por la versión N». |
| Falta la llave del llavero en el servidor | Arriba sale en rojo y no se guarda ninguna llave. |
| Soporte, Finanzas o cualquier otro rol | No ven la sección; si intentan subir o pedir el código, el servidor contesta 403. |

## Preguntas frecuentes
- **¿Puedo descargar una llave que subí?** No. Nadie puede: solo el servidor la lee para lo que la necesita, y cada lectura queda anotada.
- **¿Qué hago si una llave se filtró o Apple / Google la revocó?** **Retirar** con el motivo «La llave se filtró o se revocó…», genera una
  nueva en la consola de Apple o Google y súbela aquí.
- **¿Por qué me vuelve a pedir el código?** Porque una llave de tienda da acceso a publicar apps: se confirma que eres tú en ese momento.
- **¿Dónde está cifrada?** En la base del servidor, en un sobre: una llave al azar cifra el archivo y esa llave va cifrada con la del entorno.

## Las llaves de los proveedores (pestaña Proveedores)
- **Qué son:** las llaves con las que el servidor cobra con tarjeta (Stripe), manda los SMS y el código para entrar (Telnyx), habla por WhatsApp
  (Meta), manda y recibe correo (Amazon SES y su tema de SNS), usa El Compa (Anthropic) y le pide a Cloudflare que suelte las fotos borradas
  (Cloudflare: el token con solo el permiso «Cache Purge» de la zona y el ID de la zona; sin ellos las fotos borradas esperan en Sistema › Salud).
  DoorDash Drive (entregas de respaldo, BN): el ID del desarrollador, el ID de la llave y el secreto de firma, que firman juntos cada llamada,
  y la clave de los avisos (el texto que DoorDash manda con cada aviso de una entrega). **La clave de los avisos no se pega:** en el grupo de
  DoorDash, **Generar la clave de los avisos** → el código a tu teléfono → el servidor la crea al azar, la guarda y te la enseña **una sola vez**
  para que la pongas igual en el portal de DoorDash (Webhooks › Authorization). Generar otra reemplaza la anterior al instante.
  **Las tres de la llave de DoorDash llevan su modo:** al pegarlas eliges **¿De dónde es la llave?** (Sandbox o Producción). DoorDash no las
  distingue por la forma, así que lo declaras tú: en el sandbox de To'Latino solo entra la del **sandbox** de DoorDash y en producción solo la de
  **producción**; sin elegir, no se guarda. Si las del servidor son del otro entorno, DoorDash queda apagado y **Probar** dice «La llave de DoorDash es del otro entorno».
  Veintidós, agrupadas por proveedor. **No son archivos: se pegan.** Las pones tú, desde tu teléfono; nunca pasan por el chat ni por Claude.
- **Cómo se pone una:** en su fila, **Poner la llave** (o **Rotar** si ya hay una) → **Mandar el código** (6 números a tu teléfono) → escribe el
  código → **pega la llave** (el campo no muestra lo que pegas; abajo dice cuántos caracteres llegaron) → el **motivo** → **Guardar en el llavero**.
  Sale «… versión N guardada · SHA-256 …». La llave se cifra en el servidor y **no se vuelve a mostrar**: solo su huella corta, la versión, quién y
  cuándo. En Stripe se ve además si es **real** o **de prueba**.
- **Probar:** llama al proveedor con la lectura más barata que no manda nada (Stripe: el saldo; Telnyx: el saldo; WhatsApp: la cuenta de negocio
  con el token; Amazon SES: la cuenta, con las dos llaves; Anthropic: la lista de modelos; Cloudflare: el token y la zona juntos, pidiéndole soltar
  una dirección que no existe; DoorDash: las tres de la llave juntas, leyendo una entrega que no existe, sin crear ni cobrar nada) y dice si sirve
  (DoorDash tiene su tope propio: 5 pruebas por minuto y después «Demasiadas pruebas seguidas: espera un minuto»; si DoorDash contesta «demasiadas», las entregas
  también esperan un minuto). En DoorDash una sola pulsación anota a las tres, cada una con su huella; si falta alguna, dice que hacen falta las tres de la llave. Queda anotado (qué llave por su huella,
  si sirvió, quién y cuándo; nunca la llave). Las dos firmas de los avisos de Stripe: su endpoint en Stripe (existe, encendido, sus eventos). Las que **no se prueban** con una llamada: la llave pública de Stripe, la
  llave pública de los avisos de Telnyx, el número que manda los SMS, el secreto de la app y la palabra de verificación de WhatsApp, el tema de
  SNS y la clave de los avisos de DoorDash: se comprueban solas con el primer aviso que llega.
- **Rotar:** pon la nueva; la anterior queda retirada sola («Reemplazada por la versión N») y el registro de las dos queda. El servidor usa la nueva
  **al instante**, en todos sus procesos.
- **Retirar:** con motivo. El servidor deja de usarla al instante. Si era la única de ese proveedor, lo que la usa se apaga con cuidado: la tarjeta
  queda apagada, los SMS esperan «sin proveedor» y se mandan cuando vuelva una llave, El Compa contesta con sus reglas fijas.
- **«ENTORNO»:** esa llave llega también por el entorno del servidor (el sobre sellado de respaldo). Mientras exista, el servidor usa **esa** y
  no la del llavero; la pantalla lo dice. Para que mande la del llavero, Claude quita la del entorno en el siguiente despliegue.
- **En producción, Telnyx va primero:** el código para entrar (y el de confirmar una llave) sale por SMS. Las llaves de Telnyx del primer día
  llegan por el sobre sellado; desde ahí, las demás se ponen aquí.
- **Sistema › Salud** dice, por proveedor, cuántas llaves tiene, de dónde las toma el servidor y su última prueba. **Lo que te toca** marca solo los
  pasos 9-1.x cuando sus llaves están y la prueba de la que se usa hoy salió bien.

### Los dos endpoints de Stripe (las dos firmas de los avisos)
Stripe avisa por **dos endpoints**, cada uno con **su propio secreto de firma**: el de **tu cuenta** (los cobros, devoluciones y disputas) y el de
**«Connected accounts»** (las cuentas de cobro de los negocios, organizadores y repartidores, y sus pagos al banco). Lo más fácil: **Conectar los avisos de Stripe** (en la fila de Stripe) los crea y guarda las dos firmas sola; esto es a mano. Por eso Stripe tiene **cuatro**
llaves aquí y Sistema › Salud solo lo da por **COMPLETO** con las dos firmas, y distintas. En **modo prueba** (el sandbox), desde el teléfono:
1. En Stripe, con **Test mode** encendido: **Developers › Webhooks › Add endpoint**.
2. **Endpoint de tu cuenta:** «Listen to: Events on your account». Dirección `https://pruebas.tolatino.com/api/stripe/webhook`. Eventos (exactos):
   `payment_intent.succeeded`, `payment_intent.canceled`, `payment_intent.amount_capturable_updated`, `charge.refunded`, `charge.refund.updated`,
   `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`. Guárdalo, abre **Signing secret › Reveal** y cópialo (empieza con
   `whsec_`). Aquí, en **Stripe · firma de los avisos de la plataforma (webhook)** → Poner la llave.
3. **Endpoint de las cuentas conectadas:** otra vez **Add endpoint**, «Listen to: Events on **Connected accounts**». La **misma** dirección. Eventos
   (exactos): `account.updated`, `payout.created`, `payout.updated`, `payout.paid`, `payout.failed`, `payout.canceled`. Copia **su** Signing secret
   (también `whsec_`, pero otro) y pégalo en **Stripe · firma de los avisos de las cuentas conectadas (Connect)**.
4. Toca **Probar** en cada firma: comprueba en Stripe que SU endpoint existe, está encendido, apunta a esta dirección y escucha exactamente sus
   eventos (y, en la de Connect, que Connect está activado). La firma misma no tiene una lectura que la use: se comprueba con el primer aviso
   firmado (en Stripe, cada endpoint muestra sus entregas y si respondimos 200). **Sistema › Salud** dice **4 de 4 llaves**, **COMPLETO** y «los
   dos endpoints de los avisos, comprobados».

**Conectar los avisos de Stripe** (el botón de la fila de Stripe, con la llave secreta ya puesta): el mismo código al teléfono que poner una llave; el
servidor crea en Stripe los dos endpoints con estos eventos exactos (o reusa los que ya tiene, y les corrige los eventos o los enciende), guarda
las dos firmas en el llavero (cifradas, con versión, quién y cuándo; nunca se ven) y dice si Connect está activado. Stripe solo entrega la firma al
CREAR un endpoint (no hay manera de leerla ni de rotarla por la API): si hay un endpoint con esta dirección cuya firma no está en el llavero, crea
otro y **apaga** el viejo (no lo borra). Dos toques a la vez no crean cuatro: van en fila. En el sandbox solo funciona con una llave de PRUEBA, y
siempre necesita la dirección pública del servidor (TOLATINO_URL). Si una de las dos firmas viene del **entorno del servidor** (sus secretos), no
toca nada y lo dice: un endpoint nuevo quedaría tapado por ella y apagar el viejo cortaría los avisos que hoy funcionan. Quítala de ahí para que la
maneje el llavero, o déjala como está. Todo esto se mira antes de gastar el código.

| Caso | Qué pasa |
|---|---|
| Falta la firma de Connect | Los avisos de las cuentas conectadas se rechazan (Stripe los reintenta 3 días). Salud: «falta la firma de las cuentas conectadas: sus avisos se rechazan». Al pegarla, entran los reintentos. |
| Pegaste las dos al revés | Cada aviso trae (o no) la cuenta conectada: el webhook ve que no cuadra con la firma, lo rechaza y lo anota. Salud: «N avisos con la firma cruzada en 7 días» y REVISAR. Pega cada una en su fila. |
| Pegaste la misma en las dos filas | No se guarda: «La firma de los avisos de la plataforma y la de las cuentas conectadas tienen que ser distintas…» (antes de gastar el código). |
| Conectar con una firma que viene del entorno del servidor | «No se conectó nada: … viene del entorno del servidor (sus secretos)…». No se crea ni se apaga ningún endpoint y el código no se gasta. |
| Rotaste el secreto en Stripe («Roll secret») | Pega el nuevo en su fila (Rotar): el anterior queda retirado y un aviso firmado con él se rechaza. Stripe firma con los dos el tiempo que elijas: pega el nuevo antes de que venza el viejo. |

| Caso | Qué pasa |
|---|---|
| La llave no tiene la forma de ese tipo | Por ejemplo «No es una llave de la API de Telnyx (empieza con KEY).» No se guarda y no se repite lo pegado. |
| Lleva espacios o saltos de línea | «La llave no lleva espacios ni saltos de línea: cópiala otra vez, completa.» |
| Una llave **de prueba** de Stripe en producción | «Es una llave de PRUEBA de Stripe: en producción va la real (live).» No se guarda. |
| Una llave **real** de Stripe en el sandbox | «Es una llave REAL de Stripe: en el sandbox va la de prueba (test).» No se guarda. |
| Probar: el proveedor no la acepta | «El proveedor no aceptó la llave: está revocada o se copió mal.» La fila dice REVISAR. |
| Probar: no tiene permiso | «La llave entra, pero no tiene permiso para esa lectura.» Revisa sus permisos en el proveedor. |
| Probar: el proveedor no contesta | «El proveedor no contestó. Prueba otra vez en un momento.» |
| Probar el ID de WhatsApp sin el token (o al revés) | Pide la otra: se prueban juntas. Lo mismo con las dos llaves de Amazon SES. |
| En producción, la página sin HTTPS | «Las llaves solo se guardan por HTTPS.» No se guarda nada. |
| Soporte, Finanzas o cualquier otro rol | No ven la sección; si intentan guardar o probar, el servidor contesta que no. |

- **¿Puedo ver una llave que puse?** No. Nadie puede. Si dudas de cuál está, compara la huella corta con la del sitio del proveedor (si la muestra)
  o pon otra.
- **¿Por qué no la mando por el chat a Claude?** Porque el chat no es un lugar para secretos. Aquí se cifra en el servidor y solo el servidor la usa.
- **Probé y dice que sirve, ¿ya está en uso?** Sí: «Probar» usa exactamente la llave que el servidor usa en ese momento.

## English

### What it does
- Keeps the **keys that Apple and Google give only to the account owner**: the App Store Connect API key, the Apple push key (APNs), the service
  accounts for Firebase, Google Play and Google Wallet, the Android upload key and the Apple certificates (distribution and Apple Wallet), and
  the **GitHub token** used to request a build (a one-line .txt file). Ten kinds; one live per kind.
- **You do not need to upload the Android upload key:** the build itself creates the first one and it is saved here on its own (the row says «created
  by CI»). With one already saved it does not create another; if it is withdrawn, an Admin decides on the next one.
- **Firebase takes two files, from the same project:** the service account (it sends the notifications) and **google-services.json** (so the Android
  apps receive them). The second is optional: without it the apps still build, without notifications.
- **The Apple Wallet certificate is not uploaded as a .p12:** its key is **born on the server**. In Integrations › **Wallet** you generate the
  request (CSR), download it and upload it to developer.apple.com; the .cer Apple gives you is uploaded here and the server joins it with its
  key and Apple's intermediate certificate (it checks this: if the .cer is not from that request, it is not accepted). It expires every year:
  the team is warned 30 days before. See `admin-eventos-y-boletos` (Wallet). The Google Wallet account is uploaded with the **issuer ID**.
- Each file is **encrypted on the server** with the key from the environment secrets (never in the repository, which is public, nor in GitHub).
  Afterwards you only see its **fingerprint** (SHA-256), who uploaded it, when, when it expires, its public data (the key id, the Team ID, the
  service account email) and how many times it was read. **The content is never shown again**, to anyone.
- Every read is logged (the server's and the store CI's) and cannot be deleted. Below the keys, **CI READS**: which key the build read, with its
  run number and its commit; and **PIPELINE ATTEMPTS**: every time someone presented themselves as the CI, whether it got in or why it was
  rejected (another repository, another branch, a repeated token, it arrived without HTTPS…). The CI never stores a key: it identifies itself
  with the GitHub token of that moment (see «Super Admin: the apps pipeline»).

### How to use it
1. On the row of the kind, **Upload file** (or **Replace** if one already exists).
2. **Send the code**: a 6-digit code arrives on the phone of your Admin account (it is asked again even if you already signed in).
3. Type the code, the data that kind asks for (Apple Team ID, App Store Connect Issuer ID), the expiry date if you want, and
   the **reason**.
4. **Choose the file** (from Files or Downloads on the phone) and **Save to the keychain**. You see «Saved · SHA-256 …».
- **Check**: the server opens the envelope and compares the fingerprint; it tells you if it is fine (logged as a read).
- **Retire**: with a reason; it stops being used at once and the record stays.

### What happens in each case
| Case | What happens |
|---|---|
| Wrong code | «The code is not correct.» Nothing is saved. After too many tries: «Too many attempts: ask for another code.» |
| Expired code (10 minutes) | «The code expired: ask for another.» |
| Asking for another code too soon | «Wait 30 s to ask for another code.» |
| A file that is not that kind | For example «Not an Apple .p8 key» or «Not a Google service account». It is not saved and its content is not echoed. |
| A google-services.json missing one of the four apps | «Missing in Firebase: com.tolatino…»: add that Android app to the project and download the file again. |
| The two Firebase files from different projects | «It is from another Firebase project…» It is not saved. If you changed projects, withdraw the one already there first. |
| Uploading an Android upload key by hand | It only gets in if it opens with the server's password and holds a single key with the alias «subida»; if not, it says why. |
| Over 64 KB | «The file is too large (64 KB).» |
| One of the same kind already existed | The new one is live and the old one is retired on its own with «Replaced by version N». |
| The keychain key is missing on the server | It shows in red at the top and no key is saved. |
| Support, Finance or any other role | They do not see the section; if they try to upload or ask for the code, the server answers 403. |

### FAQ
- **Can I download a key I uploaded?** No. No one can: only the server reads it, for what needs it, and every read is logged.
- **What do I do if a key leaked or Apple / Google revoked it?** **Retire** it with the reason «The key leaked or was revoked…», create a new one
  in the Apple or Google console and upload it here.
- **Why does it ask me for the code again?** Because a store key gives access to publish apps: it confirms it is you at that moment.
- **Where is it encrypted?** In the server's database, in an envelope: a random key encrypts the file and that key is encrypted with the
  environment's key.

### The provider keys (Providers tab)
- **What they are:** the keys the server uses to charge cards (Stripe), send texts and the sign-in code (Telnyx), talk on WhatsApp (Meta), send and
  receive email (Amazon SES and its SNS topic), run El Compa (Anthropic) and ask Cloudflare to release deleted photos (Cloudflare: the token with
  only the zone's «Cache Purge» permission and the zone ID; without them deleted photos wait in System › Health). DoorDash Drive (backup
  deliveries, BN): the developer ID, the key ID and the signing secret, which sign each call together, and the webhook key (the text DoorDash
  sends with each delivery notice). **The webhook key is not pasted:** in the DoorDash group, **Generate the notice key** → the code to your phone
  → the server creates it at random, stores it and shows it to you **only once** so you set the same one in DoorDash's portal (Webhooks ›
  Authorization). Generating another replaces the old one at once. **DoorDash's three key values carry their mode:** when pasting them you choose
  **Where is the key from?** (Sandbox or Production). DoorDash does not tell them apart by shape, so you declare it: To'Latino's sandbox only takes
  DoorDash's **sandbox** key and production only the **production** one; without choosing, nothing is saved. If the server's keys are from the
  other environment, DoorDash stays off and **Test** says «The DoorDash key is from the other environment». Twenty-two, grouped by provider.
  **They are not files: you paste them.**
  You set them yourself, from your phone; they never go through the chat or through Claude.
- **How to set one:** on its row, **Set the key** (or **Rotate** if there is one) → **Send the code** (6 digits to your phone) → type the code →
  **paste the key** (the field does not show what you paste; below it says how many characters arrived) → the **reason** → **Save to the
  keychain**. You see «… version N saved · SHA-256 …». The key is encrypted on the server and **never shown again**: only its short fingerprint,
  version, who and when. For Stripe you also see whether it is **live** or **test**.
- **Test:** calls the provider with the cheapest read that sends nothing (Stripe: the balance; Telnyx: the balance; WhatsApp: the business account
  with the token; Amazon SES: the account, with both keys; Anthropic: the model list; Cloudflare: the token and the zone together, asking it to
  release an address that does not exist; DoorDash: the key's three values together, reading a delivery that does not exist, creating or
  charging nothing) and says whether it works (DoorDash has its own limit: 5 tests a minute, then «Too many tests in a row: wait a minute»; if DoorDash answers «too
  many» the deliveries pause for a minute too). For DoorDash a single press logs all three, each with its fingerprint; if one is missing, it says so. It is logged (which key by its
  fingerprint, whether it worked, who and when; never the key). Stripe's two webhook signing secrets: their endpoint in Stripe (exists, on, its events). The ones **not tested** with a call: Stripe's publishable key, Telnyx's webhook public key, the sending number, WhatsApp's app secret and verify token, the SNS topic and DoorDash's webhook key: they prove themselves with the
  first signed notice that arrives.
- **Rotate:** set the new one; the old one is retired on its own («Replaced by version N») and the record of both stays. The server uses the new
  one **at once**, in all its processes.
- **Withdraw:** with a reason. The server stops using it at once. If it was that provider's only key, what uses it switches off carefully: cards
  stay off, texts wait as «no provider» and go out when a key is back, El Compa answers with its fixed rules.
- **«ENVIRONMENT»:** that key also arrives through the server environment (the backup sealed envelope). While it exists, the server uses **that**
  one and not the keychain's; the screen says so. For the keychain's to rule, Claude removes the environment one in the next deploy.
- **In production, Telnyx goes first:** the sign-in code (and the code to confirm a key) is sent by SMS. The first day's Telnyx keys arrive by the
  sealed envelope; from then on, the rest are set here.
- **System › Health** shows, per provider, how many keys it has, where the server takes them from and its last test. **What you need to do**
  marks the 9-1.x steps on its own when their keys are there and the test of the one in use today passed.

#### Stripe's two endpoints (the two webhook signing secrets)
Stripe notifies through **two endpoints**, each with **its own signing secret**: **your account**'s (charges, refunds and disputes) and
**«Connected accounts»** (the payout accounts of businesses, organizers and drivers, and their bank payouts).
Easiest: **Connect the Stripe notices** (on the Stripe row) creates them and saves both secrets for you; this is the manual way. That is why Stripe has **four** keys
here and System › Health only calls it **COMPLETE** with both secrets, and different ones. In **test mode** (the sandbox), from your phone:
1. In Stripe, with **Test mode** on: **Developers › Webhooks › Add endpoint**.
2. **Your account endpoint:** «Listen to: Events on your account». Address `https://pruebas.tolatino.com/api/stripe/webhook`. Events (exactly):
   `payment_intent.succeeded`, `payment_intent.canceled`, `payment_intent.amount_capturable_updated`, `charge.refunded`, `charge.refund.updated`,
   `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`. Save it, open **Signing secret › Reveal** and copy it (it starts with
   `whsec_`). Here, on **Stripe · platform webhook signing secret** → Set the key.
3. **Connected accounts endpoint:** **Add endpoint** again, «Listen to: Events on **Connected accounts**». The **same** address. Events (exactly):
   `account.updated`, `payout.created`, `payout.updated`, `payout.paid`, `payout.failed`, `payout.canceled`. Copy **its** Signing secret (also
   `whsec_`, but a different one) and paste it on **Stripe · connected accounts webhook signing secret (Connect)**.
4. Tap **Test** on each secret: it checks in Stripe that ITS endpoint exists, is on, points to this address and listens to exactly its events
   (and, for Connect, that Connect is enabled). The secret itself has no read that uses it: it proves itself with the first signed notice (in
   Stripe, each endpoint shows its deliveries and whether we answered 200). **System › Health** says **4 of 4 keys**, **COMPLETE** and «both
   notice endpoints checked».

**Connect the Stripe notices** (the button on the Stripe row, with the secret key already set): the same phone code as setting a key; the server
creates both endpoints in Stripe with these exact events (or reuses the ones it has, fixing their events or turning them on), saves both secrets in
the keychain (encrypted, with version, who and when; never shown) and says whether Connect is enabled. Stripe only hands out the secret when an
endpoint is CREATED (there is no way to read or roll it through the API): if there is an endpoint at this address whose secret is not in the
keychain, it creates another and **turns off** the old one (it does not delete it). Two taps at once do not create four: they queue. In the
sandbox it only works with a TEST key, and it always needs the server's public address (TOLATINO_URL). If either secret comes from the **server
environment** (its secrets), it touches nothing and says so: a new endpoint would be hidden behind it and turning off the old one would cut the
notices that work today. Remove it from there so the keychain manages it, or leave it as it is. All of this is checked before the code is spent.

| Case | What happens |
|---|---|
| The Connect secret is missing | Connected-account notices are rejected (Stripe retries them for 3 days). Health: «the connected accounts signing secret is missing: their notices are rejected». Once pasted, the retries get in. |
| You pasted them the wrong way round | Each notice carries (or not) the connected account: the webhook sees it does not match the signature, rejects it and logs it. Health: «N notices with a crossed signature in 7 days» and CHECK. Paste each one in its row. |
| You pasted the same one in both rows | Not saved: «The platform and connected accounts notice signing secrets must differ…» (before the code is spent). |
| Connect with a secret that comes from the server environment | «Nothing was connected: … from the server environment (its secrets)…». No endpoint is created or turned off and the code is not spent. |
| You rolled the secret in Stripe («Roll secret») | Paste the new one in its row (Rotate): the old one is withdrawn and a notice signed with it is rejected. Stripe signs with both for the time you choose: paste the new one before the old one expires. |

| Case | What happens |
|---|---|
| The key does not have that kind's shape | For example «It is not a Telnyx API key (it starts with KEY).» Not saved, and what you pasted is not echoed. |
| It has spaces or line breaks | «The key has no spaces or line breaks: copy it again, whole.» |
| A Stripe **test** key in production | «It is a Stripe TEST key: production needs the live one.» Not saved. |
| A **live** Stripe key in the sandbox | «It is a LIVE Stripe key: the sandbox needs the test one.» Not saved. |
| Test: the provider rejects it | «The provider did not accept the key: it is revoked or was copied wrong.» The row says CHECK. |
| Test: no permission | «The key gets in, but it lacks permission for that read.» Check its permissions at the provider. |
| Test: the provider does not answer | «The provider did not answer. Try again in a moment.» |
| Testing the WhatsApp ID without the token (or the other way round) | It asks for the other one: they are tested together. Same with the two Amazon SES keys. |
| In production, the page without HTTPS | «Keys are only saved over HTTPS.» Nothing is saved. |
| Support, Finance or any other role | They do not see the section; if they try to save or test, the server says no. |

- **Can I see a key I set?** No. No one can. If you are unsure which one is there, compare the short fingerprint with the provider's site (if it
  shows one) or set another.
- **Why not send it to Claude in the chat?** Because the chat is not a place for secrets. Here it is encrypted on the server and only the server
  uses it.
- **I tested and it works: is it in use?** Yes: «Test» uses exactly the key the server is using at that moment.
