import { useState } from "react";
import type { Claude } from "../../preload";
import { useKeepLooking } from "../hooks/useKeepLooking";
import { Icon } from "../ui/Icon";
import { Bulb } from "../ui/Logo";
import { Cord, Plug } from "../ui/Wire";
import { GetClaudeCode } from "./GetClaudeCode";
import "./PlugIn.css";

const socket = (
  <span className="oo-socket" aria-hidden="true">
    <i />
    <i />
  </span>
);

const about: Record<Claude, string> = {
  missing: "Needs Claude Code, which isn’t here yet",
  "signed-out": "Claude Code is here, but not signed in",
  ready: "Uses Claude Code on this computer",
};

const ends = { pick: [518, 418], get: [500, 330], on: [628, 216] } as const;

function Wire({ step }: { step: keyof typeof ends }) {
  const [x, y] = ends[step];
  const isOn = step === "on";
  return (
    <svg className="plug-in-wire" aria-hidden="true" width="1240" height="760" fill="none">
      <Cord path={`M362 568 C 470 568 400 ${y} ${x} ${y}`} width={10} on={isOn} />
      <g fill="var(--ink)">
        <rect x="349.5" y="559.5" width="4.5" height="17" rx="2" />
        <rect x="356" y="561" width="4.5" height="14" rx="2" />
      </g>
      {isOn ? (
        <>
          <g fill="var(--ink)">
            <rect x="626" y="208" width="5" height="16" rx="2" />
            <rect x="633" y="206" width="5" height="20" rx="2" />
            <rect x="630" y="211" width="20" height="10" />
            <circle cx="665" cy="216" r="25" />
          </g>
          <circle cx="665" cy="216" r="17.5" stroke="var(--paper)" strokeOpacity="0.2" />
          <circle cx="665" cy="216" r="4.5" fill="var(--on)" />
        </>
      ) : (
        <Plug mains transform={`translate(${x} ${y}) scale(1.7)`} />
      )}
    </svg>
  );
}

function PickAI({ onClaude, onLookAround }: { onClaude: () => void; onLookAround: () => void }) {
  const [claude, setClaude] = useState<Claude>();
  useKeepLooking(window.openohm.lookForClaude, setClaude);

  return (
    <>
      <h1>Plug in your AI</h1>
      <p className="lead-in">OpenOhm is free and runs on the AI you already have.</p>
      <button type="button" className="oo-plug-in" onClick={onClaude}>
        {socket}
        <span className="words">
          <b>Claude</b>
          <span className="oo-soft">{about[claude ?? "ready"]}</span>
        </span>
        {claude === "ready" && (
          <span className="plug-in-ready">
            <Icon name="check" size={16} weight={2.8} />
            Ready
          </span>
        )}
        <Icon name="right" weight={2.2} />
      </button>
      <button type="button" className="plug-in-skip" onClick={onLookAround}>
        No AI yet? Look around first
        <Icon name="right" size={17} weight={2.4} />
      </button>
    </>
  );
}

export function PlugIn({ onLeave }: { onLeave: (ai: "claude" | "none") => void }) {
  const [step, setStep] = useState<keyof typeof ends>("pick");

  async function plugInClaude() {
    setStep((await window.openohm.plugInClaude()) === "ready" ? "on" : "get");
  }

  async function lookAround() {
    await window.openohm.lookAround();
    onLeave("none");
  }

  return (
    <div className="plug-in oo-stage">
      <main className="plug-in-scene">
        <Wire step={step} />
        <div className="plug-in-bulb">
          <Bulb lit={step === "on"} height={400} />
        </div>
        <div className="plug-in-words" aria-live="polite">
          {step === "pick" && (
            <PickAI onClaude={() => void plugInClaude()} onLookAround={() => void lookAround()} />
          )}
          {step === "get" && (
            <GetClaudeCode onBack={() => setStep("pick")} onReady={() => setStep("on")} />
          )}
          {step === "on" && (
            <div className="plug-in-on">
              <div className="oo-plug-in">
                {socket}
                <b className="words">Claude</b>
                <span className="oo-tick">
                  <Icon name="check" size={18} weight={2.6} />
                  On
                </span>
              </div>
              <h1>And we’re on.</h1>
              <p className="lead-in">Claude is ready to help.</p>
              <button type="button" className="oo-button" onClick={() => onLeave("claude")}>
                Make my first gadget
                <Icon name="right" size={19} weight={2.4} />
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
