import * as React from "react";

/**
 * Roda `fn` só se não houver outro envio em andamento. O estado vem de fora para dar
 * para testar sem React. A trava é síncrona: o segundo clique de um duplo clique chega
 * antes de o React redesenhar o botão desabilitado (bateria de IHC, 03/12/2026).
 */
export async function executarSemRepetir<T>(
  trava: { atual: boolean },
  fn: () => Promise<T>,
): Promise<T | undefined> {
  if (trava.atual) return undefined;
  trava.atual = true;
  try {
    return await fn();
  } finally {
    trava.atual = false;
  }
}

/**
 * Evita o envio duplo de formulários. Antes, um duplo clique criava 2 comentários,
 * 2 tarefas ou 2 períodos de férias (bateria de IHC, 03/12/2026).
 * `enviando` serve para desabilitar o botão; `executar` envolve o handler.
 */
export function useEnvioUnico() {
  const trava = React.useRef({ atual: false });
  const [enviando, setEnviando] = React.useState(false);

  const executar = React.useCallback(async <T>(fn: () => Promise<T>) => {
    if (trava.current.atual) return undefined;
    setEnviando(true);
    try {
      return await executarSemRepetir(trava.current, fn);
    } finally {
      setEnviando(false);
    }
  }, []);

  return { enviando, executar };
}
