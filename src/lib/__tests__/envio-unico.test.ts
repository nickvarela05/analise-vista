import { describe, expect, it } from "vitest";
import { executarSemRepetir } from "@/hooks/use-envio-unico";

describe("executarSemRepetir", () => {
  it("ignora a segunda chamada enquanto a primeira não termina (duplo clique)", async () => {
    const trava = { atual: false };
    let chamadas = 0;
    let liberar!: () => void;
    const envio = () =>
      new Promise<string>((resolve) => {
        chamadas++;
        liberar = () => resolve("ok");
      });

    const primeira = executarSemRepetir(trava, envio);
    const segunda = executarSemRepetir(trava, envio);
    expect(await segunda).toBeUndefined();
    liberar();
    expect(await primeira).toBe("ok");
    expect(chamadas).toBe(1);
    expect(trava.atual).toBe(false);
  });

  it("libera a trava mesmo quando o envio falha", async () => {
    const trava = { atual: false };
    await expect(
      executarSemRepetir(trava, async () => {
        throw new Error("falhou");
      }),
    ).rejects.toThrow("falhou");
    expect(trava.atual).toBe(false);
    expect(await executarSemRepetir(trava, async () => 1)).toBe(1);
  });
});
