'use client'

// Una sola papelera para todo tu material (tanda 11): mapas, grupos de flashcards, resúmenes y mazos. Cada cosa
// dice cuánto le queda antes de borrarse del todo (24 h) y vuelve a su sitio de un clic.

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { FilaMaterial } from '@/components/library/biblioteca/FilaMaterial'
import { carpetaParaFila } from '@/components/library/biblioteca/useMaterial'
import { Estado, StickerCard } from '@/components/library/biblioteca/ui'
import { PildorasFiltro } from '@/components/ui/PildorasFiltro'
import { Esqueleto, PaginaConMovimiento, RejillaAnimada, entrada } from '@/components/ui/movimiento'
import { useCargaRecordada } from '@/hooks/useMemoriaDePestana'
import { useToastDeshacer } from '@/hooks/useToastDeshacer'
import { useMigas } from '@/providers/HeaderUIProvider'
import { useArbolCarpetas } from '@/lib/carpetas/api'
import { cargarPapelera, recuperar, type MaterialBorrado } from '@/lib/material/api'
import { contarTipos, ETIQUETA_FILTRO, FILTROS_TIPO, TIPO_DE_FILTRO, type FiltroTipo } from '@/lib/material/tipos'

const HORAS = 24
function leQueda(borrado: string, ahora: number) {
  const h = HORAS - (ahora - Date.parse(borrado)) / 3600e3
  return h <= 1 ? 'Se borra en menos de 1 hora' : `Se borra en ${Math.floor(h)} horas`
}

export default function PapeleraPage() {
  const { datos, error, deMemoria, mutar, recargar } = useCargaRecordada('biblioteca:papelera', cargarPapelera)
  const arbol = useArbolCarpetas()
  const [filtro, setFiltro] = useState<FiltroTipo>('todo')
  const [ahora] = useState(() => Date.now())
  const { avisar, toast } = useToastDeshacer()
  useMigas({ label: 'Biblioteca', href: '/library', current: 'Papelera' })

  const cuentas = useMemo(() => contarTipos(datos ?? []), [datos])
  const filas = (datos ?? []).filter((e) => filtro === 'todo' || e.tipo === TIPO_DE_FILTRO[filtro])

  const volver = async (e: MaterialBorrado) => {
    mutar((l) => l.filter((x) => x !== e))
    try {
      await recuperar(e)
      avisar(`«${e.titulo}» ha vuelto a su sitio`)
    } catch (err) {
      avisar(err instanceof Error ? err.message : 'No se pudo recuperar', 'error')
      recargar()
    }
  }

  return (
    <PaginaConMovimiento animarEntrada={!deMemoria}>
      <main className="min-h-screen overflow-x-clip bg-[#FAF7F4] px-4 py-8 text-[#7D8A96] sm:px-6 [@media(max-height:850px)]:py-5">
        <div className="mx-auto flex max-w-6xl flex-col gap-5">
          <motion.header {...entrada(0)}>
            <h1 className="text-3xl leading-tight font-black tracking-tight text-[#2C3E50] sm:text-4xl">Papelera</h1>
            <p className="mt-1 text-sm text-[#5F6C78]">Lo que borras espera aquí {HORAS} horas. Después se elimina del todo.</p>
          </motion.header>
          <motion.div {...entrada(0.05)}>
            <PildorasFiltro
              opciones={FILTROS_TIPO.map((f) => ({ valor: f, etiqueta: ETIQUETA_FILTRO[f], cuenta: datos ? cuentas[f] : null }))}
              valor={filtro}
              onElegir={setFiltro}
              idPildora="papelera-tipo-activo"
              etiqueta="Tipo de material"
            />
          </motion.div>
          <motion.div {...entrada(0.1)}>
            <StickerCard className="p-3 sm:p-4" depth={5}>
              {error && !datos ? <Estado error>{error instanceof Error ? error.message : 'No se pudo cargar la papelera'}</Estado> : null}
              {!datos && !error ? <Esqueleto className="h-15 w-full rounded-2xl" /> : null}
              {datos ? (
                <RejillaAnimada as="ul" className="flex flex-col gap-2" aria-label="Material borrado">
                  {filas.map((e, i) => (
                    <FilaMaterial
                      key={`${e.tipo}:${e.id}`}
                      e={e}
                      indice={i}
                      carpeta={carpetaParaFila(arbol, e)}
                      extra={<p className="mt-0.5 text-[11px] font-bold text-[#A8574A]">{leQueda(e.borrado, ahora)}</p>}
                      acciones={
                        <button
                          type="button"
                          onClick={() => void volver(e)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-xl border-2 border-[#2c3e50] bg-white px-3 py-1.5 text-xs font-black text-[#2C3E50] shadow-[2px_2px_0_0_#2c3e50] transition-[translate,box-shadow] duration-150 hover:-translate-x-px hover:-translate-y-px hover:shadow-[3px_3px_0_0_#2c3e50] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none"
                        >
                          <span className="material-symbols-outlined text-[17px]">undo</span>
                          Recuperar
                        </button>
                      }
                    />
                  ))}
                </RejillaAnimada>
              ) : null}
              {datos && filas.length === 0 ? <Estado>{filtro === 'todo' ? 'La papelera está vacía.' : 'Nada de este tipo en la papelera.'}</Estado> : null}
            </StickerCard>
          </motion.div>
        </div>
        {toast}
      </main>
    </PaginaConMovimiento>
  )
}
