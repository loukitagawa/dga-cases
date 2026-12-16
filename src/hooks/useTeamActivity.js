import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_PACER_API_URL;

// ==========================================
// CONFIGURATION
// ==========================================

const REFRESH_INTERVAL = 15000;
const REQUEST_TIMEOUT = 60000;
const ERROR_RETRY_INTERVAL = 10000;
const CALLBACK_GRACE_PERIOD = 600000;

let cachedActivities = [];
let hasLoadedActivities = false;

// ==========================================
// SAFE CALLBACK CLEANUP
// ==========================================

function retireCallback(callbackName) {
  // Ignore late Google Apps Script responses.

  window[callbackName] = () => {};

  setTimeout(() => {
    delete window[callbackName];
  }, CALLBACK_GRACE_PERIOD);
}

// ==========================================
// TEAM ACTIVITY HOOK
// ==========================================

export default function useTeamActivity() {
  const [activities, setActivities] =
    useState(cachedActivities);

  const [loading, setLoading] =
    useState(!hasLoadedActivities);

  const [error, setError] =
    useState(null);

  useEffect(() => {
    let mounted = true;
    let pending = false;
    let cleanupRequest = null;
    let refreshTimer = null;

    // ======================================
    // SCHEDULE NEXT REQUEST
    // ======================================

    function scheduleNext(delay) {
      clearTimeout(refreshTimer);

      if (!mounted) return;

      refreshTimer = setTimeout(
        loadActivities,
        delay
      );
    }

    // ======================================
    // LOAD ACTIVITIES
    // ======================================

    function loadActivities() {
      if (!mounted || pending) return;

      if (!API_URL) {
        setError("Missing PACER API URL.");
        setLoading(false);
        return;
      }

      let url;

      try {
        url = new URL(API_URL);
      } catch {
        setError("Invalid PACER API URL.");
        setLoading(false);
        return;
      }

      pending = true;

      const callbackName =
        "pacerActivity_" +
        Date.now() +
        "_" +
        Math.random().toString(36).slice(2);

      const script =
        document.createElement("script");

      let timeoutId;
      let finished = false;

      // ====================================
      // SAFE CLEANUP
      // ====================================

      function cleanup() {
        clearTimeout(timeoutId);

        script.onerror = null;

        script.remove();

        // Do not immediately delete the callback.

        retireCallback(callbackName);

        pending = false;
        cleanupRequest = null;
      }

      cleanupRequest = () => {
        if (finished) return;

        finished = true;
        cleanup();
      };

      // ====================================
      // HANDLE RESPONSE
      // ====================================

      function finish(requestError, data) {
        if (finished) return;

        finished = true;

        cleanup();

        if (!mounted) return;

        if (requestError) {
          setError(requestError);

          setLoading(false);

          scheduleNext(ERROR_RETRY_INTERVAL);

          return;
        }

        cachedActivities =
          Array.isArray(data?.activities)
            ? data.activities
            : [];

        hasLoadedActivities = true;

        setActivities(cachedActivities);

        setError(null);

        setLoading(false);

        scheduleNext(REFRESH_INTERVAL);
      }

      // ====================================
      // REGISTER JSONP CALLBACK
      // ====================================

      window[callbackName] = data => {
        if (data?.success) {
          finish(null, data);
        } else {
          finish(
            data?.error ||
            "Unable to load activity."
          );
        }
      };

      // ====================================
      // HANDLE NETWORK ERROR
      // ====================================

      script.onerror = () => {
        finish(
          "Failed to load team activity."
        );
      };

      // ====================================
      // HANDLE TIMEOUT
      // ====================================

      timeoutId = setTimeout(() => {
        finish(
          "Activity request timed out."
        );
      }, REQUEST_TIMEOUT);

      // ====================================
      // API PARAMETERS
      // ====================================

      url.searchParams.set(
        "action",
        "activities"
      );

      url.searchParams.set(
        "callback",
        callbackName
      );

      url.searchParams.set(
        "_",
        Date.now()
      );

      script.src = url.toString();

      script.async = true;

      document.body.appendChild(script);
    }

    // ======================================
    // INITIAL REQUEST
    // ======================================

    loadActivities();

    // ======================================
    // COMPONENT CLEANUP
    // ======================================

    return () => {
      mounted = false;

      clearTimeout(refreshTimer);

      if (cleanupRequest) {
        cleanupRequest();
      }
    };
  }, []);

  return {
    activities,
    loading,
    error
  };
}