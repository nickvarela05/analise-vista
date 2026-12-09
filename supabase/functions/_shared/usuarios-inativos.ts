import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

/**
 * Ids dos usuários inativados pelo gestor, isto é, com login bloqueado no Auth (09/12/2026).
 * Os e-mails (resumo diário e resumo semanal com IA) pulam essas pessoas: antes iam para
 * todos os perfis, inclusive de quem já tinha sido desligado.
 * Lê as páginas de 1.000 usuários até acabar.
 */
export async function usuariosInativos(admin: SupabaseClient): Promise<Set<string>> {
  const inativos = new Set<string>();
  const agora = Date.now();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      const ate = (u as { banned_until?: string | null }).banned_until;
      if (ate && new Date(ate).getTime() > agora) inativos.add(u.id);
    }
    if (data.users.length < 1000) break;
  }
  return inativos;
}
