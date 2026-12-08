import Link from "next/link";

/**
 * Marca: o nome em minúsculas e o quadro vertical 9:16, a forma de todo vídeo do Viral3D.
 * `href`: para onde a marca leva (a landing usa o padrão "/"; o painel passa "/painel").
 */
export function Logo({ className = "", href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 font-display text-[22px] leading-none font-bold tracking-[-0.04em] ${className}`} aria-label={href === "/" ? "Viral3D, início" : "Viral3D, painel"}>
      {/* o símbolo do ícone do app: o quadro 9:16 em 3D com o play */}
      <svg viewBox="160 76 192 340" className="h-[24px] w-auto" aria-hidden>
        <path d="M170 116 L212 86 L342 86 L300 116 Z" fill="#FF8A5C" />
        <path d="M300 116 L342 86 L342 376 L300 406 Z" fill="#B83A0E" />
        <rect x="170" y="116" width="130" height="290" rx="6" fill="#FF5B1F" />
        <path d="M212 218 L212 304 L274 261 Z" fill="#0B0B0C" stroke="#0B0B0C" strokeWidth="10" strokeLinejoin="round" />
      </svg>
      viral3d
    </Link>
  );
}
