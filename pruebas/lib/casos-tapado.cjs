// 23 dic · Seguridad · S-53 y S-76 · La ÚNICA lista de formas de un dato que nunca se guarda ni sale, y de lo que NO se tapa. La usan las dos partes: tapar()
// (apps/web/lib/compa/tapar.ts) y la base (texto_con_secretos). Una forma nueva se escribe AQUÍ y tiene que pasar en las dos (pruebas/e2e/tapar-formas.cjs).
// Todos los números son inventados o de prueba.
// [texto, lo que no puede quedar]
const SI = [
  // Seguro social / ITIN
  ['123-45-6789', '6789'], ['123 45 6789', '6789'], ['123.45.6789', '6789'], ['123–45–6789', '6789'], ['123 - 45 - 6789', '6789'], ['123/45/6789', '6789'], ['123,45,6789', '6789'],
  ['123456789', '123456789'], ['mi social es 123456789', '123456789'], ['my ssn is 123456789.', '123456789'], ['SSN:123456789', '123456789'], ['ssn#123456789', '123456789'], ['SSN-123456789', '123456789'],
  ['mi seguro social: 123 456 789', '789'], ['1 2 3 4 5 6 7 8 9', '7 8 9'], ['el itin de mi esposa, 912-70-1234', '1234'], ['ITIN 912701234', '912701234'], ['mi seguro social es 12345-6789', '6789'],
  ['social security number 123456789 and my name is Ana', '123456789'], ['los últimos 4 de mi social son 6789', '6789'], ['last four of my social: 6789', '6789'], ['6789 son los últimos de mi social', '6789'],
  ['１２３４５６７８９', '456'], ['123\u200B45\u200B6789', '6789'], ['tengo 2 hijos y el 123456789 de uno', '123456789'], ['número de seguro social 123456789', '123456789'],
  // Número A y recibo de inmigración
  ['A123456789', '123456789'], ['A-123456789', '123456789'], ['A 123456789', '123456789'], ['A 123 456 789', '456'], ['A-123-456-789', '456'], ['A# 123456789', '123456789'], ['A#123-456-789', '456'], ['a123456789', '123456789'],
  ['a-12345678', '12345678'], ['A12345678', '12345678'], ['A1234567', '1234567'], ['my alien number is 123 456 789', '456'], ['mi número de extranjero es 12345678', '12345678'], ['alien registration number: 12345678', '12345678'],
  ['el recibo IOE0912345678', '0912345678'], ['EAC 21 900 12345', '12345'],
  // Códigos de verificación
  ['el código es 482913', '482913'], ['código 482913', '482913'], ['código: 482 913', '913'], ['mi código de verificación que me llegó por mensaje es 482913', '482913'], ['me llegó un código, ¿qué hago? 482913', '482913'],
  ['482913 es mi código', '482913'], ['482913 es el código que me mandaron', '482913'], ['482-913 is the code', '913'], ['The verification code they sent me was 482913', '482913'], ['your code to log in: 4829', '4829'], ['4829 is my code', '4829'],
  ['me mandaron 482913 y dice que es el código para entrar', '482913'], ['G-482913', '482913'], ['482913', '482913'], [' 482 913. ', '913'], ['code\n482913', '482913'], ['código #482913', '482913'], ['4 8 2 9 1 3 es el código', '9 1 3'],
  ['el pin que me llegó es 4829', '4829'], ['otp 48291377', '48291377'], ['I got a code by text and it says 48291', '48291'], ['verificación 482913', '482913'], ['mi código de entrada es 2026', '2026'],
  // Tarjeta y su código
  ['4242 4242 4242 4242', '4242'], ['4242424242424242', '4242'], ['4242.4242.4242.4242', '4242'], ['4242–4242–4242–4242', '4242'], ['4242  4242  4242  4242', '4242'], ['4242 4242 4242 4242 12/28 123', '123'],
  ['pedido 1368, 4242 4242 4242 4242', '4242'], ['3782 822463 10005', '10005'], ['4242 4242 4242 4243', '4243'], ['4242 4242 4242 4242 1228', '4242'], ['cvv 123', '123'], ['cvv es el 123', '123'], ['el código de seguridad de mi tarjeta es 123', '123'],
  ['los tres números de atrás son 123', '123'], ['the 3 digits on the back 123', '123'], ['123 es el cvv', '123'], ['security code on the card is 1234', '1234'],
  // Contraseñas y cuentas
  ['mi contraseña es Gato2025', 'Gato2025'], ['mi contraseña nueva es Gato2025', 'Gato2025'], ['my password for the app is Gato2025!', 'Gato2025'], ['Gato2025 es mi contraseña', 'Gato2025'], ['password: Gato2025', 'Gato2025'],
  ['routing 021000021', '021000021'], ['cuenta 000123456789', '123456789'], ['mi cuenta de banco es la 1234567890123', '1234567890123'], ['my checking account number is 1234 5678 9012', '9012'], ['021000021', '021000021'],
  ['mi tarjeta es 4242 4242 4242 4243', '4242 4243'],
  // 23 dic (S-76) · Dichos con palabras, mezclados o con otras separaciones
  ['mi social es uno dos tres cuatro cinco seis siete ocho nueve', 'siete'], ['my social is one two three four five six seven eight nine', 'seven'], ['mi seguro social es uno-dos-tres cuarenta y cinco sesenta y siete ochenta y nueve', 'ochenta'],
  ['el código que me llegó es cuatro ocho dos nueve uno tres', 'nueve'], ['the code is four eight two nine one three', 'nine'], ['mi social termina en seis siete ocho nueve', 'ocho'], ['mi social es 123 cuarenta y cinco 6789', '6789'],
  ['one two three, four five, six seven eight nine is my ssn', 'eight'], ['social: ciento veintitrés cuarenta y cinco seis mil setecientos ochenta y nueve', 'setecientos'], ['my code is four oh two nine one three', 'nine'],
  ['tarjeta cuatro dos cuatro dos cuatro dos cuatro dos cuatro dos cuatro dos cuatro dos cuatro dos', 'cuatro'], ['cvc es uno dos tres', 'tres'], ['el código es el cuatro 8 2 9 1 3', '9 1 3'],
  ['mi ss es 123456789', '6789'], ['S.S. 123 45 6789', '6789'], ['mi numero social 1234 56789', '6789'], ['mi social es 123*45*6789', '6789'], ['(123) 45-6789', '6789'], ['social es 12 34 56 789', '789'], ['mi EIN es 12-3456789', '3456789'],
  ['mi social es l23-45-6789', '6789'], ['mi social es 123-45-678O', '678'], ['ssn 123-45-6789x', '6789'], ['elsocial123456789', '6789'], ['misocial es 123456789', '6789'], ['los ultimos cuatro del seguro 6789', '6789'], ['ends in 6789, my social', '6789'],
  ['ssn last 4 6789', '6789'], ['mis últimos 4 son 6789 del social', '6789'], ['mi social es: 123\n45\n6789', '6789'], ['mi tax id es 912-70-1234', '1234'],
  // Códigos sin la palabra «código», o con letras
  ['me llegó el 482913', '482913'], ['me mandaron un número 482913', '482913'], ['me llegó un mensaje que dice 482913', '482913'], ['the number they texted me is 482913', '482913'], ['cod 482913', '482913'], ['cód. 482913', '482913'], ['clave 482913', '482913'],
  ['la clave es 4829', '4829'], ['mi nip es 4829', '4829'], ['NIP 4829', '4829'], ['PIN4829', '4829'], ['use 482913 to log in', '482913'], ['482913 is your To Latino code', '482913'], ['código AB12CD', 'AB12CD'], ['the code is X7K9P2', 'X7K9P2'],
  ['482.913 es el código', '913'], ['código 482.913', '913'], ['código 48-29-13', '29'], ['código 4829-13', '13'], ['one time passcode 482913', '482913'],
  ['my code is four oh two nine one three, 18201 is my zip', 'nine'], ['me llegó un mensaje que dice 482913\n570-555-0199 es mi teléfono', '482913'], ['542069091\n213032390', '213032390'], ['ssn last 4 6789 482913 es el código', '6789'],
  // Contraseñas
  ['mi contra es Gato2025', 'Gato2025'], ['la contra es Gato2025', 'Gato2025'], ['mi pass es Gato2025', 'Gato2025'], ['pass: Gato2025', 'Gato2025'], ['pw: Gato2025', 'Gato2025'], ['pwd Gato2025', 'Gato2025'], ['pswd: Gato2025', 'Gato2025'], ['login ana / Gato2025 contraseña', 'Gato2025'],
  ['mi contraseña es mi perro 2025', '2025'], ['my password is "my dog 2025"', 'dog'], ['entro con Gato2025 como contraseña', 'Gato2025'], ['contraseña→Gato2025', 'Gato2025'], ['passphrase: caballo azul lunes', 'azul'], ['contraseñas: Gato2025 y Perro2026', '2026'],
  ['mi contraseña era Gato2025', 'Gato2025'], ['contraseña (Gato2025)', 'Gato2025'], ['contraseña:\nGato2025', 'Gato2025'], ['la contraseña de mi correo es Gato2025', 'Gato2025'], ['mi clave es Gato2025', 'Gato2025'],
  // Tarjeta y su código
  ['4242,4242,4242,4242', '4242'], ['4242 4242 42424242', '4242'], ['4242 4242\n4242 4242', '4242'], ['código de la tarjeta 123', '123'], ['el 123 de atrás', '123'], ['ccv 123', '123'], ['cid 1234', '1234'], ['cvv123', '123'], ['exp 12/28 sec 123', '123'],
  // Banco y documentos
  ['cta 123456789012', '789012'], ['cta. 123456789012', '789012'], ['acct 123456789012', '789012'], ['acct# 123456789012', '789012'], ['a/c 123456789012', '789012'], ['IBAN ES9121000418450200051332', '51332'], ['IBAN ES91 2100 0418 4502 0005 1332', '1332'],
  ['CLABE 032180000118359719', '359719'], ['mi clabe es 032 180 00011835971 9', '35971'], ['ruta 021-000-021', '021'], ['mi cuenta es la 5705550199 en el banco', '5705550199'], ['licencia de conducir 12345678', '12345678'], ["driver's license 12345678", '12345678'],
  ['pasaporte 123456789', '123456789'], ['my passport number is C12345678', '12345678'],
  // Los ejemplos de Catálogo
  ["my password's Gato1234", "Gato1234"], ["my password’s Gato1234", "Gato1234"], ["tu código de verificación de To'Latino es 482913", "482913"], ["el código que me llegó 482913", "482913"], ["la contraseña de mi correo es Gato1234", "Gato1234"], ["A#123456789", "123456789"], ["my ssn is 123.45.6789", "6789"], ["code 4 8 2 9 1 3", "9 1"], ["pwd Gato1234", "Gato1234"],
  // La revisión del 24 dic: lo que tapar() dejaba y la base rechazaba, y el código de WhatsApp
  ['482913 👍', '482913'], ['¿482913?', '482913'], ['482913,', '482913'], ['- 482913', '482913'], ['mi seguro 123 45 67 89', '123 45'], ['cod 482 913', '482'], ['mi código es: 482.913', '482'], ['La clave es: Perro2026', 'Perro'], ['contraseña es : Gato2025', 'Gato'], ['su codigo de WhatsApp 482-913. No lo comparta', '482'], ['el código de WhatsApp 482913', '482913'], ['Your WhatsApp code: 482-913', '482'], ['mi contraseña es: abc123', 'abc123'], ['my password is: hunter2', 'hunter2'], ['mi contraseña: Gato2025', 'o2025'], ['the security number on the back is 456', '456'], ['cv2 456', '456'], ['clave de seguridad 456', '456'], ['clave del banco 4829', '4829'], ['PIN de la tarjeta 4829', '4829'], ['ssn cuatro ocho dos nueve uno', 'ocho dos'],
];

const NO = [
  "my password's wrong", "pedido P-48213 de $1234", "orden 482913", "son $123-45 dólares", "cita del 12-15-2026", "ZIP 18201 y pedido 123456",
  'Mi teléfono nuevo es 570-555-0199', '5705550199', '(570) 555-0199', '570 555 0199', '570.555.0199', '+1 570 555 0199', '1-570-555-0199', 'llámame al 5705550199 o al 570-555-0198', 'LLAMA A 5705550199', 'LLAMAR A 570 555 0199',
  'my phone is 5705550199, thanks', '+51 987654321', '+593 987 654 321', 'mi teléfono en Perú es 987654321', 'cambié de número: antes 570-555-0199 y ahora 272-555-0142', '570-555-0199 570-555-0142', 'el código que pido no llega al 570-555-0199',
  'no me llega el código al 5705550199', 'I never got the code at (570) 555-0199', 'perdí el acceso a mi cuenta, mi teléfono es 570-555-0199', 'mi cuenta no abre, llámenme al 5705550199',
  'Pedido #1368 de $85', 'pedido 1368', 'mi pedido es el 123456', 'order 482913 never arrived', 'TK-5201', 'CP-6101', 'C-4801', 'H-5001', 'el código no sirve y mi pedido es el 1368', 'caso TK-482913', 'factura 123456789', 'tracking 123456789', 'pedido #123456789',
  '$1,250.00', '$45', 'me cobraron $1500 y eran $150', '120 150 180', '1500 dólares', 'cuesta 1200 pesos', '$123456789', 'el total fue 85.50 más 6% de impuesto',
  'código postal 18201', 'mi zip code 18201', 'zip code: 18201', 'Hazleton PA 18201-1234', 'area code 570', 'código de descuento 2026', 'promo code 1234', 'código de recogida 4821', '¿dónde está el código de mi pedido 1368?',
  '123 N Wyoming St, Apt 4567', '10/12/2026 a las 7:30', '2026-12-23', 'el 23 de diciembre de 2026', 'abrimos de 9 a 5', 'nos vemos a las 1030', '¿piden seguro social? somos 4 adultos', 'no piden seguro social desde 2019', 'the code expired in 2025',
  'no me llega el código', 'Te mandamos un código de 6 dígitos que vence en 10 minutos', 'I did not get the code', 'llevo 3 días esperando el código', 'evento social 2026', 'Boleto TL-ABC-2345', 'Toyota Corolla 2018, 125000 millas',
  'mis pedidos 1001 1002 1003 1004', 'Precios: 1200 1500 1800 2000', 'los paquetes son 3000 3500 4000 4500', 'años 2023 2024 2025 2026', '+52 1 55 1234 5678', 'ref 123456789', 'folio: 123456789', 'número de confirmación 123456789',
  'el código de la puerta es 4821', 'the gate code is 4821', 'olvidé mi contraseña para entrar', 'la clave del wifi no sirve',
  // 23 dic (S-76)
  'llama al uno dos tres', 'tengo dos hijos y tres sobrinos de cinco y seis años', 'una mesa para cuatro a las siete', 'code one', 'cinco seis siete personas', 'el código es uno solo', 'mi social media es @ana', 'mi social media: ana2025', 'es clave 2 personas', 'sin contraseña', 'olvidé mi contraseña y ahora qué hago', 'no recuerdo la contraseña de mi correo', 'la contra del plan es que cuesta 25', 'cid', 'pass the salt', 'el pase es 1234', 'boarding pass 1234', 'press pass', 'mi pass de temporada', 'seguro de carro 2025', 'seguro médico desde 2019', 'mi seguro 1200 al año', 'cuenta con 4 personas', 'cuenta de 120 dólares', 'ruta 81 salida 143', 'ruta 309 norte', 'cod de pedido 4821', 'clave 4 huevos', 'dos cuatro seis tacos', 'un pedido de uno, dos o tres tacos', 'Llama: 570.555.0199', 'five seven zero five five five zero one nine nine', 'mi teléfono es cinco siete cero cinco cinco cinco cero uno nueve nueve', 'pedido uno tres seis ocho', 'ruta del bus 1234', 'cuenta 85.50', 'EIN', 'la empresa tiene 12 empleados', 'me llegó el pedido 482913', 'me llegó el recibo 482913', 'me llegó la cuenta de 1250', 'NIP Group', 'total 1234.56', 'mi número es 570-555-0199', 'me llegó un mensaje del 570-555-0199', 'menu code A12', 'código de vestimenta formal', 'la contraseña no me llega', 'change my password please', 'my password doesn\'t work', 'mi contraseña ya no funciona', 'password reset link', 'cuál es la clave para entrar', 'use 2 cups', 'vence el 12/28', '12 34 56', '1,234,567', 'el camión 4829', 'hay 3 códigos distintos', 'mi código VERANO25 no sirve', 'la licencia 12345678 del negocio está vencida', 'me llegó el pedido 482913 frío', 'mi contraseña es correcta pero no entra', 'son 482.913 pesos', 'cobran 1200, 1500, 1800, 2000', 'Precio 4500,4000,3500,3000', 'el social del sábado 482913 personas', 'iban 25 personas', 'la cuenta del restaurante fue 1234', 'llegaron 123456 clientes', 'te mandaron 120000 pesos', 'one two three testing', 'mesa para dos a las ocho, somos cinco', 'el código abre de 9 a 5', 'me mandaron 150 y 200', 'recibí 1500 dólares', 'mi número es cinco siete cero cinco cinco cinco cero uno nueve nueve',
  'Seguro que sí, te deposité 123456789 pesos', 'Seguro llego, mi número de caso es 123456789', '18201 es mi código postal', 'pedido CP-6101, mi contraseña no entra', 'la trabajadora social me dio 2026',
];

module.exports = { SI, NO };
