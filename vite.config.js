import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// ==========================================
// EMAIL TRACKER PROXY
// ==========================================

function emailTrackerProxy(env) {
  const EMAIL_URL = env.EMAIL_APPS_SCRIPT_URL;

  const API_KEY = env.EMAIL_API_KEY;

  const REQUEST_TIMEOUT = 55000;

  const CACHE_DURATION = 10000;

  let cachedData = null;

  let cachedAt = 0;

  let pendingRequest = null;

  // ========================================
  // REQUEST GOOGLE APPS SCRIPT
  // ========================================

  async function requestEmailData() {
    if (!EMAIL_URL) {
      throw new Error(
        "EMAIL_APPS_SCRIPT_URL is missing in .env"
      );
    }

    if (!API_KEY) {
      throw new Error(
        "EMAIL_API_KEY is missing in .env"
      );
    }

    const url = new URL(EMAIL_URL);

    if (
      url.protocol !== "https:" ||
      url.hostname !== "script.google.com" ||
      !url.pathname.endsWith("/exec")
    ) {
      throw new Error(
        "Invalid Google Apps Script deployment URL."
      );
    }

    const controller = new AbortController();

    const timeoutId = setTimeout(() => {
      controller.abort();
    }, REQUEST_TIMEOUT);

    try {
      console.log(
        "[EMAIL API] Retrieving Google Sheets data..."
      );

      const response = await fetch(
        url.toString(),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            action: "all",
            apiKey: API_KEY,
          }),

          redirect: "follow",

          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error(
          `Google Apps Script returned HTTP ${response.status}`
        );
      }

      const text = await response.text();

      let result;

      try {
        result = JSON.parse(text);
      } catch {
        throw new Error(
          "Google Apps Script returned HTML instead of JSON. " +
          "Check your Web App deployment and access permissions."
        );
      }

      if (!result.success) {
        throw new Error(
          result.error ||
          "Google Apps Script returned an error."
        );
      }

      if (!Array.isArray(result.records)) {
        throw new Error(
          "The Apps Script response does not contain records."
        );
      }

      console.log(
        "[EMAIL API] Successfully connected."
      );

      console.log(
        "[EMAIL API] Total plaintiffs:",
        result.records.length
      );

      console.log(
        "[EMAIL API] Emails sent:",
        result.summary?.sent ?? 0
      );

      console.log(
        "[EMAIL API] Pending emails:",
        result.summary?.pending ?? 0
      );

      return result;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error(
          "Google Apps Script request timed out."
        );
      }

      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // ========================================
  // CACHE AND DUPLICATE REQUEST PREVENTION
  // ========================================

  function getEmailData() {
    if (
      cachedData &&
      Date.now() - cachedAt < CACHE_DURATION
    ) {
      return Promise.resolve(cachedData);
    }

    if (pendingRequest) {
      return pendingRequest;
    }

    pendingRequest = requestEmailData()
      .then(data => {
        cachedData = data;

        cachedAt = Date.now();

        return data;
      })
      .finally(() => {
        pendingRequest = null;
      });

    return pendingRequest;
  }

  // ========================================
  // EMAIL API MIDDLEWARE
  // ========================================

  function registerEmailRoute(server) {
    server.middlewares.use(
      "/api/email",
      async (req, res) => {
        res.setHeader(
          "Content-Type",
          "application/json; charset=utf-8"
        );

        res.setHeader(
          "Cache-Control",
          "no-store"
        );

        res.setHeader(
          "X-Content-Type-Options",
          "nosniff"
        );

        // Only accept GET requests.

        if (req.method !== "GET") {
          res.statusCode = 405;

          res.end(
            JSON.stringify({
              success: false,
              error: "Method not allowed.",
            })
          );

          return;
        }

        // Prevent cross-site requests.

        if (
          req.headers["sec-fetch-site"] ===
          "cross-site"
        ) {
          res.statusCode = 403;

          res.end(
            JSON.stringify({
              success: false,
              error: "Access denied.",
            })
          );

          return;
        }

        try {
          const data = await getEmailData();

          res.statusCode = 200;

          res.end(JSON.stringify(data));
        } catch (error) {
          console.error(
            "[EMAIL API ERROR]",
            error.message
          );

          res.statusCode = 502;

          res.end(
            JSON.stringify({
              success: false,
              error: error.message,
            })
          );
        }
      }
    );
  }

  // ========================================
  // REGISTER VITE PLUGIN
  // ========================================

  return {
    name: "dga-email-tracker-api",

    configureServer(server) {
      registerEmailRoute(server);
    },

    configurePreviewServer(server) {
      registerEmailRoute(server);
    },
  };
}

// ==========================================
// VITE CONFIGURATION
// ==========================================

export default defineConfig(({ mode }) => {
  const env = loadEnv(
    mode,
    process.cwd(),
    ""
  );

  return {
    plugins: [
      react(),
      emailTrackerProxy(env),
    ],

    server: {
      port: 5173,
      host: "localhost",
      strictPort: true,
      cors: false,
    },

    preview: {
      port: 4173,
      host: "localhost",
      strictPort: true,
      cors: false,
    },
  };
});