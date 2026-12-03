import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import GuideEffortMatrix from '@/components/library/guide/GuideEffortMatrix'
import GuideHeatmap from '@/components/library/guide/GuideHeatmap'
import GuideMasonry from '@/components/library/guide/GuideMasonry'
import GuidePriorityMap from '@/components/library/guide/GuidePriorityMap'
import GuideQuestionCard from '@/components/library/guide/GuideQuestionCard'
import ReportButton from '@/components/report/ReportButton'
import GuideTopicCard from '@/components/library/guide/GuideTopicCard'
import GuideTrendChart from '@/components/library/guide/GuideTrendChart'
import GuideTrendShift from '@/components/library/guide/GuideTrendShift'
import { TIER_STYLES, cssVars } from '@/components/library/guide/guideStyles'
import GuideCountUp from '@/components/library/guide/GuideCountUp'
import GuideReveal from '@/components/library/guide/GuideReveal'
import GuideHeaderCrumbs from '@/components/library/guide/GuideHeaderCrumbs'
import { GuideQuizProvider, GuideQuizScore } from '@/components/library/guide/GuideQuiz'
import GuideTableOfContents, { GuideSectionChips, type GuideTocItem } from '@/components/library/guide/GuideTableOfContents'
import { ASIGNATURA_DE_GUIA, guiaDeAsignatura } from '@/lib/studyGuides'
import { idDeSegmento } from '@/lib/carpetas/biblioteca'
import { RECENT_WINDOW, formatAvg, subjectPerYear, withStats } from '@/lib/studyGuides/stats'
import type { GuideQuestionKind, GuideTier } from '@/types/studyGuide'

type LibraryGuidePageProps = {
  params: Promise<{ subjectId: string }>
}

const QUESTION_GROUPS: Array<{ kind: GuideQuestionKind; title: string; tocLabel?: string; description: string }> = [
  { kind: 'bloque', title: 'Bloque de la asignatura', description: 'Las que evalúan esta asignatura: las de su bloque y las que salieron sueltas en otras zonas del examen.' },
  { kind: 'reserva', title: 'Preguntas de reserva', description: 'Solo puntúan si se anula alguna, pero dicen qué tenía en mente el tribunal.' },
  {
    kind: 'frontera',
    title: 'También en otras asignaturas',
    tocLabel: 'Otras asignaturas',
    description: 'Preguntas de otros bloques que se contestan con lo que estudias aquí.',
  },
]

// La URL lleva el id de la asignatura del catálogo (/library/3080/guia). Las de la maqueta llevaban la clave
// de texto de la guía (/library/reumatologia/guia): las redirige next.config.ts, porque los reportes viejos
// enlazan así.
// Estática (02/12/2026): las guías son contenido fijo del código, así que se generan TODAS en la build y
// cualquier otra asignatura da 404 sin pasar por el servidor. El botón «Guía de estudio» la precarga entera
// y el clic no espera (antes, ~350 ms: la página pesa 315 KB).
export const dynamicParams = false

export function generateStaticParams() {
  return Object.values(ASIGNATURA_DE_GUIA).map((id) => ({ subjectId: String(id) }))
}

function guiaDeRuta(segmento: string) {
  const id = idDeSegmento(segmento)
  return id === null ? null : guiaDeAsignatura(id)
}

export async function generateMetadata({ params }: LibraryGuidePageProps): Promise<Metadata> {
  const { subjectId } = await params
  const guide = guiaDeRuta(subjectId)
  return { title: guide ? `Guía de estudio · ${guide.title} | MIRDaily` : 'Guía de estudio | MIRDaily' }
}

export default async function LibraryGuidePage({ params }: LibraryGuidePageProps) {
  const { subjectId } = await params
  const guide = guiaDeRuta(subjectId)

  if (!guide) {
    notFound()
  }

  // Las reservas del último MIR cuentan como preguntas normales (como en los años anteriores)
  const perYear = subjectPerYear(guide)
  const lastExamCount = guide.lastExamTotal + guide.lastExamReserveTotal
  const history = perYear.filter((item) => item.year !== perYear.at(-1)?.year)
  const lastYear = guide.perYear.at(-1)?.year ?? 0
  const average = history.reduce((acc, item) => acc + item.count, 0) / history.length
  const years = guide.perYear.map((item) => item.year)
  const topics = withStats(guide.topics)
  // Preguntas de todo el periodo, último MIR incluido: si no, un tema que acaba de dar el salto (3 en el último MIR)
  // quedaba por detrás de otros que llevan años sin salir.
  const totalOf = (topic: (typeof topics)[number]) => topic.stats.totalCount
  const topicsByPriority = [...topics].sort((a, b) => totalOf(b) - totalOf(a) || b.stats.forecast - a.stats.forecast)
  const topicsByForecast = [...topics].sort(
    (a, b) => b.stats.forecast - a.stats.forecast || b.stats.totalCount - a.stats.totalCount,
  )
  const maxTopicYearCount = Math.max(...topics.flatMap((topic) => topic.perYear))
  const earlierLabel = `${years[0]}–${years[years.length - RECENT_WINDOW - 1]}`
  const recentLabel = `${years[years.length - RECENT_WINDOW]}–${lastYear}`
  const periodLabel = `${years[0]}–${lastYear}`
  const topicsById = Object.fromEntries(topics.map((topic) => [topic.id, topic]))
  const minCount = Math.min(...history.map((item) => item.count))
  const maxYearCount = Math.max(...history.map((item) => item.count))
  const planDays = guide.plan.reduce((acc, step) => acc + step.days, 0)
  const topThree = topicsByPriority.slice(0, 3)
  const topThreeShare = Math.round(
    (topThree.reduce((acc, topic) => acc + totalOf(topic), 0) / topics.reduce((acc, topic) => acc + totalOf(topic), 0)) *
      100,
  )

  const toc: GuideTocItem[] = [
    { id: 'conclusiones', label: `Qué nos dice el ${guide.lastExam}`, icon: 'insights' },
    { id: 'tendencia', label: 'Preguntas por año', icon: 'bar_chart' },
    { id: 'tendencias', label: 'Qué sube y qué baja', icon: 'swap_vert' },
    { id: 'prioridades', label: 'Mapa de prioridades', icon: 'format_list_numbered' },
    { id: 'evolucion', label: 'Evolución tema a tema', icon: 'grid_on' },
    { id: 'rentabilidad', label: 'Esfuerzo y recompensa', icon: 'scatter_plot' },
    { id: 'plan', label: 'Plan de estudio', icon: 'route' },
    {
      id: 'temas',
      label: 'Tema a tema',
      icon: 'menu_book',
      children: topicsByPriority.map((topic) => ({
        id: `tema-${topic.id}`,
        label: topic.shortName,
        color: TIER_STYLES[topic.tier].color,
      })),
    },
    {
      id: 'ultimo-mir',
      label: `${guide.lastExam} comentado`,
      icon: 'quiz',
      children: QUESTION_GROUPS.filter((group) => guide.questions.some((question) => question.kind === group.kind)).map((group) => ({
        id: `ultimo-mir-${group.kind}`,
        label: group.tocLabel ?? group.title,
      })),
    },
  ]

  return (
    <main className="min-h-screen bg-[#FAF7F4] px-4 py-8 text-[#7D8A96] sm:px-6">
      <div className="mx-auto max-w-6xl xl:grid xl:max-w-[88rem] xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10">
        {/* Sin anclaje de scroll: si no, al plegarse el subíndice el navegador "corrige" el scroll y corta los saltos */}
        <aside className="hidden [overflow-anchor:none] xl:block">
          <GuideTableOfContents items={toc} variant="sidebar" />
        </aside>

        <div className="flex min-w-0 flex-col gap-10">
          <GuideHeaderCrumbs
            subjectId={subjectId}
            subjectName={guide.title}
            current={`Guía de estudio ${guide.targetExam}`}
          />

          {/* Cabecera */}
          <section className="relative overflow-hidden rounded-3xl border border-[#EAE4E2] bg-white p-6 shadow-sm sm:p-8">
            <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#E8A598]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#8BA888]/10 blur-3xl" />

            <div className="relative flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <span className="w-fit rounded-full bg-[#2C3E50] px-3 py-1 text-xs font-bold tracking-wide text-white uppercase">
                  Guía de estudio · {guide.targetExam}
                </span>
                <h1 className="text-3xl font-black tracking-tight text-[#2C3E50] sm:text-4xl">{guide.title}</h1>
                <p className="max-w-2xl text-base sm:text-lg">
                  {guide.subtitle}. Basada en {guide.historyRange} e incluye todas las preguntas del {guide.lastExam}.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {/* Con menos de 10 al año el redondeo engaña (4,5 → 5): se muestra con un decimal, como en el gráfico */}
                <StatTile value={average < 10 ? formatAvg(average) : <GuideCountUp to={Math.round(average)} />} label={`preguntas por año de media (${guide.historyRange})`} />
                <StatTile
                  value={<GuideCountUp to={lastExamCount} />}
                  label={
                    guide.lastExamReserveTotal > 0
                      ? `en el ${guide.lastExam} (${guide.lastExamReserveTotal} de reserva)`
                      : `en el ${guide.lastExam}`
                  }
                  accent
                />
                <StatTile value={<><GuideCountUp to={topThreeShare} />%</>} label={`de las preguntas salen de ${topThree.map((topic) => topic.shortName).join(', ')}`} />
                {/* 200: las preguntas que puntúan (las 10 de reserva solo entran si se anula alguna) */}
                <StatTile value={<>1 de <GuideCountUp to={Math.round(200 / average)} /></>} label="preguntas del MIR es de esta asignatura" />
              </div>

              <GuideSectionChips items={toc} />
            </div>
          </section>

          <div className="-my-4 [overflow-anchor:none]">
            <GuideTableOfContents items={toc} variant="bar" />
          </div>

          {/* Lecciones del último MIR */}
          <section id="conclusiones" className="flex scroll-mt-24 flex-col gap-4">
            <SectionHeading major icon="insights" title={`Qué nos dice el ${guide.lastExam}`} subtitle="Lo que cambia (y lo que no) de cara a tu examen." />
            <GuideReveal className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {guide.insights.map((insight, index) => (
                <article key={insight.title} style={cssVars({ '--i': index })} className="guia-fade-up flex flex-col gap-2 rounded-2xl border border-[#EAE4E2] bg-white p-5 transition-shadow duration-300 hover:shadow-lg hover:shadow-[#E8A598]/10">
                  {/* El glifo va en su propio span: la hoja de Material Symbols fuerza display:inline-block y anula el flex */}
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8A598]/15 text-[#B5655A]">
                    <span className="material-symbols-outlined">{insight.icon}</span>
                  </span>
                  <h3 className="font-bold text-[#2C3E50]">{insight.title}</h3>
                  <p className="text-sm leading-relaxed">{insight.body}</p>
                </article>
              ))}
            </GuideReveal>
          </section>

          {/* Tendencia + prioridades */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section id="tendencia" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#EAE4E2] bg-white p-5 sm:p-6">
              <SectionHeading icon="bar_chart" title="Preguntas por año" subtitle={`${guide.title}, ${guide.perYear[0]?.year}–${lastYear}.`} />
              <GuideTrendChart perYear={perYear} average={average} highlightYear={lastYear} />
              <p className="text-sm leading-relaxed">
                {/* «Estable» solo si el rango no supera la media; «por debajo» solo si se aleja más de un 15 %. */}
                {maxYearCount - minCount <= average ? 'Peso estable, entre' : 'Entre'} {minCount} y {maxYearCount} preguntas al año.{' '}
                {lastExamCount < average * 0.85 ? (
                  <>
                    El <strong className="text-[#2C3E50]">{guide.lastExam}</strong> se quedó por debajo de la media: lo normal es que el siguiente
                    vuelva a acercarse a ella.
                  </>
                ) : null}
              </p>
            </section>

            <section id="tendencias" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#EAE4E2] bg-white p-5 sm:p-6">
              <SectionHeading
                icon="swap_vert"
                title="Qué sube y qué baja"
                subtitle={`Preguntas por año: ${earlierLabel} frente a los últimos ${RECENT_WINDOW} MIR (${recentLabel}).`}
              />
              <GuideTrendShift topics={topics} earlierLabel={earlierLabel} recentLabel={recentLabel} />
            </section>
          </div>

          {/* Prioridades */}
          <section id="prioridades" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#EAE4E2] bg-white p-5 sm:p-6">
            <SectionHeading
              icon="format_list_numbered"
              title="Mapa de prioridades"
              subtitle={`Ordenado por la previsión para el ${guide.targetExam}, que pesa más lo reciente. Pulsa un tema para ver su resumen.`}
            />
            <GuidePriorityMap topics={topicsByForecast} recentYears={years.slice(-RECENT_WINDOW)} targetExam={guide.targetExam} periodLabel={periodLabel} />
          </section>

          {/* Evolución por tema */}
          <section id="evolucion" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#EAE4E2] bg-white p-5 sm:p-6">
            <SectionHeading icon="grid_on" title="Evolución tema a tema" subtitle={`Preguntas de cada tema en cada MIR, ${years[0]}–${lastYear}.`} />
            <GuideHeatmap topics={topics} years={years} />
          </section>

          {/* Rentabilidad + plan */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section id="rentabilidad" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#EAE4E2] bg-white p-5 sm:p-6">
              <SectionHeading icon="scatter_plot" title="Esfuerzo frente a recompensa" subtitle="Dónde rinde más cada hora de estudio." />
              <GuideEffortMatrix topics={topics} periodLabel={periodLabel} />
              <TierLegend />
            </section>

            <section id="plan" className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#EAE4E2] bg-white p-5 sm:p-6">
              <SectionHeading icon="route" title={`Si tienes ${planDays} días para esta asignatura`} subtitle="Reparto por vueltas según el peso real de cada tema." />
              <GuideReveal><ol className="flex flex-col gap-4">
                {guide.plan.map((step, index) => (
                  <li key={step.title} className="flex flex-col gap-3 rounded-xl bg-[#F9F8F7] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-0.5">
                        <h3 className="font-bold text-[#2C3E50]">{step.title}</h3>
                        <p className="text-xs leading-relaxed">{step.subtitle}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#2C3E50]">
                        {step.days} {step.days === 1 ? 'día' : 'días'}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white">
                      <div
                        className={`guia-grow-x h-full rounded-full ${index === 0 ? 'bg-[#E8A598]' : index === 1 ? 'bg-[#8BA888]' : 'bg-[#BFC7CE]'}`}
                        style={{ width: `${(step.days / planDays) * 100}%`, ...cssVars({ '--i': index * 3 + 2 }) }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {step.topicIds.map((topicId) => {
                        const topic = topicsById[topicId]
                        if (!topic) return null
                        return (
                          <a
                            key={topicId}
                            href={`#tema-${topicId}`}
                            className="rounded-full border border-[#EAE4E2] bg-white px-2.5 py-1 text-xs font-medium text-[#2C3E50] hover:border-[#E8A598]"
                          >
                            {topic.shortName}
                          </a>
                        )
                      })}
                    </div>
                  </li>
                ))}
              </ol></GuideReveal>
            </section>
          </div>

          {/* Temas */}
          <section id="temas" className="flex scroll-mt-24 flex-col gap-4">
            <SectionHeading
              major
              icon="menu_book"
              title="Tema a tema"
              subtitle={`De más a menos preguntado (${years[0]}–${lastYear}). Cada tema dice dónde se concentran las preguntas y lo que hay que llevar sabido.`}
            />
            <div className="flex flex-col gap-3">
              {topicsByPriority.map((topic, index) => (
                <GuideTopicCard
                  key={topic.id}
                  topic={topic}
                  years={years}
                  maxYearCount={maxTopicYearCount}
                  targetExam={guide.targetExam}
                  lastExamLabel={guide.lastExam}
                  questions={guide.questions.filter((question) => question.topicId === topic.id)}
                  defaultOpen={index === 0}
                />
              ))}
            </div>
          </section>

          {/* MIR 2026 */}
          <GuideQuizProvider>
          <section id="ultimo-mir" className="flex scroll-mt-24 flex-col gap-8">
            <SectionHeading
              major
              icon="quiz"
              title={`${guide.lastExam} comentado`}
              subtitle="Marca tu respuesta y corrígete. Respuestas contrastadas con las definitivas publicadas tras las impugnaciones."
            />
            <GuideQuizScore total={guide.questions.length} />
            {QUESTION_GROUPS.map((group) => {
              const questions = guide.questions.filter((question) => question.kind === group.kind)
              if (questions.length === 0) return null
              return (
                <div key={group.kind} id={`ultimo-mir-${group.kind}`} className="flex scroll-mt-24 flex-col gap-4">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="text-lg font-bold text-[#2C3E50]">
                      {group.title} <span className="text-[#7D8A96]">({questions.length})</span>
                    </h3>
                    <p className="text-sm">{group.description}</p>
                  </div>
                  <GuideMasonry>
                    {questions.map((question) => (
                      <GuideQuestionCard key={question.number} question={question} lastExamLabel={guide.lastExam} guideId={guide.subjectId} guideTitle={guide.title} />
                    ))}
                  </GuideMasonry>
                </div>
              )
            })}
          </section>
          </GuideQuizProvider>

          <div className="flex flex-col gap-3 border-t border-[#EAE4E2] pt-6 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-xs leading-relaxed">{guide.sourcesNote}</p>
            <ReportButton
              variant="text"
              label="¿Has visto un error en esta guía?"
              className="shrink-0"
              target={{ type: 'guide', guideRef: `${guide.subjectId}/general`, snapshot: { guide_title: guide.title } }}
              context={{ origin: 'guide', answered: true }}
              subtitle={guide.title}
            />
          </div>
        </div>
      </div>
    </main>
  )
}

function StatTile({ value, label, accent }: { value: ReactNode; label: string; accent?: boolean }) {
  return (
    <div className={`flex flex-col gap-1 rounded-2xl p-4 ${accent ? 'bg-[#E8A598]/15' : 'bg-[#F9F8F7]'}`}>
      <span className={`text-2xl font-black sm:text-3xl ${accent ? 'text-[#B5655A]' : 'text-[#2C3E50]'}`}>{value}</span>
      <span className="text-xs leading-snug">{label}</span>
    </div>
  )
}

type SectionHeadingProps = { icon: string; title: string; subtitle: string; major?: boolean }

// major: apartados sueltos (fuera de tarjeta), que necesitan marcar bien dónde empieza cada uno.
// El glifo va en su propio span: la hoja de Material Symbols fuerza display:inline-block y anula el flex.
function SectionHeading({ icon, title, subtitle, major = false }: SectionHeadingProps) {
  if (major) {
    return (
      <div className="flex items-center gap-4 border-t border-[#E3DCD9] pt-8">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2C3E50] text-white shadow-sm">
          <span className="material-symbols-outlined text-[26px]">{icon}</span>
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-black tracking-tight text-[#2C3E50] sm:text-3xl">{title}</h2>
          <p className="text-sm sm:text-base">{subtitle}</p>
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8A598]/15 text-[#B5655A]">
        <span className="material-symbols-outlined text-[20px]">{icon}</span>
      </span>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-xl font-bold text-[#2C3E50]">{title}</h2>
        <p className="text-sm">{subtitle}</p>
      </div>
    </div>
  )
}

function TierLegend() {
  const tiers: GuideTier[] = ['imprescindible', 'alta', 'media', 'baja']
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
      {tiers.map((tier) => (
        <span key={tier} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TIER_STYLES[tier].color }} />
          {TIER_STYLES[tier].label}
        </span>
      ))}
    </div>
  )
}
