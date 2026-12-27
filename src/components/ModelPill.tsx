"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ModelSelection } from "@/lib/ai-config";

export function ModelPill() {
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/model")
      .then((r) => (r.ok ? (r.json() as Promise<ModelSelection>) : null))
      .then((s) => setName(s?.models[0]?.name ?? null))
      .catch(() => {});
  }, []);

  if (!name) return null;
  return (
    <Link
      href="/model"
      title="See why this AI model was chosen"
      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs text-muted-foreground hover:text-foreground transition-colors"
    >
      <span className="size-1.5 rounded-full bg-green-500 shrink-0" />
      {name}
    </Link>
  );
}
