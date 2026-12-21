import AuthCard from '@/components/auth/AuthCard'

type Params = Promise<Record<string, string | string[] | undefined>>
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

export default async function RecoverPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams
  return <AuthCard initialMode="recuperar" next={uno(sp.next)} />
}
