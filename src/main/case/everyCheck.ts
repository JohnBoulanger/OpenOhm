import { checkGadget } from "../../gadget/check";
import type { Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import { makeCase } from "./case";
import { checkCase } from "./check";

export async function everyCheck(
  gadget: Gadget,
  library: Partial<Record<string, Part>>,
  plugSizes: PlugSizes,
) {
  const problems = checkGadget(gadget, library);
  const drawn = await makeCase(gadget, library, plugSizes);
  if ("problems" in drawn) return [...problems, ...drawn.problems];
  const fit = await checkCase(gadget, library, plugSizes, drawn.made);
  return [...problems, ...fit.problems, ...fit.unmeasured];
}
