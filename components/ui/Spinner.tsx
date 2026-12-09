import { Loader2 } from "lucide-react";

export default function Spinner({ label = "Loading" }: { label?: string }) {
  return <Loader2 role="status" aria-label={label} size={16} strokeWidth={1.5} className="animate-spin" />;
}
