import logo from "./logo/logo.svg";
import logoDark from "./logo/logo-dark.svg";
import asleep from "./logo/symbol-asleep.svg";
import asleepDark from "./logo/symbol-asleep-dark.svg";
import awake from "./logo/symbol.svg";
import awakeDark from "./logo/symbol-dark.svg";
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

export function Bulb({ lit, height }: { lit: boolean; height: number }) {
  return lit ? (
    <Mark light={awake} dark={awakeDark} alt="The OpenOhm bulb, lit and awake" height={height} />
  ) : (
    <Mark light={asleep} dark={asleepDark} alt="The OpenOhm bulb, asleep" height={height} />
  );
}
