import { useEffect, useState } from "react";
import type { Drawer } from "../../gadget/shoppingList";

export function useDrawer() {
  const [drawer, setDrawer] = useState<Drawer>();
  useEffect(() => void window.openohm.drawer().then(setDrawer), []);
  return [drawer, setDrawer] as const;
}
