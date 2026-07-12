import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { updateSession } from './lib/supabase/refresh'

export async function proxy(request: NextRequest) {
  const { supabaseResponse, user } = await updateSession(request)
  const pathname = request.nextUrl.pathname

  // 1. Root route behavior
  if (pathname === '/') {
    if (user) {
      return NextResponse.redirect(new URL('/today', request.url))
    }
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // 2. Guest-route redirect behavior: if authenticated, redirect to /today
  if (pathname.startsWith('/login') || pathname.startsWith('/signup')) {
    if (user) {
      return NextResponse.redirect(new URL('/today', request.url))
    }
    return supabaseResponse
  }

  // 3. Protected route behavior: if not authenticated, redirect to /login
  if (pathname.startsWith('/today')) {
    if (!user) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return supabaseResponse
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
}
