import Image from "next/image";
import Link from "next/link";
import { logo } from "@/lib/brand";
import { cn } from "@/lib/cn";

interface LogoProps {
  tone?: "dark" | "light";
  /** Rendered height in px. Width follows the asset's original aspect ratio. */
  height?: number;
  href?: string | null;
  className?: string;
}

/** Swappable logo slot. See src/lib/brand.ts. */
export function Logo({ tone = "dark", height = 28, href = "/", className }: LogoProps) {
  const content = logo ? (
    <Image
      src={tone === "dark" ? logo.black : logo.white}
      alt="Beevo"
      width={Math.round((logo.width / logo.height) * height)}
      height={height}
      unoptimized
      className="block h-auto"
      style={{ height, width: "auto" }}
    />
  ) : (
    <span
      className={cn(
        "font-display font-extrabold tracking-[-0.03em] leading-none",
        tone === "dark" ? "text-ink-950" : "text-white",
      )}
      style={{ fontSize: Math.round(height * 0.82) }}
    >
      Beevo
    </span>
  );

  if (!href) return <span className={cn("inline-flex items-center", className)}>{content}</span>;
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center rounded-md", className)}
      aria-label={logo ? "Beevo home" : undefined}
    >
      {content}
    </Link>
  );
}
