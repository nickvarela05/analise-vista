import { describe, expect, it } from "vitest";
import { MENSAGEM_SEM_CONEXAO, traduzirErro } from "../mensagem-erro";

describe("traduzirErro", () => {
  it("traduz os erros do login e do cadastro", () => {
    expect(traduzirErro({ message: "Invalid login credentials" })).toBe(
      "E-mail ou senha incorretos.",
    );
    expect(traduzirErro(new Error("Database error saving new user"))).toMatch(/código de convite/);
    expect(traduzirErro("User already registered")).toMatch(/Já existe uma conta/);
    expect(traduzirErro({ message: "User is banned" })).toBe(
      "Este usuário está inativo. Fale com o gestor.",
    );
  });

  it("traduz a troca de senha", () => {
    expect(traduzirErro("New password should be different from the old password.")).toBe(
      "A nova senha precisa ser diferente da senha atual.",
    );
    expect(traduzirErro("Auth session missing!")).toMatch(/sessão expirou/);
  });

  it("reconhece falta de conexão", () => {
    expect(traduzirErro(new TypeError("Failed to fetch"))).toBe(MENSAGEM_SEM_CONEXAO);
  });

  it("tira o JSON cru da transcrição", () => {
    expect(
      traduzirErro(
        'Groq Whisper (400): {"error":{"message":"file must be one of the following types","type":"invalid_request_error"}}',
      ),
    ).toBe("Groq Whisper (400): file must be one of the following types");
    expect(traduzirErro('Groq Whisper (401): {"error":{"message":"Invalid API Key"}}')).toMatch(
      /chave do serviço externo/i,
    );
  });

  it("mantém mensagens em português e JSON cortado como vieram", () => {
    const pt = "Cota do provedor de IA esgotada. Verifique o faturamento da chave de IA.";
    expect(traduzirErro(pt)).toBe(pt);
    expect(traduzirErro("Pausado por limite do serviço — retomando em ~2 min.")).toMatch(
      /^Pausado/,
    );
    const cortado = 'ElevenLabs (422): {"detail":{"status":"inva';
    expect(traduzirErro(cortado)).toBe(cortado);
  });

  it("tem um texto para erro vazio", () => {
    expect(traduzirErro(null)).toBe("Erro desconhecido. Tente de novo.");
    expect(traduzirErro("")).toBe("Erro desconhecido. Tente de novo.");
  });
});
