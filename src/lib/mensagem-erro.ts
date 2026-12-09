/**
 * Tradutor comum de mensagens de erro para a tela (item 10 da bateria de IHC, 03/12/2026).
 *
 * O Supabase Auth, o Storage e os provedores de transcrição devolvem textos em inglês ou
 * JSON cru ("Invalid login credentials", "Database error saving new user",
 * `Groq Whisper (400): {"error":{...}}`). A primeira impressão do novato era essa.
 * Aqui só traduzimos o que conhecemos; uma mensagem desconhecida volta como veio (sem o
 * JSON em volta), para não esconder a pista de quem for investigar.
 */

export const MENSAGEM_SEM_CONEXAO =
  "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente em instantes.";

/** Erro de rede (sem resposta do servidor), em qualquer navegador. */
export function ehErroDeRede(mensagem: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|retryable/i.test(
    mensagem,
  );
}

const TRADUCOES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, "E-mail ou senha incorretos."],
  // Usuário inativado pelo gestor (bloqueio no Auth, 09/12/2026).
  [/user is banned|user_banned/i, "Este usuário está inativo. Fale com o gestor."],
  [
    /email not confirmed/i,
    "Seu e-mail ainda não foi confirmado. Abra o link que enviamos para a sua caixa de entrada.",
  ],
  [
    /user already registered|already been registered/i,
    'Já existe uma conta com este e-mail. Use "Entrar" ou "Esqueci minha senha".',
  ],
  // O gatilho de convite barra o cadastro, e o Auth devolve só esse texto genérico.
  [
    /database error saving new user/i,
    "Não foi possível criar a conta. Confira o código de convite ou peça um novo ao gestor.",
  ],
  [/new password should be different/i, "A nova senha precisa ser diferente da senha atual."],
  [
    /password should|weak.?password|password is too weak/i,
    "A senha não atende às regras de segurança.",
  ],
  [
    /auth session missing|jwt expired|invalid jwt|refresh token/i,
    "Sua sessão expirou. Entre de novo para continuar.",
  ],
  [
    /rate.?limit|too many requests|security purposes|\b429\b/i,
    "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.",
  ],
  [/row-level security|permission denied/i, "Você não tem permissão para fazer isso."],
  [/payload too large|too large|\b413\b/i, "O arquivo é grande demais para o serviço."],
  [
    /invalid.?api.?key|incorrect api key|unauthorized|\b401\b/i,
    "A chave do serviço externo foi recusada. Avise o gestor.",
  ],
  [
    /edge function returned a non-2xx/i,
    "O servidor recusou o pedido. Tente de novo em alguns minutos.",
  ],
  [
    /timed? ?out|gateway|\b50[234]\b|service unavailable/i,
    "O serviço demorou para responder. Tente de novo em alguns minutos.",
  ],
];

/** Tira o JSON em volta: devolve a mensagem de dentro, se houver. */
function extrairDeJson(mensagem: string): string {
  const inicio = mensagem.indexOf("{");
  if (inicio < 0) return mensagem;
  try {
    const obj = JSON.parse(mensagem.slice(inicio)) as {
      error?: { message?: string } | string;
      message?: string;
      msg?: string;
      error_description?: string;
    };
    const interna =
      (typeof obj.error === "object" ? obj.error?.message : obj.error) ??
      obj.message ??
      obj.msg ??
      obj.error_description;
    if (!interna) return mensagem;
    const prefixo = mensagem.slice(0, inicio).trim().replace(/:$/, "");
    return prefixo ? `${prefixo}: ${interna}` : interna;
  } catch {
    // JSON cortado (a função grava só os primeiros 300 caracteres): fica o texto original.
    return mensagem;
  }
}

/** Mensagem em português para mostrar ao usuário. */
export function traduzirErro(erro: unknown): string {
  const bruta =
    typeof erro === "string"
      ? erro
      : erro instanceof Error
        ? erro.message
        : typeof erro === "object" && erro && "message" in erro
          ? String((erro as { message: unknown }).message)
          : "";
  const mensagem = bruta.trim();
  if (!mensagem) return "Erro desconhecido. Tente de novo.";
  if (ehErroDeRede(mensagem)) return MENSAGEM_SEM_CONEXAO;
  for (const [padrao, traducao] of TRADUCOES) {
    if (padrao.test(mensagem)) return traducao;
  }
  return extrairDeJson(mensagem);
}
