import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { requireGestor, jsonError } from "@/server/admin-auth.server";

export type UsuarioRow = {
  user_id: string;
  email: string | null;
  nome: string | null;
  avatar_url: string | null;
  cargo: string | null;
  colaborador_id: string | null;
  role: "gestor" | "analista" | null;
  must_change_password: boolean;
  created_at: string | null;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  /** Login bloqueado (usuário inativado), 09/12/2026. */
  inativo: boolean;
};

/**
 * Inativar = bloquear o login no Supabase Auth, sem apagar nada (09/12/2026, desligamento do
 * Matheus). A exclusão (`deleteUser`) apaga em cascata o perfil e o papel e zera a autoria
 * (`criado_por`, `responsavel_id`) de tarefas, demandas, reuniões, processos e avisos.
 * "876000h" são 100 anos, o valor da documentação do Supabase para bloqueio sem prazo.
 */
const BLOQUEIO_SEM_PRAZO = "876000h";

/** Gera senha temporária de 12 chars usando RNG criptograficamente seguro. */
function gerarSenhaTemporaria(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digit = "23456789";
  const symbol = "!@#$%&*?";
  const all = upper + lower + digit + symbol;
  const randIndex = (max: number) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  };
  const rand = (set: string) => set[randIndex(set.length)];
  const chars = [rand(upper), rand(lower), rand(digit), rand(symbol)];
  for (let i = 0; i < 8; i++) chars.push(rand(all));
  // Fisher-Yates shuffle com crypto random
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const createSchema = z.object({
  email: z.string().email().max(255),
  nome: z.string().min(1).max(120),
  role: z.enum(["gestor", "analista"]),
  colaborador_id: z.string().uuid().nullable().optional(),
});

const roleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["gestor", "analista"]),
});

const linkSchema = z.object({
  user_id: z.string().uuid(),
  colaborador_id: z.string().uuid().nullable(),
});

const deleteSchema = z.object({ user_id: z.string().uuid() });
const ativoSchema = z
  .object({
    // z.guid: aceita qualquer id no formato do Postgres, sem exigir a versão do UUID.
    user_id: z.guid().optional(),
    colaborador_id: z.guid().optional(),
    ativo: z.boolean(),
  })
  .refine((d) => d.user_id || d.colaborador_id, "Informe o usuário ou o colaborador");
const resetSchema = z.object({ user_id: z.string().uuid() });
const inviteSchema = z.object({
  email: z.string().email().max(255),
  role: z.enum(["gestor", "analista"]),
});

export const Route = createFileRoute("/api/admin/usuarios")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { admin } = await requireGestor(request);
          const { data: usersResp, error } = await admin.auth.admin.listUsers({
            page: 1,
            perPage: 200,
          });
          if (error) return jsonError(error.message, 500);

          const ids = usersResp.users.map((u) => u.id);
          const [{ data: profiles }, { data: roles }] = await Promise.all([
            admin
              .from("profiles")
              .select("user_id,nome,email,avatar_url,cargo,colaborador_id,must_change_password")
              .in("user_id", ids),
            admin.from("user_roles").select("user_id,role").in("user_id", ids),
          ]);

          const pMap = new Map((profiles ?? []).map((p) => [p.user_id, p]));
          const rMap = new Map<string, "gestor" | "analista">();
          for (const r of roles ?? []) {
            if (r.role === "gestor") rMap.set(r.user_id, "gestor");
            else if (!rMap.has(r.user_id)) rMap.set(r.user_id, r.role as "analista");
          }

          const usuarios: UsuarioRow[] = usersResp.users.map((u) => {
            const p = pMap.get(u.id);
            return {
              user_id: u.id,
              email: u.email ?? p?.email ?? null,
              nome: p?.nome ?? null,
              avatar_url: p?.avatar_url ?? null,
              cargo: p?.cargo ?? null,
              colaborador_id: p?.colaborador_id ?? null,
              role: rMap.get(u.id) ?? null,
              must_change_password: p?.must_change_password ?? false,
              created_at: u.created_at ?? null,
              last_sign_in_at: u.last_sign_in_at ?? null,
              email_confirmed_at: u.email_confirmed_at ?? null,
              inativo: !!u.banned_until && new Date(u.banned_until).getTime() > Date.now(),
            };
          });

          return Response.json({ usuarios });
        } catch (e) {
          if (e instanceof Response) return e;
          console.error("api.admin.usuarios GET error:", e);
          return jsonError("Erro interno ao listar usuários", 500);
        }
      },

      POST: async ({ request }) => {
        try {
          const { admin, userId } = await requireGestor(request);
          const url = new URL(request.url);
          const action = url.searchParams.get("action");
          const body = await request.json();

          if (action === "create") {
            const data = createSchema.parse(body);
            const tempPassword = gerarSenhaTemporaria();
            const internalInviteToken =
              crypto.randomUUID().replace(/-/g, "") +
              crypto.randomUUID().replace(/-/g, "").slice(0, 8);

            const { error: inviteError } = await admin.from("invite_token").insert({
              email: data.email,
              role: data.role,
              token: internalInviteToken,
              created_by: userId,
            });
            if (inviteError) {
              console.error("internal invite insert error", inviteError);
              return jsonError("Não foi possível preparar a criação do usuário", 500);
            }

            const { data: created, error } = await admin.auth.admin.createUser({
              email: data.email,
              password: tempPassword,
              email_confirm: true,
              user_metadata: {
                nome: data.nome,
                role: data.role,
                invite_token: internalInviteToken,
              },
              app_metadata: { created_by_admin: true, role: data.role },
            });
            if (error) {
              await admin.from("invite_token").delete().eq("token", internalInviteToken);
              return jsonError(error.message, 400);
            }
            const newId = created.user?.id;
            if (!newId) return jsonError("Falha ao criar usuário", 500);
            await admin.from("user_roles").delete().eq("user_id", newId);
            await admin.from("user_roles").insert({ user_id: newId, role: data.role });
            const updates: {
              nome: string;
              must_change_password: boolean;
              colaborador_id?: string;
            } = {
              nome: data.nome,
              must_change_password: true,
            };
            if (data.colaborador_id) updates.colaborador_id = data.colaborador_id;
            await admin.from("profiles").update(updates).eq("user_id", newId);
            return Response.json({ ok: true, user_id: newId, temp_password: tempPassword });
          }

          if (action === "reset-password") {
            const data = resetSchema.parse(body);
            const tempPassword = gerarSenhaTemporaria();
            const { error } = await admin.auth.admin.updateUserById(data.user_id, {
              password: tempPassword,
            });
            if (error) return jsonError(error.message, 400);
            await admin
              .from("profiles")
              .update({ must_change_password: true })
              .eq("user_id", data.user_id);
            return Response.json({ ok: true, temp_password: tempPassword });
          }

          if (action === "role") {
            const data = roleSchema.parse(body);
            if (data.user_id === userId && data.role !== "gestor") {
              const { count } = await admin
                .from("user_roles")
                .select("*", { count: "exact", head: true })
                .eq("role", "gestor");
              if ((count ?? 0) <= 1) {
                return jsonError("Você é o único gestor; não pode rebaixar a si mesmo.", 400);
              }
            }
            await admin.from("user_roles").delete().eq("user_id", data.user_id);
            const { error } = await admin
              .from("user_roles")
              .insert({ user_id: data.user_id, role: data.role });
            if (error) return jsonError(error.message, 400);
            return Response.json({ ok: true });
          }

          if (action === "link") {
            const data = linkSchema.parse(body);
            if (data.colaborador_id) {
              await admin
                .from("profiles")
                .update({ colaborador_id: null })
                .eq("colaborador_id", data.colaborador_id)
                .neq("user_id", data.user_id);
            }
            const { error } = await admin
              .from("profiles")
              .update({ colaborador_id: data.colaborador_id })
              .eq("user_id", data.user_id);
            if (error) return jsonError(error.message, 400);
            return Response.json({ ok: true });
          }

          if (action === "delete") {
            const data = deleteSchema.parse(body);
            if (data.user_id === userId) {
              return jsonError("Você não pode remover seu próprio usuário.", 400);
            }
            const { error } = await admin.auth.admin.deleteUser(data.user_id);
            if (error) return jsonError(error.message, 400);
            return Response.json({ ok: true });
          }

          // Inativar ou reativar (09/12/2026, decisão do Nickolas): o usuário e o colaborador
          // vinculado andam juntos. Aceita qualquer um dos dois e acha o outro pelo perfil.
          if (action === "ativo") {
            const data = ativoSchema.parse(body);
            let alvoUser = data.user_id ?? null;
            let alvoColab = data.colaborador_id ?? null;
            if (alvoUser && !alvoColab) {
              const { data: p } = await admin
                .from("profiles")
                .select("colaborador_id")
                .eq("user_id", alvoUser)
                .maybeSingle();
              alvoColab = p?.colaborador_id ?? null;
            } else if (alvoColab && !alvoUser) {
              const { data: p } = await admin
                .from("profiles")
                .select("user_id")
                .eq("colaborador_id", alvoColab)
                .maybeSingle();
              alvoUser = p?.user_id ?? null;
            }

            if (alvoUser && !data.ativo) {
              if (alvoUser === userId) {
                return jsonError("Você não pode inativar o seu próprio usuário.", 400);
              }
              const { data: papel } = await admin
                .from("user_roles")
                .select("role")
                .eq("user_id", alvoUser)
                .eq("role", "gestor")
                .maybeSingle();
              if (papel) {
                const { count } = await admin
                  .from("user_roles")
                  .select("*", { count: "exact", head: true })
                  .eq("role", "gestor");
                if ((count ?? 0) <= 1) {
                  return jsonError("Este é o único gestor; não é possível inativá-lo.", 400);
                }
              }
            }

            if (alvoUser) {
              const { error } = await admin.auth.admin.updateUserById(alvoUser, {
                ban_duration: data.ativo ? "none" : BLOQUEIO_SEM_PRAZO,
              });
              if (error) return jsonError(error.message, 400);
            }
            if (alvoColab) {
              const { error } = await admin
                .from("colaborador")
                .update({ ativo: data.ativo })
                .eq("id", alvoColab);
              if (error) return jsonError(error.message, 400);
            }
            return Response.json({ ok: true, usuario: !!alvoUser, colaborador: !!alvoColab });
          }

          if (action === "invite") {
            const data = inviteSchema.parse(body);
            const token =
              crypto.randomUUID().replace(/-/g, "") +
              crypto.randomUUID().replace(/-/g, "").slice(0, 8);
            const { error } = await admin.from("invite_token").insert({
              email: data.email,
              role: data.role,
              token,
              created_by: userId,
            });
            if (error) {
              console.error("invite insert error", error);
              return jsonError("Não foi possível gerar o convite", 500);
            }
            return Response.json({ ok: true, token, email: data.email, role: data.role });
          }

          return jsonError("Ação inválida", 400);
        } catch (e) {
          if (e instanceof Response) return e;
          if (e instanceof z.ZodError)
            return jsonError(e.issues[0]?.message ?? "Dados inválidos", 400);
          console.error("api.admin.usuarios POST error:", e);
          return jsonError("Erro interno", 500);
        }
      },
    },
  },
});
