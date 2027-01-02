import { Icon } from "../ui/Icon";

const steps = ["Design", "Parts"] as const;
export type Step = (typeof steps)[number];

export function Steps({ at, onPick }: { at: Step; onPick: (step: Step) => void }) {
  return (
    <nav className="oo-steps" aria-label="Steps of this gadget">
      {steps.map((step, index) => (
        <button
          key={step}
          type="button"
          aria-current={step === at ? "step" : undefined}
          onClick={() => onPick(step)}
        >
          {index < steps.indexOf(at) ? (
            <Icon name="check" size={15} weight={2.6} />
          ) : (
            <i className={step === at ? "oo-lamp" : "oo-lamp off"} aria-hidden="true" />
          )}
          {step}
        </button>
      ))}
    </nav>
  );
}
