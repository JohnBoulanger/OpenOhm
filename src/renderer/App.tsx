import { useState } from "react";
import { Home } from "./home/Home";
import { useAI } from "./hooks/useAI";
import { PlugIn } from "./plug-in/PlugIn";
import { Sidebar } from "./Sidebar";
import { Icon } from "./ui/Icon";
import { SmallSymbol } from "./ui/Logo";
import "./App.css";

export function App() {
  const [ai, setAI] = useAI();
  const [pluggingIn, setPluggingIn] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => matchMedia("(min-width: 1280px)").matches);

  if (!ai) return <div className="app" />;

  if (ai === "first-time" || pluggingIn)
    return (
      <PlugIn
        onLeave={(chosen) => {
          setAI(chosen);
          setPluggingIn(false);
        }}
      />
    );

  const isOn = ai === "claude";

  return (
    <div className="app">
      {sidebarOpen && <Sidebar isOn={isOn} onHide={() => setSidebarOpen(false)} />}
      <div className={sidebarOpen ? "app-page beside" : "app-page"}>
        {!sidebarOpen && (
          <header className="app-bar">
            <button
              type="button"
              className="oo-icon-button"
              aria-label="Show the sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              <Icon name="sidebar" />
            </button>
            <SmallSymbol height={28} />
          </header>
        )}
        <Home isOn={isOn} onPlugIn={() => setPluggingIn(true)} />
      </div>
    </div>
  );
}
