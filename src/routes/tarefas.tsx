import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { meuProfileQuery } from "@/lib/queries/compartilhadas";
import {
  LayoutGrid,
  List as ListIcon,
  FlaskConical,
  CheckCircle2,
  Rocket,
  PauseCircle,
  XCircle,
  Hourglass,
  CheckSquare,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { isToday, isWithinInterval, addDays, startOfDay } from "date-fns";
import { estaAtrasada } from "@/components/tarefas/lib/atrasadas";
import { AppLayout } from "@/components/AppLayout";
import { PageHero } from "@/components/shared/PageHero";
import { EmptyState } from "@/components/EmptyState";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { qk } from "@/lib/queries/keys";
import { TarefaKanban } from "@/components/tarefas/TarefaKanban";
import { TarefaDrawer } from "@/components/tarefas/TarefaDrawer";
import { TarefaFilters, type TarefaFiltersState } from "@/components/tarefas/TarefaFilters";
import { initialFilters } from "@/components/tarefas/lib/filtrosIniciais";
import { normalizeStatus, WORKFLOW, STATUS_LABEL } from "@/components/tarefas/lib/workflow";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TAREFA_COLUMNS, useTarefasData } from "@/components/tarefas/useTarefasData";
import { tarefaCasaBusca, termoDeBusca, textoDeBusca } from "@/components/tarefas/lib/buscaTarefas";
import { NovaTarefaDialog } from "@/components/tarefas/NovaTarefaDialog";
import { ReceberPacoteDialog } from "@/components/tarefas/ReceberPacoteDialog";
import { GerenciarPacotesDialog } from "@/components/tarefas/GerenciarPacotesDialog";
import { moverParaPacote } from "@/components/tarefas/lib/pacotesAcoes";
import { tarefasQueMudam } from "@/components/tarefas/lib/pacotes";
import { FecharRodadaDialog } from "@/components/tarefas/FecharRodadaDialog";
import { ExportarTarefasDialog } from "@/components/tarefas/ExportarTarefasDialog";
import { TarefasDuplicadasDialog } from "@/components/tarefas/TarefasDuplicadasDialog";
import { TarefasBulkBar } from "@/components/tarefas/TarefasBulkBar";
import { TarefasLista } from "@/components/tarefas/TarefasLista";
import { useObservacaoTeste } from "@/components/tarefas/useObservacaoTeste";
import type { TarefaRow } from "@/lib/db-types";
import { opcoesResponsavel } from "@/lib/domain/cargos";
import { parseDateOnly } from "@/lib/date";
import { EsqueletoKanban, EsqueletoLista } from "@/components/shared/Esqueletos";

/**
 * Filtros que chegam pelo endereço (27/10/2026): a fila de testes da Central abre o quadro já
 * filtrado pela pessoa (`?responsavel=<id>`) ou pelas tarefas sem responsável
 * (`?semResponsavel=true`).
 */
type BuscaTarefas = {
  responsavel?: string;
  semResponsavel?: boolean;
  tarefa?: string;
  /** "atrasadas": vem do resumo de atrasadas do Painel (03/12/2026). */
  prazo?: "atrasadas";
};

export const Route = createFileRoute("/tarefas")({
  validateSearch: (s: Record<string, unknown>): BuscaTarefas => ({
    responsavel: typeof s.responsavel === "string" ? s.responsavel : undefined,
    semResponsavel: s.semResponsavel === true || s.semResponsavel === "true" ? true : undefined,
    // A busca global (Ctrl+K) abre a tarefa pelo id (03/12/2026).
    tarefa: typeof s.tarefa === "string" ? s.tarefa : undefined,
    prazo: s.prazo === "atrasadas" ? "atrasadas" : undefined,
  }),
  errorComponent: RouteErrorBoundary,
  component: TarefasRoute,
});

function TarefasRoute() {
  return (
    <AppLayout>
      <Tarefas />
    </AppLayout>
  );
}

function Tarefas() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: perfil } = useQuery(meuProfileQuery(user?.id));
  const meuColabId = perfil?.colaborador_id ?? null;
  const [view, setView] = React.useState<"kanban" | "lista">("kanban");
  const [filters, setFilters] = React.useState<TarefaFiltersState>(initialFilters);
  const busca = Route.useSearch();
  const navigate = useNavigate({ from: "/tarefas" });

  // Aplica o filtro que veio da Central e limpa o endereço, para um F5 depois não reaplicar.
  React.useEffect(() => {
    if (!busca.responsavel && !busca.semResponsavel && !busca.prazo) return;
    setFilters({
      ...initialFilters,
      responsaveis: busca.responsavel ? [busca.responsavel] : [],
      semResponsavel: busca.semResponsavel === true,
      prazo: busca.prazo ?? initialFilters.prazo,
    });
    void navigate({ search: {}, replace: true });
  }, [busca.responsavel, busca.semResponsavel, busca.prazo, navigate]);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [drawerTarefa, setDrawerTarefa] = React.useState<TarefaRow | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const { colabs, demandas, tarefas, lotes, isLoading, countsMap, statusLogMap, reprovacoesMap } =
    useTarefasData();
  const obs = useObservacaoTeste();

  // Filtro por responsável: os analistas e quem ainda tem tarefa atribuída (ex.: gestor com
  // tarefa antiga), para essas tarefas continuarem filtráveis.
  const colabsFiltro = React.useMemo(() => {
    const atribuidos = new Set(tarefas.flatMap((t) => (t.responsaveis_ids ?? []) as string[]));
    return opcoesResponsavel(colabs, [...atribuidos]);
  }, [colabs, tarefas]);

  // Texto de busca de cada tarefa, sem acento e com os espaços reduzidos, calculado só quando a
  // lista muda, e não a cada tecla (bateria de IHC, A-03, 03/12/2026).
  const textosBusca = React.useMemo(
    () => new Map(tarefas.map((t) => [t.id, textoDeBusca(t)])),
    [tarefas],
  );

  // Aplica filtros
  const passa = React.useCallback(
    (t: TarefaRow, f: TarefaFiltersState) => {
      const today = startOfDay(new Date());
      const week = addDays(today, 7);
      const termo = termoDeBusca(f.search);
      if (termo && !tarefaCasaBusca(textosBusca.get(t.id) ?? textoDeBusca(t), termo)) return false;
      if (f.prioridades.length && !f.prioridades.includes(t.prioridade)) return false;
      // Mesma regra da fila da Central: sem a lista nova, vale o responsável antigo.
      const lista = (t.responsaveis_ids ?? []) as string[];
      const ids = lista.length ? lista : t.responsavel_id ? [t.responsavel_id] : [];
      if (f.responsaveis.length) {
        if (!f.responsaveis.some((r) => ids.includes(r)) && !t.equipe_toda) return false;
      }
      if (f.semResponsavel && (ids.length > 0 || t.equipe_toda)) return false;
      if (f.comDemanda === "sim" && !t.demanda_id) return false;
      if (f.comDemanda === "nao" && t.demanda_id) return false;
      if (f.emTeste && !t.em_teste) return false;
      if (f.origem === "homologacao" && t.origem_importacao !== "homologacao") return false;
      if (f.origem === "manual" && t.origem_importacao) return false;
      if (f.lotes.length && (!t.lote_importacao_id || !f.lotes.includes(t.lote_importacao_id)))
        return false;
      if (f.prazo !== "todos") {
        const prazo = parseDateOnly(t.data_prevista);
        if (f.prazo === "sem_prazo" && prazo) return false;
        if (f.prazo !== "sem_prazo" && !prazo) return false;
        if (prazo) {
          if (f.prazo === "atrasadas" && !estaAtrasada(t)) return false;
          if (f.prazo === "hoje" && !isToday(prazo)) return false;
          if (f.prazo === "semana" && !isWithinInterval(prazo, { start: today, end: week }))
            return false;
        }
      }
      return true;
    },
    [textosBusca],
  );

  const filtered = React.useMemo(
    () => tarefas.filter((t) => passa(t, filters)),
    [tarefas, filters, passa],
  );

  // Quantas tarefas cada atalho mostraria, somado aos outros filtros já escolhidos.
  const contagensAtalhos = React.useMemo(
    () => ({
      emTeste: tarefas.filter((t) => passa(t, { ...filters, emTeste: true })).length,
      semResponsavel: tarefas.filter((t) => passa(t, { ...filters, semResponsavel: true })).length,
      minhas: meuColabId
        ? tarefas.filter((t) => passa(t, { ...filters, responsaveis: [meuColabId] })).length
        : undefined,
    }),
    [tarefas, filters, passa, meuColabId],
  );

  // Abre a tarefa que veio da busca global. A lista só tem as encerradas dos últimos 30 dias
  // (decisão de 09/10/2026); se a tarefa não estiver nela, busca só aquela linha (bateria de
  // IHC, A-01 e A-02, 03/12/2026).
  React.useEffect(() => {
    const id = busca.tarefa;
    if (!id || isLoading) return;
    void navigate({ search: {}, replace: true });
    const naLista = tarefas.find((t) => t.id === id);
    if (naLista) {
      setDrawerTarefa(naLista);
      setDrawerOpen(true);
      return;
    }
    void (async () => {
      const { data, error } = await supabase
        .from("todo")
        .select(TAREFA_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error || !data) {
        toast.error("Tarefa não encontrada");
        return;
      }
      setDrawerTarefa(data as TarefaRow);
      setDrawerOpen(true);
    })();
  }, [busca.tarefa, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sincroniza tarefa do drawer
  React.useEffect(() => {
    if (drawerTarefa) {
      const fresh = tarefas.find((t) => t.id === drawerTarefa.id);
      if (fresh) setDrawerTarefa(fresh);
    }
  }, [tarefas]); // eslint-disable-line

  // Indicadores = etapas do fluxo de homologação (revisto em 08/10/2026). Saíram "Ativas",
  // "Encerradas" (a tela não carrega as encerradas, então mostrava sempre 0) e "Em teste"
  // (a marca continua no filtro "Em teste").
  const counts = React.useMemo(() => {
    const acc = {
      standby: 0,
      hml: 0,
      aprovado: 0,
      ressalvas: 0,
      reprovado: 0,
      preBuild: 0,
      producao: 0,
    };
    for (const t of filtered) {
      const s = normalizeStatus(t.status);
      if (s === "em_andamento") acc.standby++;
      else if (s === "homologacao") acc.hml++;
      else if (s === "aprovado") acc.aprovado++;
      else if (s === "aprovado_ressalvas") acc.ressalvas++;
      else if (s === "reprovado") acc.reprovado++;
      else if (s === "pre_build") acc.preBuild++;
      else if (s === "producao") acc.producao++;
    }
    return acc;
  }, [filtered]);

  /**
   * Atualização otimista genérica em qk.tarefas.all().
   * Aplica a mutação no cache imediatamente; em caso de erro do servidor,
   * faz rollback restaurando o snapshot anterior.
   */
  const optimisticUpdate = async (
    ids: string[],
    patch: Partial<TarefaRow>,
    serverCall: () => PromiseLike<{ error: { message: string } | null; data?: unknown }>,
    errorMsg = "Erro ao atualizar",
  ) => {
    const key = qk.tarefas.all();
    const previous = qc.getQueryData<TarefaRow[]>(key);
    if (previous) {
      const idSet = new Set(ids);
      qc.setQueryData<TarefaRow[]>(
        key,
        previous.map((t) => (idSet.has(t.id) ? { ...t, ...patch } : t)),
      );
    }
    const { error } = await serverCall();
    if (error) {
      if (previous) qc.setQueryData(key, previous); // rollback
      toast.error(errorMsg, { description: error.message });
      return false;
    }
    return true;
  };

  const onDropStatus = async (id: string, status: string) => {
    const tarefa = tarefas.find((t) => t.id === id);
    if (!tarefa || tarefa.status === status) return;
    const observacao = await obs.pedir(status);
    if (observacao === null) return; // cancelou: o card volta para onde estava
    const patch: Partial<TarefaRow> = {
      status: status as TarefaRow["status"],
      concluida_em: status === "producao" ? new Date().toISOString() : null,
    };
    await optimisticUpdate([id], patch, () => supabase.from("todo").update(patch).eq("id", id));
    // Histórico de status: gravado pelo banco (gatilho trg_todo_registrar_status, 08/10/2026).
    if (user) await obs.gravar(user, [id], status, observacao);
  };

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const bulkUpdateStatus = async (status: string) => {
    const ids = Array.from(selectedIds);
    const observacao = await obs.pedir(status, ids.length);
    if (observacao === null) return;
    const patch: Partial<TarefaRow> = {
      status: status as TarefaRow["status"],
      ...(status === "producao" ? { concluida_em: new Date().toISOString() } : {}),
    };
    const ok = await optimisticUpdate(ids, patch, () =>
      supabase.from("todo").update(patch).in("id", ids),
    );
    if (ok) {
      toast.success(`${ids.length} tarefa(s) atualizada(s)`);
      clearSelection();
      if (user) await obs.gravar(user, ids, status, observacao);
    }
  };

  const bulkUpdatePriority = async (prio: string) => {
    const ids = Array.from(selectedIds);
    const patch = { prioridade: prio as TarefaRow["prioridade"] };
    const ok = await optimisticUpdate(ids, patch, () =>
      supabase.from("todo").update(patch).in("id", ids),
    );
    if (ok) {
      toast.success(`${ids.length} tarefa(s) atualizada(s)`);
      clearSelection();
    }
  };

  const bulkUpdateEmTeste = async (value: boolean) => {
    const ids = Array.from(selectedIds);
    const ok = await optimisticUpdate(ids, { em_teste: value }, () =>
      supabase.from("todo").update({ em_teste: value }).in("id", ids),
    );
    if (ok) {
      toast.success(`${ids.length} tarefa(s) ${value ? "marcadas" : "desmarcadas"} como em teste`);
      clearSelection();
    }
  };

  const bulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (!confirm(`Excluir ${ids.length} tarefa(s)?`)) return;
    // Para delete, removemos do cache otimisticamente.
    const key = qk.tarefas.all();
    const previous = qc.getQueryData<TarefaRow[]>(key);
    const idSet = new Set(ids);
    if (previous)
      qc.setQueryData<TarefaRow[]>(
        key,
        previous.filter((t) => !idSet.has(t.id)),
      );
    const { error } = await supabase.from("todo").delete().in("id", ids);
    if (error) {
      if (previous) qc.setQueryData(key, previous);
      toast.error("Erro", { description: error.message });
      return;
    }
    toast.success(`${ids.length} tarefa(s) removida(s)`);
    clearSelection();
  };

  // Tirar do pacote ou mover para outro (09/12/2026): tarefas que entraram no pacote errado.
  const bulkPacote = async (loteId: string | null) => {
    if (!user) return;
    const selecionadas = tarefas.filter((t) => selectedIds.has(t.id));
    const mudam = tarefasQueMudam(selecionadas, loteId);
    const nomes = new Map(lotes.map((l) => [l.id, l.nome]));
    if (!mudam.length) {
      toast.info(loteId ? "Já estão nesse pacote." : "Nenhuma delas está em pacote.");
      return;
    }
    const pergunta = loteId
      ? `Mover ${mudam.length} tarefa(s) para o pacote "${nomes.get(loteId)}"?`
      : `Tirar ${mudam.length} tarefa(s) do pacote? Elas continuam no quadro, só sem pacote.`;
    if (!confirm(pergunta)) return;
    const ids = mudam.map((t) => t.id);
    const ok = await optimisticUpdate(ids, { lote_importacao_id: loteId }, async () => {
      try {
        await moverParaPacote(mudam, loteId, nomes, {
          id: user.id,
          nome: perfil?.nome ?? user.email ?? null,
        });
        return { error: null };
      } catch (e) {
        return { error: { message: e instanceof Error ? e.message : String(e) } };
      }
    });
    if (ok) {
      toast.success(
        loteId
          ? `${ids.length} tarefa(s) movida(s) para "${nomes.get(loteId)}"`
          : `${ids.length} tarefa(s) sem pacote agora`,
      );
      clearSelection();
      qc.invalidateQueries({ queryKey: ["tarefas", "lotes"] });
    }
  };

  const selectAll = () => setSelectedIds(new Set(filtered.map((t) => t.id)));
  const selectByStatus = (status: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filtered.forEach((t) => {
        if (normalizeStatus(t.status) === status) next.add(t.id);
      });
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <PageHero
        loading={isLoading}
        eyebrow="Fluxo de trabalho"
        title="Tarefas"
        description="Acompanhe o andamento da equipe, da abertura à produção, com visão por status e prioridade."
        icon={CheckSquare}
        tone="emerald"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <TarefasDuplicadasDialog tarefas={tarefas} />
            <ReceberPacoteDialog />
            <GerenciarPacotesDialog />
            <FecharRodadaDialog tarefas={tarefas} colabs={colabs} lotes={lotes} />
            <ExportarTarefasDialog
              todasTarefas={tarefas}
              tarefasFiltradas={filtered}
              colabs={colabs}
              demandas={demandas}
              lotes={lotes}
            />
            <NovaTarefaDialog colabs={opcoesResponsavel(colabs)} demandas={demandas} />
          </div>
        }
        stats={[
          {
            icon: PauseCircle,
            label: "Stand-by",
            value: counts.standby,
            tone: "primary",
            hint: "Em aguardo",
          },
          {
            icon: FlaskConical,
            label: "Homologação",
            value: counts.hml,
            tone: "sky",
            hint: "A testar",
          },
          {
            icon: CheckCircle2,
            label: "Aprovadas",
            value: counts.aprovado + counts.ressalvas,
            tone: "emerald",
            hint: counts.ressalvas ? `${counts.ressalvas} com ressalvas` : "Prontas para enviar",
          },
          {
            icon: XCircle,
            label: "Reprovadas",
            value: counts.reprovado,
            tone: "destructive",
            hint: "Aguardam correção",
          },
          {
            icon: Hourglass,
            label: "Pré-build",
            value: counts.preBuild,
            tone: "amber",
            hint: "Enviadas, aguardando produção",
          },
          {
            icon: Rocket,
            label: "Produção",
            value: counts.producao,
            tone: "violet",
            hint: "Subiram",
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card/60 p-2 backdrop-blur">
        <TarefaFilters
          value={filters}
          onChange={setFilters}
          colabs={colabsFiltro}
          lotes={lotes}
          contagens={contagensAtalhos}
          meuColabId={meuColabId}
        />

        <div className="ml-auto flex items-center gap-2 self-start">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-9">
                <CheckSquare className="mr-1.5 h-3.5 w-3.5" /> Selecionar{" "}
                <ChevronDown className="ml-1 h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={selectAll}>
                Selecionar todas ({filtered.length})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={clearSelection}>Limpar seleção</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Por status</DropdownMenuLabel>
              {WORKFLOW.map((s) => {
                const n = filtered.filter((t) => normalizeStatus(t.status) === s).length;
                return (
                  <DropdownMenuItem key={s} onClick={() => selectByStatus(s)} disabled={n === 0}>
                    {STATUS_LABEL[s]} ({n})
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Tabs value={view} onValueChange={(v) => setView(v as "kanban" | "lista")}>
            <TabsList className="h-9 bg-muted/60">
              <TabsTrigger
                value="kanban"
                className="text-xs data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300"
              >
                <LayoutGrid className="mr-1.5 h-3.5 w-3.5" />{" "}
                <span className="hidden sm:inline">Kanban</span>
              </TabsTrigger>
              <TabsTrigger
                value="lista"
                className="text-xs data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300"
              >
                <ListIcon className="mr-1.5 h-3.5 w-3.5" />{" "}
                <span className="hidden sm:inline">Lista</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <TarefasBulkBar
          count={selectedIds.size}
          onBulkStatus={bulkUpdateStatus}
          onBulkPriority={bulkUpdatePriority}
          onBulkEmTeste={bulkUpdateEmTeste}
          onBulkDelete={bulkDelete}
          onBulkPacote={bulkPacote}
          lotes={lotes}
          onClear={clearSelection}
        />
      )}

      {/* A lista só tem as encerradas dos últimos 30 dias (decisão de 09/10/2026). Quem busca
          uma antiga é levado à busca geral, que abre qualquer tarefa (03/12/2026). */}
      {termoDeBusca(filters.search) && (
        <p className="-mt-1 px-1 text-xs text-muted-foreground">
          Tarefas encerradas há mais de 30 dias não aparecem aqui. Para achar uma, use a busca geral
          (Ctrl+K).
        </p>
      )}

      {isLoading ? (
        view === "kanban" ? (
          <EsqueletoKanban colunas={4} />
        ) : (
          <EsqueletoLista linhas={8} />
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma tarefa encontrada"
          description="Ajuste os filtros ou crie uma nova tarefa."
        />
      ) : view === "kanban" ? (
        <TarefaKanban
          tarefas={filtered}
          colabs={colabs}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onOpen={(t) => {
            setDrawerTarefa(t);
            setDrawerOpen(true);
          }}
          onDropStatus={onDropStatus}
          countsMap={countsMap}
          statusLogMap={statusLogMap}
          reprovacoesMap={reprovacoesMap}
        />
      ) : (
        <TarefasLista
          tarefas={filtered}
          colabs={colabs}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onOpen={(t) => {
            setDrawerTarefa(t);
            setDrawerOpen(true);
          }}
          countsMap={countsMap}
        />
      )}

      {obs.dialogo}

      <TarefaDrawer
        tarefa={drawerTarefa}
        open={drawerOpen}
        onOpenChange={(v) => {
          setDrawerOpen(v);
          if (!v) setDrawerTarefa(null);
        }}
        colabs={colabs}
      />
    </div>
  );
}
