import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

type CookieOptions = {
  domain?: string
  path?: string
  maxAge?: number
  expires?: Date
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'lax' | 'strict' | 'none'
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin)
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    )
  } catch {
    return false
  }
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const appOrigin = url.searchParams.get('app_origin')

  if (appOrigin && isLocalhostOrigin(appOrigin)) {
    const currentHost = url.hostname
    const targetHost = new URL(appOrigin).hostname

    if (currentHost !== targetHost) {
      const localUrl = new URL('/auth/callback', appOrigin)
      url.searchParams.forEach((value, key) => {
        localUrl.searchParams.set(key, value)
      })
      return NextResponse.redirect(localUrl)
    }
  }

  // Google (u otro proveedor) devuelve el error en la URL: cancelar el
  // acceso llega como ?error=access_denied. La pantalla de acceso lo explica.
  const errorProveedor = url.searchParams.get('error')
  if (errorProveedor || !code) {
    const destino = new URL('/auth', request.url)
    if (errorProveedor) destino.searchParams.set('error', errorProveedor)
    return NextResponse.redirect(destino)
  }

  // Tras entrar, la bienvenida (nombre y racha) y de ahí a donde iba.
  const response = NextResponse.redirect(
    new URL('/auth/bienvenida', request.url)
  )

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string): string | undefined {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions): void {
          response.cookies.set({
            name,
            value,
            ...options,
          })
        },
        remove(name: string, options: CookieOptions): void {
          response.cookies.set({
            name,
            value: '',
            ...options,
          })
        },
      },
    }
  )

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    return NextResponse.redirect(new URL('/auth?error=intercambio', request.url))
  }

  return response
}
