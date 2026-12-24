// 24 dic (Seguridad · S-76) · Combinaciones de palabra × separador × número × final, siempre las mismas: lo que tapar() deja, la base no lo puede rechazar (si lo
// rechazara, el mensaje de la persona no se guardaría). La lista fija (casos-tapado.cjs) dice QUÉ se tapa; esto mira que las dos partes no se contradigan.
const PRE = ['', 'Hola ', 'mi código', 'su codigo de WhatsApp', 'Your WhatsApp code', 'el código del celular', 'cod', 'cód.', 'mi código es', 'code is', 'pin', 'mi pin es', 'nip', 'la clave es', 'clave', 'mi contraseña', 'contraseña es', 'my password is',
  'pwd', 'pass', 'mi seguro', 'Seguro llego, mi número de caso es', 'Seguro que sí, te deposité', 'mi seguro social es', 'la trabajadora social me dio', 'ssn', 'social', 'itin', 'últimos 4 de mi social', 'mi cuenta es', 'cuenta', 'account number', 'routing', 'cta',
  'mi tarjeta', 'tarjeta', 'cvv', 'código de seguridad', 'pasaporte', 'mi número de pedido es', 'pedido', 'orden', 'ref', 'mi teléfono es', 'llámame al', 'WhatsApp', 'me llegó el', 'me mandaron un mensaje que dice', 'recibí', 'código postal', 'código de descuento', 'zip code',
  'te pago', 'son', 'factura', 'A', 'mi número A es', 'uscis', 'PIN de la tarjeta', 'verification code', 'token', 'nos vemos a las', 'apto'];
const SEP = [' ', ': ', ' : ', '', ' es: ', ' - ', ', ', ' #', '\n'];
const NUM = ['482913', '482-913', '482 913', '482.913', '4829', '48291', '4829137', '48291311', '4829 1311', '123456789', '123-45-6789', '123 45 67 89', '123 456 789', '5705550142', '570-555-0142', '(570) 555-0142', '4242 4242 4242 4242', '18201', '2026', '789',
  'Gato2025', 'Perro', 'hunter2', '4 8 2 9 1 3', '12/24/2026', '5555550142', '$482.50', 'cuatro ocho dos nueve', 'A48B2', '482,913'];
const FIN = ['', ' 👍', '?', ',', ' pesos', '. No lo comparta', ' es mi código', ' de mi social', ' y mi pedido 5521', ' %'];
exports.COMBINADOS = PRE.flatMap((p) => SEP.flatMap((s) => NUM.flatMap((n) => FIN.map((f) => p + s + n + f))));
