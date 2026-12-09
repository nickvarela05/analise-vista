/**
 * Chamadas ao banco da gestão de pacotes (09/12/2026). Tudo cabe nas regras de acesso atuais:
 * a equipe atualiza `todo` e grava em `todo_historico`; o pacote só é atualizado ou apagado por
 * quem o criou ou por um gestor (sem mudança de banco).
 *
 * Efeito colateral conhecido: mover uma tarefa encerrada atualiza o `updated_at` dela, então ela
 * volta a aparecer por 30 dias na coluna Encerrada (que fica recolhida). Aceito: os pacotes são
 * pequenos (24 pacotes e 277 tarefas em produção em 09/12/2026).
 */
import { supabase } from "@/integrations/supabase/client";
import {
  linhasHistoricoPacote,
  pacotesAfetados,
  planoUnificacao,
  tarefasQueMudam,
  type TarefaNoPacote,
} from "./pacotes";

type Autor = { id: string; nome: string | null };

/**
 * Recalcula `total_tarefas` pela contagem real. Quem não criou o pacote (e não é gestor) não pode
 * atualizá-lo: a regra de acesso ignora a linha sem erro, e o número fica como estava.
 */
export async function recontarPacotes(ids: string[]) {
  await Promise.all(
    ids.map(async (id) => {
      const { count, error } = await supabase
        .from("todo")
        .select("id", { count: "exact", head: true })
        .eq("lote_importacao_id", id);
      if (error || count === null) return;
      await supabase.from("todo_importacao_lote").update({ total_tarefas: count }).eq("id", id);
    }),
  );
}

/**
 * Move as tarefas para o pacote `destino` (ou tira de qualquer pacote, com `null`), grava o
 * histórico e recalcula as contagens. Devolve quantas mudaram.
 */
export async function moverParaPacote(
  tarefas: TarefaNoPacote[],
  destino: string | null,
  nomes: Map<string, string>,
  autor: Autor,
) {
  const mudam = tarefasQueMudam(tarefas, destino);
  if (!mudam.length) return 0;
  const ids = mudam.map((t) => t.id);
  const { error } = await supabase
    .from("todo")
    .update({ lote_importacao_id: destino })
    .in("id", ids);
  if (error) throw error;
  // O histórico é complemento: se falhar, a mudança já valeu e não desfazemos.
  await supabase.from("todo_historico").insert(linhasHistoricoPacote(mudam, destino, nomes, autor));
  await recontarPacotes(pacotesAfetados(mudam, destino));
  return mudam.length;
}

export async function renomearPacote(id: string, nome: string) {
  const { data, error } = await supabase
    .from("todo_importacao_lote")
    .update({ nome: nome.trim() })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Só quem criou o pacote ou um gestor pode renomeá-lo.");
}

/**
 * Unifica: move as tarefas das origens para o destino e apaga as origens que ficaram vazias.
 * Se algo falhar no meio, nada some: as tarefas já movidas ficam no destino e um pacote que não
 * puder ser apagado fica vazio na lista. Devolve quantas tarefas foram movidas e quais pacotes
 * não puderam ser apagados.
 */
export async function unificarPacotes(
  selecionados: string[],
  destinoId: string,
  nomes: Map<string, string>,
  autor: Autor,
) {
  const { destino, origens } = planoUnificacao(selecionados, destinoId);
  const { data, error } = await supabase
    .from("todo")
    .select("id, lote_importacao_id")
    .in("lote_importacao_id", origens);
  if (error) throw error;
  const movidas = await moverParaPacote(data ?? [], destino, nomes, autor);

  const naoApagados: string[] = [];
  for (const id of origens) {
    const { count } = await supabase
      .from("todo")
      .select("id", { count: "exact", head: true })
      .eq("lote_importacao_id", id);
    if (count !== 0) {
      naoApagados.push(id);
      continue;
    }
    const apagado = await supabase.from("todo_importacao_lote").delete().eq("id", id).select("id");
    if (apagado.error || !apagado.data?.length) naoApagados.push(id);
  }
  return { movidas, naoApagados };
}
