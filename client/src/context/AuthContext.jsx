import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { api } from "../lib/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(supabase ? undefined : null); // undefined = still loading
  const [me, setMe] = useState(null); // { phone, isAdmin, customer } from the server

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;
  useEffect(() => {
    setMe(null);
    if (uid) api("/me").then(setMe).catch((e) => setMe({ phone: null, isAdmin: false, error: e.message }));
  }, [uid]);

  const value = {
    enabled: Boolean(supabase),
    loading: session === undefined || Boolean(uid && !me),
    user: session?.user || null,
    phone: (session?.user?.phone || "").slice(-10),
    me,
    setCustomer: (customer) => setMe((m) => ({ ...m, customer })),
    signOut: () => supabase.auth.signOut()
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
