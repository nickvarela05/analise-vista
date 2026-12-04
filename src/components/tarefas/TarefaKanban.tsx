import * as React from "react";
import { ChevronsLeftRight, ChevronsRightLeft, Inbox } from "lucide-react";
import { TarefaCard } from "./TarefaCard";
import { WORKFLOW, STATUS_LABEL, STATUS_DESCRIPTION, normalizeStatus } from "./lib/workflow";
import { cn } from "@/lib/utils";
import type { TarefaRow } from "@/lib/db-types";

interface Props {
  tarefas: TarefaRow[];
  colabs: { id: string; nome: string }[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string, checked: boolean) => void;
  onOpen: (tarefa: TarefaRow) => void;
  onDropStatus: (id: string, status: string) => void;
  countsMap: Record<
    string,
    { comentarios: number; checklistTotal: number; checklistDone: number; anexos: number }
  >;
  statusLogMap?: Record<
    string,
    { de: string | null; para: string | null; quando: string; autor: string | null }[]
  >;
  reprovacoesMap?: Record<string, number>;
}

// Tom por coluna (gradiente do header + ring drag-over + pill do contador)
const COL_TONE: Record<
  string,
  { wash: string; bar: string; pill: string; ring: string; text: string }
> = {
  aberta: {
    wash: "from-slate-500/15 via-slate-500/5",
    bar: "bg-slate-400",
    pill: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
    ring: "ring-slate-400/40",
    text: "text-slate-700 dark:text-slate-200",
  },
  em_andamento: {
    wash: "from-primary/20 via-primary/5",
    bar: "bg-primary",
    pill: "bg-primary/15 text-primary",
    ring: "ring-primary/40",
    text: "text-primary",
  },
  pre_build: {
    wash: "from-indigo-500/20 via-indigo-500/5",
    bar: "bg-indigo-500",
    pill: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    ring: "ring-indigo-500/40",
    text: "text-indigo-700 dark:text-indigo-300",
  },
  homologacao: {
    wash: "from-sky-500/20 via-sky-500/5",
    bar: "bg-sky-500",
    pill: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    ring: "ring-sky-500/40",
    text: "text-sky-700 dark:text-sky-300",
  },
  aprovado: {
    wash: "from-emerald-500/20 via-emerald-500/5",
    bar: "bg-emerald-500",
    pill: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    ring: "ring-emerald-500/40",
    text: "text-emerald-700 dark:text-emerald-300",
  },
  aprovado_ressalvas: {
    wash: "from-amber-500/20 via-amber-500/5",
    bar: "bg-amber-500",
    pill: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    ring: "ring-amber-500/40",
    text: "text-amber-700 dark:text-amber-300",
  },
  reprovado: {
    wash: "from-rose-500/20 via-rose-500/5",
    bar: "bg-rose-500",
    pill: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    ring: "ring-rose-500/40",
    text: "text-rose-700 dark:text-rose-300",
  },
  producao: {
    wash: "from-violet-500/20 via-violet-500/5",
    bar: "bg-violet-500",
    pill: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    ring: "ring-violet-500/40",
    text: "text-violet-700 dark:text-violet-300",
  },
  encerrada: {
    wash: "from-zinc-500/15 via-zinc-500/5",
    bar: "bg-zinc-400",
    pill: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
    ring: "ring-zinc-500/40",
    text: "text-zinc-700 dark:text-zinc-200",
  },
};

// 260 → 200 px em 04/12/2026 (A-10 da bateria de IHC): em 1366 px só cabiam 4 das 8 colunas;
// com 200 px cabem 5 inteiras (com 220 ficava 4 e meia).
const LARGURA_MIN = 200;
const POR_PAGINA = 20;
/** Largura da faixa de uma coluna recolhida. */
const LARGURA_RECOLHIDA = 44;
/**
 * Colunas que podem ser recolhidas e começam assim (04/12/2026, decisão do Nickolas): Encerrada
 * guarda o que já saiu do fluxo e ocupava espaço de colunas de trabalho. A escolha vale até
 * recarregar a página.
 */
const RECOLHIVEIS = new Set<string>(["encerrada"]);

export function TarefaKanban({
  tarefas,
  colabs,
  selectedIds,
  onToggleSelect,
  onOpen,
  onDropStatus,
  countsMap,
  statusLogMap = {},
  reprovacoesMap = {},
}: Props) {
  const [dragOver, setDragOver] = React.useState<string | null>(null);
  // Cartões visíveis por coluna (G2 da auditoria visual): 20 de cada vez, com "Mostrar mais".
  const [limite, setLimite] = React.useState<Record<string, number>>({});
  const [recolhidas, setRecolhidas] = React.useState<Set<string>>(() => new Set(RECOLHIVEIS));
  const alternar = (status: string) =>
    setRecolhidas((atual) => {
      const nova = new Set(atual);
      if (nova.has(status)) nova.delete(status);
      else nova.add(status);
      return nova;
    });

  const grouped = React.useMemo(() => {
    const map: Record<string, TarefaRow[]> = {};
    WORKFLOW.forEach((s) => (map[s] = []));
    tarefas.forEach((t) => {
      const s = normalizeStatus(t.status);
      if (!map[s]) map[s] = [];
      map[s].push(t);
    });
    return map;
  }, [tarefas]);

  return (
    // G2 da auditoria visual (set/2026): as colunas tinham ~116 px em 1440 px e a página passava
    // de 25 mil px de altura. Agora cada coluna tem pelo menos 260 px (a faixa rola para o lado)
    // e rola por dentro, mostrando 20 cartões por vez.
    <div className="w-full overflow-x-auto">
      <div
        className="grid gap-2.5 pb-4"
        style={{
          gridTemplateColumns: WORKFLOW.map((s) =>
            recolhidas.has(s) ? `${LARGURA_RECOLHIDA}px` : `minmax(${LARGURA_MIN}px, 1fr)`,
          ).join(" "),
        }}
      >
        {WORKFLOW.map((status) => {
          const items = grouped[status] ?? [];
          const visiveis = items.slice(0, limite[status] ?? POR_PAGINA);
          const restantes = items.length - visiveis.length;
          const isOver = dragOver === status;
          const tone = COL_TONE[status] ?? COL_TONE.aberta;
          const recolhida = recolhidas.has(status);
          return (
            <div
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(status);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain");
                setDragOver(null);
                if (id) onDropStatus(id, status);
              }}
              className={cn(
                "group/col relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card/60 backdrop-blur transition-all",
                isOver && cn("ring-2 -translate-y-0.5 shadow-md", tone.ring),
              )}
            >
              {recolhida ? (
                // Faixa fina: abre com um clique e continua aceitando cards arrastados.
                <button
                  type="button"
                  onClick={() => alternar(status)}
                  title={`Mostrar a coluna ${STATUS_LABEL[status]}`}
                  className="flex h-full min-h-[200px] w-full flex-col items-center gap-2 py-3 transition-colors hover:bg-muted/50"
                >
                  <span
                    className={cn(
                      "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                      tone.pill,
                    )}
                  >
                    {items.length}
                  </span>
                  <span
                    className={cn(
                      "text-[11px] font-bold uppercase tracking-[0.08em] [writing-mode:vertical-rl]",
                      tone.text,
                    )}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                  <ChevronsLeftRight className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              ) : (
                <>
                  {/* Header com gradient tonal */}
                  <div className={cn("relative overflow-hidden px-3 py-2.5")}>
                    <div className={cn("absolute left-0 top-0 h-full w-[3px]", tone.bar)} />
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3
                          className={cn(
                            "truncate text-[11px] font-bold uppercase tracking-[0.08em]",
                            tone.text,
                          )}
                        >
                          {STATUS_LABEL[status]}
                        </h3>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {STATUS_DESCRIPTION[status]}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                          tone.pill,
                        )}
                      >
                        {items.length}
                      </span>
                      {RECOLHIVEIS.has(status) && (
                        <button
                          type="button"
                          onClick={() => alternar(status)}
                          title="Recolher a coluna"
                          aria-label={`Recolher a coluna ${STATUS_LABEL[status]}`}
                          className="-mr-1 rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <ChevronsRightLeft className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Coluna */}
                  <div className="flex max-h-[calc(100vh-17rem)] min-h-[140px] flex-col gap-2 overflow-y-auto p-2">
                    {items.length === 0 ? (
                      <div className="flex h-24 flex-col items-center justify-center gap-1 rounded-md border border-dashed px-2 text-center text-[10px] text-muted-foreground/70">
                        <Inbox className="h-4 w-4 opacity-60" />
                        <span>Arraste aqui</span>
                      </div>
                    ) : (
                      visiveis.map((t) => (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                        >
                          <TarefaCard
                            tarefa={t}
                            colabs={colabs}
                            selected={selectedIds.has(t.id)}
                            onSelect={(c: boolean) => onToggleSelect(t.id, c)}
                            onOpen={() => onOpen(t)}
                            counts={
                              countsMap[t.id] ?? {
                                comentarios: 0,
                                checklistTotal: 0,
                                checklistDone: 0,
                                anexos: 0,
                              }
                            }
                            hasDemanda={!!t.demanda_id}
                            statusLog={statusLogMap[t.id]}
                            reprovacoes={reprovacoesMap[t.id]}
                          />
                        </div>
                      ))
                    )}
                    {restantes > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLimite((l) => ({
                            ...l,
                            [status]: (l[status] ?? POR_PAGINA) + POR_PAGINA,
                          }))
                        }
                        className="rounded-md border border-dashed py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                      >
                        Mostrar mais {Math.min(restantes, POR_PAGINA)} de {restantes}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
