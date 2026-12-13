'use client'

// La lista única de la Biblioteca (tanda 11): todo tu material, de cualquier tipo, con filtros por tipo y
// asignatura, buscador sin tildes y su tema a la vista. ?tipo=mapas la abre ya filtrada.

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useDeferredValue, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import MoverACarpeta from '@/components/carpetas/MoverACarpeta'
import { BotonIA, useCrearIA } from '@/components/library/biblioteca/BotonCrearIA'
import { EnElTexto, FilaMaterial } from '@/components/library/biblioteca/FilaMaterial'
import { useBuscarDentro, useMaterialBuscado } from '@/components/library/biblioteca/useBuscarDentro'
import { carpetaParaFila, useMaterial } from '@/components/library/biblioteca/useMaterial'
import { Estado, StickerCard } from '@/components/library/biblioteca/ui'
import { PildorasFiltro } from '@/components/ui/PildorasFiltro'
import { Esqueleto, PaginaConMovimiento, RejillaAnimada, entrada } from '@/components/ui/movimiento'
import { useEstadoRecordado } from '@/hooks/useMemoriaDePestana'
import { useToastDeshacer } from '@/hooks/useToastDeshacer'
import { useMigas } from '@/providers/HeaderUIProvider'
import { useArbolCarpetas } from '@/lib/carpetas/api'
import { normalizar } from '@/lib/carpetas/sugerir'
import { aLaPapelera, recuperar, type Material } from '@/lib/material/api'
import { contarTipos, ETIQUETA_FILTRO, FILTROS_TIPO, TIPO_DE_FILTRO, TIPOS, type FiltroTipo } from '@/lib/material/tipos'

type Orden = 'recientes' | 'hoy' | 'nombre'
const ORDENES: Record<Orden, string> = { recientes: 'Lo último tocado', hoy: 'Lo que toca hoy', nombre: 'Nombre (A–Z)' }
/** Lo que se gana abriendo la página propia de cada tipo. */
const EN_SU_PAGINA: Record<Exclude<FiltroTipo, 'todo'>, string> = {
  mapas: 'miniaturas, fijados y tutorial',
  flashcards: 'previsión de repasos y estadísticas',
  resumenes: 'borradores y párrafos',
  mazos: 'orden y portadas de tus mazos',
}
const CAMPO = 'rounded-2xl border-2 border-[#EAE4E2] bg-white text-sm font-semibold text-[#2C3E50] transition-colors outline-none hover:border-[#D9CFC9] focus-within:border-[#2c3e50] focus:border-[#2c3e50]'

function Lista() {
  const router = useRouter()
  const pedido = useSearchParams().get('tipo') as FiltroTipo | null
  const tipo: FiltroTipo = pedido && FILTROS_TIPO.includes(pedido) ? pedido : 'todo'
  const { datos, error, deMemoria, mutar, recargar } = useMaterial()
  const arbol = useArbolCarpetas()
  const [busca, setBusca] = useEstadoRecordado('biblioteca:lista:busca', '')
  const [asignatura, setAsignatura] = useEstadoRecordado<string>('biblioteca:lista:asignatura', 'todas')
  const [orden, setOrden] = useEstadoRecordado<Orden>('biblioteca:lista:orden', 'recientes')
  const [moviendo, setMoviendo] = useState<Material | null>(null)
  const { ofrecerDeshacer, avisar, toast } = useToastDeshacer()
  const crear = useCrearIA()
  const q = normalizar(useDeferredValue(busca))

  const titulo = tipo === 'todo' ? 'Todo tu material' : TIPOS[TIPO_DE_FILTRO[tipo]].paginaNombre
  useMigas({ label: 'Biblioteca', href: '/library', current: tipo === 'todo' ? 'Todo tu material' : ETIQUETA_FILTRO[tipo] })

  // Primero la asignatura y la búsqueda (de ahí salen los contadores de cada tipo) y después el tipo.
  const deAsignatura = useMemo(
    () =>
      (datos?.elementos ?? []).filter(
        (e) => asignatura === 'todas' || (asignatura === 'sin' ? e.tipo !== 'mazo' && e.carpeta.subjectId === null : String(e.carpeta.subjectId) === asignatura),
      ),
    [datos, asignatura],
  )
  const dentro = useBuscarDentro(q)
  const suCarpeta = useCallback((e: Material) => carpetaParaFila(arbol, e)?.nombre ?? '', [arbol])
  const previas = useMaterialBuscado(deAsignatura, q, dentro, suCarpeta)
  const { filas, cuentas } = useMemo(() => {
    const lista = tipo === 'todo' ? previas : previas.filter((e) => e.tipo === TIPO_DE_FILTRO[tipo])
    const por: Record<Orden, (a: Material, b: Material) => number> = {
      recientes: (a, b) => String(b.actualizado ?? '').localeCompare(String(a.actualizado ?? '')),
      hoy: (a, b) => (b.hoy ?? 0) - (a.hoy ?? 0),
      nombre: (a, b) => a.titulo.localeCompare(b.titulo, 'es'),
    }
    // Buscando, manda lo que mejor coincide (el nombre antes que el texto), salvo que se pida otro orden.
    return { filas: q && orden === 'recientes' ? lista : [...lista].sort(por[orden]), cuentas: contarTipos(previas) }
  }, [previas, q, tipo, orden])

  const conMaterial = useMemo(() => {
    const ids = new Set((datos?.elementos ?? []).map((e) => e.carpeta.subjectId))
    return (arbol ?? []).filter((a) => ids.has(a.id))
  }, [arbol, datos])

  const borrar = async (e: Material) => {
    mutar((d) => ({ elementos: d.elementos.filter((x) => x !== e), papelera: d.papelera + 1 }))
    try {
      await aLaPapelera(e)
      ofrecerDeshacer(`«${e.titulo}» está en la papelera`, async () => {
        await recuperar(e)
        recargar()
        return 'Recuperado'
      })
    } catch (err) {
      avisar(err instanceof Error ? err.message : 'No se pudo borrar', 'error')
      recargar()
    }
  }

  return (
    <PaginaConMovimiento animarEntrada={!deMemoria}>
      <main className="min-h-screen overflow-x-clip bg-[#FAF7F4] px-4 py-8 text-[#7D8A96] sm:px-6 [@media(max-height:850px)]:py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-5">
          <motion.header className="flex flex-wrap items-center justify-between gap-4" {...entrada(0)}>
            <div className="min-w-0">
              <h1 className="text-3xl leading-tight font-black tracking-tight text-[#2C3E50] sm:text-4xl">{titulo}</h1>
              <p className="mt-1 text-sm text-[#5F6C78]">
                {tipo === 'todo' ? (
                  'Mapas, flashcards, resúmenes y mazos en una lista, con su tema a la vista.'
                ) : (
                  <Link href={TIPOS[TIPO_DE_FILTRO[tipo]].pagina} className="font-bold text-[#A8574A] hover:underline">
                    Abrir la página completa: {EN_SU_PAGINA[tipo]}
                  </Link>
                )}
              </p>
            </div>
            {crear.disponible ? <BotonIA onClick={() => crear.elegir()} /> : null}
          </motion.header>

          <motion.div className="flex flex-col gap-3" {...entrada(0.05)}>
            <PildorasFiltro
              opciones={FILTROS_TIPO.map((f) => ({ valor: f, etiqueta: ETIQUETA_FILTRO[f], cuenta: datos ? cuentas[f] : null }))}
              valor={tipo}
              onElegir={(f) => router.replace(f === 'todo' ? '/library/lista' : `/library/lista?tipo=${f}`, { scroll: false })}
              idPildora="material-tipo-activo"
              etiqueta="Tipo de material"
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className={`flex min-w-0 flex-1 cursor-text items-center gap-2 px-3 ${CAMPO}`}>
                <span className="inline-flex text-[#7D8A96]" aria-hidden>
                  <span className="material-symbols-outlined text-[20px]">search</span>
                </span>
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Busca por nombre, tema o texto…" aria-label="Buscar en tu material" className="min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-[#7D8A96]" />
              </label>
              <div className="flex gap-2">
                <select value={asignatura} onChange={(e) => setAsignatura(e.target.value)} aria-label="Asignatura" className={`min-w-0 flex-1 px-3 py-2.5 sm:w-58 ${CAMPO}`}>
                  <option value="todas">Todas las asignaturas</option>
                  {conMaterial.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.nombreCorto}
                    </option>
                  ))}
                  <option value="sin">Sin clasificar</option>
                </select>
                <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Orden" className={`min-w-0 flex-1 px-3 py-2.5 sm:w-46 ${CAMPO}`}>
                  {(Object.keys(ORDENES) as Orden[]).map((o) => (
                    <option key={o} value={o}>
                      {ORDENES[o]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </motion.div>

          <motion.div {...entrada(0.1)}>
            <StickerCard className="p-3 sm:p-4" depth={5}>
              {error && !datos ? <Estado error>{error instanceof Error ? error.message : 'No se pudo cargar tu material'}</Estado> : null}
              {!datos && !error ? (
                <div className="flex flex-col gap-2" aria-hidden>
                  {Array.from({ length: 6 }, (_, i) => (
                    <Esqueleto key={i} className="h-15 w-full rounded-2xl" />
                  ))}
                </div>
              ) : null}
              {datos ? (
                <RejillaAnimada as="ul" className="flex flex-col gap-2" aria-label="Tu material">
                  {filas.map((e, i) => (
                    <FilaMaterial
                      key={`${e.tipo}:${e.id}`}
                      e={e}
                      indice={i}
                      q={q}
                      carpeta={carpetaParaFila(arbol, e)}
                      extra={dentro.has(e.id) ? <EnElTexto h={dentro.get(e.id)!} q={q} /> : null}
                      gestion
                      onMover={e.tipo === 'mazo' ? undefined : () => setMoviendo(e)}
                      onPapelera={e.fijo ? undefined : () => void borrar(e)}
                    />
                  ))}
                </RejillaAnimada>
              ) : null}
              <AnimatePresence initial={false}>
                {datos && filas.length === 0 ? (
                  <motion.div key="vacio" className="flex flex-col items-center gap-3 py-10 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <p className="text-sm font-bold text-[#5F6C78]">{busca || asignatura !== 'todas' ? 'Nada con esos filtros.' : 'Aún no tienes nada de este tipo.'}</p>
                    {busca || asignatura !== 'todas' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBusca('')
                          setAsignatura('todas')
                        }}
                        className="rounded-full border-2 border-[#2c3e50] bg-white px-4 py-1.5 text-sm font-extrabold text-[#2C3E50] hover:bg-[#FAF7F4]"
                      >
                        Quitar los filtros
                      </button>
                    ) : null}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </StickerCard>
          </motion.div>

          <Link href="/library/papelera" className="inline-flex items-center gap-1.5 self-start text-sm font-bold text-[#5F6C78] hover:text-[#2C3E50]">
            <span className="material-symbols-outlined text-[18px]">delete</span>
            Papelera{datos?.papelera ? ` (${datos.papelera})` : ''}
          </Link>
        </div>
        {moviendo && moviendo.tipo !== 'mazo' ? (
          <MoverACarpeta tipo={moviendo.tipo} id={moviendo.id} titulo={moviendo.titulo} actual={moviendo.carpeta} onClose={() => setMoviendo(null)} onMovido={() => recargar()} />
        ) : null}
        {crear.capa}
        {toast}
      </main>
    </PaginaConMovimiento>
  )
}

export default function ListaMaterialPage() {
  return (
    <Suspense>
      <Lista />
    </Suspense>
  )
}
