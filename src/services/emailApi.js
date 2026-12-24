const API_URL =
  import.meta.env.VITE_EMAIL_API_URL;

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
// SORT BY COMPLETION PERCENTAGE
// ==========================================

export function sortByPercentage(a, b) {
  const percentageA =
    a.total > 0
      ? a.resolved / a.total
      : -1;

  const percentageB =
    b.total > 0
      ? b.resolved / b.total
      : -1;

  const nameA =
    a.employee || a.plaintiff || "";

  const nameB =
    b.employee || b.plaintiff || "";

  return (
    percentageB - percentageA ||
    b.resolved - a.resolved ||
    nameA.localeCompare(nameB)
  );
}

// ==========================================
// JSONP REQUEST
// ==========================================

function requestEmailData() {
  return new Promise((resolve, reject) => {
    if (!API_URL) {
      reject(
        new Error(
          "VITE_EMAIL_API_URL is missing."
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
          "Invalid Email Apps Script URL."
        )
      );

      return;
    }

    if (
      url.protocol !== "https:" ||
      url.hostname !== "script.google.com" ||
      !url.pathname.endsWith("/exec")
    ) {
      reject(
        new Error(
          "Use your Email Apps Script deployment URL."
        )
      );

      return;
    }

    const callbackName =
      "emailCallback_" +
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

      script.onerror = null;

      script.onload = null;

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
            "Email Apps Script returned an error."
          )
        );

        return;
      }

      if (!Array.isArray(data.records)) {
        finish(
          new Error(
            "Email records are missing."
          )
        );

        return;
      }

      if (!Array.isArray(data.sheets)) {
        finish(
          new Error(
            "Email sheet summaries are missing."
          )
        );

        return;
      }

      const records = [...data.records].sort(
        sortByPercentage
      );

      const sheets = data.sheets.map(sheet => ({
        ...sheet,

        team: Array.isArray(sheet.team)
          ? [...sheet.team].sort(
              sortByPercentage
            )
          : [],

        dailyActivity:
          Array.isArray(sheet.dailyActivity)
            ? sheet.dailyActivity
            : [],
      }));

      finish(null, {
        success: true,

        version: data.version ?? null,

        records,

        sheets,

        summary: data.summary ?? {},

        team: Array.isArray(data.team)
          ? [...data.team].sort(
              sortByPercentage
            )
          : [],

        dailyActivity:
          Array.isArray(data.dailyActivity)
            ? data.dailyActivity
            : [],

        lastUpdated:
          data.lastUpdated ?? null,
      });
    };

    // ======================================
    // NETWORK ERROR
    // ======================================

    script.onerror = () => {
      finish(
        new Error(
          "Unable to connect to Email Apps Script. " +
          "Check your deployment URL and permissions."
        )
      );
    };

    // ======================================
    // INVALID JSONP RESPONSE
    // ======================================

    script.onload = () => {
      if (!finished) {
        finish(
          new Error(
            "Email Apps Script did not return JSONP. " +
            "Deploy the latest Apps Script version."
          )
        );
      }
    };

    // ======================================
    // TIMEOUT
    // ======================================

    timeoutId = setTimeout(() => {
      finish(
        new Error(
          "Email Apps Script request timed out."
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

    script.referrerPolicy = "no-referrer";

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
      return await requestEmailData();

    } catch (error) {
      lastError = error;

      console.warn(
        `Email request attempt ${attempt + 1} failed:`,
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
// GET EMAIL DATA
// ==========================================

export function getEmailData(
  signal,
  force = false
) {
  if (signal?.aborted) {
    return Promise.reject(
      new DOMException(
        "Request cancelled.",
        "AbortError"
      )
    );
  }

  // Return recent cached data.

  if (
    !force &&
    cachedData &&
    Date.now() - cachedAt < CACHE_DURATION
  ) {
    return withAbort(
      Promise.resolve(cachedData),
      signal
    );
  }

  // Share existing requests.

  if (pendingRequest) {
    return withAbort(
      pendingRequest,
      signal
    );
  }

  // Start new request.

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
// GET CACHED EMAIL DATA
// ==========================================

export function getCachedEmailData() {
  return cachedData;
}

// ==========================================
// CLEAR EMAIL CACHE
// ==========================================

export function clearEmailCache() {
  cachedData = null;

  cachedAt = 0;
}