import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { compose } from "./app/composition";
createRoot(document.getElementById("root")!).render(
  <App services={compose()} />,
);
