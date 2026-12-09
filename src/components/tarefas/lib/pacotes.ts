/**
 * Gestão de pacotes em Tarefas (09/12/2026, pedido do Nickolas): tirar ou mover tarefas que
 * entraram no pacote errado e unificar pacotes depois de criados. Aqui ficam só as regras puras
 * (testadas em __tests__/pacotes.test.ts); as chamadas ao banco estão em pacotesAcoes.ts.
 */

export type TarefaNoPacote = { id: string; lote_importacao_id: string | null };

export type LinhaHistoricoPacote = {
  todo_id: string;
  autor_id: string;
  autor_nome: string | null;
  campo: "pacote";
  valor_antigo: string | null;
  valor_novo: string | null;
};

export const SEM_PACOTE = "sem pacote";

/**
 * Plano da unificação: o destino fica (mantém o nome) e os demais selecionados são esvaziados e
 * apagados. Recusa menos de 2 pacotes ou um destino fora da seleção.
 */
export function planoUnificacao(selecionados: string[], destinoId: string) {
  const unicos = Array.from(new Set(selecionados));
  if (unicos.length < 2) throw new Error("Escolha pelo menos 2 pacotes para unificar.");
  if (!unicos.includes(destinoId)) throw new Error("O pacote que fica precisa estar na seleção.");
  return { destino: destinoId, origens: unicos.filter((id) => id !== destinoId) };
}

/** Tarefas que de fato mudam de pacote (as que já estão no destino ficam de fora). */
export function tarefasQueMudam<T extends TarefaNoPacote>(tarefas: T[], destino: string | null) {
  return tarefas.filter((t) => (t.lote_importacao_id ?? null) !== destino);
}

/** Pacotes cuja contagem muda: os de origem e o de destino. */
export function pacotesAfetados(tarefas: TarefaNoPacote[], destino: string | null) {
  const s = new Set<string>();
  for (const t of tarefas) if (t.lote_importacao_id) s.add(t.lote_importacao_id);
  if (destino) s.add(destino);
  return Array.from(s);
}

/** Uma linha de histórico por tarefa, com o nome do pacote antigo e do novo. */
export function linhasHistoricoPacote(
  tarefas: TarefaNoPacote[],
  destino: string | null,
  nomes: Map<string, string>,
  autor: { id: string; nome: string | null },
): LinhaHistoricoPacote[] {
  const nome = (id: string | null) => (id ? (nomes.get(id) ?? "pacote apagado") : SEM_PACOTE);
  return tarefasQueMudam(tarefas, destino).map((t) => ({
    todo_id: t.id,
    autor_id: autor.id,
    autor_nome: autor.nome,
    campo: "pacote",
    valor_antigo: nome(t.lote_importacao_id),
    valor_novo: nome(destino),
  }));
}
