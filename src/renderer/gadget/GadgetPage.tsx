import type { ReactNode } from "react";
import type { OpenedGadget } from "../../preload";
import "./GadgetPage.css";

export function GadgetPage({ lead, opened }: { lead: ReactNode; opened: OpenedGadget }) {
  const gadget = "gadget" in opened ? opened.gadget : undefined;

  return (
    <div className="gadget-page oo-stage">
      <header className="app-bar">
        {lead}
        <h1>{gadget?.name ?? opened.id}</h1>
      </header>
      <main className="gadget-stage">
        {gadget && (
          <ul className="gadget-parts oo-panel" aria-label="Parts">
            {Object.entries(gadget.parts).map(([id, { name, does }]) => (
              <li key={id}>
                <b>{name}</b>
                <span className="oo-soft">{does}</span>
              </li>
            ))}
          </ul>
        )}
      </main>
      <aside className="gadget-chat oo-panel" aria-label="Chat">
        <div className="oo-chat">
          {"problems" in opened ? (
            <div className="oo-problem" role="alert">
              <div>
                <b>OpenOhm can’t open this gadget</b>
                {opened.problems.map((problem) => (
                  <p key={problem}>{problem}</p>
                ))}
              </div>
            </div>
          ) : (
            <p>{opened.gadget.about}</p>
          )}
        </div>
      </aside>
    </div>
  );
}
