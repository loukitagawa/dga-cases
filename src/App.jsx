
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore
} from "react";

import Header, {
  RecentActivity
} from "./components/Header/Header";

import PfasTable from "./components/PfasTable/PfasTable";

import SmaTable from "./components/SmaTable/SmaTable";

import SchoolDistrictsTable from "./components/SchoolDistrictsTable/SchoolDistrictsTable";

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
  activity: "Activity Logs"
};

// ==========================================
// PAGE NAVIGATION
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
    error
  } = usePacerData();

  const page = useSyncExternalStore(
    subscribeToPage,
    getPage
  );

  const viewportRef = useRef(null);

  const contentRef = useRef(null);

  const [viewport, setViewport] =
    useState({
      width: 0,
      height: 0
    });

  const previousPage = useRef(page);

  const title = PAGE_TITLES[page];

  // ========================================
  // GOOGLE APPS SCRIPT DATA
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
  // AUTOMATIC VIEWPORT SCALING
  // ========================================

  const fitPage = useCallback(() => {
    const frame = viewportRef.current;

    const content = contentRef.current;

    if (!frame || !content) return;

    const {
      clientWidth: width,
      clientHeight: height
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

    // Make room horizontally before scaling
    // the home dashboard.

    const canWiden =
      frame.parentElement?.dataset.page === "home" &&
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
        height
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
  // REFIT WHEN DATA OR PAGE CHANGES
  // ========================================

  useLayoutEffect(() => {
    fitPage();

  }, [
    fitPage,
    page,
    data,
    loading,
    error,
    viewport
  ]);

  // ========================================
  // DOCUMENT TITLE AND PAGE FOCUS
  // ========================================

  useEffect(() => {
    document.title =
      page === "home"
        ? "DGA PACER Tracker"
        : `${title} | DGA PACER Tracker`;

    if (previousPage.current !== page) {
      contentRef.current
        ?.querySelector("h1")
        ?.focus({
          preventScroll: true
        });

      previousPage.current = page;
    }

  }, [page, title]);

  // ========================================
  // APPLICATION UI
  // ========================================

  return (
    <div className="app-shell">

      {/* SIDEBAR */}

      <Sidebar page={page} />

      {/* MAIN DASHBOARD */}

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

            {/* =================================
                HOME DASHBOARD
            ================================= */}

            {page === "home" && (
              <Header
                summary={summary}
                schoolDistricts={schoolDistrictRecords}
                loading={loading}
                error={error}
              />
            )}

            {/* =================================
                API CONNECTION ERROR
            ================================= */}

            {error && (
              <div
                className="api-error"
                role="alert"
              >
                {error}
              </div>
            )}

            {/* =================================
                PFAS TABLE
            ================================= */}

            {page === "pfas" && (
              <PfasTable
                records={pfasRecords}
                loading={loading}
                error={error}
                viewport={viewport}
              />
            )}

            {/* =================================
                SMA TABLE
            ================================= */}

            {page === "sma" && (
              <SmaTable
                records={smaRecords}
                loading={loading}
                error={error}
                viewport={viewport}
              />
            )}

            {/* =================================
                SMA SCHOOL DISTRICTS TABLE
            ================================= */}

            {page === "school-districts" && (
              <SchoolDistrictsTable
                records={schoolDistrictRecords}
                loading={loading}
                error={error}
                viewport={viewport}
              />
            )}

            {/* =================================
                ACTIVITY LOGS
            ================================= */}

            {page === "activity" && (
              <div className="activity-page">

                <h1 tabIndex={-1}>
                  Activity Logs
                </h1>

                <RecentActivity
                  pageSize={Math.max(
                    1,
                    Math.floor(
                      (viewport.height - 145) / 50
                    )
                  )}
                />

              </div>
            )}

          </div>

        </div>

      </main>

    </div>
  );
}

export default App;
