import { differenceInCalendarDays, startOfDay } from "date-fns";
import { parseDateOnly } from "@/lib/date";
import { normalizeStatus } from "./workflow";

/**
 * Regra única de "tarefa atrasada" (item 9 da bateria de IHC, 03/12/2026): o filtro de
 * Tarefas, o card e o resumo do Painel usam esta função.
 *
 * Atrasada = prazo antes de hoje e a tarefa ainda não chegou ao fim. Antes, só "aprovado" e
 * "producao" contavam como fim; uma tarefa encerrada (ou cancelada) com prazo vencido
 * aparecia como atrasada e inflaria o resumo.
 */
const FINAIS = new Set(["aprovado", "producao", "encerrada"]);

type ComPrazo = { data_prevista: string | null; status: string };

export function diasDeAtraso(t: ComPrazo, agora: Date = new Date()): number {
  const prazo = parseDateOnly(t.data_prevista);
  if (!prazo || FINAIS.has(normalizeStatus(t.status))) return 0;
  return Math.max(0, differenceInCalendarDays(startOfDay(agora), prazo));
}

export function estaAtrasada(t: ComPrazo, agora: Date = new Date()): boolean {
  return diasDeAtraso(t, agora) > 0;
}

type Atribuivel = ComPrazo & {
  id: string;
  equipe_toda: boolean | null;
  responsaveis_ids: string[] | null;
  responsavel_id: string | null;
};

export const GRUPO_SEM_RESPONSAVEL = "__sem__";
export const GRUPO_EQUIPE_TODA = "__equipe__";

export type GrupoAtrasadas = {
  /** id do colaborador, ou GRUPO_SEM_RESPONSAVEL / GRUPO_EQUIPE_TODA. */
  chave: string;
  nome: string;
  quantidade: number;
  /** Atraso da tarefa mais antiga do grupo, em dias. */
  maiorAtraso: number;
};

/**
 * Atrasadas agrupadas por responsável, da pessoa com mais para a com menos.
 * Uma tarefa com duas pessoas conta para as duas; `total` conta cada tarefa uma vez.
 */
export function atrasadasPorResponsavel(
  tarefas: Atribuivel[],
  colabs: { id: string; nome: string }[],
  agora: Date = new Date(),
): { total: number; grupos: GrupoAtrasadas[] } {
  const nomes = new Map(colabs.map((c) => [c.id, c.nome]));
  const grupos = new Map<string, GrupoAtrasadas>();
  let total = 0;
  const somar = (chave: string, nome: string, dias: number) => {
    const g = grupos.get(chave) ?? { chave, nome, quantidade: 0, maiorAtraso: 0 };
    g.quantidade += 1;
    g.maiorAtraso = Math.max(g.maiorAtraso, dias);
    grupos.set(chave, g);
  };
  for (const t of tarefas) {
    const dias = diasDeAtraso(t, agora);
    if (dias === 0) continue;
    total += 1;
    if (t.equipe_toda) {
      somar(GRUPO_EQUIPE_TODA, "Equipe toda", dias);
      continue;
    }
    // Mesma regra da Central: sem a lista nova, vale o responsável antigo.
    const lista = t.responsaveis_ids ?? [];
    const ids = lista.length ? lista : t.responsavel_id ? [t.responsavel_id] : [];
    if (ids.length === 0) {
      somar(GRUPO_SEM_RESPONSAVEL, "Sem responsável", dias);
      continue;
    }
    for (const id of ids) somar(id, nomes.get(id) ?? "Colaborador removido", dias);
  }
  const ordenados = [...grupos.values()].sort(
    (a, b) => b.quantidade - a.quantidade || b.maiorAtraso - a.maiorAtraso,
  );
  return { total, grupos: ordenados };
}
