import { useEffect, useState } from "react";
import type { SavedGadget } from "../../preload";

export function useSavedGadgets() {
  const [saved, setSaved] = useState<SavedGadget[]>([]);
  const look = () => window.openohm.savedGadgets().then(setSaved);
  useEffect(() => void window.openohm.savedGadgets().then(setSaved), []);
  return [saved, look] as const;
}
