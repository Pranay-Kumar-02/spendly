import "@fontsource-variable/anek-latin";
import "./styles.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App.jsx";
import { store } from "./data/index.js";
import { applyLook } from "./look.js";
import { startMotion } from "./ui/motion.js";
import { startWorker } from "./worker.js";

applyLook();
store.start();
createRoot(document.getElementById("root")).render(<BrowserRouter><App /></BrowserRouter>);
(window.requestIdleCallback || setTimeout)(() => { startMotion(); startWorker(); });
