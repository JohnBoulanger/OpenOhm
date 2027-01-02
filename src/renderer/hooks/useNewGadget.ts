import { useEffect, useState } from "react";
import type { DesignEnd, DesignStage } from "../../preload";

export type NewGadget = {
  request: string;
  stage: DesignStage;
  end?: Exclude<DesignEnd, { id: string } | { cancelled: true }>;
};

export function useNewGadget() {
  const [making, setMaking] = useState<NewGadget>();

  useEffect(
    () => window.openohm.onDesigning((stage) => setMaking((one) => one && { ...one, stage })),
    [],
  );

  async function make(request: string) {
    setMaking({ request, stage: { stage: "parts", tries: 1 } });
    const end = await window.openohm.designGadget(request);
    if (!("id" in end || "cancelled" in end)) setMaking((one) => one && { ...one, end });
    return end;
  }

  return { making, make, forget: () => setMaking(undefined) };
}
