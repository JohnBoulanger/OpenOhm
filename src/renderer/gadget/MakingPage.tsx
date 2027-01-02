import type { ReactNode } from "react";
import type { NewGadget } from "../hooks/useNewGadget";
import { Icon } from "../ui/Icon";
import { Bulb } from "../ui/Logo";
import { Bar, PartsList, Workbench } from "./Workbench";

const steps = [
  { stage: "parts", now: "Picking the parts", done: "Parts picked" },
  { stage: "case", now: "Drawing the case", done: "Case drawn" },
  { stage: "checks", now: "Checking it works", done: "It works" },
] as const;

type Props = {
  lead: ReactNode;
  making: NewGadget;
  onStop: () => void;
  onMake: (request: string) => void;
  onLeave: () => void;
};

function Steps({ stage, onStop }: { stage: string; onStop: () => void }) {
  const at = steps.findIndex((step) => step.stage === stage);
  return (
    <div className="making-bar oo-panel">
      <ol className="making-steps" aria-label="Progress">
        {steps.map(({ stage, now, done }, index) => (
          <li key={stage} aria-current={index === at ? "step" : undefined}>
            {index < at ? <Icon name="check" weight={2.4} /> : <i aria-hidden="true" />}
            {index < at ? done : now}
          </li>
        ))}
      </ol>
      <button type="button" className="oo-button quiet" onClick={onStop}>
        Stop
      </button>
    </div>
  );
}

type Trouble = Exclude<NonNullable<NewGadget["end"]>, { cannot: string }>;

function explain(end: Trouble) {
  if ("stopped" in end) return { title: "Claude stopped answering", reason: end.stopped };
  if ("broke" in end) return { title: "Something went wrong in OpenOhm", reason: end.broke };
  return {
    title: "I couldn’t get this one to work",
    reason:
      "It never passed every check, so I didn’t save it. Try again, or ask for something a little simpler.",
  };
}

function Ending({ making: { request, end }, onMake, onLeave }: Omit<Props, "lead" | "onStop">) {
  if (!end) return null;
  const another = (
    <button type="button" className="oo-button quiet" onClick={onLeave}>
      Try another idea
    </button>
  );

  if ("cannot" in end)
    return (
      <>
        <p>{end.cannot}</p>
        {end.instead.length > 0 && <p>I can make one of these instead.</p>}
        <div className="making-choices">
          {end.instead.map((idea) => (
            <button
              key={idea}
              type="button"
              className="oo-button quiet"
              onClick={() => onMake(idea)}
            >
              {idea}
            </button>
          ))}
          {another}
        </div>
      </>
    );

  const { title, reason } = explain(end);
  return (
    <div className="oo-problem" role="alert">
      <div>
        <b>{title}</b>
        <p>{reason}</p>
      </div>
      <div>
        <button type="button" className="oo-button" onClick={() => onMake(request)}>
          Try again
        </button>
        {another}
      </div>
    </div>
  );
}

export function MakingPage({ lead, making, onStop, onMake, onLeave }: Props) {
  const { request, stage, end } = making;
  const gadget = "gadget" in stage ? stage.gadget : undefined;

  return (
    <Workbench
      bar={<Bar lead={lead} name={gadget?.name ?? "New gadget"} />}
      chat={
        <>
          <p className="oo-you">{request}</p>
          {"says" in stage && <p>{stage.says}</p>}
          {!end && stage.tries > 1 && (
            <p className="oo-soft">
              That didn’t pass the checks yet, so I’m changing it. This is try {stage.tries}.
            </p>
          )}
          <Ending making={making} onMake={onMake} onLeave={onLeave} />
        </>
      }
    >
      <div className="making-stage">
        {gadget ? <PartsList gadget={gadget} /> : <Bulb lit={!end} height={214} />}
        {!end && <Steps stage={stage.stage} onStop={onStop} />}
      </div>
    </Workbench>
  );
}
