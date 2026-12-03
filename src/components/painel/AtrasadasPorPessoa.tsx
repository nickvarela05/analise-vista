import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Panel } from "@/components/KpiTile";
import { cn } from "@/lib/utils";
import {
  atrasadasPorResponsavel,
  GRUPO_EQUIPE_TODA,
  GRUPO_SEM_RESPONSAVEL,
  type GrupoAtrasadas,
} from "@/components/tarefas/lib/atrasadas";

type Props = {
  tarefas: Parameters<typeof atrasadasPorResponsavel>[0];
  colabs: { id: string; nome: string }[];
  /** Modo TV: sem links. */
  tv?: boolean;
};

/** Filtro de Tarefas que mostra as atrasadas do grupo. */
function buscaDoGrupo(chave: string) {
  if (chave === GRUPO_SEM_RESPONSAVEL) return { prazo: "atrasadas" as const, semResponsavel: true };
  if (chave === GRUPO_EQUIPE_TODA) return { prazo: "atrasadas" as const };
  return { prazo: "atrasadas" as const, responsavel: chave };
}

function textoDias(dias: number) {
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

/**
 * Resumo para o gestor: quantas tarefas estão atrasadas e com quem (item 9 da bateria de IHC,
 * 03/12/2026). Antes era preciso filtrar Tarefas pessoa por pessoa. Cada linha leva ao quadro
 * já filtrado.
 */
export function AtrasadasPorPessoa({ tarefas, colabs, tv = false }: Props) {
  const { total, grupos } = React.useMemo(
    () => atrasadasPorResponsavel(tarefas, colabs),
    [tarefas, colabs],
  );

  const conteudo = (g: GrupoAtrasadas) => (
    <>
      <span className="min-w-0 flex-1 truncate">{g.nome}</span>
      <span className="text-xs text-muted-foreground">mais antiga: {textoDias(g.maiorAtraso)}</span>
      <span
        className={cn(
          "min-w-7 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums",
          g.maiorAtraso > 7
            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
            : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
        )}
      >
        {g.quantidade}
      </span>
    </>
  );

  return (
    <Panel
      title={`Tarefas atrasadas${total > 0 ? ` (${total})` : ""}`}
      hint="Tarefas com prazo antes de hoje que ainda não chegaram a Aprovado, Produção ou Encerrada. Uma tarefa com duas pessoas conta para as duas; o total conta cada tarefa uma vez. Ao abrir uma pessoa em Tarefas, aparecem também as atrasadas da equipe toda."
      actions={
        !tv && total > 0 ? (
          <Link
            to="/tarefas"
            search={{ prazo: "atrasadas" }}
            className="flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todas <ArrowRight className="h-3 w-3" />
          </Link>
        ) : undefined
      }
    >
      {total === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          Nenhuma tarefa atrasada. 🎉
        </p>
      ) : (
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {grupos.map((g) => (
            <li key={g.chave}>
              {tv ? (
                <div className="flex items-center gap-2 py-1.5 text-sm">{conteudo(g)}</div>
              ) : (
                <Link
                  to="/tarefas"
                  search={buscaDoGrupo(g.chave)}
                  className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60"
                  title={`Abrir as atrasadas de ${g.nome} em Tarefas`}
                >
                  {conteudo(g)}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
