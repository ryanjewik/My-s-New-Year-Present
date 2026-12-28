import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import { isDemo, neon } from "./lib/neon";
import { AddPhotos } from "./pages/AddPhotos";
import { BucketList } from "./pages/BucketList";
import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { Scrapbook } from "./pages/Scrapbook";
import { Timeline } from "./pages/Timeline";
import { Wrapped } from "./wrapped/Wrapped";

export function App() {
  // undefined = still checking
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    neon?.auth.getSession().then(
      ({ data }) => setSignedIn(data.session !== null),
      () => setSignedIn(false),
    );
  }, []);

  async function signOut() {
    await neon?.auth.signOut();
    setSignedIn(false);
  }

  if (!neon && !isDemo) {
    return <p className="notice">This site isn't connected to its database yet.</p>;
  }
  if (neon && signedIn === undefined) return <p className="notice">One second...</p>;
  if (neon && !signedIn) return <Login onSignedIn={() => setSignedIn(true)} />;

  return (
    <Routes>
      <Route path="/" element={<Home onSignOut={signOut} />} />
      <Route path="/wrapped" element={<Wrapped />} />
      <Route path="/add" element={<AddPhotos />} />
      <Route path="/timeline" element={<Timeline />} />
      <Route path="/scrapbook" element={<Scrapbook />} />
      <Route path="/bucket-list" element={<BucketList />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
