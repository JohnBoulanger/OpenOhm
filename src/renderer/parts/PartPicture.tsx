import type { Shape } from "../../gadget/part";
import { library } from "../../gadget/parts";
import { usePartPicture } from "../hooks/usePartPicture";
import { CablePicture } from "./CablePicture";

function Still({ id, model }: { id: string; model: Shape[] }) {
  const picture = usePartPicture(id, model);
  return picture && <img src={picture} alt="" />;
}

export function PartPicture({ id }: { id: string }) {
  const { millimetres, model, plugs } = library[id]!;
  const { width, depth } = millimetres;
  const isCable = (width.value ?? 0) > 20 * (depth.value ?? Infinity);
  if (isCable) return <CablePicture plugs={Object.keys(plugs).length} />;
  return Array.isArray(model) ? <Still id={id} model={model} /> : null;
}
