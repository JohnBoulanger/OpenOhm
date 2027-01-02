import { useEffect, useState } from "react";
import { Group } from "three";
import type { Gadget } from "../../gadget/gadget";
import { colourOf, pieceObject } from "../gadget/scene";
import { still } from "../parts/still";

export function useCasePicture(gadget: Gadget) {
  const [picture, setPicture] = useState("");
  useEffect(() => {
    let closed = false;
    void window.openohm.drawGadget(gadget).then((drawn) => {
      if (closed) return;
      if ("problems" in drawn) return setPicture("");
      const { shell, lid, colour } = drawn.case;
      const pieces = [shell, lid].map((piece) => pieceObject(piece, colourOf(`--case-${colour}`)));
      setPicture(still(new Group().add(...pieces)));
    });
    return () => {
      closed = true;
    };
  }, [gadget]);
  return picture;
}
