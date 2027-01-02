import { useEffect, useState } from "react";

export function useAI() {
  const [ai, setAI] = useState<"first-time" | "none" | "claude">();

  useEffect(() => {
    let closed = false;
    async function open() {
      const saved = await window.openohm.savedAI();
      if (closed) return;
      setAI(saved);
      if (saved !== "claude") return;
      const claude = await window.openohm.lookForClaude();
      if (!closed && claude !== "ready") setAI("none");
    }
    void open();
    return () => {
      closed = true;
    };
  }, []);

  return [ai, setAI] as const;
}
