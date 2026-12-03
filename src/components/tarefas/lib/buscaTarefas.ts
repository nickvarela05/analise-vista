import { normalizeTitle } from "./taskNumber";

/**
 * Busca da tela de Tarefas (bateria de IHC, A-03, 03/12/2026). Antes, só o título era
 * comparado, com acento e espaço exatos: "relatorio" não achava "Relatório". Agora
 * título, descrição e número do eProject são comparados sem acento, sem diferença de
 * maiúsculas e com os espaços repetidos reduzidos a um.
 */
type CamposBusca = {
  titulo: string | null;
  descricao?: string | null;
  numero_eproject?: number | null;
};

/** Separador que não é espaço, para um termo não casar juntando o fim de um campo com o início do outro. */
const SEPARADOR = "\u0001";

/** Texto normalizado de uma tarefa, calculado uma vez por tarefa (e não a cada tecla). */
export function textoDeBusca(t: CamposBusca): string {
  return [t.titulo, t.descricao, t.numero_eproject]
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map((v) => normalizeTitle(v))
    .join(SEPARADOR);
}

/** Termo digitado já normalizado; vazio quando não há busca. */
export function termoDeBusca(busca: string): string {
  return normalizeTitle(busca);
}

export function tarefaCasaBusca(texto: string, termo: string): boolean {
  return !termo || texto.includes(termo);
}
