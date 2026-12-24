/* To'Latino Design System — fuente de verdad en código (decisión L).
   Los componentes se portan desde docs/diseno/design-system/components-web/ (132) en la Fase 0, bloque 2. */
export { Wordmark } from "./core/Wordmark";
export { IconoSeccion, type SeccionIcono } from "./core/IconoSeccion";
export { FilaComentario, EnlaceRespuestas, type FilaComentarioProps, type FilaComentarioNegocio } from "./core/FilaComentario";
export { CajaComentar, type CajaComentarProps } from "./core/CajaComentar";
export { ChipOrden, type OpcionOrden } from "./core/ChipOrden";
export { Esq, EsqTexto, EsqCirculo, EsqZona } from "./core/Esqueleto";
export { Foto, type FotoProps } from "./core/Foto";
export { PestanasFicha, type PestanasFichaProps, type PestanaFicha } from "./core/PestanasFicha";
export { TarjetaVitrina, FilaFree, TarjetaVitrinaEsqueleto, FilaFreeEsqueleto, CATALOGO_TIPADAS, type TarjetaVitrinaProps, type FilaFreeProps, type VitrinaChip } from "./core/Vitrina";
export { Veredicto, Visor, Cifras, Pulgar, Ultimo, Progreso, Descarga, Entregas, CATALOGO_PUERTA, type Tono as TonoPuerta, type AccionV as AccionVeredicto, type VeredictoP as VeredictoProps, type VisorP as VisorProps, type PulgarItem } from "./core/Puerta";
export { ANCHOS_FOTO, fotoSrc, fotoFondo, fotoCss, fotoSrcSet } from "./foto";
export * from "./ds/index";
export { CATALOGO } from "./ds/catalogo";
export { PanelBloque, PanelBloques, CampoDinero, CampoCantidad, type CampoDineroProps, type CampoCantidadProps, type CampoLeido, pasoSrv, type PasoSrv, type Bloque as PanelBloqueT, type Fila as PanelFila, type Accion as PanelAccion, type Dia as PanelDia } from "./panel/Bloques";
export { CampoDinero, CampoCantidad, type CampoDineroProps, type CampoCantidadProps, type CampoLeido } from "./panel/Bloques";
export { IconoCategoria } from "./core/IconoCategoria";
export { ICONO_DE_SUBCATEGORIA } from "./core/iconos-categoria-mapa";
export { TarjetaCategoria, type TarjetaCategoriaProps, type PildoraCategoria, type TonoPildora } from "./core/TarjetaCategoria";
export { ColumnaFiltros, CuerpoFiltros, type ColumnaFiltrosProps, type CuerpoFiltrosProps, type GrupoFiltro, type FilaFiltro, type OpcionSegmento, type AccionFiltro } from "./core/ColumnaFiltros";
export { HojaFiltros, type HojaFiltrosProps } from "./core/HojaFiltros";
export { FilaIconos, type FilaIconosProps, type ItemIcono } from "./core/FilaIconos";
export { PestanasCategoria, type PestanasCategoriaProps, type PestanaCategoria } from "./core/PestanasCategoria";
export { Paginacion, numerosPagina, type PaginacionProps } from "./core/Paginacion";
export { ChipsMarcados, type ChipsMarcadosProps, type ChipMarcado } from "./core/ChipsMarcados";
export { OrdenarMenu, type OrdenarMenuProps, type OpcionOrdenCategoria } from "./core/OrdenarMenu";

export { FlyerEvento, type FlyerEventoProps } from "./core/FlyerEvento";
export { CarruselDias, type CarruselDiasProps, type DiaCarrusel } from "./core/CarruselDias";
