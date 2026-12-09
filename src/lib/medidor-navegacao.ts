/**
 * Medidor de troca de tela (09/12/2026). O Nickolas sentiu a navegação lenta no PC do trabalho, e
 * a medição local (CPU 4x mais lenta) não reproduz exatamente aquele computador. O medidor mostra,
 * só para gestor, quanto tempo cada troca de página levou de verdade ali.
 *
 * O tempo vai do início da navegação até o segundo quadro desenhado depois de a rota resolver: é
 * quando a tela nova aparece. Inclui carregar o código da página e montar a tela; não inclui as
 * consultas que chegam depois (a lista pode completar um pouco mais tarde).
 */
import type { AnyRouter } from "@tanstack/react-router";

export type Medicao = { pagina: string; ms: number; em: number };

const CHAVE_MEDICOES = "nexus-medidor-navegacao";
const CHAVE_VISIVEL = "nexus-medidor-visivel";
const MAXIMO = 30;

export function lerMedicoes(): Medicao[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_MEDICOES) ?? "[]");
    return Array.isArray(v) ? (v as Medicao[]) : [];
  } catch {
    return [];
  }
}

function salvarMedicao(m: Medicao) {
  const lista = [m, ...lerMedicoes()].slice(0, MAXIMO);
  try {
    localStorage.setItem(CHAVE_MEDICOES, JSON.stringify(lista));
  } catch {
    /* sem armazenamento: o chip mostra só a última desta visita */
  }
  return lista;
}

/** Ligado por padrão; a pessoa pode desligar em Configurações. */
export function medidorVisivel(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(CHAVE_VISIVEL) !== "nao";
  } catch {
    return true;
  }
}

export function salvarMedidorVisivel(v: boolean) {
  try {
    localStorage.setItem(CHAVE_VISIVEL, v ? "sim" : "nao");
  } catch {
    /* vale só nesta visita */
  }
  window.dispatchEvent(new Event("nexus-medidor"));
}

/** Faixas de cor do chip: verde até 1 s, âmbar até 2,5 s, vermelho acima. */
export function faixaDoTempo(ms: number): "rapido" | "medio" | "lento" {
  if (ms <= 1000) return "rapido";
  if (ms <= 2500) return "medio";
  return "lento";
}

export function formatarTempo(ms: number) {
  return `${(ms / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

/**
 * Assina o roteador e chama `aoMedir` com a lista atualizada a cada troca de página. Mudanças só
 * de filtro (mesma página, outra busca na URL) não contam. Devolve a função que cancela.
 */
export function medirNavegacao(router: AnyRouter, aoMedir: (lista: Medicao[]) => void) {
  let inicio: number | null = null;
  const parar1 = router.subscribe("onBeforeNavigate", (e) => {
    inicio = e.pathChanged ? performance.now() : null;
  });
  const parar2 = router.subscribe("onResolved", (e) => {
    if (inicio === null || !e.pathChanged) return;
    const comeco = inicio;
    inicio = null;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const ms = Math.round(performance.now() - comeco);
        aoMedir(salvarMedicao({ pagina: e.toLocation.pathname, ms, em: Date.now() }));
      }),
    );
  });
  return () => {
    parar1();
    parar2();
  };
}
