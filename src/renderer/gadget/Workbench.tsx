import type { ReactNode } from "react";
import type { Gadget } from "../../gadget/gadget";
import "./Workbench.css";

type BarProps = { lead: ReactNode; name: string; children?: ReactNode };

export const Bar = ({ lead, name, children }: BarProps) => (
  <header className="app-bar">
    {lead}
    <h1>{name}</h1>
    {children}
  </header>
);

type Props = { bar: ReactNode; chat: ReactNode; children?: ReactNode };

export function Workbench({ bar, chat, children }: Props) {
  return (
    <div className="gadget-page oo-stage">
      {bar}
      <main className="gadget-stage">{children}</main>
      <aside className="gadget-chat oo-panel" aria-label="Chat">
        <div className="oo-chat" aria-live="polite">
          {chat}
        </div>
      </aside>
    </div>
  );
}

export function PartsList({ gadget }: { gadget: Gadget }) {
  return (
    <ul className="gadget-parts oo-panel" aria-label="Parts">
      {Object.entries(gadget.parts).map(([id, { name, does }]) => (
        <li key={id}>
          <b>{name}</b>
          <span className="oo-soft">{does}</span>
        </li>
      ))}
    </ul>
  );
}
