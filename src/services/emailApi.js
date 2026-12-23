const API_URL =
  import.meta.env.VITE_EMAIL_API_URL ||
  "/api/email";

// ==========================================
// CONFIGURATION
// ==========================================

const REQUEST_TIMEOUT = 60000;

const CACHE_DURATION = 10000;

const MAX_RETRIES = 1;

const RETRY_DELAY = 2000;

let cachedData = null;

let cachedAt = 0;

let pendingRequest = null;

// ==========================================
// REQUEST EMAIL DATA
// ==========================================

async function requestEmailData() {
  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT);

  try {
    const url = new URL(
      API_URL,
      window.location.origin
    );

    url.searchParams.set(
      "_",
      Date.now()
    );

    const response = await fetch(
      url.toString(),
      {
        method: "GET",

        headers: {
          Accept: "application/json",
        },

        cache: "no-store",

        credentials: "same-origin",

        signal: controller.signal,
      }
    );

    const contentType =
      response.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      throw new Error(
        "Email API returned an invalid response. Check vite.config.js."
      );
    }

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.error ||
        "Unable to retrieve email records."
      );
    }

    if (!Array.isArray(result.records)) {
      throw new Error(
        "Email records are missing."
      );
    }

    return {
      success: true,

      records: result.records,

      sheets: Array.isArray(result.sheets)
        ? result.sheets
        : [],

      summary: result.summary ?? {},

      team: Array.isArray(result.team)
        ? result.team
        : [],

      dailyActivity:
        Array.isArray(result.dailyActivity)
          ? result.dailyActivity
          : [],

      lastUpdated:
        result.lastUpdated ?? null,
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "Email API request timed out."
      );
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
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

  if (pendingRequest) {
    return withAbort(
      pendingRequest,
      signal
    );
  }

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
// GET CACHE
// ==========================================

export function getCachedEmailData() {
  return cachedData;
}

// ==========================================
// CLEAR CACHE
// ==========================================

export function clearEmailCache() {
  cachedData = null;

  cachedAt = 0;
}