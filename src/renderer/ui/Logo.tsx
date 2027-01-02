import logo from "./logo/logo.svg";
import logoDark from "./logo/logo-dark.svg";
import asleep from "./logo/symbol-asleep.svg";
import asleepDark from "./logo/symbol-asleep-dark.svg";
import symbol from "./logo/symbol-small.svg";
import symbolDark from "./logo/symbol-small-dark.svg";

type MarkProps = { light: string; dark: string; alt?: string; height: number };

function Mark({ light, dark, alt = "OpenOhm", height }: MarkProps) {
  return (
    <picture>
      <source srcSet={dark} media="(prefers-color-scheme: dark)" />
      <img src={light} alt={alt} height={height} />
    </picture>
  );
}

export function Logo({ height }: { height: number }) {
  return <Mark light={logo} dark={logoDark} height={height} />;
}

export function SmallSymbol({ height }: { height: number }) {
  return <Mark light={symbol} dark={symbolDark} height={height} />;
}

export function SleepingBulb({ height }: { height: number }) {
  return <Mark light={asleep} dark={asleepDark} alt="The OpenOhm bulb, asleep" height={height} />;
}
