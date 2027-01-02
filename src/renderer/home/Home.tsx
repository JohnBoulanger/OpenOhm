import { useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { SleepingBulb } from "../ui/Logo";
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

export function Home() {
  const [headline] = useState(() => headlines[Math.floor(Math.random() * headlines.length)]);
  const [request, setRequest] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  return (
    <main className="home-page">
      <div className="home-ask">
        <svg className="home-wire" aria-hidden="true" width="860" height="420" fill="none">
          <Cord path="M-1400 706 L-250 706 C -130 706 -110 680 -110 600 L -110 470 C -110 420 -104 400 -84 384" />
          <Plug transform="translate(-84 384) rotate(-38)" />
        </svg>
        <div className="oo-greeting">
          <h1>{headline}</h1>
          <SleepingBulb height={214} />
        </div>
        <div className="oo-prompt">
          <label>
            <span className="oo-hidden">Describe your gadget</span>
            <textarea
              ref={box}
              placeholder={ideas[0]?.request}
              value={request}
              onChange={(event) => setRequest(event.target.value)}
            />
          </label>
          <div>
            <button type="button" className="oo-icon-button send" aria-label="Start" disabled>
              <Icon name="send" size={28} weight={2.2} />
            </button>
          </div>
        </div>
      </div>
      <div className="oo-chips">
        {ideas.map((idea) => (
          <button
            key={idea.name}
            type="button"
            onClick={() => {
              setRequest(idea.request);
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
