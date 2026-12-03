import type { NextConfig } from "next";
// Ruta relativa: aquí no valen los alias `@/`.
import { redireccionesBiblioteca } from "./src/lib/carpetas/rutasViejas";

const nextConfig: NextConfig = {
  // Versión que viaja en los reportes de contenido: el commit que desplegó
  // Vercel (VERCEL_GIT_COMMIT_SHA solo existe allí; en local sale 'dev').
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ?? 'dev',
  },
  // /library/resources/[id] (17/10/2026): la página de «recursos» de la antigua Biblioteca se retiró. Leía
  // /api/library/resources/:id, con una sola fila de prueba en library_resources, y la Biblioteca nueva no la
  // enlaza. Un enlace guardado va a la Biblioteca (temporal: si un día vuelven los recursos, se quita).
  // Las URL de antes de las carpetas (/library/cardiologia, /library/reumatologia/guia, la forma con la
  // que enlazan los reportes): se redirigen aquí y no en las páginas, que son estáticas para que el clic
  // no espere al servidor (02/12/2026).
  async redirects() {
    return [{ source: '/library/resources/:id*', destination: '/library', permanent: false }, ...redireccionesBiblioteca()]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'piodbnhiwgntpjxbqqlw.supabase.co',
        pathname: '/storage/v1/object/public/avatars/**',
      },
    ],
  },
};

export default nextConfig;
