'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useMigas } from '@/providers/HeaderUIProvider'
import { useArbolCarpetas } from '@/lib/carpetas/api'
import { guiaDeAsignatura } from '@/lib/studyGuides'
import { carpetasDeAsignatura, cuentaDe, rutaCarpeta } from '@/lib/carpetas/biblioteca'
import { useDatosAsignatura } from '@/components/library/biblioteca/useDatosAsignatura'
import { IndicadorDominio } from '@/components/library/biblioteca/dominioUi'
import { estadoDominio, porcentaje, UMBRAL_BIEN_LLEVADO } from '@/lib/carpetas/dominio'
import { useScrollRecordado } from '@/hooks/useMemoriaDePestana'
import { useSinClasificar } from '@/components/library/biblioteca/useSinClasificar'
import { usePantallaNueva } from '@/lib/variantes'
import { BotonIA, useCrearIA } from '@/components/library/biblioteca/BotonCrearIA'
import {
  CifrasMaterial,
  CifrasPreguntas,
  Estado,
  HuecoDominio,
  INK,
  SectionLabel,
  Sigla,
  StickerCard,
  TEXTURA_LOMOS,
  colorAcierto,
} from '@/components/library/biblioteca/ui'
import {
  AlturaAnimada,
  EMPUJE_HOVER,
  Esqueleto,
  GIRO_HOVER,
  ItemAnimado,
  NumeroAnimado,
  PEGATINA_3,
  PEGATINA_4,
  PaginaConMovimiento,
  RejillaAnimada,
  TRANSICION,
  entrada,
} from '@/components/ui/movimiento'

// Una asignatura de la Biblioteca: «General» y SOLO los temas en los que el usuario tiene material (§3.3).
// Cada carpeta enseña dos indicadores separados: sus preguntas MIR y su material (D2), y dentro del
// material, la señal de dominio (fase 3) con su propio color, nunca junto a la cifra de preguntas.
// Movimiento: la cabecera y las carpetas entran en cascada la primera vez; al volver (datos en memoria)
// la página ya está hecha y el scroll donde se dejó.

const ESQUELETOS = 4

export default function BibliotecaAsignatura({ subjectId }: { subjectId: number }) {
  const { datos, error, deMemoria, aciertoDe, preguntasDe, dominioDe, dominioDisponible } = useDatosAsignatura(subjectId)
  const asig = datos?.asignatura ?? null

  // Migas antes de pintar (useMigas), para que la cabecera no crezca después y empuje la página. El nombre,
  // del catálogo de la pestaña si ya está (se viene de la portada): sale entero en el primer fotograma.
  const catalogo = useArbolCarpetas()
  useMigas({ label: 'Biblioteca', href: '/library', current: asig?.nombreCorto ?? catalogo?.find((a) => a.id === subjectId)?.nombreCorto })

  const raizScroll = useScrollRecordado(`biblioteca:asignatura:${subjectId}`, !!datos)

  const carpetas = useMemo(() => (asig && datos ? carpetasDeAsignatura(asig, datos.elementos) : []), [asig, datos])
  const total = useMemo(() => cuentaDe(datos?.elementos ?? []), [datos])
  const guia = guiaDeAsignatura(subjectId)
  const general = aciertoDe(null)
  // Ajustes › «Pantallas en prueba»: la Biblioteca ampliada (crear con IA aquí y los temas vacíos a mano).
  const nueva = usePantallaNueva('biblioteca')
  const crear = useCrearIA(asig ? { carpeta: { subjectId, topicId: null }, desde: `${asig.nombreCorto} › General` } : null, nueva)
  const [verVacios, setVerVacios] = useState(false)
  const vacios = asig ? asig.temas.filter((t) => !carpetas.some((c) => c.topicId === t.id)) : []
  // Las carpetas que pueden tener señal: las que tienen algún grupo de flashcards o de resúmenes.
  const medibles = carpetas.filter((c) => c.cuenta.flashcards + c.cuenta.resumenes > 0)
  const hayAcierto = general.acierto !== null && general.respondidas > 0
  const sinClasificar = useSinClasificar()
  const sugeridos = sinClasificar.porAsignatura.get(subjectId) ?? 0
  // La cabecera sale ya con el catálogo de la pestaña (nombre, sigla, temas; lo trae lo sin clasificar, que
  // la portada deja en memoria) y la guía (va en el código); los datos solo rellenan sus tres cifras. Antes
  // era un esqueleto 74 px más bajo que la cabecera real y, al llegar los datos, todo lo de debajo bajaba
  // de golpe (medido el 02/12/2026).
  const cabecera = asig ?? sinClasificar.arbol?.find((a) => a.id === subjectId) ?? null

  if (error) {
    return (
      <PaginaConMovimiento>
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
          <motion.div {...entrada(0)}>
            <StickerCard className="p-6">
              <Estado error={!error.noExiste}>{error.noExiste ? 'Esa asignatura no está en la Biblioteca.' : error.mensaje}</Estado>
              <p className="text-center">
                <Link href="/library" className="text-sm font-black text-[#C97D6F] hover:underline">
                  Volver a la Biblioteca
                </Link>
              </p>
            </StickerCard>
          </motion.div>
        </main>
      </PaginaConMovimiento>
    )
  }

  return (
    <PaginaConMovimiento animarEntrada={!deMemoria}>
      <main ref={raizScroll} className="min-h-screen overflow-x-clip bg-[#FAF7F4] px-4 py-8 text-[#7D8A96] sm:px-6 [@media(max-height:850px)]:py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 [@media(max-height:850px)]:gap-6">
          {!cabecera ? (
            <CabeceraEsqueleto conGuia={!!guia} />
          ) : (
            <motion.header
              className="relative overflow-hidden rounded-3xl border-2 border-[#2c3e50] bg-gradient-to-br from-white via-[#FFFBFA] to-[#FFF2ED] px-6 py-6 sm:px-8"
              style={{ boxShadow: `7px 7px 0 0 ${INK}` }}
              {...entrada(0)}
            >
              <div className="pointer-events-none absolute inset-0" style={TEXTURA_LOMOS} />
              <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
                <Sigla asignatura={cabecera} grande />
                <div className="min-w-0 flex-1">
                  <h1 className="text-3xl leading-tight font-black tracking-tight text-[#2C3E50] sm:text-4xl">{cabecera.nombre}</h1>
                  <p className="mt-1 text-base text-[#7D8A96]">
                    {cabecera.subtitulo ??
                      (cabecera.temas.length ? `${cabecera.temas.length} temas en el catálogo` : 'Sus temas llegarán con su paquete de preguntas')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 md:justify-end">
                  <span className="flex items-baseline gap-1.5 rounded-xl border-2 border-[#EAE4E2] bg-white px-3 py-2">
                    {datos ? <NumeroAnimado valor={datos.preguntas.total} className="text-lg font-black text-[#2C3E50]" /> : <CifraEnCamino />}
                    <span className="text-[11px] font-bold tracking-wide text-[#7D8A96]/70 uppercase">preguntas MIR</span>
                  </span>
                  <span className="flex items-baseline gap-1.5 rounded-xl border-2 border-[#EAE4E2] bg-white px-3 py-2">
                    {/* El acierto llega en otra petición: el guion se funde con la cifra en vez de saltar. */}
                    <AnimatePresence initial={false} mode="popLayout">
                      {hayAcierto ? (
                        <motion.span
                          key="acierto"
                          className="transition-colors duration-300"
                          style={{ color: colorAcierto(general.acierto ?? 0) }}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.3 }}
                        >
                          <NumeroAnimado valor={Math.round(general.acierto ?? 0)} sufijo=" %" className="text-lg font-black" />
                        </motion.span>
                      ) : (
                        <motion.span key="guion" className="text-lg font-black text-[#7D8A96]" exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                          —
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <span className="text-[11px] font-bold tracking-wide text-[#7D8A96]/70 uppercase">acierto</span>
                  </span>
                  <span className="flex items-baseline gap-1.5 rounded-xl border-2 border-[#EAE4E2] bg-white px-3 py-2">
                    {datos ? <NumeroAnimado valor={total.total} className="text-lg font-black text-[#E8A598]" /> : <CifraEnCamino />}
                    <span className="text-[11px] font-bold tracking-wide text-[#7D8A96]/70 uppercase">de tu material</span>
                  </span>
                </div>
              </div>
              {guia || crear.disponible ? (
              <div className="relative mt-5 flex flex-wrap items-center gap-3">
              {guia ? (
                <Link href={`/library/${subjectId}/guia`} className="group relative inline-flex rounded-2xl outline-none">
                  <span className={`inline-flex items-center gap-2 rounded-2xl border-2 border-[#2c3e50] px-4 py-2 text-sm font-black ${nueva ? 'bg-white text-[#2C3E50]' : 'bg-[#E8A598] text-white'} ${PEGATINA_3}`}>
                    <span className="material-symbols-outlined text-[18px]">menu_book</span>
                    Guía de estudio {guia.targetExam}
                  </span>
                </Link>
              ) : null}
              {crear.disponible ? <BotonIA onClick={() => crear.elegir()}>Crear con IA en {cabecera.nombreCorto}</BotonIA> : null}
              </div>
              ) : null}
            </motion.header>
          )}

          {/* Lo sin clasificar que parece de esta asignatura: se revisa (y se acepta) en «Sin clasificar». */}
          {/* Márgenes negativos: con el aviso oculto (alto 0) el hueco entre bloques no cambia, y la sombra dura
              del aviso cabe dentro del recorte de la altura animada. */}
          <AlturaAnimada className="-mx-2 -my-4 [@media(max-height:850px)]:-my-3">
            <AnimatePresence initial={false}>
              {cabecera && sugeridos > 0 ? (
                <motion.div key="sugeridos" className="px-2 py-4 [@media(max-height:850px)]:py-3" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={TRANSICION}>
                  <Link href={`/library/sin-clasificar?asignatura=${subjectId}`} className="group block rounded-2xl outline-none">
                    <span
                      className={`flex items-center gap-3 rounded-2xl border-2 border-[#2c3e50] bg-[#FCEFEC] px-4 py-3 text-sm text-[#2C3E50] ${PEGATINA_3}`}
                    >
                      <span className={`inline-flex shrink-0 text-[#C97D6F] ${GIRO_HOVER}`} aria-hidden>
                        <span className="material-symbols-outlined text-[22px]">auto_awesome</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="font-black">
                          {sugeridos} {sugeridos === 1 ? 'elemento sin clasificar parece' : 'elementos sin clasificar parecen'} de {cabecera.nombreCorto}.
                        </b>{' '}
                        <span className="text-[#7D8A96]">Revísalos y muévelos aquí de una vez.</span>
                      </span>
                      <span className={`shrink-0 font-black text-[#C97D6F] ${EMPUJE_HOVER}`}>
                        <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                      </span>
                    </span>
                  </Link>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </AlturaAnimada>

          <motion.section {...entrada(0.08)}>
            <SectionLabel>Tus carpetas</SectionLabel>
            {datos && asig && carpetas.length === 0 ? (
              <motion.div {...entrada(0.1)}>
                <StickerCard className="flex flex-col items-center gap-3 p-8 text-center" depth={4}>
                  <span className="material-symbols-outlined text-[40px] text-[#E8A598]">folder_open</span>
                  <p className="max-w-md text-sm text-[#7D8A96]">
                    Aún no tienes material en {asig.nombreCorto}. Cuando guardes aquí un mapa, un grupo de flashcards o de resúmenes, sus temas
                    aparecerán en esta página, cada uno junto a sus preguntas MIR.
                  </p>
                  <Link
                    href={sugeridos > 0 ? `/library/sin-clasificar?asignatura=${subjectId}` : '/library/sin-clasificar'}
                    className="text-sm font-black text-[#C97D6F] hover:underline"
                  >
                    Ordenar lo que tienes sin clasificar
                  </Link>
                </StickerCard>
              </motion.div>
            ) : (
              <RejillaAnimada className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Carpetas de la asignatura">
                {!datos
                  ? Array.from({ length: ESQUELETOS }, (_, i) => (
                      <ItemAnimado key={`esqueleto-${i}`} indice={i} className="h-full">
                        <CarpetaEsqueleto />
                      </ItemAnimado>
                    ))
                  : null}
                {carpetas.map((c, i) => {
                  const a = aciertoDe(c.topicId)
                  return (
                    <ItemAnimado key={c.topicId ?? 'general'} indice={i} className="h-full">
                      <Link href={rutaCarpeta(subjectId, c.topicId)} className="group block h-full rounded-3xl outline-none">
                        <StickerCard className={`flex h-full flex-col gap-3 p-5 ${PEGATINA_4}`} style={{ boxShadow: undefined }}>
                          <div className="flex items-start gap-3">
                            <span className={`inline-flex shrink-0 ${GIRO_HOVER}`} aria-hidden>
                              <span className="material-symbols-outlined text-[26px] text-[#E8A598]">{c.topicId === null ? 'folder_special' : 'folder'}</span>
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-lg leading-tight font-black text-[#2C3E50] transition-colors duration-200 group-hover:text-[#C97D6F]">{c.nombre}</h3>
                              {c.topicId === null ? <p className="text-xs text-[#7D8A96]">Lo que abarca varios temas de la asignatura</p> : null}
                            </div>
                            <span className={`shrink-0 text-[#7D8A96] ${EMPUJE_HOVER}`} aria-hidden>
                              <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                            </span>
                          </div>
                          <div className="mt-auto grid grid-cols-2 gap-3 border-t-2 border-dashed border-[#EAE4E2] pt-3">
                            <div className="flex flex-col gap-1">
                              <span className="text-[11px] font-black tracking-wide text-[#7D8A96]/70 uppercase">
                                Preguntas MIR{c.topicId === null ? ' · toda' : ''}
                              </span>
                              <CifrasPreguntas preguntas={preguntasDe(c.topicId)} acierto={a.acierto} respondidas={a.respondidas} />
                            </div>
                            <div className="flex min-w-0 flex-col gap-1">
                              <span className="text-[11px] font-black tracking-wide text-[#7D8A96]/70 uppercase">Tu material</span>
                              <CifrasMaterial cuenta={c.cuenta} compacto />
                              {dominioDisponible !== false ? <IndicadorDominio d={dominioDe(c.topicId)} cargando={dominioDisponible === null} /> : null}
                            </div>
                          </div>
                        </StickerCard>
                      </Link>
                    </ItemAnimado>
                  )
                })}
              </RejillaAnimada>
            )}
            {/* Los temas del catálogo sin material, plegados: están a mano para crear en ellos sin llenar la página. */}
            {vacios.length > 0 && !nueva ? (
              <motion.p className="mt-4 text-xs text-[#7D8A96]" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {vacios.length} {vacios.length === 1 ? 'tema' : 'temas'} del catálogo sin material: no se enseñan hasta que archives algo en ellos (al guardar o con «Mover a…»).
              </motion.p>
            ) : null}
            {vacios.length > 0 && nueva ? (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => setVerVacios((v) => !v)}
                  aria-expanded={verVacios}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#EAE4E2] bg-white py-1.5 pr-2.5 pl-4 text-sm font-extrabold text-[#5F6C78] transition-colors hover:border-[#2c3e50] hover:text-[#2C3E50]"
                >
                  {verVacios ? 'Ocultar' : 'Ver'} {vacios.length === 1 ? 'el tema sin material' : `los ${vacios.length} temas sin material`}
                  <span className={`inline-flex transition-transform duration-300 ${verVacios ? 'rotate-180' : ''}`} aria-hidden>
                    <span className="material-symbols-outlined text-[20px]">expand_more</span>
                  </span>
                </button>
                <AlturaAnimada>
                  {verVacios ? (
                    <motion.ul className="grid grid-cols-1 gap-2 pt-3 pb-1 sm:grid-cols-2 lg:grid-cols-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
                      {vacios.map((t) => (
                        <li key={t.id} className="flex min-h-13 items-center gap-2 rounded-2xl border-2 border-dashed border-[#D9CFC9] px-3 py-1.5">
                          <span className="min-w-0 flex-1 text-sm leading-tight font-bold text-[#5F6C78]">{t.nombre}</span>
                          {crear.disponible ? (
                            <button
                              type="button"
                              onClick={() => crear.elegir({ carpeta: { subjectId, topicId: t.id }, desde: `${asig?.nombreCorto} › ${t.nombre}` })}
                              aria-label={`Crear con IA en ${t.nombre}`}
                              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-black text-[#A8574A] transition-colors hover:bg-[#FCEFEC]"
                            >
                              <span className="material-symbols-outlined text-[17px]">add</span>
                              Crear aquí
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </motion.ul>
                  ) : null}
                </AlturaAnimada>
              </div>
            ) : null}
          </motion.section>

          {carpetas.length > 0 && dominioDisponible === false ? (
            <motion.div {...entrada(0)}>
              <HuecoDominio />
            </motion.div>
          ) : null}
          {medibles.length > 0 && dominioDisponible ? (
            <motion.p className="text-xs text-[#7D8A96]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
              {medibles.filter((c) => estadoDominio(dominioDe(c.topicId)) === 'bien').length} de {medibles.length}{' '}
              {medibles.length === 1 ? 'carpeta con flashcards o resúmenes está bien llevada' : 'carpetas con flashcards o resúmenes están bien llevadas'} (recordarías hoy al
              menos el {porcentaje(UMBRAL_BIEN_LLEVADO.dominio)} % y has visto el {porcentaje(UMBRAL_BIEN_LLEVADO.cobertura)} % o más). Los mapas no cuentan: no registran estudio.
            </motion.p>
          ) : null}
        </div>
        {crear.capa}
      </main>
    </PaginaConMovimiento>
  )
}

/** Una cifra de la cabecera que aún no ha llegado: un hueso con el alto de la línea de la cifra (text-lg). */
function CifraEnCamino() {
  return (
    <span className="text-lg leading-7 font-black" aria-hidden>
      <span className="inline-block h-4 w-9 rounded-full bg-[#F0EAE7] align-middle motion-safe:animate-pulse" />
    </span>
  )
}

/**
 * La cabecera mientras no se sabe ni qué asignatura es (sin el catálogo en la pestaña: enlace directo).
 * Mismas cajas, rellenos y letras que la de verdad (el hueso va dentro de líneas del mismo tamaño), y el
 * hueco del botón de la guía si la tiene: mide lo mismo y, al llegar, no empuja lo de debajo.
 */
function CabeceraEsqueleto({ conGuia }: { conGuia: boolean }) {
  const hueso = 'inline-block rounded-full bg-[#F0EAE7] align-middle motion-safe:animate-pulse'
  return (
    <div className="rounded-3xl border-2 border-[#EAE4E2] bg-white/70 px-6 py-6 sm:px-8" aria-hidden>
      <div className="flex flex-col gap-5 md:flex-row md:items-center">
        <Esqueleto className="h-14 w-14 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-3xl leading-tight font-black sm:text-4xl">
            <span className={`${hueso} h-[0.8em] w-2/3`} />
          </p>
          <p className="mt-1 text-base">
            <span className={`${hueso} h-4 w-1/3`} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          {['w-36', 'w-24', 'w-32'].map((ancho) => (
            <span key={ancho} className="flex items-baseline gap-1.5 rounded-xl border-2 border-[#EAE4E2] bg-white/60 px-3 py-2">
              <span className="text-lg leading-7">
                <span className={`${hueso} h-4 ${ancho}`} />
              </span>
            </span>
          ))}
        </div>
      </div>
      {/* El botón de la guía: mismo margen y alto (borde + relleno + una línea de texto pequeño). */}
      {conGuia ? <Esqueleto className="mt-5 h-10 w-52 rounded-2xl" /> : null}
    </div>
  )
}

/** Hueco de una carpeta: icono, nombre y las dos columnas de cifras. */
function CarpetaEsqueleto() {
  return (
    <div className="flex h-full flex-col gap-3 rounded-3xl border-2 border-[#EAE4E2] bg-white/70 p-5" aria-hidden>
      <div className="flex items-start gap-3">
        <Esqueleto className="h-7 w-7 rounded-lg" />
        <Esqueleto className="mt-1 h-5 w-1/2" />
      </div>
      <div className="mt-auto grid grid-cols-2 gap-3 border-t-2 border-dashed border-[#EAE4E2] pt-3">
        <div className="flex flex-col gap-2">
          <Esqueleto className="h-3 w-20" />
          <Esqueleto className="h-5 w-24" />
        </div>
        <div className="flex flex-col gap-2">
          <Esqueleto className="h-3 w-16" />
          <Esqueleto className="h-5 w-20" />
        </div>
      </div>
    </div>
  )
}
