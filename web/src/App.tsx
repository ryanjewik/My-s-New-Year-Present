import { useEffect, useState } from "react";
import { Outlet } from "react-router";
import { isDemo, neon } from "./lib/neon";
import { listenForTaps } from "./lib/sounds";
import { Loading } from "./pages/Loading";
import { Login } from "./pages/Login";
import { Uploads } from "./pages/Uploads";

/** Shows the current page once someone is signed in. The pages are listed in main.tsx. */
export function App() {
  // undefined = still checking
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    neon?.auth.getSession().then(
      ({ data }) => setSignedIn(data.session !== null),
      () => setSignedIn(false),
    );
  }, []);

  useEffect(listenForTaps, []);

  if (!neon && !isDemo) {
    return <p className="notice">This site isn't connected to its database yet.</p>;
  }
  if (neon && signedIn === undefined) return <Loading starting />;
  if (neon && !signedIn) return <Login onSignedIn={() => setSignedIn(true)} />;
  return (
    <>
      <Outlet />
      <Uploads />
    </>
  );
}
