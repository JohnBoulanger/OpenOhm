import { useEffect, useState } from "react";
import type { Gadget } from "../../gadget/gadget";
import type { Swaps } from "../../preload";

export function useSwaps(gadget: Gadget) {
  const [found, setFound] = useState<{ gadget: Gadget; swaps: Swaps }>();
  useEffect(() => {
    let closed = false;
    void window.openohm.swaps(gadget).then((swaps) => {
      if (!closed) setFound({ gadget, swaps });
    });
    return () => {
      closed = true;
    };
  }, [gadget]);
  return found?.gadget === gadget ? found.swaps : undefined;
}
