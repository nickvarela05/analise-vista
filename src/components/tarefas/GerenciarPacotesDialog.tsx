import * as React from "react";
import { Combine, Package, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { qk } from "@/lib/queries/keys";
import { fetchAllRows } from "@/lib/queries/fetch-all";
import { meuProfileQuery } from "@/lib/queries/compartilhadas";
import { cn, getErrorMessage } from "@/lib/utils";
import { renomearPacote, unificarPacotes } from "@/components/tarefas/lib/pacotesAcoes";

type Pacote = { id: string; nome: string; created_at: string; criado_por: string | null };
type Contagem = { total: number; encerradas: number };

/**
 * Gerenciar pacotes (09/12/2026, pedido do Nickolas): renomear e unificar pacotes depois de
 * criados. Na unificação, o pacote escolhido fica com o nome dele e recebe as tarefas dos outros,
 * que são apagados quando ficam vazios. Só quem criou os pacotes ou um gestor pode unificar,
 * porque é a mesma regra de acesso para apagar um pacote.
 */
export function GerenciarPacotesDialog() {
  const { user, role } = useAuth();
  const { data: perfil } = useQuery(meuProfileQuery(user?.id));
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [marcados, setMarcados] = React.useState<string[]>([]);
  const [destino, setDestino] = React.useState<string | null>(null);
  const [editando, setEditando] = React.useState<{ id: string; nome: string } | null>(null);
  const [ocupado, setOcupado] = React.useState(false);

  const dados = useQuery({
    queryKey: ["tarefas", "lotes", "gestao"],
    enabled: open,
    staleTime: 0,
    queryFn: async () => {
      const [lotes, tarefas] = await Promise.all([
        supabase
          .from("todo_importacao_lote")
          .select("id, nome, created_at, criado_por")
          .order("created_at", { ascending: false }),
        fetchAllRows<{ lote_importacao_id: string | null; status: string }>((from, to) =>
          supabase
            .from("todo")
            .select("lote_importacao_id, status")
            .not("lote_importacao_id", "is", null)
            .order("id")
            .range(from, to),
        ),
      ]);
      if (lotes.error) throw lotes.error;
      const contagens = new Map<string, Contagem>();
      for (const t of tarefas) {
        const c = contagens.get(t.lote_importacao_id!) ?? { total: 0, encerradas: 0 };
        c.total++;
        if (t.status === "encerrada") c.encerradas++;
        contagens.set(t.lote_importacao_id!, c);
      }
      return { pacotes: (lotes.data ?? []) as Pacote[], contagens };
    },
  });

  const pacotes = dados.data?.pacotes ?? [];
  const nomes = React.useMemo(() => new Map(pacotes.map((p) => [p.id, p.nome])), [pacotes]);
  const podeMexer = (p: Pacote) => role === "gestor" || (!!user && p.criado_por === user.id);
  const selecionados = pacotes.filter((p) => marcados.includes(p.id));
  const semPermissao = selecionados.filter((p) => !podeMexer(p));

  const atualizarTelas = () => {
    qc.invalidateQueries({ queryKey: ["tarefas", "lotes"] });
    qc.invalidateQueries({ queryKey: qk.tarefas.all() });
  };

  const alternar = (id: string, marcar: boolean) => {
    setMarcados((prev) => (marcar ? [...prev, id] : prev.filter((x) => x !== id)));
    if (!marcar && destino === id) setDestino(null);
  };

  const salvarNome = async () => {
    if (!editando || !editando.nome.trim()) return;
    setOcupado(true);
    try {
      await renomearPacote(editando.id, editando.nome);
      toast.success("Pacote renomeado");
      setEditando(null);
      atualizarTelas();
    } catch (e) {
      toast.error("Não foi possível renomear", { description: getErrorMessage(e) });
    } finally {
      setOcupado(false);
    }
  };

  const unificar = async () => {
    if (!user || !destino) return;
    const fica = nomes.get(destino);
    const saem = selecionados.filter((p) => p.id !== destino).map((p) => p.nome);
    if (
      !confirm(
        `Unificar em "${fica}"?\n\nAs tarefas de ${saem.map((n) => `"${n}"`).join(", ")} passam para "${fica}", e esses pacotes são apagados. O histórico de cada tarefa registra a mudança.`,
      )
    )
      return;
    setOcupado(true);
    try {
      const r = await unificarPacotes(marcados, destino, nomes, {
        id: user.id,
        nome: perfil?.nome ?? user.email ?? null,
      });
      if (r.naoApagados.length)
        toast.warning(`${r.movidas} tarefa(s) movida(s) para "${fica}"`, {
          description: `Não consegui apagar: ${r.naoApagados.map((id) => nomes.get(id)).join(", ")}. Confira e tente de novo.`,
        });
      else toast.success(`${r.movidas} tarefa(s) movida(s) para "${fica}"`);
      setMarcados([]);
      setDestino(null);
      atualizarTelas();
    } catch (e) {
      toast.error("Não foi possível unificar", { description: getErrorMessage(e) });
      atualizarTelas();
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setMarcados([]);
          setDestino(null);
          setEditando(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Package className="mr-2 h-4 w-4" /> Pacotes
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Gerenciar pacotes</DialogTitle>
          <DialogDescription>
            Renomeie um pacote ou marque dois ou mais para unificar. Para tirar ou mover tarefas
            soltas, selecione-as no quadro e use o botão "Pacote".
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
          {dados.isLoading && <p className="p-4 text-sm text-muted-foreground">Carregando…</p>}
          {dados.error && (
            <p className="p-4 text-sm text-destructive">{getErrorMessage(dados.error)}</p>
          )}
          {!dados.isLoading && !pacotes.length && (
            <p className="p-4 text-sm text-muted-foreground">Nenhum pacote recebido ainda.</p>
          )}
          <ul className="divide-y">
            {pacotes.map((p) => {
              const c = dados.data?.contagens.get(p.id) ?? { total: 0, encerradas: 0 };
              const marcado = marcados.includes(p.id);
              const emEdicao = editando?.id === p.id;
              return (
                <li
                  key={p.id}
                  className={cn("flex items-center gap-3 px-3 py-2", marcado && "bg-primary/5")}
                >
                  <input
                    type="checkbox"
                    checked={marcado}
                    onChange={(e) => alternar(p.id, e.target.checked)}
                    aria-label={`Marcar ${p.nome}`}
                    className="h-4 w-4 cursor-pointer accent-emerald-600"
                  />
                  <div className="min-w-0 flex-1">
                    {emEdicao ? (
                      <div className="flex items-center gap-1">
                        <Input
                          autoFocus
                          value={editando.nome}
                          onChange={(e) => setEditando({ id: p.id, nome: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void salvarNome();
                            if (e.key === "Escape") setEditando(null);
                          }}
                          className="h-8"
                          aria-label="Novo nome do pacote"
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          disabled={ocupado}
                          onClick={() => void salvarNome()}
                          aria-label="Salvar nome"
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => setEditando(null)}
                          aria-label="Cancelar"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <p className="truncate text-sm font-medium">{p.nome}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(p.created_at), "dd/MM/yyyy")} · {c.total} tarefa(s)
                      {c.encerradas ? `, ${c.encerradas} encerrada(s)` : ""}
                    </p>
                  </div>
                  {marcado && marcados.length >= 2 && (
                    <label className="flex shrink-0 cursor-pointer items-center gap-1 text-xs">
                      <input
                        type="radio"
                        name="destino"
                        checked={destino === p.id}
                        onChange={() => setDestino(p.id)}
                        className="accent-emerald-600"
                      />
                      Fica este
                    </label>
                  )}
                  {!emEdicao && podeMexer(p) && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0"
                      onClick={() => setEditando({ id: p.id, nome: p.nome })}
                      aria-label={`Renomear ${p.nome}`}
                      title="Renomear"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <DialogFooter className="flex-col items-stretch gap-2 sm:flex-col">
          {marcados.length >= 2 && !destino && (
            <p className="text-xs text-muted-foreground">
              Escolha em "Fica este" qual pacote recebe as tarefas e mantém o nome.
            </p>
          )}
          {semPermissao.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Só quem criou o pacote ou um gestor pode unificá-lo:{" "}
              {semPermissao.map((p) => p.nome).join(", ")}.
            </p>
          )}
          <Button
            onClick={() => void unificar()}
            disabled={ocupado || marcados.length < 2 || !destino || semPermissao.length > 0}
          >
            <Combine className="mr-2 h-4 w-4" />
            {marcados.length >= 2 ? `Unificar ${marcados.length} pacotes` : "Unificar pacotes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
