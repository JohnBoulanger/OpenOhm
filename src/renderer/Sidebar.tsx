import { Icon } from "./ui/Icon";
import { Logo } from "./ui/Logo";

export function Sidebar({ isOn, onHide }: { isOn: boolean; onHide: () => void }) {
  return (
    <aside className="oo-sidebar" aria-label="Sidebar">
      <div className="sidebar-top">
        <button
          type="button"
          className="oo-icon-button"
          aria-label="Hide the sidebar"
          onClick={onHide}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      <div className="sidebar-logo">
        <Logo height={44} />
      </div>
      <nav aria-label="Main">
        <a className="oo-nav" aria-current="page">
          <Icon name="plus" />
          New gadget
        </a>
      </nav>
      <section className="sidebar-bench">
        <h2>On the bench</h2>
        <p>Your gadgets will wait here.</p>
      </section>
      <div className="sidebar-ai">
        {isOn ? (
          <span className="oo-status">
            <i className="oo-lamp" />
            Claude is on
          </span>
        ) : (
          "No AI plugged in"
        )}
      </div>
    </aside>
  );
}
