import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const SUPER_ADMIN_ROUTES = ['/admin'];
const STAFF_ROUTES = ['/panel'];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              sameSite: 'lax',
              secure: process.env.NODE_ENV === 'production',
              maxAge: 60 * 60 * 24 * 30,
            })
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const needsAdmin = SUPER_ADMIN_ROUTES.some((r) => pathname.startsWith(r));
  const needsStaff = STAFF_ROUTES.some((r) => pathname.startsWith(r));

  if ((needsAdmin || needsStaff) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && (needsAdmin || needsStaff)) {
    const [{ data: miembro }, { data: staffRows }] = await Promise.all([
      supabase
        .from('miembros')
        .select('es_super_admin')
        .eq('auth_user_id', user.id)
        .maybeSingle(),
      supabase
        .from('staff')
        .select('id, rol, activo')
        .eq('auth_user_id', user.id)
        .eq('activo', true)
        .limit(1),
    ]);

    const isSuperAdmin = Boolean(miembro?.es_super_admin);
    const isStaff = Boolean(staffRows && staffRows.length > 0);

    if (needsAdmin && !isSuperAdmin) {
      return NextResponse.redirect(new URL(isStaff ? '/panel' : '/', request.url));
    }

    if (needsStaff && !isSuperAdmin && !isStaff) {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  return supabaseResponse;
}
