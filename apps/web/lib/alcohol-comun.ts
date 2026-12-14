/* 9al-1 (decisión BQ; plan docs/diseno/plan/alcohol.md §3 y §4.5) · Alcohol: los tipos y los textos ES/EN que comparten la base, el servidor y las
   pantallas. Sin «server-only»: el panel, el Super Admin y el pago también los leen. Las listas cerradas son las de la base (0438 y 0439); aquí, una sola
   vez, sus nombres. Nada de aquí decide si algo se vende: eso es alcohol_puede_vender en la base (0442). Copy sobrio, sin consejo legal. */
type Bi = { es: string; en: string };

/* La clase de un artículo con alcohol (items.alcohol_class, 0439). */
export const CLASES_ALCOHOL = ["cerveza", "vino", "rtd", "licor"] as const;
export type ClaseAlcohol = (typeof CLASES_ALCOHOL)[number];
export const CLASE_ALCOHOL_NOMBRE: Record<ClaseAlcohol, Bi> = {
  cerveza: { es: "Cerveza", en: "Beer" },
  vino: { es: "Vino", en: "Wine" },
  rtd: { es: "Coctel listo para tomar", en: "Ready-to-drink cocktail" },
  licor: { es: "Licor", en: "Spirits" },
};
export const esClaseAlcohol = (x: unknown): x is ClaseAlcohol => typeof x === "string" && (CLASES_ALCOHOL as readonly string[]).includes(x);
/* El contenido de UNA unidad vendida, en mililitros (items.alcohol_ml: 30 a 60 000). */
export const ML_MIN = 30, ML_MAX = 60000;
export const mlValido = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= ML_MIN && n <= ML_MAX;
/* Onzas líquidas de EE. UU. para mostrar el límite como lo dice la regla («192 oz»). */
export const ML_POR_OZ = 29.5735;
export const mlAOz = (ml: number) => Math.round(ml / ML_POR_OZ);

/* El tipo de licencia del estado (alcohol_license_types, 0438). Se siembran R, H y E; la lista completa la confirma el abogado. */
export const TIPOS_LICENCIA_ALCOHOL = ["R", "H", "E", "D", "G", "LK", "otro"] as const;
export type TipoLicenciaAlcohol = (typeof TIPOS_LICENCIA_ALCOHOL)[number];
export const esTipoLicenciaAlcohol = (x: unknown): x is TipoLicenciaAlcohol => typeof x === "string" && (TIPOS_LICENCIA_ALCOHOL as readonly string[]).includes(x);

/* Las claves de license_kinds que habilitan alcohol, por categoría (una categoría por clave). */
export const CLAVE_LICENCIA_ALCOHOL: Record<string, string> = { "NEG-NOCHE": "pa_plcb", "NEG-FOOD": "pa_plcb_food", "NEG-MERC": "pa_plcb_merc" };

/* El estado de la licencia de licor tal como lo ve el negocio y el equipo. Lo calcula el servidor (lib/alcohol-licencia.ts › estadoLicenciaAlcohol)
   con la misma regla que la base (alcohol_licencia_vigente): «vende» solo en verificada y por_vencer. */
export const ESTADOS_LICENCIA_ALCOHOL = ["sin", "revision", "verificada", "por_vencer", "vencida", "no_vale"] as const;
export type EstadoLicenciaAlcohol = (typeof ESTADOS_LICENCIA_ALCOHOL)[number];
export const ESTADO_LICENCIA_ALCOHOL: Record<EstadoLicenciaAlcohol, Bi> = {
  sin: { es: "Sin licencia de licor", en: "No liquor license" },
  revision: { es: "En revisión", en: "Under review" },
  verificada: { es: "Verificada", en: "Verified" },
  por_vencer: { es: "Vence pronto", en: "Expires soon" },
  vencida: { es: "Vencida", en: "Expired" },
  no_vale: { es: "No se pudo verificar", en: "Could not be verified" },
};
export const vendeConEstado = (e: EstadoLicenciaAlcohol) => e === "verificada" || e === "por_vencer";
/* Los días antes del vencimiento en que se avisa al negocio (plantillas biz_alc_licencia_30, _7 y _1; 0438). */
export const AVISOS_LICENCIA_DIAS = [30, 7, 1] as const;

/* La historia de una licencia de licor (alcohol_license_events.kind, 0438). */
export const EVENTOS_LICENCIA_ALCOHOL = ["enviada", "verificada", "renovada", "rechazada", "vencida", "revocada", "retirada", "anulada", "permiso_cambio", "aviso"] as const;
export type EventoLicenciaAlcohol = (typeof EVENTOS_LICENCIA_ALCOHOL)[number];
export const EVENTO_LICENCIA_ALCOHOL: Record<EventoLicenciaAlcohol, Bi> = {
  enviada: { es: "Enviada a revisión", en: "Sent for review" },
  verificada: { es: "Verificada en el registro del PLCB", en: "Verified in the PLCB registry" },
  renovada: { es: "Renovación verificada", en: "Renewal verified" },
  rechazada: { es: "No se pudo verificar", en: "Could not be verified" },
  vencida: { es: "Venció", en: "Expired" },
  revocada: { es: "Ya no es válida", en: "No longer valid" },
  retirada: { es: "Retirada por el negocio", en: "Withdrawn by the business" },
  anulada: { es: "Cambió y vuelve a revisión", en: "Changed and back to review" },
  permiso_cambio: { es: "Cambiaron sus permisos", en: "Its permits changed" },
  aviso: { es: "Aviso de vencimiento", en: "Expiration notice" },
};

/* Por qué no se puede vender alcohol en un caso: el primer motivo que encuentra alcohol_puede_vender (0442), en este orden (plan §4.5). Los textos
   son lo que ve el cliente o el negocio; nunca dicen que algo «es legal». */
export const MOTIVOS_ALCOHOL = ["produccion", "apagado", "licencia", "negocio", "articulo", "limite", "hora", "pago", "edad", "modo", "direccion", "activo"] as const;
export type MotivoAlcohol = (typeof MOTIVOS_ALCOHOL)[number];
export const MOTIVO_ALCOHOL: Record<MotivoAlcohol, Bi> = {
  produccion: { es: "La venta de alcohol todavía no está disponible.", en: "Alcohol sales are not available yet." },
  apagado: { es: "La venta de alcohol no está disponible en tu ciudad.", en: "Alcohol sales are not available in your city." },
  licencia: { es: "Este negocio no tiene una licencia de licor verificada y vigente.", en: "This business does not have a verified, current liquor license." },
  negocio: { es: "Este negocio no vende alcohol por la app.", en: "This business does not sell alcohol in the app." },
  articulo: { es: "Este producto no se puede pedir por la app.", en: "This item cannot be ordered in the app." },
  limite: { es: "El pedido pasa el máximo de alcohol permitido por pedido.", en: "The order is over the alcohol limit per order." },
  hora: { es: "Ahora no se vende alcohol. Revisa el horario de venta.", en: "Alcohol is not sold right now. Check the sales hours." },
  pago: { es: "El alcohol se paga con tarjeta en la app.", en: "Alcohol is paid by card in the app." },
  edad: { es: "Para pedir alcohol confirma que tienes 21 años o más.", en: "To order alcohol, confirm you are 21 or older." },
  modo: { es: "Este pedido con alcohol no se puede entregar: solo para recoger.", en: "This order with alcohol cannot be delivered: pickup only." },
  direccion: { es: "No se entrega alcohol en esta dirección.", en: "Alcohol is not delivered to this address." },
  activo: { es: "Ya tienes un pedido con alcohol en curso en este negocio.", en: "You already have an order with alcohol in progress at this business." },
};
export const esMotivoAlcohol = (x: unknown): x is MotivoAlcohol => typeof x === "string" && (MOTIVOS_ALCOHOL as readonly string[]).includes(x);

/* Los dos casos que la base marca con `dato.pausa` (0444): el equipo de To'Latino pausó el alcohol de la cuenta (motivo «edad») o del negocio (motivo «negocio»).
   No se dice «confirma que tienes 21» ni «este negocio no vende por la app», porque confirmar no lo arregla. UNA sola fuente: el servidor (lib/alcohol-venta.ts ›
   textoMotivo) y las pantallas (lib/alcohol-pantallas.ts › textoAlcohol) dicen lo mismo. */
export const TEXTO_PAUSA_CUENTA: Bi = { es: "Esta cuenta no puede pedir alcohol por ahora. Puedes pedir lo demás. Si crees que es un error, escríbenos en Ayuda.", en: "This account cannot order alcohol for now. You can order everything else. If you think this is a mistake, write to us in Help." };
export const TEXTO_PAUSA_NEGOCIO: Bi = { es: "Este negocio no vende alcohol ahora. Puedes pedir lo demás.", en: "This business is not selling alcohol right now. You can order everything else." };
export function textoPausa(motivo: unknown, dato: unknown): Bi | null {
  const p = dato && typeof dato === "object" ? (dato as Record<string, unknown>).pausa : undefined;
  if (motivo === "edad" && p === "cuenta") return TEXTO_PAUSA_CUENTA;
  if (motivo === "negocio" && p === "equipo") return TEXTO_PAUSA_NEGOCIO;
  return null;
}

/* Por qué una dirección no recibe alcohol (alcohol_direccion_prohibida, 0439). */
export const MOTIVOS_DIRECCION = ["fuera_de_pa", "ubicacion", "zona"] as const;
export type MotivoDireccion = (typeof MOTIVOS_DIRECCION)[number];
export const MOTIVO_DIRECCION: Record<MotivoDireccion, Bi> = {
  fuera_de_pa: { es: "Solo se entrega alcohol en Pennsylvania.", en: "Alcohol is delivered only in Pennsylvania." },
  ubicacion: { es: "Confirma el número exacto de tu dirección para recibir alcohol.", en: "Confirm your exact street number to receive alcohol." },
  zona: { es: "No se entrega alcohol en esta zona.", en: "Alcohol is not delivered in this area." },
};

/* Las zonas donde no se entrega (alcohol_zonas_sin_entrega.kind, 0439). */
export const ZONAS_ALCOHOL = ["municipio_seco", "campus", "local_con_licencia", "otro"] as const;
export type ZonaAlcohol = (typeof ZONAS_ALCOHOL)[number];
export const ZONA_ALCOHOL: Record<ZonaAlcohol, Bi> = {
  municipio_seco: { es: "Municipio sin venta de alcohol", en: "Dry municipality" },
  campus: { es: "Escuela o universidad", en: "School or campus" },
  local_con_licencia: { es: "Otro local con licencia", en: "Another licensed venue" },
  otro: { es: "Otro", en: "Other" },
};
export const esZonaAlcohol = (x: unknown): x is ZonaAlcohol => typeof x === "string" && (ZONAS_ALCOHOL as readonly string[]).includes(x);

/* Las horas de una regla (alcohol_rules.hours): por día ISO (1 lunes … 7 domingo) un tramo [abre, cierra) en minutos del día, o null = cerrado. */
export type Tramo = [number, number] | null;
export type HorasSemana = Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", Tramo>;
export const DIAS_ISO = ["1", "2", "3", "4", "5", "6", "7"] as const;
export const tramoValido = (t: unknown): t is Tramo =>
  t === null || (Array.isArray(t) && t.length === 2 && t.every((x) => Number.isInteger(x)) && (t[0] as number) >= 0 && (t[0] as number) < (t[1] as number) && (t[1] as number) <= 1440);
export const horasValidas = (h: unknown): h is HorasSemana =>
  !!h && typeof h === "object" && !Array.isArray(h) && Object.keys(h).sort().join(",") === DIAS_ISO.join(",") && DIAS_ISO.every((d) => tramoValido((h as Record<string, unknown>)[d]));
/* «9:00 AM» / «11:00 PM» de un minuto del día (1440 = medianoche). */
export const horaDeMinuto = (m: number) => {
  const h = Math.floor(m / 60) % 24, mm = m % 60, ap = h < 12 ? "AM" : "PM", h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${ap}`;
};

/* EL predicado de «es alcohol», el mismo de la base (0442 › alcohol_puede_vender, las líneas que deciden): de 21+, con clase de alcohol o marcado alcohol.
   Lo que lo cumple solo se puede pedir si la base dice que se vende (alcoholOkSql). Lo usan el menú (lib/pedir.ts), el mercado (lib/mercado.ts, también los
   sustitutos) la tienda pública (lib/merc-publico.ts), la tienda de la ficha
   (lib/visible-publico.ts › ARTICULO_TIENDA_VIVO), las ofertas (lib/novedades.ts) y los apartados (lib/apartados.ts). Siempre true o false, nunca null: restricted null daba null y «not null» escondía todo lo que no
   es alcohol (el pan, la leche) del menú y del mercado. */
export const esAlcoholSql = (a: string) => `coalesce(${a}.age_min > 0 or ${a}.alcohol_class is not null or ${a}.restricted = 'alcohol', false)`;
