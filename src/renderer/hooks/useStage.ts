import { useEffect, useRef, useState } from "react";
import type { Gadget } from "../../gadget/gadget";
import type { Drawing } from "../../preload";
import { openStage, type View } from "../gadget/scene";

type Stage = ReturnType<typeof openStage>;

function tryToOpen(...on: Parameters<typeof openStage>) {
  try {
    return openStage(...on);
  } catch {
    return "no 3D";
  }
}

export function useStage(
  gadget: Gadget,
  pictures: Record<string, Uint8Array>,
  { apart, dark }: View,
) {
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLUListElement>(null);
  const [openings, setOpenings] = useState(0);
  const [opened, setOpened] = useState<Stage | "no 3D">();
  const [drawing, setDrawing] = useState<Drawing>();
  const [problems, setProblems] = useState<string[]>([]);
  const [drawnOn, setDrawnOn] = useState<Stage>();
  const stage = opened === "no 3D" ? undefined : opened;

  useEffect(() => {
    const now = tryToOpen(box.current!, labels.current!, () => setOpenings((n) => n + 1));
    setOpened(now);
    return () => {
      if (now !== "no 3D") now.close();
    };
  }, [openings]);

  useEffect(() => stage?.look({ apart, dark }), [stage, apart, dark]);

  useEffect(() => {
    let closed = false;
    async function draw(on: Stage) {
      const drawn = await window.openohm.drawGadget(gadget);
      if (closed) return;
      if ("problems" in drawn) return setProblems(drawn.problems);
      setProblems([]);
      setDrawing(drawn);
      await on.show(drawn, pictures);
      if (!closed) setDrawnOn(on);
    }
    if (stage) void draw(stage);
    return () => {
      closed = true;
    };
  }, [stage, gadget, pictures]);

  return {
    box,
    labels,
    drawing,
    problems,
    cannotDraw: opened === "no 3D",
    isBusy: !!stage && stage !== drawnOn && problems.length === 0,
  };
}
