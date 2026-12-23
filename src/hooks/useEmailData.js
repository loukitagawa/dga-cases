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
    getCachedEmailData
  );

  const [loading, setLoading] = useState(
    !getCachedEmailData()
  );

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const controllerRef = useRef(null);

  const pendingRef = useRef(false);

  const activeRef = useRef(true);

  // ========================================
  // LOAD DATA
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

      setRefreshing(true);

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

    function handleVisibility() {
      if (
        document.visibilityState === "visible"
      ) {
        loadData();
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    return () => {
      activeRef.current = false;

      clearInterval(interval);

      controllerRef.current?.abort();

      pendingRef.current = false;

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, [loadData]);

  // ========================================
  // MANUAL REFRESH
  // ========================================

  const refresh = useCallback(() => {
    return loadData(true);
  }, [loadData]);

  return {
    data,
    loading,
    refreshing,
    error,
    refresh,
  };
}