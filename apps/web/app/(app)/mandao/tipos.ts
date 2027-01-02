/* 9w-11 · Lo que el servidor le da a las pantallas de Mandao (todo ya decidido allá: la pantalla no calcula precios ni totales, solo los enseña). */
export type Bi = { es: string; en: string };
export type Tipo = "send" | "fetch" | "between";
/* «Tu gente»: las personas a quienes les mandas (o les pides) algo. El teléfono nunca llega aquí («••23»); de la dirección, la que guardó quien pide. */
export type Gente = { id: string; nombre: string; apodo: string; comoLeDices: string; tel: string; calle: string | null; conDireccion: boolean; lejos: boolean;
  dir: { calle: string; apto: string; zip: string; notas: string } | null };   // QA4b · la dirección guardada, para editarla (sin el teléfono)
export type Fase = "esperando" | "programado" | "buscando" | "recogiendo" | "en_camino" | "volviendo" | "entregado" | "devuelto" | "cancelado" | "sin_repartidor";
/* Una fila de «Tus Mandaos»: lo que se dice en la tarjeta ya viene armado por el servidor (fase, total pagado, a quién). */
// 9w-12k2 · cobro: lo que dice el lado derecho de la fila, ya armado por el servidor (monto, «Reembolsado», «En curso» o «Sin cobro»; nunca «$0.00»).
export type FilaMandao = { numero: string; que: string; fase: Fase; para: string; iniciales: string; cobro: { k: "monto" | "reembolsado" | "en_curso" | "sin_cobro"; es: string; en: string } };
export type Semana = { id: string; que: string; cuando: Bi; pausa: boolean };
export type Lista = { id: string; items: { k: string; es: string; en: string }[]; maxCents: number };
export type Tarjeta = { pm: string; marca: string; ultimos4: string; vence: string; def?: boolean };
export type Inicio = {
  gente: Gente[]; enCurso: FilaMandao[]; anteriores: FilaMandao[]; siguiente: string | null; semanas: Semana[]; lista: Lista | null;
  miDireccion: { id: string; calle: string } | null; ciudad: string; ciudadId: string; tz: string; /* la zona de esa ciudad: «hoy», «mañana» y la hora de ahora son de allí */ encendido: boolean;
  pronto?: boolean;   // 9dd-5 · la etapa del reparto no abre Mandao: la pantalla dice «llega pronto» y nada más
  pago: { modo: "stripe" | "simulador"; pk: string | null; tarjetas: Tarjeta[] } | null;
  cancelGratisMin: number;   // 9w-12i2 · Configuración › Repartidor (mandao_cancelar_gratis_min): los minutos gratis para cancelar tras aceptar
};
/* Lo que la pantalla enseña de una cotización: las líneas ya redondas y en palabras, y el total que dijo el servidor (con la propina que se eligió). */
export type Linea = { k: string; es: string; en: string; cents: number; sub?: Bi | null };
export type Cot = { ok: true; maxMillas: number; millas: number | null; sinPrecio: boolean; lineas: Linea[]; viajeCents: number | null; totalVistoCents: number; cotizaciones: string[]; vence: string;
    sinSms: Bi | null;   // S-78 · a la otra persona no le llegan nuestros mensajes (pidió STOP): se enseña antes de pagar
    tope: { cents: number; conPropinaCents: number } | null }   // 9w-12h2 · «la pone la otra persona»: lo más que puede costar (del servidor)
  | { ok: false; msg: Bi; lejos?: { millas: number; max: number } };
/* Lo que se manda a cotizar y a pedir. La distancia y el precio NUNCA van aquí: el servidor los mide y los dice. */
export type Entrada = {
  tipo: Tipo; para: string; de: string | null; direccion: "guardada" | "laPone" | "otra";
  otra: { calle: string; apto: string; zip: string; notas: string; lat: number | null; lng: number | null } | null;
  categoria: string; que: string; tamano: "envelope" | "bag" | "box" | "large"; fotoId: string | null; acepto: boolean; lista: string;
  cuando: "asap" | "later" | "counterpart"; dia: string; hora: number; vuelta: boolean; semana: boolean; propinaCents: number; clave: string;
  pm: string; cotizaciones: string[]; totalVistoCents: number;
  topeVistoCents: number | null;   // 9w-12h2 · el tope que vio con «la pone la otra persona» (el servidor lo vuelve a calcular)
  sinSmsVisto: string | null;   // S-78 · el aviso de sinSms que la pantalla enseñó (el servidor lo vuelve a mirar al pagar)
  nota: string;   // 9w-12c · «Detalle para el repartidor (opcional)», hasta 200 letras (lo valida el servidor)
};
// linkNo (9w-12i2): pedido, pero su link no salió. verificar (9w-12j1): el banco pide confirmar (la hoja del banco; se vuelve a pedir con la misma clave).
export type Pedido = { ok: true; numero: string; linkNo?: Bi; verificar?: unknown } | { ok: false; msg: Bi; precioCambio?: Cot };
export type Seguimiento = {
  numero: string; tz: string; que: string; tipo: Tipo; fase: Fase; vuelta: boolean; tramo: number; creado: string; nota: string | null;
  paraQuien: Bi; deQuien: Bi; deDonde: Bi; haciaDonde: Bi; paraTi: boolean; cuando: Bi | null; pagado: string | null; propina: string | null;
  propinas: Bi | null;   // 9w-12c · tras calificar: la propina de al pedir y la de después, cada una por su nombre (la que no pasó no sale aquí)
  codigo: { texto: string; mio: boolean } | null; repartidor: { nombre: string; vehiculo: string | null; calif?: number | null } | null; tramoId: string | null; llamar: boolean;
  foto: string | null; calificado: { estrellas: number } | null; puedeCalificar: boolean; cancelar: { cargoCents: number; cargo: string | null } | null;
  semana: { id: string } | null; link: boolean; puedeSemana: boolean;
  soltando: boolean;   // 9w-12k2 · nadie lo tomó y la vuelta (tramo 2) todavía está retenida: el barrido la suelta en minutos («Estamos soltando lo retenido»)
  retenido: boolean;   // 9w-12h2 · nadie lo tomó: ¿lo retenido en la tarjeta todavía no se soltó?
  // 9w-12i2 · Cancelar: por qué es gratis ahora (en palabras, con la hora) y lo que costará después; se enseña ANTES de confirmar.
  cancelarPorQue: Bi | null;
  linkVivo: boolean;   // 9w-12i2 · el link de la otra persona abre («Quitar el link»)
  linkNo: Bi | null;   // 9w-12i2 · su link no salió: por qué («Reenviar link»)
  linkSms: "entregado" | "en_camino" | "sin_proveedor" | "fallo" | null;   // 9w-12j1 · lo que de verdad pasó con el SMS del link (nunca «Le llegó» sin saberlo)
  origenLlego: boolean;
  // COD (QA de Mandao) · El código de entrega bloqueado ('bloqueado': el equipo puede abrirlo una vez; 'agotado': ya no) y quién canceló (el papel).
  bloqueo: "bloqueado" | "agotado" | null; cancelo: "requester" | "counterpart" | "driver" | "business" | "admin" | "system" | null;   // 9w-12m2 · el link de quien entrega sí le llegó (SMS confirmado y link vivo)
  // 9w-12i2 · «Nadie lo tomó»: el precio de «Intentar de nuevo» (el mismo que pagó) y si se puede programar (hasta el día hastaDia, YYYY-MM-DD, el día de la ciudad).
  otraVez: { cents: number; precio: string; programar: boolean; hastaDia: string; ventanaMin: number } | { no: Bi } | null;
};
