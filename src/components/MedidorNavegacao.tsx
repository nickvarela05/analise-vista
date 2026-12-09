import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { Timer } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import {
  faixaDoTempo,
  formatarTempo,
  lerMedicoes,
  medidorVisivel,
  medirNavegacao,
  type Medicao,
} from "@/lib/medidor-navegacao";

const COR = {
  rapido: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  medio: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  lento: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
} as const;

/** Chip com o tempo da última troca de tela, só para gestor (09/12/2026). */
export function MedidorNavegacao() {
  const { role } = useAuth();
  const router = useRouter();
  const [visivel, setVisivel] = React.useState(false);
  const [medicoes, setMedicoes] = React.useState<Medicao[]>([]);

  React.useEffect(() => {
    const ler = () => setVisivel(medidorVisivel());
    ler();
    setMedicoes(lerMedicoes());
    window.addEventListener("nexus-medidor", ler);
    return () => window.removeEventListener("nexus-medidor", ler);
  }, []);

  const ligado = role === "gestor" && visivel;
  React.useEffect(() => {
    if (!ligado) return;
    return medirNavegacao(router, setMedicoes);
  }, [ligado, router]);

  if (!ligado || medicoes.length === 0) return null;
  const ultima = medicoes[0];
  const media = Math.round(medicoes.reduce((s, m) => s + m.ms, 0) / medicoes.length);
  const dica = [
    `Tempo de troca de tela (aproximado). Média das últimas ${medicoes.length}: ${formatarTempo(media)}`,
    "",
    ...medicoes.slice(0, 10).map((m) => `${formatarTempo(m.ms)}  ${m.pagina}`),
    "",
    "Desligue em Configurações > Animações.",
  ].join("\n");

  return (
    <span
      title={dica}
      aria-label={`Última troca de tela: ${formatarTempo(ultima.ms)}`}
      className={cn(
        "hidden h-7 shrink-0 cursor-default items-center gap-1 rounded-full border px-2 text-[11px] font-medium tabular-nums sm:inline-flex",
        COR[faixaDoTempo(ultima.ms)],
      )}
    >
      <Timer className="h-3 w-3" />
      {formatarTempo(ultima.ms)}
    </span>
  );
}
