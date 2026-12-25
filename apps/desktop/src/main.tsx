import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { initLanguage } from "./lib/language";
import "./styles.css";

initLanguage();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary scope="application">
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
