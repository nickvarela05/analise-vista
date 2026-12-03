import { describe, expect, it } from "vitest";
import { tarefaCasaBusca, termoDeBusca, textoDeBusca } from "../buscaTarefas";

const casa = (t: Parameters<typeof textoDeBusca>[0], busca: string) =>
  tarefaCasaBusca(textoDeBusca(t), termoDeBusca(busca));

describe("busca da tela de Tarefas", () => {
  const tarefa = {
    titulo: "Tarefa 8754 - Relatório de Vendas",
    descricao: "Exportação  do fechamento mensal",
    numero_eproject: 40123,
  };

  it("ignora acento e maiúsculas", () => {
    expect(casa(tarefa, "relatorio")).toBe(true);
    expect(casa(tarefa, "RELATÓRIO de vendas")).toBe(true);
  });

  it("ignora espaços repetidos no termo e no texto", () => {
    expect(casa(tarefa, "relatório  de")).toBe(true);
    expect(casa(tarefa, "exportacao do fechamento")).toBe(true);
  });

  it("procura na descrição e no número do eProject", () => {
    expect(casa(tarefa, "fechamento mensal")).toBe(true);
    expect(casa(tarefa, "40123")).toBe(true);
  });

  it("não junta o fim de um campo com o início do outro", () => {
    expect(casa(tarefa, "vendas exportacao")).toBe(false);
  });

  it("sem termo, tudo passa; termo ausente não passa", () => {
    expect(casa(tarefa, "   ")).toBe(true);
    expect(casa(tarefa, "orçamento")).toBe(false);
    expect(
      casa({ titulo: "Sem descrição", descricao: null, numero_eproject: null }, "descricao"),
    ).toBe(true);
  });
});
