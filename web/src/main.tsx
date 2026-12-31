import "@fontsource/mali/600.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/800.css";
import "@fontsource/caveat/600.css";
// Extra weights for scrapbook text. Browsers only fetch the ones a page uses.
import "@fontsource/caveat/400.css";
import "@fontsource/caveat/700.css";
import "@fontsource/mali/400.css";
import "@fontsource/mali/400-italic.css";
import "@fontsource/mali/700.css";
import "@fontsource/mali/700-italic.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/400-italic.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/700-italic.css";
import "./styles/app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate } from "react-router";
import { RouterProvider } from "react-router/dom";
import { App } from "./App";
import { BucketList } from "./pages/BucketList";
import { Home } from "./pages/Home";
import { Loading } from "./pages/Loading";

// Each page's code loads when it's needed, so the first one opens sooner
const pages = {
  wrapped: async () => ({ Component: (await import("./wrapped/Wrapped")).Wrapped }),
  timeline: async () => ({ Component: (await import("./pages/Timeline")).Timeline }),
  scrapbook: async () => ({ Component: (await import("./scrapbook/Scrapbook")).Scrapbook }),
};
// The rest follow once the browser has nothing better to do, so opening them is still instant
window.addEventListener("load", () => {
  const whenIdle = window.requestIdleCallback ?? ((start: () => void) => setTimeout(start, 1500));
  whenIdle(() => Object.values(pages).forEach((load) => void load().catch(() => {})));
});

// Pages have to be listed here, not inside App, for the animation between them to work.
const router = createBrowserRouter([
  {
    element: <App />,
    HydrateFallback: () => <Loading starting />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/wrapped", lazy: pages.wrapped },
      { path: "/timeline", lazy: pages.timeline },
      { path: "/scrapbook", lazy: pages.scrapbook },
      { path: "/bucket-list", element: <BucketList /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

// Lets the page animation run backwards on the way home, back button included
router.subscribe((_state, { viewTransitionOpts }) => {
  if (!viewTransitionOpts) return;
  const goingHome = viewTransitionOpts.nextLocation.pathname === "/";
  document.documentElement.dataset.direction = goingHome ? "back" : "forward";
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
