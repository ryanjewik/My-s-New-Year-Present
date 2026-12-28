import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import { isDemo, supabase } from "./lib/supabase";
import { AddPhotos } from "./pages/AddPhotos";
import { BucketList } from "./pages/BucketList";
import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { Scrapbook } from "./pages/Scrapbook";
import { Timeline } from "./pages/Timeline";
import { Wrapped } from "./wrapped/Wrapped";

export function App() {
  // undefined = still checking, null = signed out
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase && !isDemo) {
    return <p className="notice">This site isn't connected to its database yet.</p>;
  }
  if (supabase && session === undefined) return <p className="notice">One second...</p>;
  if (supabase && !session) return <Login />;

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/wrapped" element={<Wrapped />} />
      <Route path="/add" element={<AddPhotos />} />
      <Route path="/timeline" element={<Timeline />} />
      <Route path="/scrapbook" element={<Scrapbook />} />
      <Route path="/bucket-list" element={<BucketList />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
