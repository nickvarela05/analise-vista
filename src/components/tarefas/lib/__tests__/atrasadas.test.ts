import { describe, expect, it } from "vitest";
import {
  atrasadasPorResponsavel,
  diasDeAtraso,
  estaAtrasada,
  GRUPO_EQUIPE_TODA,
  GRUPO_SEM_RESPONSAVEL,
} from "../atrasadas";

const AGORA = new Date(2026, 11, 3, 15, 0); // 03/12/2026, 15h

const tarefa = (
  id: string,
  data_prevista: string | null,
  extra: Partial<{
    status: string;
    equipe_toda: boolean;
    responsaveis_ids: string[] | null;
    responsavel_id: string | null;
  }> = {},
) => ({
  id,
  data_prevista,
  status: "em_andamento",
  equipe_toda: false,
  responsaveis_ids: null,
  responsavel_id: null,
  ...extra,
});

describe("estaAtrasada", () => {
  it("prazo de ontem atrasa; o de hoje e sem prazo não", () => {
    expect(diasDeAtraso(tarefa("a", "2026-12-02"), AGORA)).toBe(1);
    expect(estaAtrasada(tarefa("b", "2026-12-03"), AGORA)).toBe(false);
    expect(estaAtrasada(tarefa("c", null), AGORA)).toBe(false);
  });

  it("tarefa que chegou ao fim não atrasa, inclusive encerrada e cancelada", () => {
    for (const status of ["aprovado", "producao", "concluida", "encerrada", "cancelada"]) {
      expect(estaAtrasada(tarefa("x", "2026-11-01", { status }), AGORA)).toBe(false);
    }
    expect(estaAtrasada(tarefa("y", "2026-11-01", { status: "homologacao" }), AGORA)).toBe(true);
  });
});

describe("atrasadasPorResponsavel", () => {
  const colabs = [
    { id: "ana", nome: "Ana" },
    { id: "bia", nome: "Bia" },
  ];

  it("agrupa por pessoa, conta a tarefa dividida para as duas e o total uma vez", () => {
    const { total, grupos } = atrasadasPorResponsavel(
      [
        tarefa("1", "2026-11-23", { responsaveis_ids: ["ana", "bia"] }),
        tarefa("2", "2026-12-01", { responsaveis_ids: ["ana"] }),
        tarefa("3", "2026-12-02", { responsavel_id: "bia" }), // responsável antigo
        tarefa("4", "2026-12-01"),
        tarefa("5", "2026-12-01", { equipe_toda: true }),
        tarefa("6", "2026-12-10", { responsaveis_ids: ["ana"] }), // no prazo
      ],
      colabs,
      AGORA,
    );
    expect(total).toBe(5);
    expect(grupos.map((g) => [g.chave, g.quantidade, g.maiorAtraso])).toEqual([
      ["ana", 2, 10],
      ["bia", 2, 10],
      [GRUPO_SEM_RESPONSAVEL, 1, 2],
      [GRUPO_EQUIPE_TODA, 1, 2],
    ]);
  });

  it("sem atrasadas devolve vazio", () => {
    expect(atrasadasPorResponsavel([tarefa("1", null)], colabs, AGORA)).toEqual({
      total: 0,
      grupos: [],
    });
  });
});
