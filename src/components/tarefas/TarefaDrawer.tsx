import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  Loader2,
  MessageSquare,
  ListChecks,
  Paperclip,
  History,
  Plus,
  Trash2,
  Send,
  Download,
  FlaskConical,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LiberacaoProducao } from "@/components/tarefas/LiberacaoProducao";
import { useObservacaoTeste } from "@/components/tarefas/useObservacaoTeste";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { useEnvioUnico } from "@/hooks/use-envio-unico";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/auth-context";
import { AssigneeCombobox } from "@/components/AssigneeCombobox";
import { opcoesResponsavel } from "@/lib/domain/cargos";
import { WORKFLOW, STATUS_LABEL, statusVariant, prioVariant, PRIO } from "./lib/workflow";
import { DialogHero } from "@/components/shared/DialogHero";

import { prioridadeLabel } from "@/lib/utils";
import type { TarefaRow } from "@/lib/db-types";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { lotesQuery } from "@/components/tarefas/useTarefasData";
import { recontarPacotes } from "@/components/tarefas/lib/pacotesAcoes";
import { SEM_PACOTE } from "@/components/tarefas/lib/pacotes";
import { extractTaskNumber, padronizarTitulo } from "@/components/tarefas/lib/taskNumber";

/**
 * Valores do formulário a partir da tarefa. Título e pacote entraram em 11/12/2026 (pedido do
 * Nickolas: não havia como corrigir o título nem pôr a tarefa num pacote pelo painel).
 */
function draftDe(t: TarefaRow | null) {
  return {
    titulo: t?.titulo ?? "",
    status: t?.status ?? "",
    prioridade: t?.prioridade ?? "",
    data_prevista: t?.data_prevista ?? "",
    demanda_id: t?.demanda_id ?? null,
    lote_importacao_id: t?.lote_importacao_id ?? null,
    em_teste: t?.em_teste ?? false,
    descricao: t?.descricao ?? "",
  };
}
interface Props {
  tarefa: TarefaRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  colabs: { id: string; nome: string; cargo: string | null }[];
}

export function TarefaDrawer({ tarefa, open, onOpenChange, colabs }: Props) {
  const { user } = useAuth();
  const obs = useObservacaoTeste();
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["profile-self", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("nome")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data;
    },
  });
  const [novoComentario, setNovoComentario] = React.useState("");
  const [novoChecklistItem, setNovoChecklistItem] = React.useState("");
  const [uploadingFile, setUploadingFile] = React.useState(false);
  const [salvando, setSalvando] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const id = tarefa?.id;

  // Estado local do formulário de edição (commit no botão Salvar)
  const [draft, setDraft] = React.useState(() => draftDe(tarefa));

  React.useEffect(() => {
    setDraft(draftDe(tarefa));
  }, [
    tarefa?.id,
    tarefa?.titulo,
    tarefa?.lote_importacao_id,
    tarefa?.status,
    tarefa?.prioridade,
    tarefa?.data_prevista,
    tarefa?.demanda_id,
    tarefa?.em_teste,
    tarefa?.descricao,
  ]);

  const { data: lotes = [] } = useQuery(lotesQuery());
  const nomePacote = (id: string | null) =>
    id ? (lotes.find((l) => l.id === id)?.nome ?? "pacote apagado") : SEM_PACOTE;
  // Importadas são reconhecidas pelo número no título no próximo pacote (ReceberPacoteDialog).
  const numeroAntigo = tarefa?.origem_importacao ? extractTaskNumber(tarefa.titulo) : null;
  const perdeNumero = !!numeroAntigo && extractTaskNumber(draft.titulo) !== numeroAntigo;

  const dirty =
    draft.titulo.trim() !== (tarefa?.titulo ?? "") ||
    (draft.lote_importacao_id ?? null) !== (tarefa?.lote_importacao_id ?? null) ||
    draft.status !== (tarefa?.status ?? "") ||
    draft.prioridade !== (tarefa?.prioridade ?? "") ||
    (draft.data_prevista ?? "") !== (tarefa?.data_prevista ?? "") ||
    (draft.demanda_id ?? null) !== (tarefa?.demanda_id ?? null) ||
    draft.em_teste !== (tarefa?.em_teste ?? false) ||
    (draft.descricao ?? "") !== (tarefa?.descricao ?? "");

  const { data: demandas = [] } = useQuery({
    queryKey: ["dem-list-mini"],
    queryFn: async () => {
      const { data } = await supabase
        .from("demanda")
        .select("id, titulo")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: comentarios = [] } = useQuery({
    queryKey: ["tar-coments", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo_comentario")
        .select("*")
        .eq("todo_id", id!)
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: checklist = [] } = useQuery({
    queryKey: ["tar-checklist", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo_checklist")
        .select("*")
        .eq("todo_id", id!)
        .order("ordem");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: anexos = [] } = useQuery({
    queryKey: ["tar-anexos", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo_anexo")
        .select("*")
        .eq("todo_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: historico = [] } = useQuery({
    queryKey: ["tar-historico", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("todo_historico")
        .select("*")
        .eq("todo_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Antes do `return null`: hooks não podem vir depois de um retorno antecipado.
  const envioComentario = useEnvioUnico();

  // Fechar o painel descartava as alterações sem avisar: o analista mudava o status, fechava e
  // perdia a mudança (bateria de IHC, A-05, 03/12/2026). Agora pergunta antes.
  const [confirmarDescarte, setConfirmarDescarte] = React.useState(false);
  const pendencias = [
    draft.titulo.trim() !== (tarefa?.titulo ?? "") && "título",
    (draft.lote_importacao_id ?? null) !== (tarefa?.lote_importacao_id ?? null) && "pacote",
    draft.status !== (tarefa?.status ?? "") && "status",
    draft.prioridade !== (tarefa?.prioridade ?? "") && "prioridade",
    (draft.data_prevista ?? "") !== (tarefa?.data_prevista ?? "") && "prazo",
    (draft.demanda_id ?? null) !== (tarefa?.demanda_id ?? null) && "demanda",
    draft.em_teste !== (tarefa?.em_teste ?? false) && "marca Em teste",
    (draft.descricao ?? "") !== (tarefa?.descricao ?? "") && "descrição",
    novoComentario.trim() !== "" && "comentário não enviado",
  ].filter((p): p is string => typeof p === "string" && p !== "");
  const tentarFechar = (aberto: boolean) => {
    if (!aberto && pendencias.length > 0) {
      setConfirmarDescarte(true);
      return;
    }
    onOpenChange(aberto);
  };
  const descartarEFechar = () => {
    setConfirmarDescarte(false);
    setNovoComentario("");
    onOpenChange(false);
  };

  if (!tarefa) return null;
  const idTarefa = tarefa.id;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["tarefas"] });
    qc.invalidateQueries({ queryKey: ["tar-coments", idTarefa] });
    qc.invalidateQueries({ queryKey: ["tar-checklist", idTarefa] });
    qc.invalidateQueries({ queryKey: ["tar-anexos", idTarefa] });
    qc.invalidateQueries({ queryKey: ["tar-historico", idTarefa] });
    qc.invalidateQueries({ queryKey: ["tar-counts"] });
  };

  const logHistorico = async (campo: string, antigo: unknown, novo: unknown) => {
    // Status: o banco grava sozinho (gatilho trg_todo_registrar_status, 08/10/2026).
    if (!user || campo === "status") return;
    await supabase.from("todo_historico").insert({
      todo_id: idTarefa,
      autor_id: user.id,
      autor_nome: profile?.nome ?? user.email,
      campo,
      valor_antigo: antigo ? String(antigo) : null,
      valor_novo: novo ? String(novo) : null,
    });
  };

  const salvarEdicao = async () => {
    if (!dirty || !idTarefa) return;
    const titulo = padronizarTitulo(draft.titulo.trim());
    if (!titulo) {
      toast.error("Informe um título");
      return;
    }
    if (
      perdeNumero &&
      !confirm(
        `Sem o número ${numeroAntigo} no título, o próximo pacote não vai reconhecer esta tarefa e pode criar uma duplicada. Salvar mesmo assim?`,
      )
    )
      return;
    const loteAntigo = tarefa.lote_importacao_id ?? null;
    const loteNovo = draft.lote_importacao_id ?? null;
    const mudouStatus = draft.status !== tarefa.status;
    const observacao = mudouStatus ? await obs.pedir(draft.status) : "";
    if (observacao === null) return; // cancelou: nada é salvo
    setSalvando(true);
    // O formulário guarda texto; os valores vêm dos seletores (WORKFLOW e PRIO).
    const updates: TablesUpdate<"todo"> = {
      titulo,
      lote_importacao_id: loteNovo,
      status: draft.status as TarefaRow["status"],
      prioridade: draft.prioridade as TarefaRow["prioridade"],
      data_prevista: draft.data_prevista || null,
      demanda_id: draft.demanda_id || null,
      em_teste: draft.em_teste,
      descricao: draft.descricao || null,
    };
    if (draft.status === "producao" && tarefa.status !== "producao") {
      updates.concluida_em = new Date().toISOString();
    } else if (draft.status !== "producao" && tarefa.status === "producao") {
      updates.concluida_em = null;
    }
    const { error } = await supabase.from("todo").update(updates).eq("id", idTarefa);
    setSalvando(false);
    if (error) {
      toast.error("Erro ao salvar", { description: error.message });
      return;
    }
    const campos: Array<[string, unknown, unknown]> = [
      ["titulo", tarefa.titulo, titulo],
      ["status", tarefa.status, draft.status],
      ["prioridade", tarefa.prioridade, draft.prioridade],
      ["data_prevista", tarefa.data_prevista, draft.data_prevista || null],
      ["demanda_id", tarefa.demanda_id, draft.demanda_id || null],
      ["em_teste", tarefa.em_teste, draft.em_teste],
      ["descricao", tarefa.descricao, draft.descricao || null],
    ];
    for (const [campo, antigo, novo] of campos) {
      if ((antigo ?? null) !== (novo ?? null)) await logHistorico(campo, antigo, novo);
    }
    if (loteAntigo !== loteNovo) {
      // Pacote: o histórico guarda os nomes, como a barra em massa (09/12/2026).
      await logHistorico("pacote", nomePacote(loteAntigo), nomePacote(loteNovo));
      await recontarPacotes([loteAntigo, loteNovo].filter((x): x is string => !!x));
    }
    if (mudouStatus && user) await obs.gravar(user, [idTarefa], draft.status, observacao);
    toast.success("Tarefa atualizada");
    invalidate();
  };

  const adicionarComentario = () => envioComentario.executar(gravarComentario);
  const gravarComentario = async () => {
    if (!novoComentario.trim() || !user) return;
    const { error } = await supabase.from("todo_comentario").insert({
      todo_id: idTarefa,
      autor_id: user.id,
      autor_nome: profile?.nome ?? user.email,
      conteudo: novoComentario.trim(),
    });
    if (error) {
      toast.error("Erro", { description: error.message });
      return;
    }
    setNovoComentario("");
    invalidate();
  };

  const adicionarChecklist = async () => {
    if (!novoChecklistItem.trim()) return;
    const { error } = await supabase.from("todo_checklist").insert({
      todo_id: idTarefa,
      texto: novoChecklistItem.trim(),
      ordem: checklist.length,
    });
    if (error) {
      toast.error("Erro", { description: error.message });
      return;
    }
    setNovoChecklistItem("");
    invalidate();
  };

  const toggleChecklist = async (itemId: string, concluido: boolean) => {
    await supabase.from("todo_checklist").update({ concluido }).eq("id", itemId);
    invalidate();
  };

  const removerChecklist = async (itemId: string) => {
    await supabase.from("todo_checklist").delete().eq("id", itemId);
    invalidate();
  };

  const uploadAnexo = async (file: File) => {
    if (!user) return;
    setUploadingFile(true);
    const path = `${idTarefa}/${Date.now()}-${file.name}`;
    const { error: upErr } = await supabase.storage.from("tarefa-anexos").upload(path, file);
    if (upErr) {
      toast.error("Erro no upload", { description: upErr.message });
      setUploadingFile(false);
      return;
    }
    const { error } = await supabase.from("todo_anexo").insert({
      todo_id: idTarefa,
      autor_id: user.id,
      autor_nome: profile?.nome ?? user.email,
      nome_arquivo: file.name,
      storage_path: path,
      mime_type: file.type,
      tamanho_bytes: file.size,
    });
    setUploadingFile(false);
    if (error) {
      toast.error("Erro", { description: error.message });
      return;
    }
    invalidate();
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const baixarAnexo = async (path: string, nome: string) => {
    const { data, error } = await supabase.storage.from("tarefa-anexos").createSignedUrl(path, 60);
    if (error || !data) {
      toast.error("Erro ao gerar link");
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const removerAnexo = async (anexoId: string, path: string) => {
    await supabase.storage.from("tarefa-anexos").remove([path]);
    await supabase.from("todo_anexo").delete().eq("id", anexoId);
    invalidate();
  };

  const checklistDone = checklist.filter((c) => c.concluido).length;
  const checklistPct =
    checklist.length > 0 ? Math.round((checklistDone / checklist.length) * 100) : 0;

  return (
    <>
      <Sheet open={open} onOpenChange={tentarFechar}>
        <SheetContent className="w-full overflow-y-auto p-4 sm:max-w-2xl sm:p-6">
          <SheetHeader className="sr-only">
            <SheetTitle>{tarefa.titulo}</SheetTitle>
          </SheetHeader>
          <DialogHero
            icon={ListChecks}
            tone="primary"
            eyebrow="Tarefa"
            title={tarefa.titulo}
            chips={
              <>
                <Badge variant="outline" className={`capitalize ${statusVariant(tarefa.status)}`}>
                  {STATUS_LABEL[tarefa.status] ?? tarefa.status}
                </Badge>
                <Badge variant="outline" className={`capitalize ${prioVariant(tarefa.prioridade)}`}>
                  {prioridadeLabel(tarefa.prioridade)}
                </Badge>
                {tarefa.em_teste && (
                  <Badge variant="outline" className="gap-1 border-info/30 bg-info/5 text-info">
                    <FlaskConical className="h-3 w-3" /> em teste
                  </Badge>
                )}
              </>
            }
          />

          {/* Dados do e-mail de homologação (sistema, data, observação e link do ambiente) */}
          {(tarefa.sistema ||
            tarefa.link_homologacao ||
            tarefa.observacao_homologacao ||
            tarefa.data_homologacao) && (
            <div className="mt-4 space-y-2 rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Homologação
                </span>
                {tarefa.sistema && (
                  <span>
                    <span className="text-muted-foreground">Sistema:</span>{" "}
                    <span className="font-medium">{tarefa.sistema}</span>
                  </span>
                )}
                {tarefa.data_homologacao && (
                  <span>
                    <span className="text-muted-foreground">Disponível desde:</span>{" "}
                    <span className="font-medium">
                      {tarefa.data_homologacao.split("-").reverse().join("/")}
                    </span>
                  </span>
                )}
              </div>
              {tarefa.observacao_homologacao && (
                <p>
                  <span className="text-muted-foreground">Observação do desenvolvimento:</span>{" "}
                  {tarefa.observacao_homologacao}
                </p>
              )}
              {tarefa.link_homologacao && (
                <a
                  href={tarefa.link_homologacao}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 break-all font-medium text-primary underline-offset-2 hover:underline"
                >
                  Abrir ambiente de homologação ↗
                </a>
              )}
            </div>
          )}

          <LiberacaoProducao tarefa={tarefa} />

          {/* Painel rápido de edição */}
          <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border p-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs" htmlFor="tarefa-titulo">
                Título
              </Label>
              <Input
                id="tarefa-titulo"
                className="h-8 text-sm"
                value={draft.titulo}
                maxLength={200}
                onChange={(e) => setDraft((d) => ({ ...d, titulo: e.target.value }))}
              />
              {perdeNumero && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Esta tarefa veio de um pacote. Sem o número {numeroAntigo} no título, o próximo
                  pacote não vai reconhecê-la.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              <Select
                value={draft.status}
                onValueChange={(v) => setDraft((d) => ({ ...d, status: v }))}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORKFLOW.map((s) => (
                    <SelectItem key={s} value={s} className="text-xs">
                      {STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Prioridade</Label>
              <Select
                value={draft.prioridade}
                onValueChange={(v) => setDraft((d) => ({ ...d, prioridade: v }))}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIO.map((p) => (
                    <SelectItem key={p} value={p} className="text-xs capitalize">
                      {prioridadeLabel(p)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">
                Prazo <span className="text-muted-foreground">(opcional)</span>
              </Label>
              <Input
                type="date"
                className="h-8 text-xs"
                value={draft.data_prevista ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, data_prevista: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Demanda vinculada</Label>
              <Select
                value={draft.demanda_id ?? "none"}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, demanda_id: v === "none" ? null : v }))
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Nenhuma" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs">
                    Nenhuma
                  </SelectItem>
                  {demandas.map((d) => (
                    <SelectItem key={d.id} value={d.id} className="text-xs">
                      {d.titulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Pacote</Label>
              <Select
                value={draft.lote_importacao_id ?? "none"}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, lote_importacao_id: v === "none" ? null : v }))
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Nenhum" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs">
                    Nenhum
                  </SelectItem>
                  {lotes.map((l) => (
                    <SelectItem key={l.id} value={l.id} className="text-xs">
                      {l.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Atribuir a</Label>
              <AssigneeCombobox
                options={opcoesResponsavel(colabs, tarefa.responsaveis_ids ?? [])}
                selectedIds={tarefa.responsaveis_ids ?? []}
                equipeToda={!!tarefa.equipe_toda}
                onChange={async (n) => {
                  // Update otimista: aplica no cache antes do round-trip.
                  const key = ["tarefas"] as const;
                  const previous = qc.getQueryData<TarefaRow[]>(key);
                  if (previous && idTarefa) {
                    qc.setQueryData<TarefaRow[]>(
                      key,
                      previous.map((t) =>
                        t.id === idTarefa
                          ? { ...t, responsaveis_ids: n.selectedIds, equipe_toda: n.equipeToda }
                          : t,
                      ),
                    );
                  }
                  const { error } = await supabase
                    .from("todo")
                    .update({ responsaveis_ids: n.selectedIds, equipe_toda: n.equipeToda })
                    .eq("id", idTarefa);
                  if (error) {
                    if (previous) qc.setQueryData(key, previous);
                    toast.error("Erro ao atribuir", { description: error.message });
                    return;
                  }
                  // Histórico em fire-and-forget — sem await.
                  logHistorico(
                    "responsaveis",
                    null,
                    n.equipeToda ? "Equipe toda" : `${n.selectedIds.length} pessoa(s)`,
                  );
                }}
              />
            </div>
            <label className="flex items-start gap-2 rounded-md border border-info/30 bg-info/5 p-2 sm:col-span-2 cursor-pointer hover:bg-info/10 transition">
              <Checkbox
                checked={draft.em_teste}
                onCheckedChange={(v) => setDraft((d) => ({ ...d, em_teste: v === true }))}
                className="mt-0.5"
              />
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <FlaskConical className="h-3.5 w-3.5 text-info" />
                Em teste
                <span className="text-muted-foreground font-normal">
                  — tarefa sob teste/validação
                </span>
              </span>
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDraft(draftDe(tarefa))}
                disabled={!dirty || salvando}
              >
                Descartar
              </Button>
              <Button size="sm" onClick={salvarEdicao} disabled={!dirty || salvando}>
                {salvando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Salvar
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <Label className="text-xs">Descrição</Label>
            <Textarea
              value={draft.descricao ?? ""}
              onChange={(e) => setDraft((d) => ({ ...d, descricao: e.target.value }))}
              placeholder="Adicione uma descrição para a tarefa..."
              className="min-h-24 text-sm"
            />
          </div>

          <Tabs defaultValue="comentarios" className="mt-4">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="comentarios" className="text-xs">
                <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                {comentarios.length || ""} Coments
              </TabsTrigger>
              <TabsTrigger value="checklist" className="text-xs">
                <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                {checklist.length > 0 ? `${checklistDone}/${checklist.length}` : "Checklist"}
              </TabsTrigger>
              <TabsTrigger value="anexos" className="text-xs">
                <Paperclip className="mr-1.5 h-3.5 w-3.5" />
                {anexos.length || ""} Anexos
              </TabsTrigger>
              <TabsTrigger value="historico" className="text-xs">
                <History className="mr-1.5 h-3.5 w-3.5" />
                Histórico
              </TabsTrigger>
            </TabsList>

            {/* COMENTÁRIOS */}
            <TabsContent value="comentarios" className="mt-3 space-y-3">
              <ScrollArea className="h-64 rounded-md border p-2">
                {comentarios.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Nenhum comentário ainda.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {comentarios.map((c) => (
                      <div key={c.id} className="flex gap-2">
                        <Avatar className="h-7 w-7">
                          <AvatarFallback className="bg-primary/15 text-[10px] text-primary">
                            {(c.autor_nome ?? "?")
                              .split(" ")
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 rounded-md bg-muted/50 px-2.5 py-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium">{c.autor_nome}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {format(new Date(c.created_at), "dd/MM HH:mm", { locale: ptBR })}
                            </span>
                          </div>
                          <p className="mt-0.5 whitespace-pre-wrap text-xs">{c.conteudo}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
              <div className="flex gap-2">
                <Textarea
                  rows={2}
                  placeholder="Escreva um comentário..."
                  value={novoComentario}
                  onChange={(e) => setNovoComentario(e.target.value)}
                  className="text-xs"
                />
                <Button
                  size="sm"
                  onClick={adicionarComentario}
                  disabled={!novoComentario.trim() || envioComentario.enviando}
                  aria-label="Enviar comentário"
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </TabsContent>

            {/* CHECKLIST */}
            <TabsContent value="checklist" className="mt-3 space-y-3">
              {checklist.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Progresso</span>
                    <span className="font-medium">{checklistPct}%</span>
                  </div>
                  <Progress value={checklistPct} className="h-1.5" />
                </div>
              )}
              <div className="space-y-1.5">
                {checklist.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-center gap-2 rounded-md border px-2 py-1.5"
                  >
                    <Checkbox
                      checked={item.concluido}
                      onCheckedChange={(v) => toggleChecklist(item.id, !!v)}
                    />
                    <span
                      className={`flex-1 text-xs ${item.concluido ? "text-muted-foreground line-through" : ""}`}
                    >
                      {item.texto}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 transition group-hover:opacity-100"
                      onClick={() => removerChecklist(item.id)}
                    >
                      <Trash2 className="h-3 w-3 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Novo item..."
                  value={novoChecklistItem}
                  onChange={(e) => setNovoChecklistItem(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), adicionarChecklist())}
                  className="h-8 text-xs"
                />
                <Button size="sm" onClick={adicionarChecklist} disabled={!novoChecklistItem.trim()}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </TabsContent>

            {/* ANEXOS */}
            <TabsContent value="anexos" className="mt-3 space-y-3">
              <div className="space-y-1.5">
                {anexos.length === 0 ? (
                  <p className="rounded-md border border-dashed py-6 text-center text-xs text-muted-foreground">
                    Nenhum anexo
                  </p>
                ) : (
                  anexos.map((a) => (
                    <div
                      key={a.id}
                      className="group flex items-center gap-2 rounded-md border px-2 py-1.5"
                    >
                      <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">{a.nome_arquivo}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {a.autor_nome} ·{" "}
                          {format(new Date(a.created_at), "dd/MM HH:mm", { locale: ptBR })}
                          {a.tamanho_bytes ? ` · ${(a.tamanho_bytes / 1024).toFixed(0)} KB` : ""}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => baixarAnexo(a.storage_path, a.nome_arquivo)}
                      >
                        <Download className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 opacity-0 transition group-hover:opacity-100"
                        onClick={() => removerAnexo(a.id, a.storage_path)}
                      >
                        <Trash2 className="h-3 w-3 text-muted-foreground" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
              <div>
                <Input
                  ref={fileInputRef}
                  type="file"
                  disabled={uploadingFile}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadAnexo(f);
                  }}
                  className="h-8 text-xs"
                />
                {uploadingFile && (
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" /> Enviando...
                  </p>
                )}
              </div>
            </TabsContent>

            {/* HISTÓRICO */}
            <TabsContent value="historico" className="mt-3">
              <ScrollArea className="h-64 rounded-md border p-2">
                {historico.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Sem alterações registradas.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historico.map((h) => (
                      <div key={h.id} className="flex items-start gap-2 text-xs">
                        <div className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <div className="flex-1">
                          <p>
                            <span className="font-medium">{h.autor_nome ?? "Sistema"}</span>{" "}
                            <span className="text-muted-foreground">alterou</span>{" "}
                            <span className="font-medium">{h.campo}</span>
                            {h.valor_novo && (
                              <>
                                {" "}
                                <span className="text-muted-foreground">para</span>{" "}
                                <span className="font-medium">{h.valor_novo}</span>
                              </>
                            )}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {format(new Date(h.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
          {obs.dialogo}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmarDescarte} onOpenChange={setConfirmarDescarte}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>
              Alterações não salvas: {juntarComE(pendencias)}. Se fechar agora, elas serão perdidas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={descartarEFechar}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** ["status", "prioridade", "prazo"] → "status, prioridade e prazo". */
function juntarComE(itens: string[]): string {
  return itens.length <= 1
    ? (itens[0] ?? "")
    : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
}
