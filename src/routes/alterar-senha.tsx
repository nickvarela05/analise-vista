import { createFileRoute, useNavigate, Navigate } from "@tanstack/react-router";
import { mensagemSenha, REGRA_SENHA_TEXTO } from "@/lib/domain/senha";
import * as React from "react";
import { Loader2, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { traduzirErro } from "@/lib/mensagem-erro";

export const Route = createFileRoute("/alterar-senha")({
  component: AlterarSenhaPage,
});

function AlterarSenhaPage() {
  const { session, user, loading, mustChangePassword, refreshMustChangePassword } = useAuth();
  const navigate = useNavigate();
  const [novaSenha, setNovaSenha] = React.useState("");
  const [confirmar, setConfirmar] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  // Chegou pelo link de "Esqueci minha senha" (redirectTo com ?recuperacao=1).
  const recuperacao =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("recuperacao");

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!session) {
    // Link de redefinição inválido, vencido ou já usado: o Auth devolve para cá sem sessão.
    // Antes isso caía direto no login, sem explicação.
    if (recuperacao) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <KeyRound className="h-5 w-5" />
                Link inválido ou já usado
              </CardTitle>
              <CardDescription>
                Este link de redefinição de senha não vale mais. Ele só pode ser usado uma vez e
                vence depois de um tempo. Peça um novo na tela de entrada, em “Esqueci minha senha”.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={() => navigate({ to: "/login" })}>
                Voltar para a tela de entrada
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }
    return <Navigate to="/login" replace />;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problema = mensagemSenha(novaSenha);
    if (problema) {
      toast.error(problema, { description: REGRA_SENHA_TEXTO });
      return;
    }
    if (novaSenha !== confirmar) {
      toast.error("As senhas não coincidem.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: novaSenha });
    if (error) {
      setSaving(false);
      toast.error("Erro ao atualizar senha", { description: traduzirErro(error) });
      return;
    }
    if (user) {
      await supabase
        .from("profiles")
        .update({ must_change_password: false })
        .eq("user_id", user.id);
    }
    await refreshMustChangePassword();
    setSaving(false);
    toast.success("Senha atualizada com sucesso!");
    navigate({ to: "/" });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <KeyRound className="h-5 w-5" />
          </div>
          <CardTitle>
            {recuperacao
              ? "Redefinir senha"
              : mustChangePassword
                ? "Defina sua nova senha"
                : "Alterar senha"}
          </CardTitle>
          <CardDescription>
            {recuperacao
              ? "Crie uma nova senha para voltar a acessar o Nexus."
              : mustChangePassword
                ? "Você está usando uma senha temporária. Por segurança, defina uma senha pessoal antes de continuar."
                : "Escolha uma nova senha para sua conta."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="senha">Nova senha</Label>
              <Input
                id="senha"
                type="password"
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <p className="text-[11px] text-muted-foreground">Mínimo de 8 caracteres.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmar">Confirmar nova senha</Label>
              <Input
                id="confirmar"
                type="password"
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="mr-2 h-4 w-4" />
              )}
              Salvar nova senha
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
