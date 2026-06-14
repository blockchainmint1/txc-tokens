import { useState } from "react";
import { identiconDataUri, resolveIconUri } from "@/lib/icons";

type Size = "sm" | "md" | "lg";
const SIZE_PX: Record<Size, number> = { sm: 24, md: 40, lg: 96 };

type Props = {
  /** ipfs:// or https://… or null/undefined to fall back to identicon. */
  iconUri?: string | null;
  /** Identicon seed (typically property id). */
  seed: string | number;
  size?: Size;
  alt?: string;
  className?: string;
};

export function TokenIcon({ iconUri, seed, size = "md", alt = "", className = "" }: Props) {
  const resolved = resolveIconUri(iconUri);
  const [errored, setErrored] = useState(false);
  const px = SIZE_PX[size];
  const src = resolved && !errored ? resolved : identiconDataUri(seed);

  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden rounded-md border border-border bg-muted shrink-0 ${className}`}
      style={{ width: px, height: px }}
    >
      <img
        src={src}
        alt={alt}
        width={px}
        height={px}
        loading="lazy"
        decoding="async"
        onError={() => setErrored(true)}
        className="w-full h-full object-cover"
      />
    </span>
  );
}
