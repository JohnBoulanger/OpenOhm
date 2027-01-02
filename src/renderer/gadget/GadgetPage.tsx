import { useState, type ReactNode } from "react";
import type { OpenedGadget } from "../../preload";
import { Parts } from "../parts/Parts";
import { Stage } from "./Stage";
import { Steps, type Step } from "./Steps";
import { Bar, Workbench } from "./Workbench";

export type Talk = { request: string; says: string[] };

type Props = {
  lead: ReactNode;
  opened: OpenedGadget;
  talk: Talk | undefined;
  onChange: (opened: OpenedGadget) => void;
};

export function GadgetPage({ lead, opened, talk, onChange }: Props) {
  const [step, setStep] = useState<Step>("Design");

  if ("problems" in opened)
    return (
      <Workbench
        bar={<Bar lead={lead} name={opened.id} />}
        chat={
          <div className="oo-problem" role="alert">
            <div>
              <b>OpenOhm can’t open this gadget</b>
              {opened.problems.map((problem) => (
                <p key={problem}>{problem}</p>
              ))}
            </div>
          </div>
        }
      />
    );

  const { gadget, id } = opened;
  const bar = (
    <Bar lead={lead} name={gadget.name}>
      <Steps at={step} onPick={setStep} />
    </Bar>
  );

  if (step === "Parts")
    return (
      <>
        {bar}
        <Parts
          id={id}
          gadget={gadget}
          onChange={(changed) => onChange({ ...opened, gadget: changed })}
        />
      </>
    );

  return (
    <Workbench
      bar={bar}
      chat={
        talk ? (
          <>
            <p className="oo-you">{talk.request}</p>
            {talk.says.map((words) => (
              <p key={words}>{words}</p>
            ))}
          </>
        ) : (
          <p>{gadget.about}</p>
        )
      }
    >
      <Stage gadget={gadget} pictures={opened.pictures} />
    </Workbench>
  );
}
