import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import Header from "./components/Header/Header";

import ActivityLogs from "./components/ActivityLogs/ActivityLogs";

import PfasTable from "./components/PfasTable/PfasTable";

import SmaTable from "./components/SmaTable/SmaTable";

import SchoolDistrictsTable from "./components/SchoolDistrictsTable/SchoolDistrictsTable";

import EmailDashboard from "./components/EmailDashboard/EmailDashboard";

import Sidebar from "./components/Sidebar/Sidebar";

import usePacerData from "./hooks/usePacerData";

import "./App.css";

// ==========================================
// PAGE TITLES
// ==========================================

const PAGE_TITLES = {
  home: "PACER Tracker",
  pfas: "PFAS",
  sma: "SMA",
  "school-districts": "SMA School Districts",
  email: "PFAS Email Tracker",
  activity: "Activity Logs",
};

// ==========================================
// NAVIGATION
// ==========================================

function subscribeToPage(onChange) {
  window.addEventListener(
    "hashchange",
    onChange
  );

  return () => {
    window.removeEventListener(
      "hashchange",
      onChange
    );
  };
}

function getPage() {
  const hash =
    window.location.hash.slice(1);

  return Object.hasOwn(PAGE_TITLES, hash)
    ? hash
    : "home";
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  const {
    data,
    loading,
    error,
  } = usePacerData();

  const page = useSyncExternalStore(
    subscribeToPage,
    getPage
  );

  const viewportRef = useRef(null);

  const contentRef = useRef(null);

  const previousPage = useRef(page);

  const [viewport, setViewport] =
    useState({
      width: 0,
      height: 0,
    });

  const title = PAGE_TITLES[page];

  // ========================================
  // EXISTING PACER DATA
  // ========================================

  const summary =
    data?.summary ?? {};

  const pfasRecords =
    Array.isArray(data?.pfas)
      ? data.pfas
      : [];

  const smaRecords =
    Array.isArray(data?.sma)
      ? data.sma
      : [];

  const schoolDistrictRecords =
    Array.isArray(data?.schoolDistricts)
      ? data.schoolDistricts
      : null;

  // ========================================
  // VIEWPORT SCALING
  // ========================================

  const fitPage = useCallback(() => {
    const frame = viewportRef.current;

    const content = contentRef.current;

    if (!frame || !content) return;

    const currentPage =
      frame.parentElement?.dataset.page;

    if (
      currentPage === "activity" ||
      currentPage === "email"
    ) {
      content.style.removeProperty(
        "--page-fit-width"
      );

      content.style.removeProperty(
        "--page-fit-height"
      );

      content.style.setProperty(
        "--page-scale",
        "1"
      );

      return;
    }

    const {
      clientWidth: width,
      clientHeight: height,
    } = frame;

    if (width <= 0 || height <= 0) {
      return;
    }

    content.style.removeProperty(
      "--page-fit-width"
    );

    content.style.removeProperty(
      "--page-fit-height"
    );

    const naturalWidth =
      content.scrollWidth;

    const naturalHeight =
      content.scrollHeight;

    const scale = Math.min(
      1,
      width / Math.max(1, naturalWidth),
      height / Math.max(1, naturalHeight)
    );

    const canWiden =
      currentPage === "home" &&
      naturalWidth <= width;

    if (
      canWiden &&
      scale > 0 &&
      scale < 1
    ) {
      content.style.setProperty(
        "--page-fit-width",
        `${width / scale}px`
      );

      content.style.setProperty(
        "--page-fit-height",
        `${height / scale}px`
      );
    }

    content.style.setProperty(
      "--page-scale",
      String(scale)
    );

    setViewport(previous => {
      if (
        previous.width === width &&
        previous.height === height
      ) {
        return previous;
      }

      return {
        width,
        height,
      };
    });
  }, []);

  // ========================================
  // RESIZE OBSERVER
  // ========================================

  useLayoutEffect(() => {
    const frame = viewportRef.current;

    const content = contentRef.current;

    if (!frame || !content) return;

    const observer =
      new ResizeObserver(fitPage);

    observer.observe(frame);

    observer.observe(content);

    fitPage();

    return () => {
      observer.disconnect();
    };
  }, [fitPage]);

  // ========================================
  // REFIT
  // ========================================

  useLayoutEffect(() => {
    fitPage();
  }, [
    fitPage,
    page,
    data,
    loading,
    error,
    viewport,
  ]);

  // ========================================
  // RESET SCROLL
  // ========================================

  useLayoutEffect(() => {
    const frame = viewportRef.current;

    if (!frame) return;

    frame.scrollTop = 0;

    frame.scrollLeft = 0;
  }, [page]);

  // ========================================
  // DOCUMENT TITLE
  // ========================================

  useEffect(() => {
    document.title =
      page === "home"
        ? "DGA PACER Tracker"
        : `${title} | DGA PACER Tracker`;

    if (previousPage.current !== page) {
      const heading =
        contentRef.current?.querySelector("h1");

      if (heading) {
        heading.setAttribute("tabindex", "-1");

        heading.focus({
          preventScroll: true,
        });
      }

      previousPage.current = page;
    }
  }, [page, title]);

  // ========================================
  // UI
  // ========================================

  return (
    <div className="app-shell">
      <Sidebar page={page} />

      <main
        className="dashboard"
        data-page={page}
        aria-label={title}
      >
        <div
          className="dashboard-viewport"
          ref={viewportRef}
        >
          <div
            className="dashboard-page"
            ref={contentRef}
          >
            {/* HOME */}

            {page === "home" && (
              <Header
                summary={summary}
                schoolDistricts={schoolDistrictRecords}
                loading={loading}
                error={error}
              />
            )}

            {/* PACER CONNECTION ERROR */}

            {error &&
              page !== "activity" &&
              page !== "email" && (
                <div
                  className="api-error"
                  role="alert"
                >
                  {String(error)}
                </div>
              )}

            {/* PFAS */}

            {page === "pfas" && (
              <PfasTable
                records={pfasRecords}
                loading={loading}
                error={error}
                viewport={viewport}
              />
            )}

            {/* SMA */}

            {page === "sma" && (
              <SmaTable
                records={smaRecords}
                loading={loading}
                error={error}
                viewport={viewport}
              />
            )}

            {/* SCHOOL DISTRICTS */}

            {page === "school-districts" && (
              <SchoolDistrictsTable
                records={schoolDistrictRecords}
                loading={loading}
                error={error}
                viewport={viewport}
              />
            )}

            {/* LIVE EMAIL DASHBOARD */}

            {page === "email" && (
              <EmailDashboard />
            )}

            {/* ACTIVITY LOGS */}

            {page === "activity" && (
              <ActivityLogs />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;