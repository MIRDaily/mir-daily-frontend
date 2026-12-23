import AuthCard from '@/components/auth/AuthCard'

type Params = Promise<Record<string, string | string[] | undefined>>
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

/* next, error y modo se leen aquí, en el servidor: la tarjeta sale ya en el HTML.
   Con ?modo=registro abre en «Crear cuenta»; así enlazan las landings. */
export default async function AuthPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams
  return <AuthCard initialMode={uno(sp.modo) === 'registro' ? 'registro' : 'login'} next={uno(sp.next)} errorVuelta={uno(sp.error)} />
}
