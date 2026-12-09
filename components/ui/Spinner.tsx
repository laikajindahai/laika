import { Loader2 } from "lucide-react";

export default function Spinner({ label = "Loading" }: { label?: string }) {
  return <Loader2 role="status" aria-label={label} size={20} strokeWidth={1.75} className="animate-spin" />;
}
