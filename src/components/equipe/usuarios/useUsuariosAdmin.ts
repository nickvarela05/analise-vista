import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminFetch } from "@/lib/admin-fetch";
import { qk } from "@/lib/queries/keys";
import type { Role, UsuarioRow, TempPasswordInfo } from "./types";

/**
 * Centraliza o estado e mutations da gestão de usuários admin.
 * Mantém a queryKey `qk.usuariosAdmin()` (`["usuarios-admin"]`) preservando invalidations existentes.
 */
export function useUsuariosAdmin() {
  const qc = useQueryClient();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [tempPasswordInfo, setTempPasswordInfo] = React.useState<TempPasswordInfo | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: qk.usuariosAdmin(),
    queryFn: async () => {
      const r = await adminFetch<{ usuarios: UsuarioRow[] }>("/api/admin/usuarios");
      return r.usuarios;
    },
  });

  const reload = React.useCallback(
    () => qc.invalidateQueries({ queryKey: qk.usuariosAdmin() }),
    [qc],
  );

  const withBusy = React.useCallback(
    async <T>(userId: string, label: string, fn: () => Promise<T>): Promise<T | null> => {
      setBusyId(userId);
      try {
        return await fn();
      } catch (e) {
        toast.error(label, { description: (e as Error).message });
        return null;
      } finally {
        setBusyId(null);
      }
    },
    [],
  );

  const resetarSenha = React.useCallback(
    async (u: UsuarioRow) => {
      if (!u.email) return;
      if (
        !confirm(`Gerar nova senha temporária para ${u.email}? A senha atual deixará de funcionar.`)
      )
        return;
      const r = await withBusy(u.user_id, "Erro", () =>
        adminFetch<{ ok: true; temp_password: string }>(
          "/api/admin/usuarios?action=reset-password",
          { method: "POST", body: JSON.stringify({ user_id: u.user_id }) },
        ),
      );
      if (r) {
        setTempPasswordInfo({ email: u.email!, password: r.temp_password, context: "reset" });
        reload();
      }
    },
    [reload, withBusy],
  );

  const alterarRole = React.useCallback(
    async (u: UsuarioRow, role: Role) => {
      if (u.role === role) return;
      const ok = await withBusy(u.user_id, "Erro", () =>
        adminFetch("/api/admin/usuarios?action=role", {
          method: "POST",
          body: JSON.stringify({ user_id: u.user_id, role }),
        }),
      );
      if (ok) {
        toast.success("Role atualizada");
        reload();
      }
    },
    [reload, withBusy],
  );

  const vincular = React.useCallback(
    async (u: UsuarioRow, colaborador_id: string | null) => {
      const ok = await withBusy(u.user_id, "Erro", () =>
        adminFetch("/api/admin/usuarios?action=link", {
          method: "POST",
          body: JSON.stringify({ user_id: u.user_id, colaborador_id }),
        }),
      );
      if (ok) {
        toast.success(colaborador_id ? "Vinculado" : "Desvinculado");
        reload();
      }
    },
    [reload, withBusy],
  );

  const remover = React.useCallback(
    async (u: UsuarioRow) => {
      // Desde 09/12/2026 o aviso diz o que a exclusão apaga e sugere "Inativar".
      if (
        !confirm(
          `Excluir o usuário ${u.email}?\n\nIsso apaga o perfil e o papel e tira o nome dele de tudo o que criou ou assumiu (tarefas, demandas, reuniões). Não pode ser desfeito.\n\nPara um desligamento, use "Inativar": bloqueia o login e não apaga nada.`,
        )
      )
        return;
      const ok = await withBusy(u.user_id, "Erro", () =>
        adminFetch("/api/admin/usuarios?action=delete", {
          method: "POST",
          body: JSON.stringify({ user_id: u.user_id }),
        }),
      );
      if (ok) {
        toast.success("Usuário removido");
        reload();
      }
    },
    [reload, withBusy],
  );

  const alterarAtivo = React.useCallback(
    async (u: UsuarioRow, ativo: boolean) => {
      const quem = u.nome ?? u.email ?? "este usuário";
      const texto = ativo
        ? `Reativar ${quem}? O login volta a funcionar e o colaborador vinculado volta a ficar ativo.`
        : `Inativar ${quem}?\n\nO login fica bloqueado e o colaborador vinculado é desativado. Nada é apagado: tarefas, demandas e o histórico continuam com o nome dele. Dá para reativar depois.`;
      if (!confirm(texto)) return;
      const ok = await withBusy(u.user_id, "Erro", () =>
        adminFetch("/api/admin/usuarios?action=ativo", {
          method: "POST",
          body: JSON.stringify({ user_id: u.user_id, ativo }),
        }),
      );
      if (ok) {
        toast.success(ativo ? "Usuário reativado" : "Usuário inativado");
        reload();
        // A lista de colaboradores (Equipe) também muda.
        qc.invalidateQueries({ queryKey: qk.equipe() });
      }
    },
    [qc, reload, withBusy],
  );

  return {
    usuarios: data ?? [],
    isLoading,
    error: error as Error | null,
    busyId,
    tempPasswordInfo,
    setTempPasswordInfo,
    reload,
    resetarSenha,
    alterarRole,
    vincular,
    remover,
    alterarAtivo,
  };
}
