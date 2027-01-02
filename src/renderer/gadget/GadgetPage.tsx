import type { ReactNode } from "react";
import type { OpenedGadget } from "../../preload";
import { Stage } from "./Stage";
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
        {"gadget" in opened && <Stage gadget={opened.gadget} pictures={opened.pictures} />}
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
