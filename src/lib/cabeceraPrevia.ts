/**
 * El servidor pinta siempre la cabecera de siempre: no sabe qué hay en localStorage. Este guion corre en
 * <head>, antes del primer pintado, y marca <html> para que quien tiene encendida «La línea» vea una barra
 * vacía de su alto en vez de la otra cabecera durante un instante (las reglas están en globals.css).
 * GlobalHeader quita la marca si la variante no está encendida.
 *
 * Aparte de variantes.ts porque lo usa el layout, que es de servidor. La clave es la de `clave('cabecera')`.
 */
export const MARCA_CABECERA = 'data-cabecera-nueva'
export const GUION_CABECERA = `try{if(localStorage.getItem('mirdaily.pantallaNueva.cabecera')==='true')document.documentElement.setAttribute('${MARCA_CABECERA}','')}catch(e){}`
