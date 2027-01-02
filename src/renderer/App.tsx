import { useState } from "react";
import { Home } from "./home/Home";
import { Sidebar } from "./Sidebar";
import { Icon } from "./ui/Icon";
import { SmallSymbol } from "./ui/Logo";
import "./App.css";

export function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() => matchMedia("(min-width: 1280px)").matches);

  return (
    <div className="app">
      {sidebarOpen && <Sidebar onHide={() => setSidebarOpen(false)} />}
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
        <Home />
      </div>
    </div>
  );
}
