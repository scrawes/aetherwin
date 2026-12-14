import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { OverlayHudWindow } from "./components/OverlayHud";
import "./index.css";

const isOverlayWindow =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("window") === "overlay";

if (isOverlayWindow) {
  document.documentElement.classList.add("is-overlay");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{isOverlayWindow ? <OverlayHudWindow /> : <App />}</React.StrictMode>
);
