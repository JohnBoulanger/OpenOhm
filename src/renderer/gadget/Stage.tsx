import { useState } from "react";
import type { Gadget } from "../../gadget/gadget";
import { useLightsOff } from "../hooks/useLights";
import { useStage } from "../hooks/useStage";
import { Icon } from "../ui/Icon";
import "./Stage.css";

const none = {};

export function Stage({
  gadget,
  pictures = none,
}: {
  gadget: Gadget;
  pictures?: Record<string, Uint8Array>;
}) {
  const [apart, setApart] = useState(false);
  const lightsOff = useLightsOff();
  const { box, labels, drawing, problems, cannotDraw, isBusy } = useStage(gadget, pictures, {
    apart,
    dark: lightsOff,
  });
  const names = drawing?.case?.names;

  return (
    <div className="stage">
      <div
        ref={box}
        className="stage-picture"
        role="img"
        tabIndex={0}
        aria-label={`${gadget.name} in 3D. Turn it with the arrow keys.`}
        aria-busy={isBusy}
      />
      <ul ref={labels} className="stage-labels" aria-label="Parts" hidden>
        {names && (
          <>
            <li className="oo-label">
              <b>{names.shell}</b>
              <span>printed case</span>
            </li>
            <li className="oo-label">
              <b>{names.lid}</b>
            </li>
          </>
        )}
        {drawing?.things.map(({ name }, index) => (
          <li key={index} className="oo-label">
            <b>{name}</b>
          </li>
        ))}
      </ul>
      {(cannotDraw || problems.length > 0) && (
        <div className="oo-problem" role="alert">
          <div>
            <b>{cannotDraw ? "This computer can’t show 3D" : "This can’t be drawn yet"}</b>
            {cannotDraw && <p>Everything else still works.</p>}
            {problems.map((problem) => (
              <p key={problem}>{problem}</p>
            ))}
          </div>
        </div>
      )}
      {apart && drawing && drawing.notDrawn.length > 0 && (
        <p className="stage-also">Also needed: {drawing.notDrawn.join(", ")}</p>
      )}
      <div className="oo-viewbar" role="group" aria-label="View">
        <button type="button" aria-pressed={!apart} onClick={() => setApart(false)}>
          <Icon name="gadget" />
          Gadget
        </button>
        <button type="button" aria-pressed={apart} onClick={() => setApart(true)}>
          <Icon name="take-apart" />
          Take apart
        </button>
        <i />
        <button
          type="button"
          onClick={() => void window.openohm.setLights(lightsOff ? "on" : "off")}
        >
          <Icon name={lightsOff ? "sun" : "moon"} />
          {lightsOff ? "Lights on" : "Lights off"}
        </button>
      </div>
    </div>
  );
}
