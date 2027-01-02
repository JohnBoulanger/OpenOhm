import type { Gadget } from "../../gadget/gadget";
import { useCasePicture } from "../hooks/useCasePicture";

export function CasePicture({ gadget }: { gadget: Gadget }) {
  const picture = useCasePicture(gadget);
  return picture && <img src={picture} alt="" />;
}
