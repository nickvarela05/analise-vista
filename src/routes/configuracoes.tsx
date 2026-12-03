import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-provider";
import {
  Sun,
  Moon,
  Layers,
  LogOut,
  Settings2,
  Mail,
  ShieldCheck,
  Palette,
  Bell,
  Sparkles,
  User as UserIcon,
  Calendar,
} from "lucide-react";
import { GoogleCalendarConfig } from "@/components/configuracoes/GoogleCalendarConfig";
import { PreferenciasNotificacao } from "@/components/notificacoes/PreferenciasNotificacao";
import { ConfiguracoesEmails } from "@/components/notificacoes/ConfiguracoesEmails";
import { DiasResumoDiario } from "@/components/notificacoes/DiasResumoDiario";
import {
  DestinatariosResumoDiario,
  MeuResumoDiario,
} from "@/components/notificacoes/DestinatariosResumoDiario";
import { ConfiguracoesIA } from "@/components/notificacoes/ConfiguracoesIA";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHero } from "@/components/shared/PageHero";
import { papelLabel } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { AnimacoesConfig } from "@/components/configuracoes/AnimacoesConfig";

export const Route = createFileRoute("/configuracoes")({
  component: ConfigRoute,
});

function ConfigRoute() {
  return (
    <AppLayout>
      <Configuracoes />
    </AppLayout>
  );
}

function Configuracoes() {
  const { user, role, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const nomeTema = { light: "Claro", dark: "Escuro", vidro: "Vidro" }[theme];

  const initials =
    (user?.email ?? "?")
      .split("@")[0]
      .split(/[._-]/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Workspace"
        title="Configurações"
        description="Preferências da conta, notificações, envio de e-mails e instruções da IA."
        icon={Settings2}
        tone="indigo"
        statsGridClassName="grid-cols-2 sm:grid-cols-4"
        stats={[
          {
            label: "Papel",
            value: papelLabel(role),
            icon: ShieldCheck,
            tone: "indigo",
          },
          {
            label: "Tema atual",
            value: nomeTema,
            icon: theme === "dark" ? Moon : Sun,
            tone: theme === "dark" ? "violet" : "amber",
          },
          {
            label: "Eventos notificáveis",
            value: 8,
            icon: Bell,
            tone: "primary",
          },
          {
            label: "Canais",
            value: "2",
            hint: "Sistema · E-mail",
            icon: Mail,
            tone: "sky",
          },
        ]}
      />

      <Tabs defaultValue="conta" className="space-y-5">
        <div className="rounded-2xl border bg-card/60 p-1 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/50">
          <TabsList className="h-auto w-full justify-start gap-1 bg-transparent p-0">
            {[
              { v: "conta", label: "Conta", icon: UserIcon },
              { v: "notificacoes", label: "Notificações", icon: Bell },
              { v: "emails", label: "E-mails", icon: Mail },
              { v: "integracoes", label: "Integrações", icon: Calendar },
              { v: "ia", label: "IA", icon: Sparkles },
            ].map((t) => (
              <TabsTrigger
                key={t.v}
                value={t.v}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm data-[state=active]:bg-indigo-500/10 data-[state=active]:text-indigo-700 data-[state=active]:shadow-none dark:data-[state=active]:text-indigo-300"
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="conta" className="space-y-4">
          {/* Identidade */}
          <Card className="overflow-hidden border-indigo-500/15">
            <div className="relative p-5">
              <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-indigo-500/15 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-violet-500/10 blur-3xl" />
              <div className="relative flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-base font-semibold text-primary">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Conta
                  </p>
                  <p className="truncate text-sm font-medium">{user?.email}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="border-indigo-500/30 bg-indigo-500/10 capitalize text-indigo-700 dark:text-indigo-300"
                    >
                      <ShieldCheck className="mr-1 h-3 w-3" />
                      {papelLabel(role)}
                    </Badge>
                    <Badge variant="outline" className="text-[11px]">
                      Sessão ativa
                    </Badge>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Aparência */}
          <Card>
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-500/15 p-2.5 text-amber-600 ring-1 ring-amber-500/25 dark:text-amber-400">
                  <Palette className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Tema da interface</p>
                  <p className="text-xs text-muted-foreground">
                    Cada pessoa escolhe o seu; fica guardado neste navegador.
                  </p>
                </div>
                <div
                  className="flex rounded-xl border bg-muted/40 p-1"
                  role="radiogroup"
                  aria-label="Tema"
                >
                  {(
                    [
                      { id: "light", rotulo: "Claro", Icone: Sun },
                      { id: "dark", rotulo: "Escuro", Icone: Moon },
                      { id: "vidro", rotulo: "Vidro", Icone: Layers },
                    ] as const
                  ).map(({ id, rotulo, Icone }) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={theme === id}
                      onClick={() => setTheme(id)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors",
                        theme === id
                          ? "bg-background font-medium text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icone className="h-4 w-4" />
                      {rotulo}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Animações (26/10/2026) */}
          <AnimacoesConfig />

          {/* Sessão */}
          <Card className="border-destructive/20">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-destructive/10 p-2.5 text-destructive ring-1 ring-destructive/25">
                  <LogOut className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Encerrar sessão</p>
                  <p className="text-xs text-muted-foreground">
                    Você será desconectado neste navegador.
                  </p>
                </div>
                <Button variant="destructive" onClick={() => signOut()} className="gap-2">
                  <LogOut className="h-4 w-4" />
                  Sair
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notificacoes">
          <PreferenciasNotificacao />
        </TabsContent>

        <TabsContent value="emails" className="space-y-4">
          <ConfiguracoesEmails />
          {/* Dias e destinatários são do gestor. Antes ficavam fora da trava, e o analista
              via os e-mails de todos (bateria de IHC, 03/12/2026). */}
          {role === "gestor" ? (
            <>
              <DiasResumoDiario />
              <DestinatariosResumoDiario />
            </>
          ) : (
            <MeuResumoDiario />
          )}
        </TabsContent>

        <TabsContent value="integracoes">
          <GoogleCalendarConfig />
        </TabsContent>

        <TabsContent value="ia">
          <ConfiguracoesIA />
        </TabsContent>
      </Tabs>
    </div>
  );
}
