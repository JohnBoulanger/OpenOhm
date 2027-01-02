type CordProps = { path: string; on?: boolean; width?: number };

export function Cord({ path, on = false, width = 7 }: CordProps) {
  return (
    <>
      <path
        d={path}
        stroke={on ? "var(--on)" : "var(--ink)"}
        strokeWidth={width}
        strokeLinecap="round"
      />
      <path
        d={path}
        stroke="var(--paper)"
        strokeOpacity={on ? 0.5 : 0.24}
        strokeWidth={width * 0.2}
        strokeLinecap="round"
        transform={`translate(${width * -0.13} ${width * -0.15})`}
      />
    </>
  );
}

export function Plug({ transform, mains = false }: { transform: string; mains?: boolean }) {
  return (
    <g transform={transform}>
      <g fill="var(--ink)">
        <rect x="-1" y="-4.5" width="3.4" height="9" rx="1.5" />
        <rect x="4" y="-5.5" width="3.4" height="11" rx="1.5" />
        <rect x="9" y="-6.5" width="3.4" height="13" rx="1.5" />
        <rect y="-3" width="14" height="6" />
        <rect x="13.6" y="-8.5" width="19" height="17" rx="5" />
      </g>
      <rect
        x="17"
        y="-5.6"
        width="11"
        height="1.8"
        rx="0.9"
        fill="var(--paper)"
        fillOpacity="0.28"
      />
      <rect x="32.6" y="-5.5" width="4.6" height="11" rx="1.2" fill="var(--steel)" />
      {mains && <path d="M37 -5h9v2.6h-9zM37 2.4h9v2.6h-9z" fill="var(--steel)" />}
    </g>
  );
}
