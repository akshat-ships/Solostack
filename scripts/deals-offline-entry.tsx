import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import { PreviewDesk } from "../src/app/deal-preview/preview-desk";

createRoot(document.getElementById("stackivo")!).render(
  <ThemeProvider attribute="class" defaultTheme="light" storageKey="stackivo-sample-theme">
    <PreviewDesk />
  </ThemeProvider>,
);
