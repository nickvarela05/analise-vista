import * as React from "react";
import {
  useQuery,
  keepPreviousData,
  queryOptions,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { qk } from "@/lib/queries/keys";
import type { TarefaRow } from "@/lib/db-types";

export type CountsMap = Record<
  string,
  { comentarios: number; checklistTotal: number; checklistDone: number; anexos: number }
>;

export type StatusLogItem = {
  de: string | null;
  para: string | null;
  quando: string;
  autor: string | null;
};
export type StatusLogMap = Record<string, StatusLogItem[]>;

export type ColabMini = { id: string; nome: string; cargo: string | null };
export type DemandaMini = { id: string; titulo: string };
export type LoteMini = {
  id: string;
  nome: string;
  tipo: string;
  total_tarefas: number;
  created_at: string;
};

// Colunas usadas pelo Kanban / Lista / filtros. Evita `select('*')` e reduz payload.
export const TAREFA_COLUMNS =
  "id,titulo,descricao,status,prioridade,em_teste,equipe_toda,data_prevista,concluida_em,demanda_id,origem_importacao,lote_importacao_id,responsavel_id,responsaveis_ids,criado_por,created_at,updated_at,sistema,link_homologacao,observacao_homologacao,data_homologacao,numero_eproject,liberacao_versao_em,liberacao_versao_por,liberacao_acesso_em,liberacao_acesso_por,liberacao_acesso_dispensada,liberacao_objetos,liberacao_validada_em,liberacao_validada_por";

/**
 * Pacotes, mais recentes primeiro. Compartilhada pelo quadro, pelo painel da tarefa e por "Nova
 * tarefa" (11/12/2026), que usam o mesmo cache.
 */
export const lotesQuery = () =>
  queryOptions({
    queryKey: ["tarefas", "lotes"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("todo_importacao_lote")
        .select("id, nome, tipo, total_tarefas, created_at")
        .order("created_at", { ascending: false });
      return (data ?? []) as LoteMini[];
    },
  });

/**
 * Recarrega só estas tarefas e troca as linhas no cache da lista (Tarefas e Central usam a mesma
 * chave). Depois de uma ação numa tarefa, a tela atualiza com uma consulta pequena em vez de
 * esperar todas as consultas de Tarefas (antes: 2 a 3 s na Liberação em produção, 19/10/2026).
 */
export async function atualizarTarefasNoCache(qc: QueryClient, ids: string[]) {
  if (ids.length === 0) return;
  const { data, error } = await supabase.from("todo").select(TAREFA_COLUMNS).in("id", ids);
  if (error) throw error;
  const novas = new Map(((data ?? []) as TarefaRow[]).map((t) => [t.id, t]));
  qc.setQueryData<TarefaRow[]>(qk.tarefas.all(), (lista) =>
    lista?.map((t) => novas.get(t.id) ?? t),
  );
}

/**
 * Centraliza as queries da página de Tarefas.
 *
 * Otimizações:
 *  - Projeta apenas as colunas usadas pelo card/lista.
 *  - Das encerradas, traz só as dos últimos 30 dias (coluna "Encerrada" do Kanban).
 *  - `placeholderData: keepPreviousData` evita spinner ao voltar para a rota.
 *  - Contagens (comentários/checklist/anexos) vêm de uma única RPC agregada.
 */
export function useTarefasData() {
  const qc = useQueryClient();

  // Realtime: qualquer alteração em `todo` feita por outro usuário atualiza o
  // Kanban/Lista na hora, sem precisar de F5. Uma ação gera 2 ou 3 eventos seguidos (a tarefa,
  // o histórico, a mudança de status); eles viram uma recarga só, e sem cancelar a que já está
  // em andamento — antes cada evento cancelava e recomeçava todas (19/10/2026).
  React.useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const recarregar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => {
        // ["tarefas"] já cobre a lista, o histórico de status, as reprovações e a Central.
        qc.invalidateQueries({ queryKey: qk.tarefas.all() }, { cancelRefetch: false });
        qc.invalidateQueries({ queryKey: qk.tarefas.counts() }, { cancelRefetch: false });
      }, 400);
    };
    const ch = supabase
      .channel("tarefas-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "todo" }, recarregar)
      .subscribe();
    return () => {
      clearTimeout(espera);
      supabase.removeChannel(ch);
    };
  }, [qc]);

  const { data: colabs = [] } = useQuery<ColabMini[]>({
    queryKey: qk.tarefas.colabs(),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("colaborador")
        .select("id, nome, cargo")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as ColabMini[];
    },
  });

  const { data: demandas = [] } = useQuery<DemandaMini[]>({
    queryKey: qk.tarefas.demandasMini(),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("demanda")
        .select("id, titulo")
        .order("created_at", { ascending: false });
      return (data ?? []) as DemandaMini[];
    },
  });

  const { data: lotes = [] } = useQuery(lotesQuery());

  const { data: tarefas = [], isLoading } = useQuery<TarefaRow[]>({
    queryKey: qk.tarefas.all(),
    staleTime: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      // Paginação manual para superar o limite padrão de 1000 linhas do PostgREST.
      const pageSize = 1000;
      const all: TarefaRow[] = [];
      // Encerradas: só as dos últimos 30 dias (decisão do Nickolas em 09/10/2026), para a coluna
      // "Encerrada" do Kanban mostrar o que acabou de sair do fluxo sem carregar as ~8.900
      // antigas. A data é a da última alteração da tarefa: até 08/10 o encerramento não era
      // registrado no histórico, então não há data de encerramento confiável para as antigas.
      const desde30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("todo")
          .select(TAREFA_COLUMNS)
          .or(`status.neq.encerrada,updated_at.gte.${desde30}`)
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const rows = (data ?? []) as TarefaRow[];
        all.push(...rows);
        if (rows.length < pageSize) break;
      }
      return all;
    },
  });

  // O "auto-encerramento" de tarefas com mais de 5 meses (RPC auto_encerrar_tarefas_antigas)
  // era chamado daqui desde a Lovable, mas o usuário logado não tem permissão para executá-lo:
  // falhava calado e nunca encerrou nada. Chamada removida em 13/10/2026 e função apagada do banco
  // em 14/10/2026 (decisão do Nickolas: a tarefa termina em Produção, pela Liberação em produção).

  const { data: countsMap = {} } = useQuery<CountsMap>({
    queryKey: qk.tarefas.counts(),
    staleTime: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_tarefa_counts");
      if (error) throw error;
      const m: CountsMap = {};
      type Row = {
        todo_id: string;
        comentarios: number;
        checklist_total: number;
        checklist_done: number;
        anexos: number;
      };
      for (const r of (data ?? []) as Row[]) {
        m[r.todo_id] = {
          comentarios: Number(r.comentarios) || 0,
          checklistTotal: Number(r.checklist_total) || 0,
          checklistDone: Number(r.checklist_done) || 0,
          anexos: Number(r.anexos) || 0,
        };
      }
      return m;
    },
  });

  // Última mudança de status por tarefa, mostrada em uma linha no card (até 04/12/2026 eram 3).
  const { data: statusLogMap = {} } = useQuery<StatusLogMap>({
    queryKey: ["tarefas", "status-log"],
    staleTime: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo_historico")
        .select("todo_id, valor_antigo, valor_novo, autor_nome, created_at")
        .eq("campo", "status")
        .order("created_at", { ascending: false })
        .limit(3000);
      if (error) throw error;
      const m: StatusLogMap = {};
      for (const r of data ?? []) {
        const list = (m[r.todo_id] ??= []);
        if (list.length >= 1) continue;
        list.push({
          de: r.valor_antigo,
          para: r.valor_novo,
          quando: r.created_at,
          autor: r.autor_nome,
        });
      }
      return m;
    },
  });

  // Quantas vezes cada tarefa foi reprovada (T4): o card mostra "reprovada 2×" para quem
  // retesta saber que a tarefa já voltou. Conta pelo histórico de status.
  const { data: reprovacoesMap = {} } = useQuery<Record<string, number>>({
    queryKey: ["tarefas", "reprovacoes"],
    staleTime: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo_historico")
        .select("todo_id")
        .eq("campo", "status")
        .eq("valor_novo", "reprovado")
        .limit(5000);
      if (error) throw error;
      const m: Record<string, number> = {};
      for (const r of data ?? []) m[r.todo_id] = (m[r.todo_id] ?? 0) + 1;
      return m;
    },
  });

  return { colabs, demandas, tarefas, lotes, isLoading, countsMap, statusLogMap, reprovacoesMap };
}
