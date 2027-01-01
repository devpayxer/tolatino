/* Tanda 1b, lo del negocio: quién viene a recoger, cómo calificaron a su repartidor y la línea de dónde se recoge. Se dibuja sobre la tanda 2. */
export const BASE = 2;
export const titulo = 'Comida: quién viene a recoger, en el panel';
export const resumen = "Dibujo para aprobar del panel de un restaurante en To'Latino: quién viene a recoger y en cuánto llega, la calificación de su repartidor y las instrucciones para recoger. Con datos de ejemplo, en español e inglés.";
const si = (v, h) => `<sc-if value="{{ ${v} }}">${h}</sc-if>`, F = ' }}" hint-placeholder-val="{{ false }}">';
const dds = (d) => `<div class="aj co" style="border-top:1px solid var(--l)"><b>DoorDash de respaldo</b><p>{{ ${d}.ddT }}</p>`;
export const cambios = [
  ...['a', 't'].map((d) => [dds(d), `<div class="aj co" style="border-top:1px solid var(--l)"><b>Qué hace quien viene a recoger</b><p>Sale en su pedido. Dile por dónde entrar o a quién preguntar.</p><div class="em"><input value="{{ ${d}.pkN }}" onChange="{{ ${d}.pkP }}" maxlength="200" placeholder="Entra por la puerta de la Wyoming y pregunta en la caja." aria-label="Qué hace quien viene a recoger"><button class="b2" onClick="{{ ${d}.pkG }}">Guardar</button></div>${si(d + '.pkM', '<p class="mal">Sin teléfonos ni enlaces: para eso tienen el botón de llamarte.</p>')}</div>${dds(d)}`]),
  ["NUEVO.vista(this, o, dev, prendidos, H);", "NUEVO.vista(this, o, dev, prendidos, H); VIENE.vista(this, o, dev, H);"],
  ['const n = NUEVO.ini(this); return { ...this.ini0(tipo), ...n };', 'const n = NUEVO.ini(this); return { ...this.ini0(tipo), ...n, ...VIENE.ini(this) };'],
  ['<h1>Comida: lo que usa el negocio</h1><p class="in">Ocho pantallas nuevas sobre tu panel aprobado. Toca una para verla; adentro todo se puede tocar.</p>', '<h1>Comida: quién viene a recoger</h1><p class="in">Lo nuevo va dentro de tu panel aprobado. Toca una para verla.</p>']
];
