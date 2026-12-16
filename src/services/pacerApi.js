const API_URL = import.meta.env.VITE_PACER_API_URL;

// ==========================================
// CONFIGURATION
// ==========================================

const REQUEST_TIMEOUT = 60000;
const CACHE_DURATION = 10000;
const MAX_RETRIES = 1;
const RETRY_DELAY = 2000;
const CALLBACK_GRACE_PERIOD = 600000;

let cachedData = null;
let cachedAt = 0;
let pendingRequest = null;

// ==========================================
// SAFE CALLBACK CLEANUP
// ==========================================

function retireCallback(callbackName) {
  window[callbackName] = () => {};

  setTimeout(() => {
    delete window[callbackName];
  }, CALLBACK_GRACE_PERIOD);
}

// ==========================================
// JSONP REQUEST
// ==========================================

function requestPacerData() {
  return new Promise((resolve, reject) => {
    if (!API_URL) {
      reject(
        new Error(
          "Google Apps Script URL is missing."
        )
      );

      return;
    }

    let url;

    try {
      url = new URL(API_URL);
    } catch {
      reject(
        new Error(
          "Invalid Google Apps Script URL."
        )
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
    // SAFE CLEANUP
    // ======================================

    function cleanup() {
      clearTimeout(timeoutId);

      script.onerror = null;

      script.remove();

      retireCallback(callbackName);
    }

    // ======================================
    // FINISH REQUEST
    // ======================================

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

    // ======================================
    // JSONP CALLBACK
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
    // NETWORK ERROR
    // ======================================

    script.onerror = () => {
      finish(
        new Error(
          "Unable to connect to Google Apps Script."
        )
      );
    };

    // ======================================
    // REQUEST TIMEOUT
    // ======================================

    timeoutId = setTimeout(() => {
      finish(
        new Error(
          "Google Apps Script request timed out."
        )
      );
    }, REQUEST_TIMEOUT);

    // ======================================
    // API PARAMETERS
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

// ==========================================
// AUTOMATIC RETRY
// ==========================================

async function requestWithRetry() {
  let lastError;

  for (
    let attempt = 0;
    attempt <= MAX_RETRIES;
    attempt++
  ) {
    try {
      return await requestPacerData();

    } catch (error) {
      lastError = error;

      console.warn(
        `PACER request attempt ${attempt + 1} failed:`,
        error.message
      );

      if (attempt < MAX_RETRIES) {
        await new Promise(resolve =>
          setTimeout(resolve, RETRY_DELAY)
        );
      }
    }
  }

  throw lastError;
}

// ==========================================
// ABORT HANDLING
// ==========================================

function withAbort(promise, signal) {
  if (!signal) return promise;

  if (signal.aborted) {
    return Promise.reject(
      new DOMException(
        "Request cancelled.",
        "AbortError"
      )
    );
  }

  return new Promise((resolve, reject) => {
    function cleanup() {
      signal.removeEventListener(
        "abort",
        onAbort
      );
    }

    function onAbort() {
      cleanup();

      reject(
        new DOMException(
          "Request cancelled.",
          "AbortError"
        )
      );
    }

    signal.addEventListener(
      "abort",
      onAbort,
      { once: true }
    );

    promise.then(
      data => {
        cleanup();
        resolve(data);
      },

      error => {
        cleanup();
        reject(error);
      }
    );
  });
}

// ==========================================
// GET PACER DATA
// ==========================================

export function getPacerData(signal) {
  if (signal?.aborted) {
    return Promise.reject(
      new DOMException(
        "Request cancelled.",
        "AbortError"
      )
    );
  }

  // Return recently cached data.

  if (
    cachedData &&
    Date.now() - cachedAt < CACHE_DURATION
  ) {
    return withAbort(
      Promise.resolve(cachedData),
      signal
    );
  }

  // Share existing API request.

  if (pendingRequest) {
    return withAbort(
      pendingRequest,
      signal
    );
  }

  // Start a new API request.

  pendingRequest = requestWithRetry()
    .then(data => {
      cachedData = data;

      cachedAt = Date.now();

      return data;
    })
    .finally(() => {
      pendingRequest = null;
    });

  return withAbort(
    pendingRequest,
    signal
  );
}

// ==========================================
// GET LAST SUCCESSFUL DATA
// ==========================================

export function getCachedPacerData() {
  return cachedData;
}

// ==========================================
// CLEAR CACHE
// ==========================================

export function clearPacerCache() {
  cachedData = null;

  cachedAt = 0;
}