import * as React from "react";
import { Plus, ListChecks, FlaskConical, Sparkles, AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useEnvioUnico } from "@/hooks/use-envio-unico";
import { useAuth } from "@/lib/auth-context";
import { qk } from "@/lib/queries/keys";
import { AssigneeCombobox } from "@/components/AssigneeCombobox";
import { WORKFLOW, STATUS_LABEL, PRIO } from "@/components/tarefas/lib/workflow";
import { lotesQuery, type ColabMini, type DemandaMini } from "@/components/tarefas/useTarefasData";
import { recontarPacotes } from "@/components/tarefas/lib/pacotesAcoes";
import { DialogHero } from "@/components/shared/DialogHero";
import { DialogSection } from "@/components/shared/DialogSection";
import { tarefaSchema } from "@/lib/schemas/tarefa";

import { prioridadeLabel } from "@/lib/utils";
import { padronizarTitulo } from "@/components/tarefas/lib/taskNumber";
const normalizarTitulo = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

interface FormState {
  titulo: string;
  descricao: string;
  prioridade: (typeof PRIO)[number];
  status: string;
  data_prevista: string;
  responsaveis_ids: string[];
  equipe_toda: boolean;
  demanda_id: string | null;
  lote_importacao_id: string | null;
  em_teste: boolean;
}

const initialForm: FormState = {
  titulo: "",
  descricao: "",
  prioridade: "media",
  status: "em_andamento",
  data_prevista: "",
  responsaveis_ids: [],
  equipe_toda: false,
  demanda_id: null,
  lote_importacao_id: null,
  em_teste: false,
};

export function NovaTarefaDialog({
  colabs,
  demandas,
  open: openProp,
  onOpenChange,
  defaultData,
  hideTrigger,
}: {
  colabs: ColabMini[];
  demandas: DemandaMini[];
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  defaultData?: string;
  hideTrigger?: boolean;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: lotes = [] } = useQuery(lotesQuery());
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : internalOpen;
  const setOpen = (v: boolean) => {
    if (!isControlled) setInternalOpen(v);
    onOpenChange?.(v);
  };
  const [form, setForm] = React.useState<FormState>({
    ...initialForm,
    data_prevista: defaultData ?? "",
  });

  React.useEffect(() => {
    if (open) setForm((f) => ({ ...f, data_prevista: defaultData ?? f.data_prevista }));
  }, [open, defaultData]);

  // Detecta duplicidade pelo título (normalizado) usando o cache já carregado.
  const duplicata = React.useMemo(() => {
    const alvo = normalizarTitulo(form.titulo);
    if (alvo.length < 3) return null;
    const cache = qc.getQueryData<Array<{ id: string; titulo: string; status: string }>>(
      qk.tarefas.all(),
    );
    if (!cache) return null;
    return cache.find((t) => normalizarTitulo(t.titulo ?? "") === alvo) ?? null;
  }, [form.titulo, qc]);

  const atualizarStatusDuplicata = async () => {
    if (!duplicata) return;
    const { error } = await supabase
      .from("todo")
      .update({ status: form.status as never })
      .eq("id", duplicata.id);
    if (error) {
      toast.error("Erro ao atualizar", { description: error.message });
      return;
    }
    toast.success(
      `Status atualizado para "${STATUS_LABEL[form.status as (typeof WORKFLOW)[number]] ?? form.status}"`,
    );
    setOpen(false);
    setForm(initialForm);
    qc.invalidateQueries({ queryKey: qk.tarefas.all() });
  };

  const envio = useEnvioUnico();

  const adicionar = async (e: React.FormEvent) => {
    e.preventDefault();
    await envio.executar(() => criarTarefa());
  };

  const criarTarefa = async () => {
    if (duplicata) {
      toast.error("Tarefa duplicada", {
        description:
          "Já existe uma tarefa com este título. Atualize o status da existente ou altere o título.",
      });
      return;
    }
    const parsed = tarefaSchema.safeParse({
      titulo: form.titulo,
      descricao: form.descricao,
      prioridade: form.prioridade,
      status: form.status,
      data_prevista: form.data_prevista,
      responsaveis_ids: form.responsaveis_ids,
      equipe_toda: form.equipe_toda,
      demanda_id: form.demanda_id,
      lote_importacao_id: form.lote_importacao_id,
      em_teste: form.em_teste,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    const { error } = await supabase.from("todo").insert({
      ...parsed.data,
      titulo: padronizarTitulo(parsed.data.titulo),
      status: parsed.data.status as never,
      criado_por: user?.id,
    });
    if (error) {
      toast.error("Erro", { description: error.message });
      return;
    }
    toast.success("Tarefa criada");
    setOpen(false);
    setForm(initialForm);
    qc.invalidateQueries({ queryKey: qk.tarefas.all() });
    if (parsed.data.lote_importacao_id) {
      await recontarPacotes([parsed.data.lote_importacao_id]);
      qc.invalidateQueries({ queryKey: ["tarefas", "lotes"] });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          <Button>
            <Plus className="mr-2 h-4 w-4" /> Nova tarefa
          </Button>
        </DialogTrigger>
      )}
      {/* Altura limitada à tela, com rolagem só no miolo: em 1366×768 o diálogo tinha 814 px
          e o "Criar tarefa" ficava fora da tela (bateria de IHC, 03/12/2026). Mesmo padrão
          do "Receber pacote". */}
      <DialogContent className="flex max-h-[90dvh] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Nova tarefa</DialogTitle>
        </DialogHeader>
        <div className="shrink-0 px-6 pt-6">
          <DialogHero
            icon={ListChecks}
            tone="primary"
            eyebrow="Tarefas"
            title="Nova tarefa"
            description="Crie uma tarefa e atribua a um ou mais responsáveis."
          />
        </div>
        <form onSubmit={adicionar} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <DialogSection title="Detalhes" variant="default">
              <div className="space-y-1.5">
                <Label className="text-xs">Título</Label>
                <Input
                  value={form.titulo}
                  onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                  autoFocus
                  placeholder="Resumo curto da tarefa"
                  aria-invalid={!!duplicata}
                  className={duplicata ? "border-warning focus-visible:ring-warning" : undefined}
                />
                {duplicata && (
                  <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <div className="flex-1 space-y-1.5">
                      <p>
                        Já existe uma tarefa com este título{" "}
                        <span className="font-medium">
                          (status atual:{" "}
                          {STATUS_LABEL[duplicata.status as (typeof WORKFLOW)[number]] ??
                            duplicata.status}
                          )
                        </span>
                        . Deseja apenas atualizar o status dela para{" "}
                        <span className="font-medium">
                          {STATUS_LABEL[form.status as (typeof WORKFLOW)[number]] ?? form.status}
                        </span>
                        ?
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={atualizarStatusDuplicata}
                      >
                        <RefreshCw className="mr-1.5 h-3 w-3" />
                        Atualizar status da existente
                      </Button>
                    </div>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Descrição</Label>
                <Textarea
                  rows={3}
                  value={form.descricao}
                  onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                  placeholder="Contexto, critérios de aceite..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(v) => setForm({ ...form, status: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WORKFLOW.map((s) => (
                        <SelectItem key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Prioridade</Label>
                  <Select
                    value={form.prioridade}
                    onValueChange={(v) =>
                      setForm({ ...form, prioridade: v as FormState["prioridade"] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIO.map((p) => (
                        <SelectItem key={p} value={p} className="capitalize">
                          {prioridadeLabel(p)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Prazo</Label>
                  <Input
                    type="date"
                    value={form.data_prevista}
                    onChange={(e) => setForm({ ...form, data_prevista: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Demanda vinculada</Label>
                  <Select
                    value={form.demanda_id ?? "none"}
                    onValueChange={(v) => setForm({ ...form, demanda_id: v === "none" ? null : v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Nenhuma" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nenhuma</SelectItem>
                      {demandas.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.titulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* Pacote ao criar (11/12/2026, pedido do Nickolas). */}
                <div className="col-span-2 space-y-1.5">
                  <Label className="text-xs">
                    Pacote <span className="text-muted-foreground">(opcional)</span>
                  </Label>
                  <Select
                    value={form.lote_importacao_id ?? "none"}
                    onValueChange={(v) =>
                      setForm({ ...form, lote_importacao_id: v === "none" ? null : v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Nenhum" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nenhum</SelectItem>
                      {lotes.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </DialogSection>

            <DialogSection title="Atribuição" variant="tinted">
              <div className="space-y-1.5">
                <Label className="text-xs">Atribuir a</Label>
                <AssigneeCombobox
                  options={colabs}
                  selectedIds={form.responsaveis_ids}
                  equipeToda={form.equipe_toda}
                  onChange={(n) =>
                    setForm({ ...form, responsaveis_ids: n.selectedIds, equipe_toda: n.equipeToda })
                  }
                />
              </div>
              <label className="flex items-start gap-2 rounded-md border border-info/30 bg-info/5 p-2.5 cursor-pointer hover:bg-info/10 transition">
                <Checkbox
                  checked={form.em_teste}
                  onCheckedChange={(v) => setForm({ ...form, em_teste: v === true })}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <FlaskConical className="h-3.5 w-3.5 text-info" />
                    Em teste
                  </span>
                  <p className="text-xs text-muted-foreground">
                    Sinaliza que esta tarefa está sob teste/validação.
                  </p>
                </div>
              </label>
            </DialogSection>
          </div>
          <DialogFooter className="shrink-0 border-t bg-card/60 px-6 py-3 backdrop-blur sm:justify-between">
            <p className="hidden text-[11px] text-muted-foreground sm:flex sm:items-center sm:gap-1">
              <Sparkles className="h-3 w-3" /> Atalho: pressione Enter para criar
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!!duplicata || envio.enviando}>
                <Plus className="mr-1.5 h-4 w-4" /> {envio.enviando ? "Criando…" : "Criar tarefa"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
