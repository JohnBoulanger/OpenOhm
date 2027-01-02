import { useSyncExternalStore } from "react";

const night = matchMedia("(prefers-color-scheme: dark)");

function follow(tell: () => void) {
  night.addEventListener("change", tell);
  return () => night.removeEventListener("change", tell);
}

export const useLightsOff = () => useSyncExternalStore(follow, () => night.matches);
