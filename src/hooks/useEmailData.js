import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getEmailData,
  getCachedEmailData,
} from "../services/emailApi";

// ==========================================
// CONFIGURATION
// ==========================================

const REFRESH_INTERVAL = 15000;

// ==========================================
// EMAIL DATA HOOK
// ==========================================

export default function useEmailData() {
  const [data, setData] = useState(
    () => getCachedEmailData()
  );

  const [loading, setLoading] = useState(
    () => !getCachedEmailData()
  );

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const activeRef = useRef(false);

  const pendingRef = useRef(false);

  const controllerRef = useRef(null);

  // ========================================
  // LOAD EMAIL DATA
  // ========================================

  const loadData = useCallback(
    async (force = false) => {
      if (
        !activeRef.current ||
        pendingRef.current
      ) {
        return;
      }

      pendingRef.current = true;

      const controller =
        new AbortController();

      controllerRef.current = controller;

      if (getCachedEmailData()) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const result = await getEmailData(
          controller.signal,
          force
        );

        if (
          activeRef.current &&
          !controller.signal.aborted
        ) {
          setData(result);

          setError("");
        }

      } catch (err) {
        if (
          activeRef.current &&
          !controller.signal.aborted
        ) {
          setError(
            err.message ||
            "Unable to retrieve email records."
          );
        }

      } finally {
        if (
          controllerRef.current === controller
        ) {
          pendingRef.current = false;

          controllerRef.current = null;

          if (
            activeRef.current &&
            !controller.signal.aborted
          ) {
            setLoading(false);

            setRefreshing(false);
          }
        }
      }
    },
    []
  );

  // ========================================
  // MANUAL REFRESH
  // ========================================

  const refresh = useCallback(() => {
    return loadData(true);
  }, [loadData]);

  // ========================================
  // AUTOMATIC REFRESH
  // ========================================

  useEffect(() => {
    activeRef.current = true;

    loadData();

    const interval = setInterval(() => {
      if (
        document.visibilityState === "visible"
      ) {
        loadData();
      }
    }, REFRESH_INTERVAL);

    // Refresh when returning to the page.

    function handleVisibilityChange() {
      if (
        document.visibilityState === "visible"
      ) {
        loadData(true);
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      activeRef.current = false;

      pendingRef.current = false;

      clearInterval(interval);

      controllerRef.current?.abort();

      controllerRef.current = null;

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [loadData]);

  return {
    data,
    loading,
    refreshing,
    error,
    refresh,
  };
}