import { describe, expect, it } from "vitest";
import {
  linhasHistoricoPacote,
  pacotesAfetados,
  planoUnificacao,
  SEM_PACOTE,
  tarefasQueMudam,
} from "../pacotes";

describe("planoUnificacao", () => {
  it("mantém o destino e apaga os outros", () => {
    expect(planoUnificacao(["a", "b", "c"], "b")).toEqual({ destino: "b", origens: ["a", "c"] });
  });
  it("ignora repetidos e recusa menos de 2", () => {
    expect(() => planoUnificacao(["a", "a"], "a")).toThrow(/pelo menos 2/);
  });
  it("recusa destino fora da seleção", () => {
    expect(() => planoUnificacao(["a", "b"], "z")).toThrow(/seleção/);
  });
});

describe("movimento de tarefas", () => {
  const tarefas = [
    { id: "t1", lote_importacao_id: "a" },
    { id: "t2", lote_importacao_id: "b" },
    { id: "t3", lote_importacao_id: null },
  ];
  const nomes = new Map([
    ["a", "HML 01/12"],
    ["b", "HML 02/12"],
  ]);
  const autor = { id: "u1", nome: "Ana" };

  it("não conta as que já estão no destino", () => {
    expect(tarefasQueMudam(tarefas, "a").map((t) => t.id)).toEqual(["t2", "t3"]);
    expect(tarefasQueMudam(tarefas, null).map((t) => t.id)).toEqual(["t1", "t2"]);
  });

  it("recalcula origem e destino", () => {
    expect(pacotesAfetados(tarefas, "c").sort()).toEqual(["a", "b", "c"]);
    expect(pacotesAfetados(tarefas, null).sort()).toEqual(["a", "b"]);
  });

  it("grava o nome antigo e o novo no histórico", () => {
    const linhas = linhasHistoricoPacote(tarefas, null, nomes, autor);
    expect(linhas).toEqual([
      expect.objectContaining({ todo_id: "t1", valor_antigo: "HML 01/12", valor_novo: SEM_PACOTE }),
      expect.objectContaining({ todo_id: "t2", valor_antigo: "HML 02/12", valor_novo: SEM_PACOTE }),
    ]);
    expect(linhasHistoricoPacote(tarefas, "b", nomes, autor)[1]).toMatchObject({
      todo_id: "t3",
      campo: "pacote",
      valor_antigo: SEM_PACOTE,
      valor_novo: "HML 02/12",
    });
  });
});
