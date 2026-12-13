'use client'

// Papelera de flashcards: las asignaturas y las tarjetas borradas, recuperables durante 24 horas (mismo patrón
// que la de mazos, mapas y resúmenes). Las tarjetas salen juntas por asignatura y vuelven con su progreso. Las
// de una asignatura que también está borrada no salen sueltas: aparecen al recuperarla.

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useHeaderUI } from '@/providers/HeaderUIProvider'
import { supabase } from '@/lib/supabaseBrowser'
import { GhostButton, Hero, SectionLabel, StickerButton, StickerCard } from '@/components/ui/sticker'
import TrashTimer from '@/components/studio/TrashTimer'
import { useToastDeshacer } from '@/hooks/useToastDeshacer'
import { resolveColor, resolveIcon } from '@/lib/flashcardTheme'
import { fetchFlashcardTrash, restoreFlashcardDeck, restoreFlashcards } from '@/lib/studioFlashcards'
import { grupoRecuperado, porGrupo, tarjetasTexto, type Papelera } from '@/lib/flashcards/papelera'

/** Tarjetas a la vista por asignatura: tras borrar una selección grande puede haber cientos. */
const VISIBLES = 20

function Baldosa({ color, icon }: { color: string | null; icon: string | null }) {
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#2c3e50] text-white"
      style={{ background: resolveColor(color).bg }}
      aria-hidden
    >
      <span className="material-symbols-outlined text-xl">{resolveIcon(icon)}</span>
    </span>
  )
}

export default function FlashcardsPapeleraPage() {
  const router = useRouter()
  const { setBackAction } = useHeaderUI()
  const { avisar, toast } = useToastDeshacer()
  const [token, setToken] = useState('')
  const [papelera, setPapelera] = useState<Papelera | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Lo que se está recuperando: el id del grupo, `grupo:<id>` (todas sus tarjetas) o el de la tarjeta. */
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())

  useEffect(() => {
    setBackAction({ label: 'Estudio', href: '/studio', trail: [{ label: 'Mis flashcards', href: '/flashcards' }], current: 'Papelera' })
    return () => setBackAction(null)
  }, [setBackAction])

  const cargar = useCallback(async (tk: string) => {
    setPapelera(await fetchFlashcardTrash(tk))
  }, [])

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const tk = (await supabase.auth.getSession()).data.session?.access_token
        if (!tk) throw new Error('No hay sesión activa.')
        if (!vivo) return
        setToken(tk)
        const p = await fetchFlashcardTrash(tk)
        if (vivo) setPapelera(p)
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudo cargar la papelera.')
      }
    })()
    return () => {
      vivo = false
    }
  }, [])

  /** Recupera, lo dice y vuelve a pedir la papelera (al volver una asignatura pueden aparecer tarjetas suyas). */
  const recuperar = async (clave: string, accion: () => Promise<string>) => {
    if (ocupado) return
    setOcupado(clave)
    try {
      const hecho = await accion()
      await cargar(token).catch(() => {})
      avisar(hecho)
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo recuperar.', 'error')
    } finally {
      setOcupado(null)
    }
  }

  const recuperarTarjetas = (clave: string, ids: number[], grupo: string) =>
    void recuperar(clave, async () => {
      await restoreFlashcards(token, ids)
      return ids.length === 1 ? `Tarjeta recuperada en «${grupo}»` : `${tarjetasTexto(ids.length)} recuperadas en «${grupo}»`
    })

  const quitarTarjeta = (id: number) => setPapelera((p) => (p ? { ...p, tarjetas: p.tarjetas.filter((t) => t.itemId !== id) } : p))
  const quitarGrupo = (id: string) => setPapelera((p) => (p ? { ...p, grupos: p.grupos.filter((g) => g.id !== id) } : p))

  const deGrupos = papelera ? porGrupo(papelera.tarjetas) : []
  const vacia = papelera !== null && papelera.grupos.length === 0 && papelera.tarjetas.length === 0

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#FAF7F4] text-[#5F6C78]">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        style={{ backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 31px, rgba(125,138,150,0.06) 31px 32px)' }}
      />

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8">
        <Hero
          badge="Mis flashcards"
          badgeIcon="delete"
          title="Papelera"
          subtitle="Lo que borras se guarda 24 horas. Pasado ese tiempo desaparece para siempre."
          actions={
            <GhostButton icon="arrow_back" onClick={() => router.push('/flashcards')}>
              Volver a mis flashcards
            </GhostButton>
          }
        />

        {error ? (
          <p role="alert" className="rounded-2xl bg-[#FAEAED] px-4 py-3 text-sm font-bold text-[#B04A5E]">
            {error}
          </p>
        ) : null}
        {papelera === null && !error ? <p className="py-10 text-center text-sm">Cargando la papelera…</p> : null}

        {vacia ? (
          <StickerCard className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span className="material-symbols-outlined text-5xl text-[#E8A598]" aria-hidden>
              delete_sweep
            </span>
            <p className="text-lg font-black text-[#2C3E50]">La papelera está vacía</p>
            <p className="max-w-md text-sm">Las tarjetas y las asignaturas que borres aparecerán aquí durante 24 horas.</p>
          </StickerCard>
        ) : null}

        {papelera && papelera.grupos.length > 0 ? (
          <section aria-label="Asignaturas borradas">
            <SectionLabel>Asignaturas</SectionLabel>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {papelera.grupos.map((g) => (
                <li key={g.id} className="flex">
                  <StickerCard as="article" className="flex h-full w-full flex-col gap-3 p-5">
                    <div className="flex items-center gap-3">
                      <Baldosa color={g.color} icon={g.icon} />
                      <h2 className="min-w-0 flex-1 truncate text-lg font-black text-[#2C3E50]">{g.name}</h2>
                    </div>
                    <p className="text-xs font-medium">
                      Vuelve con {tarjetasTexto(g.tarjetas)}.
                      {g.borradas > 0
                        ? ` ${g.borradas === 1 ? 'Otra que borraste antes aparecerá' : `Otras ${g.borradas} que borraste antes aparecerán`} aquí al recuperarla.`
                        : ''}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-3">
                      <TrashTimer purgeAt={g.purgeAt} onExpire={() => quitarGrupo(g.id)} />
                      <StickerButton
                        disabled={ocupado !== null}
                        onClick={() =>
                          void recuperar(g.id, async () => {
                            const r = await restoreFlashcardDeck(token, g.id)
                            return grupoRecuperado({ name: r.name || g.name, renamed: r.renamed })
                          })
                        }
                      >
                        {ocupado === g.id ? 'Recuperando…' : 'Recuperar'}
                      </StickerButton>
                    </div>
                  </StickerCard>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {deGrupos.map((g) => {
          const todas = `grupo:${g.id}`
          const vistas = abiertos.has(g.id) ? g.tarjetas : g.tarjetas.slice(0, VISIBLES)
          return (
            <section key={g.id} aria-label={`Tarjetas borradas de ${g.name}`}>
              <StickerCard className="flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Baldosa color={g.color} icon={g.icon} />
                  <div className="min-w-[10rem] flex-1">
                    <h2 className="truncate text-lg font-black text-[#2C3E50]">{g.name}</h2>
                    <p className="text-xs font-medium">{tarjetasTexto(g.tarjetas.length)} en la papelera</p>
                  </div>
                  {g.tarjetas.length > 1 ? (
                    <StickerButton disabled={ocupado !== null} onClick={() => recuperarTarjetas(todas, g.tarjetas.map((t) => t.itemId), g.name)}>
                      {ocupado === todas ? 'Recuperando…' : `Recuperar las ${g.tarjetas.length}`}
                    </StickerButton>
                  ) : null}
                </div>
                <ul className="flex flex-col gap-2">
                  {vistas.map((t) => (
                    <li key={t.itemId} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border-2 border-[#E4DCD8] bg-white px-4 py-3">
                      <div className="min-w-[12rem] flex-1">
                        <p className="line-clamp-2 text-sm font-bold text-[#2C3E50]">{t.front}</p>
                        <p className="line-clamp-1 text-xs">{t.back}</p>
                      </div>
                      <TrashTimer purgeAt={t.purgeAt} onExpire={() => quitarTarjeta(t.itemId)} />
                      <button
                        type="button"
                        aria-label={`Recuperar «${t.front}»`}
                        disabled={ocupado !== null}
                        onClick={() => recuperarTarjetas(String(t.itemId), [t.itemId], g.name)}
                        className="inline-flex min-h-10 items-center rounded-xl border-2 border-[#2c3e50] bg-white px-3.5 text-sm font-extrabold text-[#2C3E50] transition-transform hover:-translate-y-px disabled:opacity-60 disabled:hover:translate-y-0"
                      >
                        {ocupado === String(t.itemId) ? 'Recuperando…' : 'Recuperar'}
                      </button>
                    </li>
                  ))}
                </ul>
                {g.tarjetas.length > vistas.length ? (
                  <button
                    type="button"
                    onClick={() => setAbiertos((s) => new Set(s).add(g.id))}
                    className="self-start text-sm font-bold text-[#2C3E50] underline"
                  >
                    Ver las {g.tarjetas.length}
                  </button>
                ) : null}
              </StickerCard>
            </section>
          )
        })}
      </main>

      {toast}
    </div>
  )
}
