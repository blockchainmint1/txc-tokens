import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadIconToPinata } from "@/lib/pinata.functions";

const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
const MAX_BYTES = 1_000_000; // 1 MB

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error ?? new Error("Failed to read file"));
    r.onload = () => {
      const out = r.result;
      if (typeof out !== "string") return reject(new Error("Unexpected reader output"));
      const comma = out.indexOf(",");
      resolve(comma >= 0 ? out.slice(comma + 1) : out);
    };
    r.readAsDataURL(file);
  });
}

export function IconUploadButton({
  onUploaded,
  disabled,
}: {
  onUploaded: (uri: string) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError(`File is ${(file.size / 1024).toFixed(0)} KB — max 1000 KB.`);
      return;
    }
    setBusy(true);
    try {
      const dataBase64 = await fileToBase64(file);
      const { uri } = await uploadIconToPinata({
        data: { name: file.name, contentType: file.type, dataBase64 },
      });
      onUploaded(uri);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-1">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        className="w-full"
      >
        {busy ? (
          <>
            <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
            Pinning to IPFS…
          </>
        ) : (
          <>
            <Upload className="h-3.5 w-3.5 mr-2" />
            Upload to IPFS (Pinata)
          </>
        )}
      </Button>
      <p className="text-[11px] text-muted-foreground">
        PNG / JPG / GIF / WebP / SVG · max 1 MB · pinned to IPFS, served via our gateway.
      </p>
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
