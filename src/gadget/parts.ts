import sizes from "../../parts/plugs/sizes.json";
import { partSchema, plugSizesSchema, type Part } from "./part";

const files = import.meta.glob("../../parts/*.json", { eager: true, import: "default" });

export const library: Partial<Record<string, Part>> = Object.fromEntries(
  Object.entries(files).map(([file, part]) => [
    file.replace(/^.*\/|\.json$/g, ""),
    partSchema.parse(part),
  ]),
);

export const plugSizes = plugSizesSchema.parse(sizes);
