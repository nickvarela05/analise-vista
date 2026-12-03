import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  LayoutGrid,
  List,
  Plus,
  Search,
  TrendingUp,
  Sparkles,
} from "lucide-react";

import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { PageHero } from "@/components/shared/PageHero";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn, prioridadeLabel } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { qk } from "@/lib/queries/keys";
import { DemandaCard } from "@/components/demandas/DemandaCard";
import { DemandaDialog } from "@/components/demandas/DemandaDialog";
import { DemandaDetailDrawer } from "@/components/demandas/DemandaDetailDrawer";
import { CriarTarefaDialog } from "@/components/demandas/CriarTarefaDialog";
import {
  KANBAN_STATUS,
  PRIORIDADE_OPTS,
  STATUS_LABEL,
  STATUS_OPTS,
  describePrazo,
  type DemandaStatus,
} from "@/components/demandas/lib/demanda-utils";
import { EsqueletoKanban, EsqueletoLista } from "@/components/shared/Esqueletos";
import type { DemandaRow } from "@/lib/db-types";
import { demandasConsulta } from "@/lib/consultas-telas";

type ColabMini = { id: string; nome: string; cargo: string | null };

export const Route = createFileRoute("/demandas")({
  // A busca global (Ctrl+K) abre a demanda pelo id (03/12/2026).
  validateSearch: (s: Record<string, unknown>): { demanda?: string } => ({
    demanda: typeof s.demanda === "string" ? s.demanda : undefined,
  }),
  // Pré-carrega a lista ao passar o mouse no menu (só na pré-carga: na entrada direta a
  // sessão ainda pode não estar pronta, e a lista viria vazia por causa das regras de acesso).
  loader: ({ context, preload }) => {
    if (preload) void context.queryClient.prefetchQuery(demandasConsulta());
  },
  errorComponent: RouteErrorBoundary,
  component: DemandasRoute,
});

function DemandasRoute() {
  return (
    <AppLayout>
      <Demandas />
    </AppLayout>
  );
}

type ViewMode = "kanban" | "lista";
type PrazoFilter = "todos" | "atrasadas" | "hoje" | "semana" | "sem_prazo";

const VIEW_KEY = "demandas-view";

function Demandas() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [view, setView] = React.useState<ViewMode>(() => {
    if (typeof window === "undefined") return "kanban";
    return ((localStorage.getItem(VIEW_KEY) as ViewMode) ?? "kanban") satisfies ViewMode;
  });
  React.useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem(VIEW_KEY, view);
  }, [view]);

  const [search, setSearch] = React.useState("");
  const [prioFilter, setPrioFilter] = React.useState<string>("todas");
  const [respFilter, setRespFilter] = React.useState<string>("todos");
  const [prazoFilter, setPrazoFilter] = React.useState<PrazoFilter>("todos");
  const [statusFilter, setStatusFilter] = React.useState<string>("todos");

  const [openCreate, setOpenCreate] = React.useState(false);
  const [editing, setEditing] = React.useState<DemandaRow | null>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [tarefaTarget, setTarefaTarget] = React.useState<DemandaRow | null>(null);

  const { data: colabs = [] } = useQuery({
    queryKey: qk.demandas.colabs(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("colaborador")
        .select("id, nome, cargo")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: demandas = [], isLoading } = useQuery(demandasConsulta());

  // Abre a demanda que veio da busca global e limpa o endereço (bateria de IHC, 03/12/2026).
  const busca = Route.useSearch();
  const navigate = useNavigate({ from: "/demandas" });
  React.useEffect(() => {
    const id = busca.demanda;
    if (!id || isLoading) return;
    void navigate({ search: {}, replace: true });
    if (demandas.some((d) => d.id === id)) setDetailId(id);
    else toast.error("Demanda não encontrada");
  }, [busca.demanda, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tarefa counts per demanda
  const { data: tarefaCounts = {} } = useQuery({
    queryKey: qk.demandas.tarefaCounts(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo")
        .select("demanda_id")
        .not("demanda_id", "is", null);
      if (error) throw error;
      const map: Record<string, number> = {};
      (data ?? []).forEach((r) => {
        if (r.demanda_id) map[r.demanda_id] = (map[r.demanda_id] ?? 0) + 1;
      });
      return map;
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.demandas.all() });
    qc.invalidateQueries({ queryKey: qk.demandas.tarefaCounts() });
    qc.invalidateQueries({ queryKey: ["demanda-tarefas"] });
    qc.invalidateQueries({ queryKey: qk.dash.demandas() });
    qc.invalidateQueries({ queryKey: qk.dash.atribuicoes() });
  };

  // Filtragem
  const filtered = React.useMemo(() => {
    const s = search.trim().toLowerCase();
    return demandas.filter((d) => {
      if (s) {
        const haystack =
          `${d.titulo} ${d.descricao ?? ""} ${d.solicitante ?? ""} ${(d.tags ?? []).join(" ")}`.toLowerCase();
        if (!haystack.includes(s)) return false;
      }
      if (prioFilter !== "todas" && d.prioridade !== prioFilter) return false;
      if (statusFilter !== "todos" && d.status !== statusFilter) return false;
      if (respFilter !== "todos") {
        if (respFilter === "__equipe__") {
          if (!d.equipe_toda) return false;
        } else if (respFilter === "__sem__") {
          if (d.equipe_toda || (d.responsaveis_ids ?? []).length > 0) return false;
        } else {
          if (!(d.responsaveis_ids ?? []).includes(respFilter)) return false;
        }
      }
      if (prazoFilter !== "todos") {
        const info = describePrazo(d.prazo, d.status);
        if (prazoFilter === "sem_prazo") {
          if (d.prazo) return false;
        } else if (prazoFilter === "atrasadas") {
          if (!info?.isAtrasada) return false;
        } else if (prazoFilter === "hoje") {
          if (!info?.isHoje) return false;
        } else if (prazoFilter === "semana") {
          if (!d.prazo) return false;
          const days = (new Date(d.prazo + "T00:00:00").getTime() - Date.now()) / 86400000;
          if (days < 0 || days > 7) return false;
        }
      }
      return true;
    });
  }, [demandas, search, prioFilter, statusFilter, respFilter, prazoFilter]);

  // KPIs (sobre todas, não filtradas)
  const kpis = React.useMemo(() => {
    const ativas = demandas.filter((d) => d.status !== "concluida" && d.status !== "cancelada");
    const novas = demandas.filter((d) => d.status === "aberta");
    const atrasadas = ativas.filter((d) => describePrazo(d.prazo, d.status)?.isAtrasada);
    const criticas = ativas.filter((d) => d.prioridade === "critica");
    const now = new Date();
    const concluidasMes = demandas.filter((d) => {
      if (d.status !== "concluida") return false;
      const u = new Date(d.updated_at);
      return u.getFullYear() === now.getFullYear() && u.getMonth() === now.getMonth();
    });
    return {
      ativas: ativas.length,
      novas: novas.length,
      atrasadas: atrasadas.length,
      criticas: criticas.length,
      concluidasMes: concluidasMes.length,
    };
  }, [demandas]);

  // Drag & drop kanban
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [overCol, setOverCol] = React.useState<string | null>(null);

  const onDropTo = async (status: DemandaStatus) => {
    const id = draggingId;
    setDraggingId(null);
    setOverCol(null);
    if (!id) return;
    const current = demandas.find((d) => d.id === id);
    if (!current || current.status === status) return;
    const { error } = await supabase.from("demanda").update({ status }).eq("id", id);
    if (error) toast.error("Erro ao mover", { description: error.message });
    else {
      toast.success(`Movida para ${STATUS_LABEL[status]}`);
      refresh();
    }
  };

  const detail = React.useMemo(
    () =>
      filtered.find((d) => d.id === detailId) ?? demandas.find((d) => d.id === detailId) ?? null,
    [detailId, filtered, demandas],
  );

  return (
    <div className="space-y-5">
      <PageHero
        loading={isLoading}
        eyebrow="Fluxo de demandas"
        title="Demandas"
        description="Solicitações recebidas pela equipe — internas, clientes e automações."
        icon={Inbox}
        tone="indigo"
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setOpenCreate(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Nova demanda
          </Button>
        }
        statsGridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
        stats={[
          { icon: Inbox, label: "Ativas", value: kpis.ativas, tone: "indigo", hint: "Em fluxo" },
          { icon: Sparkles, label: "Novas", value: kpis.novas, tone: "sky", hint: "A iniciar" },
          {
            icon: AlertCircle,
            label: "Atrasadas",
            value: kpis.atrasadas,
            tone: kpis.atrasadas > 0 ? "destructive" : "emerald",
            pulse: kpis.atrasadas > 0,
            hint: kpis.atrasadas > 0 ? "Requer atenção" : "Tudo no prazo",
          },
          {
            icon: TrendingUp,
            label: "Críticas",
            value: kpis.criticas,
            tone: kpis.criticas > 0 ? "rose" : "emerald",
            hint: "Prioridade máxima",
          },
          {
            icon: CheckCircle2,
            label: "Concluídas no mês",
            value: kpis.concluidasMes,
            tone: "emerald",
            hint: "Entregues",
          },
        ]}
      />

      {/* Toolbar */}
      <div className="rounded-xl border bg-card/60 p-3 backdrop-blur supports-[backdrop-filter]:bg-card/50">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-auto sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar título, descrição, tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-8"
            />
          </div>
          <Select value={prioFilter} onValueChange={setPrioFilter}>
            <SelectTrigger className="h-9 w-[140px] sm:w-36">
              <SelectValue placeholder="Prioridade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas prioridades</SelectItem>
              {PRIORIDADE_OPTS.map((p) => (
                <SelectItem key={p} value={p} className="capitalize">
                  {prioridadeLabel(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={respFilter} onValueChange={setRespFilter}>
            <SelectTrigger className="h-9 w-[160px] sm:w-44">
              <SelectValue placeholder="Responsável" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos responsáveis</SelectItem>
              <SelectItem value="__equipe__">Equipe toda</SelectItem>
              <SelectItem value="__sem__">Sem responsável</SelectItem>
              {colabs.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Tabs
            value={prazoFilter}
            onValueChange={(v) => setPrazoFilter(v as PrazoFilter)}
            className="w-full sm:w-auto"
          >
            <TabsList className="h-9 w-full overflow-x-auto sm:w-auto">
              <TabsTrigger value="todos" className="text-xs">
                Todos
              </TabsTrigger>
              <TabsTrigger value="atrasadas" className="text-xs">
                Atrasadas
              </TabsTrigger>
              <TabsTrigger value="hoje" className="text-xs">
                Hoje
              </TabsTrigger>
              <TabsTrigger value="semana" className="text-xs">
                7 dias
              </TabsTrigger>
              <TabsTrigger value="sem_prazo" className="text-xs">
                Sem prazo
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {view === "lista" && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-[160px] sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {STATUS_OPTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="ml-auto">
            <ToggleGroup
              type="single"
              value={view}
              onValueChange={(v) => v && setView(v as ViewMode)}
              className="rounded-lg border bg-background p-0.5"
            >
              <ToggleGroupItem
                value="kanban"
                aria-label="Kanban"
                className="h-8 gap-1.5 rounded-md px-2.5 text-xs data-[state=on]:bg-indigo-500/15 data-[state=on]:text-indigo-600 dark:data-[state=on]:text-indigo-400"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Kanban</span>
              </ToggleGroupItem>
              <ToggleGroupItem
                value="lista"
                aria-label="Lista"
                className="h-8 gap-1.5 rounded-md px-2.5 text-xs data-[state=on]:bg-indigo-500/15 data-[state=on]:text-indigo-600 dark:data-[state=on]:text-indigo-400"
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Lista</span>
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      </div>

      {/* Conteúdo */}
      {isLoading ? (
        view === "kanban" ? (
          <EsqueletoKanban colunas={4} />
        ) : (
          <EsqueletoLista linhas={8} />
        )
      ) : demandas.length === 0 ? (
        <EmptyState
          title="Nenhuma demanda ainda"
          description="Clique em 'Nova demanda' para registrar a primeira."
        />
      ) : view === "kanban" ? (
        <KanbanView
          demandas={filtered}
          colabs={colabs}
          tarefaCounts={tarefaCounts}
          onCardClick={(id) => setDetailId(id)}
          onDragStart={(id) => setDraggingId(id)}
          overCol={overCol}
          setOverCol={setOverCol}
          onDropTo={onDropTo}
        />
      ) : (
        <ListaView
          demandas={filtered}
          colabs={colabs}
          tarefaCounts={tarefaCounts}
          onCardClick={(id) => setDetailId(id)}
        />
      )}

      {/* Diálogos */}
      <DemandaDialog
        open={openCreate}
        onOpenChange={(v) => {
          setOpenCreate(v);
          if (!v) setEditing(null);
        }}
        initial={editing}
        colabs={colabs}
        userId={user?.id}
        onSaved={refresh}
      />
      <DemandaDetailDrawer
        open={!!detailId}
        onOpenChange={(v) => !v && setDetailId(null)}
        demanda={detail}
        colabs={colabs}
        onEdit={() => {
          if (!detail) return;
          setEditing(detail);
          setDetailId(null);
          setOpenCreate(true);
        }}
        onCreateTarefa={() => detail && setTarefaTarget(detail)}
        onChanged={refresh}
      />
      <CriarTarefaDialog
        open={!!tarefaTarget}
        onOpenChange={(v) => !v && setTarefaTarget(null)}
        demanda={tarefaTarget}
        colabs={colabs}
        userId={user?.id}
        onCreated={refresh}
      />
    </div>
  );
}

function KanbanView({
  demandas,
  colabs,
  tarefaCounts,
  onCardClick,
  onDragStart,
  overCol,
  setOverCol,
  onDropTo,
}: {
  demandas: DemandaRow[];
  colabs: ColabMini[];
  tarefaCounts: Record<string, number>;
  onCardClick: (id: string) => void;
  onDragStart: (id: string) => void;
  overCol: string | null;
  setOverCol: (v: string | null) => void;
  onDropTo: (status: DemandaStatus) => void;
}) {
  const grouped = React.useMemo(() => {
    const map: Record<string, DemandaRow[]> = {};
    KANBAN_STATUS.forEach((s) => (map[s] = []));
    demandas.forEach((d) => {
      if (map[d.status]) map[d.status].push(d);
    });
    return map;
  }, [demandas]);

  return (
    <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
      <div className="grid min-w-[900px] grid-cols-6 gap-3 lg:min-w-0 xl:grid-cols-6">
        {KANBAN_STATUS.map((status) => {
          const items = grouped[status] ?? [];
          const isOver = overCol === status;
          const tone = COL_TONE[status];
          return (
            <div
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                setOverCol(status);
              }}
              onDragLeave={() => setOverCol(null)}
              onDrop={() => onDropTo(status)}
              className={cn(
                "flex flex-col rounded-xl border bg-card/60 p-2 backdrop-blur transition-all",
                isOver && `ring-2 ring-offset-1 ring-offset-background ${tone.ring} bg-card/80`,
              )}
            >
              <div
                className={cn(
                  "mb-2 flex items-center justify-between rounded-lg px-2 py-1.5",
                  tone.headerBg,
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
                  <h3
                    className={cn("text-[11px] font-semibold uppercase tracking-wide", tone.text)}
                  >
                    {STATUS_LABEL[status]}
                  </h3>
                </div>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                    tone.badge,
                  )}
                >
                  {items.length}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 min-h-[80px]">
                {items.length === 0 ? (
                  <p className="px-1 py-6 text-center text-[11px] text-muted-foreground/60">
                    Solte aqui
                  </p>
                ) : (
                  items.map((d) => (
                    <DemandaCard
                      key={d.id}
                      demanda={d}
                      options={colabs}
                      todoCount={tarefaCounts[d.id]}
                      onClick={() => onCardClick(d.id)}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        onDragStart(d.id);
                      }}
                      compact
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const COL_TONE: Record<
  string,
  { headerBg: string; text: string; dot: string; badge: string; ring: string }
> = {
  aberta: {
    headerBg: "bg-sky-500/10",
    text: "text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500",
    badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    ring: "ring-sky-500/40",
  },
  em_analise: {
    headerBg: "bg-violet-500/10",
    text: "text-violet-700 dark:text-violet-300",
    dot: "bg-violet-500",
    badge: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    ring: "ring-violet-500/40",
  },
  em_andamento: {
    headerBg: "bg-indigo-500/10",
    text: "text-indigo-700 dark:text-indigo-300",
    dot: "bg-indigo-500",
    badge: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    ring: "ring-indigo-500/40",
  },
  aguardando_cliente: {
    headerBg: "bg-amber-500/10",
    text: "text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500",
    badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    ring: "ring-amber-500/40",
  },
  homologacao: {
    headerBg: "bg-cyan-500/10",
    text: "text-cyan-700 dark:text-cyan-300",
    dot: "bg-cyan-500",
    badge: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
    ring: "ring-cyan-500/40",
  },
  concluida: {
    headerBg: "bg-emerald-500/10",
    text: "text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    ring: "ring-emerald-500/40",
  },
};

function ListaView({
  demandas,
  colabs,
  tarefaCounts,
  onCardClick,
}: {
  demandas: DemandaRow[];
  colabs: ColabMini[];
  tarefaCounts: Record<string, number>;
  onCardClick: (id: string) => void;
}) {
  if (demandas.length === 0) {
    return (
      <EmptyState title="Nada encontrado" description="Ajuste os filtros para ver mais demandas." />
    );
  }
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
      {demandas.map((d) => (
        <DemandaCard
          key={d.id}
          demanda={d}
          options={colabs}
          todoCount={tarefaCounts[d.id]}
          onClick={() => onCardClick(d.id)}
        />
      ))}
    </div>
  );
}
