import { useEffect, useState } from "react";
import type { Shape } from "../../gadget/part";
import { partObject } from "../gadget/partObject";
import { still } from "../parts/still";

const drawn = new Map<string, string>();

export function usePartPicture(id: string, model: Shape[]) {
  const [, setDrawn] = useState(drawn.has(id));
  useEffect(() => {
    if (drawn.has(id)) return;
    const next = requestAnimationFrame(() => {
      drawn.set(id, still(partObject(model)));
      setDrawn(true);
    });
    return () => cancelAnimationFrame(next);
  }, [id, model]);
  return drawn.get(id);
}
