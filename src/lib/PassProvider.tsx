import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "./supabaseClient";
import { useSession } from "./useSession";
import { FREE_FOR_ALL, PassContext, type PassState } from "./passContext";

function buildNoneState(isLoadingPass: boolean): PassState {
  return {
    hasActivePass: false,
    hasAccess: false,
    passStatus: "none",
    passEndsAt: null,
    isLoadingPass,
    refreshPass: async () => {},
  };
}

export function PassProvider({ children }: { children: ReactNode }) {
  const { session, loading } = useSession();
  const [state, setState] = useState<PassState>(() => buildNoneState(true));
  // On suit l'identifiant et non l'objet user : l'objet change a chaque
  // rafraichissement de session, ce qui relancait la lecture du pass deux fois
  // au chargement de chaque page.
  const userId = session?.user?.id ?? null;

  const loadPass = useCallback(async () => {
    if (!userId) {
      setState(buildNoneState(false));
      return;
    }

    setState((prev) => ({ ...prev, isLoadingPass: true }));

    const { data, error } = await supabase
      .from("current_user_pass")
      .select("ends_at")
      .maybeSingle();

    if (error || !data) {
      setState({ ...buildNoneState(false), hasAccess: FREE_FOR_ALL });
      return;
    }

    setState({
      hasActivePass: true,
      hasAccess: true,
      passStatus: "active",
      passEndsAt: (data as { ends_at?: string | null })?.ends_at ?? null,
      isLoadingPass: false,
      refreshPass: async () => {},
    });
  }, [userId]);

  useEffect(() => {
    if (loading) {
      setState((prev) => ({ ...prev, isLoadingPass: true }));
      return;
    }

    if (!userId) {
      setState(buildNoneState(false));
      return;
    }

    loadPass();
  }, [loading, userId, loadPass]);

  const refreshPass = useCallback(async () => {
    await loadPass();
  }, [loadPass]);

  const value = useMemo(
    () => ({
      ...state,
      refreshPass,
    }),
    [state, refreshPass]
  );

  return <PassContext.Provider value={value}>{children}</PassContext.Provider>;
}
