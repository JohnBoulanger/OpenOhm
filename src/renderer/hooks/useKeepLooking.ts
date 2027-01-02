import { useEffect, useEffectEvent } from "react";

export function useKeepLooking<Found>(look: () => Promise<Found>, tell: (found: Found) => void) {
  const lookNow = useEffectEvent(look);
  const tellNow = useEffectEvent(tell);

  useEffect(() => {
    let closed = false;
    let next: ReturnType<typeof setTimeout>;
    async function lookAgain() {
      const found = await lookNow();
      if (closed) return;
      tellNow(found);
      next = setTimeout(() => void lookAgain(), 2000);
    }
    void lookAgain();
    return () => {
      closed = true;
      clearTimeout(next);
    };
  }, []);
}
