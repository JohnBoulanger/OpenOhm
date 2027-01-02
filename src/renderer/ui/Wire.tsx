export function Cord({ path }: { path: string }) {
  return (
    <>
      <path d={path} stroke="var(--ink)" strokeWidth="7" strokeLinecap="round" />
      <path
        d={path}
        stroke="var(--paper)"
        strokeOpacity="0.24"
        strokeWidth="1.4"
        strokeLinecap="round"
        transform="translate(-0.9 -1.1)"
      />
    </>
  );
}

export function Plug({ transform }: { transform: string }) {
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
    </g>
  );
}
