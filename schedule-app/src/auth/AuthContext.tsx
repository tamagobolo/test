import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "../firebase";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

interface AuthState {
  user: User | null;
  loading: boolean;
  // OAuth access token with calendar scope; held in memory only. Null until
  // the user (re)connects, and cleared on page reload or token expiry.
  calendarAccessToken: string | null;
  signIn: () => Promise<void>;
  connectCalendar: () => Promise<void>;
  clearCalendarToken: () => void;
  signOutApp: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

function newProvider() {
  const provider = new GoogleAuthProvider();
  provider.addScope(CALENDAR_SCOPE);
  return provider;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [calendarAccessToken, setCalendarAccessToken] = useState<string | null>(
    null
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  async function doPopupSignIn() {
    const result = await signInWithPopup(auth, newProvider());
    const credential = GoogleAuthProvider.credentialFromResult(result);
    setCalendarAccessToken(credential?.accessToken ?? null);
  }

  // Initial login (also captures the calendar token if granted).
  const signIn = doPopupSignIn;

  // Re-run the popup to mint a fresh calendar access token (e.g. after reload
  // or a 401). This is expected: Firebase does not persist/refresh this token.
  const connectCalendar = doPopupSignIn;

  function clearCalendarToken() {
    setCalendarAccessToken(null);
  }

  async function signOutApp() {
    setCalendarAccessToken(null);
    await signOut(auth);
  }

  const value: AuthState = {
    user,
    loading,
    calendarAccessToken,
    signIn,
    connectCalendar,
    clearCalendarToken,
    signOutApp,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
