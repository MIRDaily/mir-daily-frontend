'use client'

import { useCallback, useEffect, useState } from 'react'
import { timeAgo } from '@/lib/admin/reports'
import {
  textoMotivo,
  zenAdminApi,
  type Accion,
  type PersonaDenunciada,
  type Resuelta,
  type Suspendida,
} from '@/lib/zen/admin'

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const ESTADO: Record<Resuelta['estado'], string> = {
  descartada: 'Descartada',
  avisada: 'Aviso enviado',
  suspendida: 'Suspendida',
}

/** Denuncias de la Sala Zen, agrupadas por persona. Con 3 cuentas distintas en 24 horas, esa persona queda en
 *  pausa sola (no entra en las salas compartidas) un día, o hasta que se resuelva aquí. Las cuentas nuevas no
 *  cuentan para esa pausa: crear tres es gratis. */
export default function ZenDenuncias() {
  const [cola, setCola] = useState<{ personas: PersonaDenunciada[]; suspendidas: Suspendida[] } | null>(null)
  const [historial, setHistorial] = useState<Resuelta[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)

  const cargar = useCallback(() => {
    Promise.all([zenAdminApi.cola(), zenAdminApi.historial()])
      .then(([c, h]) => {
        setCola(c)
        setHistorial(h)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(cargar, [cargar])

  async function hacer(texto: string, f: () => Promise<unknown>) {
    try {
      await f()
      setHecho(texto)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error del servidor')
    }
    cargar()
  }

  if (!cola) {
    return error ? (
      <p className="mt-6 rounded-2xl bg-white p-4 text-sm text-[#C4655A]">{error}</p>
    ) : (
      <div className="mt-6 h-40 animate-pulse rounded-3xl bg-white/70" />
    )
  }

  return (
    <div className="mt-6 flex flex-col gap-8">
      <p className="max-w-3xl text-sm leading-relaxed text-[#5f6c78]">
        Si 3 cuentas distintas denuncian a alguien en 24 horas, queda en pausa: no entra en las salas compartidas durante
        un día, o hasta que lo resuelvas. Las cuentas nuevas (menos de 7 días o casi sin usar) no cuentan para esa pausa.
        Solo afecta a la Sala Zen. Quien denuncia ya no ve a esa persona, decidas lo que decidas.
      </p>

      {hecho ? <p role="status" className="rounded-xl bg-[#f4f7f4] px-4 py-2.5 text-sm font-semibold text-[#4f6b4c]">{hecho}</p> : null}
      {error ? <p role="alert" className="rounded-xl bg-[#FBEDEA] px-4 py-2.5 text-sm font-semibold text-[#A0524A]">{error}</p> : null}

      <section>
        <h2 className="mb-3 text-lg font-black text-[#2C3E50]">Por revisar</h2>
        {cola.personas.length === 0 ? (
          <Vacio texto="No hay denuncias abiertas." />
        ) : (
          <ul className="flex flex-col gap-4">
            {cola.personas.map((p) => (
              <Ficha key={p.usuario} persona={p} onResolver={(texto, accion) => hacer(texto, () => zenAdminApi.resolver(p.usuario, accion))} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-black text-[#2C3E50]">Sin acceso ahora mismo</h2>
        {cola.suspendidas.length === 0 ? (
          <Vacio texto="Nadie está suspendido." />
        ) : (
          <ul className="divide-y divide-[#F2EFED] overflow-hidden rounded-2xl border border-[#EAE4E2] bg-white">
            {cola.suspendidas.map((s) => (
              <li key={s.usuario} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                <Nombre nombre={s.nombre} arroba={s.arroba} />
                <span className="text-xs text-[#5f6c78]">
                  {s.origen === 'automatica'
                    ? s.hasta ? `En pausa hasta el ${fecha(s.hasta)}, si no lo revisas antes` : 'En pausa hasta que lo revises'
                    : s.hasta ? `Hasta el ${fecha(s.hasta)}` : 'Sin fecha'}
                  {' · '}desde {timeAgo(s.desde)}
                </span>
                {s.origen === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => void hacer(`${s.nombre} ya puede volver a entrar.`, () => zenAdminApi.levantar(s.usuario))}
                    className="ml-auto rounded-lg border border-[#EAE4E2] px-3 py-1.5 text-xs font-bold text-[#2C3E50] transition-colors hover:bg-[#F7F4F2]"
                  >
                    Levantar
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {historial?.length ? (
        <section>
          <h2 className="mb-3 text-lg font-black text-[#2C3E50]">Resueltas</h2>
          <ul className="divide-y divide-[#F2EFED] overflow-hidden rounded-2xl border border-[#EAE4E2] bg-white text-sm">
            {historial.map((d) => (
              <li key={d.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5">
                <span className="font-bold text-[#2C3E50]">{d.nombre_visto}</span>
                <span className="text-xs text-[#5f6c78]">{textoMotivo(d.motivo)}</span>
                <span className="text-xs font-semibold text-[#5f6c78]">{ESTADO[d.estado]}</span>
                {d.nota ? <span className="text-xs italic text-[#5f6c78]">«{d.nota}»</span> : null}
                <span className="ml-auto text-xs text-[#7D8A96]">{timeAgo(d.resuelta_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function Ficha({ persona: p, onResolver }: { persona: PersonaDenunciada; onResolver: (texto: string, accion: Accion) => Promise<void> }) {
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function resolver(texto: string, accion: Accion) {
    setEnviando(true)
    await onResolver(texto, accion)
    setEnviando(false)
  }

  const antes = [
    p.avisos ? `${p.avisos} aviso${p.avisos === 1 ? '' : 's'}` : null,
    p.suspensiones ? `${p.suspensiones} suspensi${p.suspensiones === 1 ? 'ón' : 'ones'}` : null,
  ].filter(Boolean)

  return (
    <li className="overflow-hidden rounded-2xl border border-[#EAE4E2] bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#F2EFED] px-5 py-4">
        <Nombre nombre={p.nombre} arroba={p.arroba} />
        {p.en_pausa ? (
          <span className="rounded-full bg-[#C4655A] px-2.5 py-0.5 text-[11px] font-bold text-white">En pausa</span>
        ) : p.suspendida ? (
          <span className="rounded-full bg-[#2C3E50] px-2.5 py-0.5 text-[11px] font-bold text-white">Ya suspendida</span>
        ) : null}
        <span className="text-xs text-[#5f6c78]">
          {p.n} denuncia{p.n === 1 ? '' : 's'}, {p.hoy} en 24 h
          {antes.length ? ` · antes: ${antes.join(' y ')}` : ''}
        </span>
        <span className="ml-auto text-xs text-[#7D8A96]">{timeAgo(p.ultima)}</span>
      </div>

      <ul className="divide-y divide-[#F2EFED]">
        {p.denuncias.map((d) => (
          <li key={d.id} className="px-5 py-4">
            <p className="text-sm text-[#2C3E50]">
              <strong className="font-bold">{textoMotivo(d.motivo)}</strong>
              {d.detalle ? <span className="text-[#4B5563]">: «{d.detalle}»</span> : null}
            </p>
            <p className="mt-0.5 text-xs text-[#7D8A96]">
              {d.denunciante}
              {d.denunciante_usuario ? ` (@${d.denunciante_usuario})` : ''}, {timeAgo(d.created_at)}
              {d.cuenta_nueva ? ' · cuenta nueva, no cuenta para la pausa' : ''}
              {d.descartadas || d.aceptadas ? ` · sus otras denuncias: ${d.aceptadas} con razón, ${d.descartadas} descartadas` : ''}
              {d.nombre_visto !== p.nombre ? ` · entonces se llamaba «${d.nombre_visto}»` : ''}
            </p>
            {d.mensajes.length ? (
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {d.mensajes.map((m, i) => (
                  <li key={i} className="flex items-baseline gap-2.5">
                    <span className="shrink-0 text-[11px] tabular-nums text-[#7D8A96]">{fecha(m.at)}</span>
                    <span className="min-w-0 break-words rounded-xl bg-[#F2EFED] px-3 py-1.5 text-sm text-[#2C3E50]">
                      {m.texto}
                      {m.fijado ? <span className="ml-1.5 text-[11px] text-[#7D8A96]">(nota fijada)</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs italic text-[#7D8A96]">No había escrito nada en esa sala.</p>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 bg-[#FAF7F4] px-5 py-4">
        <label className="text-xs font-semibold text-[#5f6c78]">
          Nota para {p.nombre} <span className="font-normal">(opcional, la leerá en el aviso)</span>
          <input
            value={nota}
            onChange={(e) => setNota(e.target.value.slice(0, 300))}
            className="mt-1.5 w-full rounded-xl border border-[#EAE4E2] bg-white px-3 py-2 text-sm font-normal text-[#2C3E50] outline-none focus:border-[#E8A598]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Boton disabled={enviando} onClick={() => resolver(`Denuncias sobre ${p.nombre} descartadas.`, { accion: 'descartar' })}>
            Descartar
          </Boton>
          <Boton disabled={enviando} onClick={() => resolver(`Aviso enviado a ${p.nombre}.`, { accion: 'avisar', nota })}>
            Avisar
          </Boton>
          <span className="ml-1 text-xs font-semibold text-[#5f6c78]">Suspender</span>
          {([['24h', '24 horas'], ['7d', '7 días'], ['indefinida', 'sin fecha']] as const).map(([duracion, texto]) => (
            <Boton
              key={duracion}
              fuerte
              disabled={enviando}
              onClick={() => resolver(`${p.nombre}: sin salas compartidas (${texto}).`, { accion: 'suspender', duracion, nota })}
            >
              {texto}
            </Boton>
          ))}
        </div>
      </div>
    </li>
  )
}

function Boton({ fuerte, ...resto }: { fuerte?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-40 ${
        fuerte
          ? 'border-[#C4655A] bg-white text-[#A0524A] hover:bg-[#FBEDEA]'
          : 'border-[#EAE4E2] bg-white text-[#2C3E50] hover:bg-[#F2EFED]'
      }`}
      {...resto}
    />
  )
}

function Nombre({ nombre, arroba }: { nombre: string; arroba: string | null }) {
  return (
    <span className="text-sm font-black text-[#2C3E50]">
      {nombre}
      {arroba ? <span className="ml-1.5 text-xs font-semibold text-[#7D8A96]">@{arroba}</span> : null}
    </span>
  )
}

function Vacio({ texto }: { texto: string }) {
  return <p className="rounded-2xl border border-dashed border-[#EAE4E2] p-6 text-center text-sm text-[#7D8A96]">{texto}</p>
}
