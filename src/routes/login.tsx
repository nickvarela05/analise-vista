import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormasAtras, FormasFrente } from "@/components/login/FormasLogin";
import { mensagemSenha, REGRA_SENHA_TEXTO } from "@/lib/domain/senha";
import { ehErroDeRede, MENSAGEM_SEM_CONEXAO, traduzirErro } from "@/lib/mensagem-erro";

// Login no estilo "vidro" (03/12/2026, pedido do Nickolas com o modelo "Glass Effect Login Page"
// do Figma Community): o "N" e o texto de marketing do painel lateral saíram por parecerem feitos
// por IA. A marca no login virou só o nome, em texto. No mesmo dia, a paleta passou do petróleo
// para a areia do tema Vidro, pedido dele: "igual ao NEXUS, um bege".
function Logotipo() {
  return (
    <p className="text-center text-xl font-semibold uppercase tracking-[0.32em] text-[oklch(0.22_0.012_60)]">
      Nexus
    </p>
  );
}

// Cores fixas do tema Vidro: o login fica areia qualquer que seja o tema salvo da pessoa.
const TEXTO = "text-[oklch(0.22_0.012_60)]";
const TEXTO_SUAVE = "text-[oklch(0.44_0.015_60)]";
const CAMPO =
  "h-9 rounded-md border border-[oklch(0.25_0.015_60/0.14)] bg-white text-sm text-[oklch(0.22_0.012_60)] shadow-none placeholder:text-[oklch(0.6_0.015_60)] focus-visible:ring-2 focus-visible:ring-[oklch(0.56_0.11_168/0.45)]";
const ROTULO = `text-xs font-medium ${TEXTO}`;
// Mesma cor principal dos botões do app (Nova tarefa).
const BOTAO =
  "h-10 w-full rounded-md bg-[oklch(0.56_0.11_168)] text-sm font-semibold text-white hover:bg-[oklch(0.5_0.11_168)] focus-visible:ring-2 focus-visible:ring-[oklch(0.56_0.11_168/0.45)]";
const LINK = `font-semibold ${TEXTO} underline-offset-4 hover:underline`;

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

// No login não se confere a regra nova: quem tem senha antiga, mais fraca, precisa conseguir
// entrar para trocá-la (o Supabase avisa com "weak_password", tratado em onLogin).
const loginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
});

const signupSchema = loginSchema.extend({
  password: z.string().superRefine((s, ctx) => {
    const problema = mensagemSenha(s);
    if (problema) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problema });
  }),
  nome: z.string().min(2, "Informe seu nome").max(120),
  invite: z.string().min(8, "Informe o código de convite"),
});

function LoginPage() {
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const [loading, setLoading] = React.useState(false);
  // Entrar ou criar conta: o modelo de vidro tem um card só, com um link embaixo (03/12/2026).
  const [modo, setModo] = React.useState<"entrar" | "cadastrar">("entrar");
  const redirectedRef = React.useRef(false);

  const finishLogin = React.useCallback(() => {
    if (redirectedRef.current) return;
    redirectedRef.current = true;
    let target = "/";
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const r = params.get("redirect");
      if (r && r.startsWith("/") && !r.startsWith("//")) target = r;
    }
    void navigate({ to: target, replace: true });
  }, [navigate]);

  React.useEffect(() => {
    if (!authLoading && session) finishLogin();
  }, [session, authLoading, finishLogin]);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signupForm = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { email: "", password: "", nome: "", invite: "" },
  });

  const onLogin = async (values: z.infer<typeof loginSchema>) => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });
    setLoading(false);

    if (error) {
      // Senha válida, mas fora da regra nova (14/10/2026): se o Supabase abriu a sessão, leva
      // direto para a troca; se não, orienta a usar "Esqueci minha senha".
      const fraca =
        (error as { code?: string }).code === "weak_password" || /weak/i.test(error.name);
      if (fraca) {
        const { data: s } = await supabase.auth.getSession();
        if (s.session) {
          toast.warning("Sua senha precisa ser atualizada", { description: REGRA_SENHA_TEXTO });
          void navigate({ to: "/alterar-senha", replace: true });
          return;
        }
        toast.error("Sua senha não atende às regras novas", {
          description: `${REGRA_SENHA_TEXTO} Use "Esqueci minha senha" para criar uma nova.`,
        });
        return;
      }
      toast.error("Falha no login", {
        description: traduzirErro(error),
      });
      return;
    }

    toast.success("Login realizado com sucesso");
    finishLogin();
  };

  const onEsqueciSenha = async () => {
    const email = loginForm.getValues("email").trim();
    if (!z.string().email().safeParse(email).success) {
      toast.error("Informe seu e-mail", {
        description: "Digite o e-mail da sua conta no campo acima e clique de novo.",
      });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/alterar-senha?recuperacao=1`,
    });
    setLoading(false);
    if (error && (error.status === 429 || /security purposes|rate limit/i.test(error.message))) {
      toast.error("Aguarde um pouco", {
        description: "Já enviamos um link há pouco. Tente de novo em 1 minuto.",
      });
      return;
    }
    if (error && ehErroDeRede(error.message)) {
      toast.error("Falha ao enviar", { description: MENSAGEM_SEM_CONEXAO });
      return;
    }
    // Mesma mensagem com ou sem conta cadastrada, para não revelar quais e-mails existem.
    toast.success("Verifique seu e-mail", {
      description:
        "Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha.",
    });
  };

  const onSignup = async (values: z.infer<typeof signupSchema>) => {
    setLoading(true);
    const redirectTo = `${window.location.origin}/`;
    const { error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: redirectTo,
        data: { nome: values.nome, invite_token: values.invite },
      },
    });
    setLoading(false);
    if (error) {
      toast.error("Falha no cadastro", {
        description: /invite|convite/i.test(error.message)
          ? "Código de convite inválido ou expirado. Solicite um novo ao gestor."
          : traduzirErro(error),
      });
      return;
    }
    toast.success("Cadastro realizado", {
      description: "Verifique seu e-mail para confirmar o acesso.",
    });
  };

  return (
    <div className="fundo-areia relative min-h-screen w-full overflow-hidden">
      <FormasAtras />

      {/* Placa de vidro grande atrás do card, como no modelo. */}
      <div className="pointer-events-none absolute inset-x-[4%] inset-y-[12%] hidden rounded-[28px] border border-white/60 bg-white/25 backdrop-blur-md md:block lg:inset-x-[14%]" />

      <FormasFrente />

      <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
        <div className="animate-page-in w-full max-w-[340px] rounded-[22px] border border-white/70 bg-white/55 px-7 py-8 shadow-[0_24px_60px_-24px_rgb(70_45_20/0.45)] backdrop-blur-xl">
          <Logotipo />

          {modo === "entrar" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onLogin(loginForm.getValues());
              }}
              className="mt-7 space-y-4"
            >
              <h1 className={`text-xl font-semibold ${TEXTO}`}>Entrar</h1>
              <div className="space-y-1.5">
                <Label htmlFor="login-email" className={ROTULO}>
                  E-mail
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@sisteplan.com.br"
                  className={CAMPO}
                  {...loginForm.register("email")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="login-password" className={ROTULO}>
                  Senha
                </Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  className={CAMPO}
                  {...loginForm.register("password")}
                />
                <button
                  type="button"
                  onClick={onEsqueciSenha}
                  disabled={loading}
                  className={`text-xs ${TEXTO_SUAVE} underline-offset-4 hover:underline disabled:opacity-50`}
                >
                  Esqueci minha senha
                </button>
              </div>
              <Button type="submit" className={BOTAO} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Entrar
              </Button>
              <p className={`pt-1 text-center text-xs ${TEXTO_SUAVE}`}>
                Recebeu um convite?{" "}
                <button type="button" onClick={() => setModo("cadastrar")} className={LINK}>
                  Criar conta
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={signupForm.handleSubmit(onSignup)} className="mt-7 space-y-3.5">
              <div>
                <h1 className={`text-xl font-semibold ${TEXTO}`}>Criar conta</h1>
                <p className={`mt-1 text-xs ${TEXTO_SUAVE}`}>
                  O cadastro precisa do código de convite enviado pelo gestor.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-nome" className={ROTULO}>
                  Nome
                </Label>
                <Input id="su-nome" className={CAMPO} {...signupForm.register("nome")} />
                {signupForm.formState.errors.nome && (
                  <p className="text-xs text-rose-700">
                    {signupForm.formState.errors.nome.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-email" className={ROTULO}>
                  E-mail
                </Label>
                <Input
                  id="su-email"
                  type="email"
                  className={CAMPO}
                  {...signupForm.register("email")}
                />
                {signupForm.formState.errors.email && (
                  <p className="text-xs text-rose-700">
                    {signupForm.formState.errors.email.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-pass" className={ROTULO}>
                  Senha
                </Label>
                <Input
                  id="su-pass"
                  type="password"
                  autoComplete="new-password"
                  className={CAMPO}
                  {...signupForm.register("password")}
                />
                {signupForm.formState.errors.password && (
                  <p className="text-xs text-rose-700">
                    {signupForm.formState.errors.password.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-invite" className={ROTULO}>
                  Código de convite
                </Label>
                <Input
                  id="su-invite"
                  placeholder="Cole aqui o código recebido"
                  className={CAMPO}
                  {...signupForm.register("invite")}
                />
                {signupForm.formState.errors.invite && (
                  <p className="text-xs text-rose-700">
                    {signupForm.formState.errors.invite.message}
                  </p>
                )}
              </div>
              <Button type="submit" className={BOTAO} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Criar conta
              </Button>
              <p className={`pt-1 text-center text-xs ${TEXTO_SUAVE}`}>
                Já tem conta?{" "}
                <button type="button" onClick={() => setModo("entrar")} className={LINK}>
                  Entrar
                </button>
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
