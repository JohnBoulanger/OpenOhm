import { useState, type ReactNode } from "react";
import type { Claude } from "../../preload";
import { useKeepLooking } from "../hooks/useKeepLooking";
import { Icon } from "../ui/Icon";

type StepProps = { mark: ReactNode; isDone?: boolean; title: string; children: ReactNode };

function Step({ mark, isDone = false, title, children }: StepProps) {
  return (
    <li>
      <span className={isDone ? "oo-number done" : "oo-number"}>{mark}</span>
      <span>
        <b>{title}</b>
        <span className="oo-soft">{children}</span>
      </span>
    </li>
  );
}

export function GetClaudeCode({ onBack, onReady }: { onBack: () => void; onReady: () => void }) {
  const [isInstalled, setIsInstalled] = useState(false);

  function tell(claude: Claude) {
    if (claude === "ready") onReady();
    else setIsInstalled(claude === "signed-out");
  }

  useKeepLooking(window.openohm.plugInClaude, tell);

  return (
    <>
      <button type="button" className="plug-in-back" onClick={onBack}>
        <Icon name="left" size={17} weight={2.4} />
        Back
      </button>
      <h1>First, get Claude Code</h1>
      <p className="lead-in">
        It’s free to install and needs a paid Claude plan. You sign in there, never in OpenOhm.
      </p>
      <div className="plug-in-card">
        <ol>
          <Step
            mark={isInstalled ? <Icon name="check" size={18} weight={2.6} /> : "1"}
            isDone={isInstalled}
            title="Install it"
          >
            Their website shows you how
          </Step>
          <Step mark="2" title="Open it and sign in">
            Type “claude” in the same window
          </Step>
          <Step mark="3" title="Come back here">
            I’ll spot it by myself
          </Step>
        </ol>
        <button
          type="button"
          className={isInstalled ? "oo-button quiet" : "oo-button"}
          onClick={() => void window.openohm.getClaudeCode()}
        >
          <Icon name="download" />
          Get Claude Code
        </button>
        <footer>
          <span className="oo-soft" role="status">
            {isInstalled ? "Found it. Now sign in to it." : "Nothing found yet"}
          </span>
          <button
            type="button"
            className="oo-button quiet"
            onClick={() => void window.openohm.plugInClaude().then(tell)}
          >
            Look again
          </button>
        </footer>
      </div>
    </>
  );
}
