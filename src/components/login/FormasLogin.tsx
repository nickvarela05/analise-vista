import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Formas em "tubo" do fundo do login (03/12/2026), inspiradas no modelo "Glass Effect Login
 * Page" que o Nickolas escolheu no Figma Community, nas cores do NEXUS (menta e petróleo).
 * Cada tubo é o mesmo traço três vezes: sombra, corpo em degradê e um brilho fino deslocado,
 * o que dá o volume sem precisar de imagem.
 */
function Tubo({
  d,
  viewBox,
  largura,
  className,
  espessura = 26,
}: {
  d: string;
  viewBox: string;
  largura: number;
  className?: string;
  espessura?: number;
}) {
  const id = React.useId();
  return (
    <svg
      viewBox={viewBox}
      width={largura}
      className={cn("pointer-events-none absolute overflow-visible", className)}
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b8f3e2" />
          <stop offset="0.45" stopColor="#4fc2b0" />
          <stop offset="1" stopColor="#0b5d5a" />
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d={d}
          stroke="#032b2c"
          strokeOpacity={0.35}
          strokeWidth={espessura}
          transform="translate(6 10)"
          style={{ filter: "blur(8px)" }}
        />
        <path d={d} stroke={`url(#${id})`} strokeWidth={espessura} />
        <path
          d={d}
          stroke="#ffffff"
          strokeOpacity={0.45}
          strokeWidth={espessura * 0.22}
          transform={`translate(${-espessura * 0.18} ${-espessura * 0.2})`}
        />
      </g>
    </svg>
  );
}

/** Tubos que ficam atrás da placa de vidro (o desfoque dela os amacia). */
export function FormasAtras() {
  return (
    <>
      <Tubo
        viewBox="0 0 220 200"
        largura={300}
        className="left-[2%] bottom-[6%] hidden md:block"
        espessura={30}
        d="M30 40 C 120 0, 200 60, 150 120 S 30 190, 60 120 S 150 70, 205 105"
      />
      <Tubo
        viewBox="0 0 260 120"
        largura={360}
        className="-right-6 bottom-[10%] hidden md:block"
        espessura={34}
        d="M20 70 C 50 20, 90 20, 120 60 S 190 110, 240 50"
      />
      <Tubo
        viewBox="0 0 200 220"
        largura={260}
        className="left-[54%] top-[22%] hidden lg:block"
        espessura={28}
        d="M40 30 C 140 10, 170 60, 120 100 S 60 170, 150 200"
      />
    </>
  );
}

/** Tubos que ficam na frente da placa (o card, por cima, desfoca o que passa atrás dele). */
export function FormasFrente() {
  return (
    <>
      <Tubo
        viewBox="0 0 120 120"
        largura={110}
        className="left-[calc(50%-190px)] top-[7%] hidden sm:block"
        espessura={20}
        d="M95 35 A 40 40 0 1 0 98 80"
      />
      <Tubo
        viewBox="0 0 160 90"
        largura={150}
        className="left-[calc(50%-330px)] top-[36%] hidden md:block"
        espessura={24}
        d="M15 70 L50 30 L85 65 L130 22"
      />
      <Tubo
        viewBox="0 0 110 60"
        largura={90}
        className="left-[calc(50%-345px)] top-[50%] hidden md:block"
        espessura={18}
        d="M12 45 L38 20 L62 42 L95 14"
      />
      <Tubo
        viewBox="0 0 170 170"
        largura={170}
        className="left-[calc(50%-290px)] bottom-[12%] hidden md:block"
        espessura={30}
        d="M135 45 A 60 60 0 1 0 140 120"
      />
      <Tubo
        viewBox="0 0 140 50"
        largura={110}
        className="left-[calc(50%+200px)] bottom-[30%] hidden md:block"
        espessura={14}
        d="M10 30 C 30 10, 50 10, 70 28 S 110 45, 130 22"
      />
    </>
  );
}
