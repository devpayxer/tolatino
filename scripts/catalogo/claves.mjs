/* 22 dic (CA-7a, porción C, regla 2) · Las claves que conoce el generador del catálogo, nivel por nivel. Una clave que no está aquí detiene la carga: nada se pierde en silencio.
   · lee: la usa scripts/catalogo/generar.mjs (true, o el nivel de adentro);
   · ignora: viene en las listas aprobadas y NO se carga a propósito, con su motivo. Lo de adentro no se mira;
   · otras: el nivel de cualquier otra clave (los grupos de opciones llevan su nombre de clave).
   Agregar una a «ignora» es una decisión: lleva su motivo. Guardián catalogoPorSubcategoria; prueba plantilla-producto. */
const B = { lee: { es: true, en: true } };
const INTERNO = "nota interna para el equipo", LUEGO = "lo aprobado que aún no tiene dónde guardarse: se queda en la lista", LISTA = "explica la lista a quien la lee";
const permiso = { lee: { license_kind: true, license_kind_propuesta: true }, ignora: { tipo: INTERNO, nota: INTERNO, reglas: "qué estado lo pide lo dice license_rules (0532), no la lista" } };
const interno = { razon: INTERNO, porque_interno: INTERNO, tipo_permiso: INTERNO, ambito: INTERNO };
const SUG = {
  lee: {
    key: true, es: true, en: true, desc: B, kind: true, dur: true, attrs: true /* malAttrs, attrs-plantilla.ts */, preguntas: B, coordina: true, module: true, unit: true, shop_kind: true,
    clase_impuesto: true, clase_impuesto_duda: true,
    control: { lee: { grupo: true, porque: true, permiso, aviso: B }, ignora: interno },
    fuera: {
      lee: { seccion: true, alias: true, marcas: true, marcas_porcion_c: true, forma: true, forma_lista: true, aviso: B, preguntas_en_espera: true,
        grupos: { lee: { k: true, es: true, en: true, op: B }, ignora: { op_en: "manda el inglés del grupo (fuera.grupos), ya repasado", k_original: "de qué grupo de la lista salió" } } },
      ignora: { key_de_la_lista: INTERNO, key_original: INTERNO, forma_de_la_lista: "la forma de cobrar que traía la lista; la que se carga, ya de las de su categoría, es kind", preguntas_original: "la pregunta antes de corregirse", normas: INTERNO, extra: LUEGO, marcas_en_espera: LUEGO,
        preguntas_de_salud: "datos de salud: no se piden en un sugerido", alcohol: "Fiestas lo trae apagado, de abogado", destino: "ya va en attrs.to", nombre_de_la_lista: INTERNO },
    },
  },
};
const SUB = {
  lee: {
    id: true, familia: true, cta: true, kinds: true, ask: true /* cada clave se comprueba con su valor */, biz_fields: true, equipo: B, servicios: SUG, edad_min: true, sinPerfil: true,
    control: { lee: { grupo: true, porque: true, permiso }, ignora: { ...interno, aviso: "un aviso de toda la subcategoría no tiene dónde salir; el de cada sugerido sí se carga" } },
    fuera: {
      lee: { secciones: B, apagado_abogado: SUG },
      ignora: { boton: LUEGO, boton2: LUEGO, pide: LUEGO, datos_negocio: LUEGO, nota_perfil: INTERNO, sensible: INTERNO, normas: INTERNO, dudas: INTERNO, servicios_sin_forma: LUEGO,
        apagado_abogado_sin_forma: LUEGO, productos_sin_panel: LUEGO, cta_de_la_lista: INTERNO,
        antes_regla_dg: "Noche: el texto de antes de la regla DG, se queda como historia", regla_por_estado: "Noche: nota para el equipo; la regla por estado es dato de la app, no de la lista", boton_de_la_lista: INTERNO, solo_en_05: INTERNO },
    },
  },
  ignora: { nombre: "el nombre es el de la semilla (subcategories.name)", control_perfil: LUEGO, revisar: INTERNO, fuente: INTERNO },
};
export const LISTA_CLAVES = {
  lee: {
    categoria: true, version: true, familias: { lee: { key: true, es: true, en: true } }, subcategorias: SUB,
    apagado_abogado: { lee: { subcategorias: SUB }, ignora: { que_es: LISTA } },
    fuera: {
      lee: { grupos: { lee: {}, otras: { lee: { op: B, ob: true, de: true }, ignora: { es: "el nombre del grupo lo trae cada sugerido", en: "el nombre del grupo lo trae cada sugerido" } } } },
      ignora: { que_es: LISTA, marcas: LISTA, formas: LISTA, clase_impuesto: LISTA, licencia_licor: INTERNO, normas: INTERNO, productos_sin_panel: LUEGO, datos_negocio_renombrados: INTERNO,
        equivalencias_de_forma: LISTA, opciones_completadas: LISTA, datos_de_muestra: LISTA },
    },
  },
  ignora: { origen: LISTA, en_espera: LUEGO },
};
export const INGLES_CLAVES = { lee: { motivos: { lee: {}, otras: true }, opciones: { lee: {}, otras: true } }, ignora: { que_es: LISTA, permisos: "el nombre de cada permiso va en PERMISO_ETIQ (catalogo-sub-comun.ts)" } };

/* Las claves que no se conocen, con su lugar: [«subcategorias[NEG-FOOD-01].servicios[pan].fuera», «clave»]. Un valor de otro tipo lo rechaza el generador con su propia regla. */
export function clavesDesconocidas(nivel, v, donde = "") {
  if (nivel === true || v === null || typeof v !== "object") return [];
  if (Array.isArray(v)) return v.flatMap((x, i) => clavesDesconocidas(nivel, x, `${donde}[${x?.id ?? x?.key ?? i + 1}]`));
  return Object.entries(v).flatMap(([k, x]) => {
    if (Object.hasOwn(nivel.ignora ?? {}, k)) return [];
    const n = Object.hasOwn(nivel.lee, k) ? nivel.lee[k] : nivel.otras;
    return n === undefined ? [[donde || "la lista", k]] : clavesDesconocidas(n, x, donde ? `${donde}.${k}` : k);
  });
}
