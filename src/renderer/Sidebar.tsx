import type { SavedGadget } from "../preload";
import { Icon } from "./ui/Icon";
import { Logo } from "./ui/Logo";

type Props = {
  isOn: boolean;
  saved: SavedGadget[];
  at: string;
  isMaking: boolean;
  onHome: () => void;
  onMaking: () => void;
  onOpen: (id: string) => void;
  onHide: () => void;
};

export function Sidebar({ isOn, saved, at, isMaking, ...on }: Props) {
  return (
    <aside className="oo-sidebar" aria-label="Sidebar">
      <div className="sidebar-top">
        <button
          type="button"
          className="oo-icon-button"
          aria-label="Hide the sidebar"
          onClick={on.onHide}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      <div className="sidebar-logo">
        <Logo height={44} />
      </div>
      <nav aria-label="Main">
        <button
          type="button"
          className="oo-nav"
          aria-current={at === "home" ? "page" : undefined}
          onClick={on.onHome}
        >
          <Icon name="plus" />
          New gadget
        </button>
      </nav>
      <section className="sidebar-bench" aria-labelledby="bench">
        <h2 id="bench">On the bench</h2>
        {saved.length === 0 && !isMaking && <p>Your gadgets will wait here.</p>}
        <ul>
          {isMaking && (
            <li>
              <button
                type="button"
                className="oo-bench"
                aria-current={at === "making" ? "page" : undefined}
                onClick={on.onMaking}
              >
                <span>
                  <b>Your new gadget</b>
                  <span>Being designed</span>
                </span>
              </button>
            </li>
          )}
          {saved.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                className="oo-bench"
                aria-current={id === at ? "page" : undefined}
                onClick={() => on.onOpen(id)}
              >
                <b>{name}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {!isOn && <div className="sidebar-ai">No AI plugged in</div>}
    </aside>
  );
}
