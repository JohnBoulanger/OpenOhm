import { useState, type ReactNode } from "react";
import type { OpenedGadget } from "../../preload";
import { Parts } from "../parts/Parts";
import { Steps, type Step } from "./Steps";
import "./GadgetPage.css";

type Props = {
  lead: ReactNode;
  opened: OpenedGadget;
  onChange: (opened: OpenedGadget) => void;
};

export function GadgetPage({ lead, opened, onChange }: Props) {
  const [step, setStep] = useState<Step>("Design");
  const gadget = "gadget" in opened ? opened.gadget : undefined;

  const bar = (
    <header className="app-bar">
      {lead}
      <h1>{gadget?.name ?? opened.id}</h1>
      {gadget && <Steps at={step} onPick={setStep} />}
    </header>
  );

  if (gadget && step === "Parts")
    return (
      <>
        {bar}
        <Parts
          id={opened.id}
          gadget={gadget}
          onChange={(changed) => onChange({ ...opened, gadget: changed })}
        />
      </>
    );

  return (
    <div className="gadget-page oo-stage">
      {bar}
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
