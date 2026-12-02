import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";\nimport "./styles/lms-experience.css";

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(<App />);
