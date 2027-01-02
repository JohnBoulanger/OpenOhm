import { library } from "../../gadget/parts";
import { CablePicture } from "./CablePicture";

export function PartPicture({ id }: { id: string }) {
  const { millimetres, plugs } = library[id]!;
  const { width, depth } = millimetres;
  const isCable = (width.value ?? 0) > 20 * (depth.value ?? Infinity);
  return isCable ? <CablePicture plugs={Object.keys(plugs).length} /> : null;
}
