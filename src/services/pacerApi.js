
const API_URL = import.meta.env.VITE_PACER_API_URL;

// ==========================================
// GET PACER DATA
// ==========================================

export function getPacerData(signal) {
  return new Promise((resolve, reject) => {
    if (!API_URL) {
      reject(
        new Error("Google Apps Script URL is missing.")
      );
      return;
    }

    if (signal?.aborted) {
      reject(
        new Error("Request cancelled.")
      );
      return;
    }

    let url;

    try {
      url = new URL(API_URL);
    } catch {
      reject(
        new Error("Invalid Google Apps Script URL.")
      );
      return;
    }

    const callbackName =
      "pacerCallback_" +
      Date.now() +
      "_" +
      Math.random().toString(36).slice(2);

    const script =
      document.createElement("script");

    let finished = false;
    let timeoutId;

    // ======================================
    // CLEANUP
    // ======================================

    function cleanup() {
      clearTimeout(timeoutId);

      script.remove();

      delete window[callbackName];

      signal?.removeEventListener(
        "abort",
        onAbort
      );
    }

    function finish(error, data) {
      if (finished) return;

      finished = true;

      cleanup();

      if (error) {
        reject(error);
      } else {
        resolve(data);
      }
    }

    function onAbort() {
      finish(
        new Error("Request cancelled.")
      );
    }

    // ======================================
    // HANDLE GOOGLE APPS SCRIPT RESPONSE
    // ======================================

    window[callbackName] = data => {
      if (!data?.success) {
        finish(
          new Error(
            data?.error ||
            "Google Apps Script error."
          )
        );

        return;
      }

      finish(null, {
        ...data,

        pfas: Array.isArray(data.pfas)
          ? data.pfas
          : [],

        sma: Array.isArray(data.sma)
          ? data.sma
          : [],

        schoolDistricts:
          Array.isArray(data.schoolDistricts)
            ? data.schoolDistricts
            : null,

        summary: data.summary ?? {},

        activities:
          Array.isArray(data.activities)
            ? data.activities
            : [],

        schoolDistrictLastSync:
          data.schoolDistrictLastSync ?? null,

        lastUpdated:
          data.lastUpdated ?? null
      });
    };

    // ======================================
    // ERROR HANDLING
    // ======================================

    script.onerror = () => {
      finish(
        new Error(
          "Unable to load Google Apps Script. Check deployment access and URL."
        )
      );
    };

    timeoutId = setTimeout(() => {
      finish(
        new Error(
          "Google Apps Script request timed out."
        )
      );
    }, 20000);

    signal?.addEventListener(
      "abort",
      onAbort,
      { once: true }
    );

    // ======================================
    // REQUEST ALL PACER RECORDS
    // ======================================

    url.searchParams.set(
      "action",
      "all"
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
  });
}
