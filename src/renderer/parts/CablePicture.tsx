import { Cord, Plug } from "../ui/Wire";

const loop = "M92 92 C 128 92 150 92 166 66 C 184 36 136 22 132 54 C 128 88 160 64 196 62";

export function CablePicture({ plugs }: { plugs: number }) {
  return (
    <svg viewBox="0 0 288 148" width="100%" height="100%" fill="none" aria-hidden="true">
      <Cord path={loop} />
      {plugs > 0 && <Plug transform="translate(196 62)" />}
      {plugs > 0 && <Plug transform="translate(92 92) scale(-1 1)" />}
    </svg>
  );
}
