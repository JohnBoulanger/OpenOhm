import { useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { Bulb } from "../ui/Logo";
import { Cord, Plug } from "../ui/Wire";
import { ideas } from "./ideas";
import "./Home.css";

const headlines = [
  "What should\nwe build?",
  "What does\nyour desk need?",
  "Got a gadget\nin mind?",
  "Let’s make\nsomething blink.",
  "Bright ideas\ngo here.",
  "What’s missing\non your shelf?",
  "What would\nmake you smile?",
  "Something for\nthe kitchen?",
  "What should\nlight up today?",
  "Back for\nanother one?",
];

type Props = {
  isOn: boolean;
  isMaking: boolean;
  request: string;
  onRequest: (request: string) => void;
  onStart: (request: string) => void;
  onPlugIn: () => void;
};

export function Home({ isOn, isMaking, request, onRequest, onStart, onPlugIn }: Props) {
  const [line, setLine] = useState(() => Math.floor(Math.random() * headlines.length));
  const box = useRef<HTMLTextAreaElement>(null);
  const canStart = isOn && !isMaking && request.trim() !== "";

  return (
    <main className="home-page">
      <div className="home-ask">
        <svg className="home-wire" aria-hidden="true" width="860" height="420" fill="none">
          {isOn ? (
            <>
              <Cord
                on
                path="M-1400 706 L-250 706 C -130 706 -96 660 -96 560 L -96 440 C -96 372 -80 342 -40 342"
              />
              <Plug transform="translate(-40 342)" />
            </>
          ) : (
            <>
              <Cord path="M-1400 706 L-250 706 C -130 706 -110 680 -110 600 L -110 470 C -110 420 -104 400 -84 384" />
              <Plug transform="translate(-84 384) rotate(-38)" />
            </>
          )}
        </svg>
        <div className="oo-greeting">
          <h1 key={line}>{headlines[line]}</h1>
          {isOn ? (
            <button
              type="button"
              aria-label="Say something else"
              onClick={() => setLine((line + 1) % headlines.length)}
            >
              <Bulb lit height={214} />
            </button>
          ) : (
            <Bulb lit={false} height={214} />
          )}
        </div>
        <form
          className="oo-prompt"
          onSubmit={(event) => {
            event.preventDefault();
            if (canStart) onStart(request.trim());
          }}
        >
          <label>
            <span className="oo-hidden">Describe your gadget</span>
            <textarea
              ref={box}
              placeholder={ideas[0]?.request}
              value={request}
              onChange={(event) => onRequest(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing)
                  return;
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }}
            />
          </label>
          <div>
            {isOn ? (
              <span className="home-ai">
                <Icon name="plug" />
                {isMaking ? "Claude is still making your last one" : "Claude"}
              </span>
            ) : (
              <button type="button" className="oo-button quiet" onClick={onPlugIn}>
                Plug in your AI
              </button>
            )}
            <button
              type="submit"
              className="oo-icon-button send"
              aria-label="Start"
              disabled={!canStart}
            >
              <Icon name="send" size={28} weight={2.2} />
            </button>
          </div>
        </form>
      </div>
      <div className="oo-chips">
        {ideas.map((idea) => (
          <button
            key={idea.name}
            type="button"
            onClick={() => {
              onRequest(idea.request);
              box.current?.focus();
            }}
          >
            <img src={idea.picture} alt="" />
            {idea.name}
          </button>
        ))}
      </div>
    </main>
  );
}
