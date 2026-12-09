import * as React from "react";
import { format, differenceInCalendarDays, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle,
  Calendar,
  MessageSquare,
  ListChecks,
  Paperclip,
  Link2,
  FlaskConical,
  History,
  ExternalLink,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn, prioridadeLabel } from "@/lib/utils";
import { parseDateOnly } from "@/lib/date";
import { STATUS_LABEL } from "@/components/tarefas/lib/workflow";
import { estaAtrasada } from "@/components/tarefas/lib/atrasadas";
import type { StatusLogItem } from "@/components/tarefas/useTarefasData";
import type { TarefaRow } from "@/lib/db-types";

interface Counts {
  comentarios: number;
  checklistTotal: number;
  checklistDone: number;
  anexos: number;
}

interface Props {
  tarefa: TarefaRow;
  colabs: { id: string; nome: string }[];
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onOpen: () => void;
  counts: Counts;
  hasDemanda: boolean;
  statusLog?: StatusLogItem[];
  /** Quantas vezes a tarefa já foi reprovada (histórico de status). */
  reprovacoes?: number;
}

function statusLabel(s: string | null) {
  if (!s) return "sem status";
  return STATUS_LABEL[s] ?? s;
}

const PRIO_BAR: Record<string, string> = {
  alta: "bg-rose-500",
  media: "bg-amber-500",
  baixa: "bg-emerald-500",
};

const PRIO_BADGE: Record<string, string> = {
  alta: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  media: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  baixa: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
};

/**
 * Card mais leve (09/12/2026, medição de lentidão): as dicas viraram `title` nativo e os
 * avatares e a seleção deixaram de usar componentes do Radix. Cada card montava até 8 Tooltips,
 * um Checkbox e 3 Avatars, e Tarefas era a tela mais lenta na máquina do trabalho.
 */
function TarefaCardImpl({
  tarefa,
  colabs,
  selected,
  onSelect,
  onOpen,
  counts,
  hasDemanda,
  statusLog = [],
  reprovacoes = 0,
}: Props) {
  const responsaveis = tarefa.equipe_toda
    ? colabs
    : colabs.filter((c) => (tarefa.responsaveis_ids ?? []).includes(c.id));

  const prazo = parseDateOnly(tarefa.data_prevista);
  const atrasada = estaAtrasada(tarefa);
  const hojeFlag = !!(prazo && isToday(prazo));
  const diasRestantes = prazo ? differenceInCalendarDays(prazo, new Date()) : null;
  const proxima = !!(
    diasRestantes !== null &&
    diasRestantes >= 0 &&
    diasRestantes <= 3 &&
    !atrasada &&
    !hojeFlag
  );

  const ultimaMudanca = statusLog[0];
  const prio = (tarefa.prioridade ?? "baixa") as "alta" | "media" | "baixa";
  const checklistPct =
    counts.checklistTotal > 0
      ? Math.round((counts.checklistDone / counts.checklistTotal) * 100)
      : 0;

  return (
    <Card
      onClick={onOpen}
      className={cn(
        "group relative cursor-pointer overflow-hidden rounded-xl border bg-card p-3 pl-3.5 transition-all",
        "hover:-translate-y-0.5 hover:shadow-lg hover:ring-1 hover:ring-emerald-500/20",
        selected && "ring-2 ring-emerald-500 shadow-md",
      )}
    >
      {/* accent bar lateral */}
      <span className={cn("absolute left-0 top-0 h-full w-[3px]", PRIO_BAR[prio])} aria-hidden />

      {/* glow sutil de atrasada */}
      {atrasada && (
        <span
          className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full bg-rose-500/15 blur-2xl"
          aria-hidden
        />
      )}

      {/* Seleção: caixa nativa (09/12/2026). Antes era o Checkbox do Radix, um por card. */}
      <div
        className={cn(
          "absolute right-2 top-2 transition-opacity",
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={`Selecionar ${tarefa.titulo}`}
          className="h-4 w-4 cursor-pointer accent-emerald-600"
        />
      </div>

      <div className="flex items-start gap-2 pr-6">
        {atrasada && (
          <span title="Atrasada" className="mt-0.5 shrink-0">
            <AlertCircle className="h-4 w-4 animate-pulse text-rose-500" aria-label="Atrasada" />
          </span>
        )}
        <h4 className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight">
          {tarefa.titulo}
        </h4>
      </div>

      {tarefa.descricao && (
        <p className="mt-1.5 line-clamp-1 text-xs text-muted-foreground/85">{tarefa.descricao}</p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className={cn("h-5 px-1.5 text-[10px] font-semibold capitalize", PRIO_BADGE[prio])}
        >
          {prioridadeLabel(prio)}
        </Badge>
        {hasDemanda && (
          <Badge
            variant="outline"
            title="Vinculada a uma demanda"
            className="h-5 gap-1 border-indigo-500/30 bg-indigo-500/10 px-1.5 text-[10px] text-indigo-700 dark:text-indigo-300"
          >
            <Link2 className="h-3 w-3" /> Demanda
          </Badge>
        )}
        {tarefa.sistema && (
          <Badge variant="outline" className="h-5 px-1.5 text-[10px] text-muted-foreground">
            {tarefa.sistema}
          </Badge>
        )}
        {tarefa.link_homologacao && (
          <a
            title="Abrir o ambiente de homologação desta tarefa"
            href={tarefa.link_homologacao}
            target="_blank"
            rel="noopener noreferrer"
            // O card abre o painel ao clicar e pode ser arrastado; o link não deve disparar isso.
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="inline-flex h-5 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 text-[10px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <ExternalLink className="h-3 w-3" /> Testar
          </a>
        )}
        {tarefa.origem_importacao === "homologacao" && (
          <Badge
            title="Tarefa recebida num pacote de homologação"
            className="h-5 border-sky-500/30 bg-sky-500/15 px-1.5 text-[10px] text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
          >
            HML
          </Badge>
        )}
        {tarefa.em_teste && (
          <Badge
            title="Tarefa sinalizada como em teste"
            className="h-5 gap-1 border-cyan-500/30 bg-cyan-500/15 px-1.5 text-[10px] text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20"
          >
            <FlaskConical className="h-3 w-3" /> Em teste
          </Badge>
        )}
        {reprovacoes > 0 && (
          <Badge
            title={`Já voltou do teste ${reprovacoes === 1 ? "uma vez" : `${reprovacoes} vezes`}; a observação está nos comentários`}
            className="h-5 border-rose-500/30 bg-rose-500/15 px-1.5 text-[10px] text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
          >
            reprovada {reprovacoes}×
          </Badge>
        )}
      </div>

      {counts.checklistTotal > 0 && (
        <div className="mt-2.5">
          <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ListChecks className="h-3 w-3" /> Checklist
            </span>
            <span className="font-medium tabular-nums">
              {counts.checklistDone}/{counts.checklistTotal}
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div
              className="animate-grow-x h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${checklistPct}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {prazo && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px]",
                atrasada && "bg-rose-500/15 font-semibold text-rose-700 dark:text-rose-300",
                hojeFlag && "bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-300",
                proxima && "bg-sky-500/15 text-sky-700 dark:text-sky-300",
                !atrasada && !hojeFlag && !proxima && "text-muted-foreground",
              )}
            >
              <Calendar className="h-3 w-3" />
              {format(prazo, "dd/MM", { locale: ptBR })}
              {diasRestantes !== null && diasRestantes >= 0 && diasRestantes <= 3 && !atrasada && (
                <span className="ml-0.5">
                  ({diasRestantes === 0 ? "hoje" : `${diasRestantes}d`})
                </span>
              )}
            </span>
          )}
          {counts.comentarios > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" /> {counts.comentarios}
            </span>
          )}
          {counts.anexos > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="h-3 w-3" /> {counts.anexos}
            </span>
          )}
        </div>

        {/* Iniciais em span simples (09/12/2026): o Avatar do Radix só mostrava o fallback. */}
        <div className="flex -space-x-1.5">
          {responsaveis.slice(0, 3).map((r) => (
            <span
              key={r.id}
              title={r.nome}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-[9px] font-semibold text-emerald-700 ring-2 ring-background dark:text-emerald-300"
            >
              {r.nome
                .split(" ")
                .map((p) => p[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </span>
          ))}
          {responsaveis.length > 3 && (
            <span
              title={responsaveis
                .slice(3)
                .map((r) => r.nome)
                .join(", ")}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[9px] font-bold ring-2 ring-background"
            >
              +{responsaveis.length - 3}
            </span>
          )}
        </div>
      </div>

      {/* Última mudança de status em uma linha (A-10 da bateria de IHC, 04/12/2026). Antes eram
          as 3 últimas, e cada coluna mostrava só 1 ou 2 cards. O histórico completo fica na aba
          Histórico do painel da tarefa. */}
      {ultimaMudanca && (
        <div
          title={`${statusLabel(ultimaMudanca.de)} → ${statusLabel(ultimaMudanca.para)} em ${format(new Date(ultimaMudanca.quando), "dd/MM 'às' HH:mm", { locale: ptBR })}${ultimaMudanca.autor ? `, por ${ultimaMudanca.autor}` : ""}. Histórico completo no painel da tarefa.`}
          className="mt-2 flex items-center gap-1 truncate text-[10.5px] text-muted-foreground/80"
        >
          <History className="h-3 w-3 shrink-0" />
          <span className="truncate">
            desde {format(new Date(ultimaMudanca.quando), "dd/MM", { locale: ptBR })}
            {ultimaMudanca.autor ? ` · ${ultimaMudanca.autor}` : ""}
          </span>
        </div>
      )}
    </Card>
  );
}

/**
 * Memoizado: re-renderiza apenas quando muda algum campo realmente visível.
 * Evita re-render do Kanban inteiro ao trocar de coluna outras tarefas.
 */
export const TarefaCard = React.memo(TarefaCardImpl, (prev, next) => {
  if (prev.selected !== next.selected) return false;
  if (prev.hasDemanda !== next.hasDemanda) return false;
  if (prev.statusLog !== next.statusLog) return false;
  if (prev.onOpen !== next.onOpen || prev.onSelect !== next.onSelect) return false;
  if (prev.colabs !== next.colabs) return false;
  if (
    prev.counts.comentarios !== next.counts.comentarios ||
    prev.counts.checklistTotal !== next.counts.checklistTotal ||
    prev.counts.checklistDone !== next.counts.checklistDone ||
    prev.counts.anexos !== next.counts.anexos
  )
    return false;
  const a = prev.tarefa,
    b = next.tarefa;
  if (
    a.id !== b.id ||
    a.titulo !== b.titulo ||
    a.descricao !== b.descricao ||
    a.status !== b.status ||
    a.prioridade !== b.prioridade ||
    a.em_teste !== b.em_teste ||
    a.equipe_toda !== b.equipe_toda ||
    a.data_prevista !== b.data_prevista ||
    a.origem_importacao !== b.origem_importacao ||
    a.demanda_id !== b.demanda_id
  )
    return false;
  const ra = (a.responsaveis_ids ?? []) as string[];
  const rb = (b.responsaveis_ids ?? []) as string[];
  if (ra.length !== rb.length) return false;
  for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return false;
  return true;
});
