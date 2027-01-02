import type { Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import type { Case } from "./case";
import { checkFit } from "./fits";
import { checkPrint } from "./printable";
import { kit, type Piece } from "./shapes";

export async function checkCase(
  gadget: Gadget,
  library: Partial<Record<string, Part>>,
  plugSizes: PlugSizes,
  { opens, shell, lid }: Case,
) {
  const k = await kit();
  const answer = (problems: string[], unmeasured: string[]) => ({
    passes: problems.length === 0 && unmeasured.length === 0,
    problems,
    unmeasured,
  });

  const open = (name: string, piece: Piece) => {
    try {
      const shape = k.solid(piece);
      return shape.isEmpty() ? [] : [{ name, shape }];
    } catch {
      return [];
    }
  };
  const [body, cover] = [open("the case", shell), open(`the ${opens} of the case`, lid)];
  if (!body[0] || !cover[0])
    return answer([], ["case: The case isn't a closed shape, so nothing in it could be measured."]);

  const plastic = [body[0], cover[0]];
  const fit = checkFit(gadget, library, plugSizes, plastic, k);
  const closes = body[0].shape.intersect(cover[0].shape).volume() < 0.01;
  return answer(
    [
      ...fit.problems,
      ...(closes ? [] : [`case: The case and its ${opens} run into each other.`]),
      ...checkPrint("The case", body[0].shape, opens, false, k),
      ...checkPrint(`The ${opens} of the case`, cover[0].shape, opens, true, k),
    ],
    [...new Set(fit.unmeasured)],
  );
}
