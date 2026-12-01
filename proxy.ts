import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Só renova o token da sessão a cada navegação (spec §6). Server Components
 * não escrevem cookies, então a renovação precisa acontecer aqui. Nenhuma
 * decisão de acesso mora neste arquivo: quem autoriza são as páginas e as
 * actions (lib/oficina/session.ts) e, no fim, a RLS do banco.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });

  if (url === undefined || url === "" || anonKey === undefined || anonKey === "") {
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Só as rotas da oficina precisam de sessão renovada.
  matcher: ["/oficina/:path*"],
};
