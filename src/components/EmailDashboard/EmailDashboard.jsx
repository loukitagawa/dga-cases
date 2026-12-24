import React, {
  useMemo,
  useState,
} from "react";

import useEmailData from "../../hooks/useEmailData";

import "./EmailDashboard.css";

// ==========================================
// GOOGLE SHEET OPTIONS
// ==========================================

const EMAIL_SHEETS = [
  {
    id: "all",
    label: "All Sheets",
    name: "All Email Sheets",
  },
  {
    id: "16-14",
    label: "16-14 Defendants",
    name: "EMAIL SENT for 16-14 defendants",
  },
  {
    id: "18",
    label: "18 Defendants",
    name: "EMAIL SENT for 18 defendants",
  },
  {
    id: "13-12",
    label: "13-12 Defendants",
    name: "EMAIL SENT for 13-12 defendants",
  },
];

const SOURCE_SHEETS = EMAIL_SHEETS.filter(
  sheet => sheet.id !== "all"
);

const SOURCE_NAMES = new Set(
  SOURCE_SHEETS.map(sheet => sheet.name)
);

// ==========================================
// DATE FORMATTER
// ==========================================

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(
    `${value}T12:00:00Z`
  );

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

// ==========================================
// TIMESTAMP FORMATTER
// ==========================================

function formatTimestamp(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

// ==========================================
// NUMBER FORMATTER
// ==========================================

function formatNumber(value) {
  return Number(value || 0).toLocaleString(
    "en-US"
  );
}

// ==========================================
// PERCENTAGE CALCULATION
// ==========================================

function getPercentage(resolved, total) {
  if (!total || total <= 0) {
    return 0;
  }

  return Math.min(
    Math.round((resolved / total) * 100),
    100
  );
}

// ==========================================
// GET SHEET LABEL
// ==========================================

function getSheetLabel(sheetName) {
  return (
    SOURCE_SHEETS.find(
      sheet => sheet.name === sheetName
    )?.label || sheetName
  );
}

// ==========================================
// UNIQUE CASE ID
// ==========================================

function getCaseId(item) {
  return `${item.sheetName}::${
    item.id ?? item.sourceRow
  }`;
}

// ==========================================
// SORT BY COMPLETION PERCENTAGE
// ==========================================
//
// Default sorting:
// 100%
// 95%
// 90%
// 85%
// 50%
// 25%
// 0%
// Awaiting Names
//
// Uses actual ratios to avoid rounding ties.
//
// ==========================================

function sortByPercentage(
  records,
  direction = "desc"
) {
  return [...records].sort((a, b) => {
    const totalA = Number(a.total) || 0;

    const totalB = Number(b.total) || 0;

    const resolvedA =
      Number(a.resolved) || 0;

    const resolvedB =
      Number(b.resolved) || 0;

    // Cases without actual defendant names
    // always appear at the bottom.

    if (totalA === 0 && totalB > 0) {
      return 1;
    }

    if (totalB === 0 && totalA > 0) {
      return -1;
    }

    const percentageA =
      totalA > 0
        ? resolvedA / totalA
        : 0;

    const percentageB =
      totalB > 0
        ? resolvedB / totalB
        : 0;

    // PRIMARY SORT: PERCENTAGE

    if (percentageA !== percentageB) {
      return direction === "desc"
        ? percentageB - percentageA
        : percentageA - percentageB;
    }

    // SECONDARY SORT: COMPLETED CASES

    const completedA =
      Number(a.completed) || 0;

    const completedB =
      Number(b.completed) || 0;

    if (completedA !== completedB) {
      return completedB - completedA;
    }

    // THIRD SORT: TOTAL RESOLVED

    if (resolvedA !== resolvedB) {
      return resolvedB - resolvedA;
    }

    // FOURTH SORT: ALPHABETICAL

    const nameA =
      a.employee || a.plaintiff || "";

    const nameB =
      b.employee || b.plaintiff || "";

    return nameA.localeCompare(
      nameB,
      "en-US",
      {
        sensitivity: "base",
      }
    );
  });
}

// ==========================================
// NORMALIZE INDIVIDUAL CASE
// ==========================================

function normalizeCase(item) {
  const defendants = Array.isArray(
    item.defendants
  )
    ? item.defendants
        .filter(defendant =>
          String(defendant.name || "").trim()
        )
        .map(defendant => {
          const doNotEmail =
            defendant.doNotEmail === true;

          const emailed =
            defendant.emailed === true &&
            !doNotEmail;

          const resolved =
            emailed || doNotEmail;

          return {
            ...defendant,

            name: String(
              defendant.name || ""
            ).trim(),

            emailed,

            doNotEmail,

            resolved,

            pending: !resolved,
          };
        })
    : [];

  // Actual defendant names in Column F.

  const total = defendants.length;

  const sent = defendants.filter(
    defendant => defendant.emailed
  ).length;

  const doNotEmail = defendants.filter(
    defendant => defendant.doNotEmail
  ).length;

  const replies = defendants.filter(
    defendant => defendant.acknowledged
  ).length;

  const undelivered = defendants.filter(
    defendant =>
      defendant.undelivered &&
      !defendant.doNotEmail
  ).length;

  const resolved = sent + doNotEmail;

  const pending = total - resolved;

  const percentage = getPercentage(
    resolved,
    total
  );

  let status = "Not Started";

  let statusClass = "not-started";

  if (total === 0) {
    status = "Awaiting Names";

  } else if (resolved === total) {
    status = "Completed";

    statusClass = "completed";

  } else if (resolved > 0) {
    status = "In Progress";

    statusClass = "in-progress";
  }

  return {
    ...item,

    plaintiff: String(
      item.plaintiff || ""
    ).trim(),

    pwsId: String(
      item.pwsId || ""
    ).trim(),

    caseNumber: String(
      item.caseNumber || ""
    ).trim(),

    assignedTo:
      String(item.assignedTo || "").trim() ||
      "Unassigned",

    defendants,

    total,

    sent,

    doNotEmail,

    resolved,

    pending,

    replies,

    undelivered,

    percentage,

    completed:
      total > 0 &&
      resolved === total,

    status,

    statusClass,
  };
}

// ==========================================
// CALCULATE SUMMARY
// ==========================================

function calculateSummary(records) {
  const summary = {
    totalCases: records.length,

    totalDefendants: 0,

    sent: 0,

    doNotEmail: 0,

    resolved: 0,

    pending: 0,

    completed: 0,

    remainingCases: 0,

    replies: 0,

    undelivered: 0,

    awaitingNames: 0,

    inProgress: 0,

    notStarted: 0,

    percentage: 0,
  };

  records.forEach(item => {
    summary.totalDefendants += item.total;

    summary.sent += item.sent;

    summary.doNotEmail += item.doNotEmail;

    summary.resolved += item.resolved;

    summary.pending += item.pending;

    summary.replies += item.replies;

    summary.undelivered += item.undelivered;

    if (item.total === 0) {
      summary.awaitingNames++;

    } else if (item.completed) {
      summary.completed++;

    } else if (item.resolved > 0) {
      summary.inProgress++;

    } else {
      summary.notStarted++;
    }
  });

  summary.remainingCases =
    summary.totalCases - summary.completed;

  summary.percentage = getPercentage(
    summary.resolved,
    summary.totalDefendants
  );

  return summary;
}

// ==========================================
// CALCULATE TEAM PERFORMANCE
// ==========================================

function calculateTeam(records) {
  const employeeMap = new Map();

  records.forEach(item => {
    const employee =
      item.assignedTo || "Unassigned";

    if (!employeeMap.has(employee)) {
      employeeMap.set(employee, {
        employee,

        cases: 0,

        completed: 0,

        total: 0,

        sent: 0,

        doNotEmail: 0,

        resolved: 0,

        pending: 0,

        replies: 0,

        undelivered: 0,

        percentage: 0,
      });
    }

    const member =
      employeeMap.get(employee);

    member.cases++;

    member.total += item.total;

    member.sent += item.sent;

    member.doNotEmail += item.doNotEmail;

    member.resolved += item.resolved;

    member.pending += item.pending;

    member.replies += item.replies;

    member.undelivered += item.undelivered;

    if (item.completed) {
      member.completed++;
    }
  });

  return Array.from(
    employeeMap.values()
  ).map(member => ({
    ...member,

    percentage: getPercentage(
      member.resolved,
      member.total
    ),
  }));
}

// ==========================================
// LAST SEVEN DAYS
// EASTERN TIME
// ==========================================

function getLastSevenDays() {
  const today = new Intl.DateTimeFormat(
    "sv-SE",
    {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).format(new Date());

  const referenceDate = new Date(
    `${today}T12:00:00Z`
  );

  return Array.from(
    { length: 7 },
    (_, index) => {
      const date = new Date(referenceDate);

      date.setUTCDate(
        referenceDate.getUTCDate() - 6 + index
      );

      return date.toISOString().slice(0, 10);
    }
  );
}

// ==========================================
// CALCULATE DAILY EMAIL ACTIVITY
// ACTUAL EMAILS SENT ONLY
// ==========================================

function calculateDailyActivity(records) {
  const dates = getLastSevenDays();

  const activityMap = new Map(
    dates.map(date => [date, 0])
  );

  records.forEach(item => {
    item.defendants.forEach(defendant => {
      if (
        !defendant.emailed ||
        defendant.doNotEmail ||
        !defendant.dateEmailed
      ) {
        return;
      }

      const date = defendant.dateEmailed;

      if (activityMap.has(date)) {
        activityMap.set(
          date,
          activityMap.get(date) + 1
        );
      }
    });
  });

  return dates.map(date => ({
    date,

    count: activityMap.get(date) || 0,

    label: new Date(
      `${date}T12:00:00Z`
    ).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }),
  }));
}

// ==========================================
// SUMMARY CARD
// ==========================================

function SummaryCard({
  title,
  value,
  subtitle,
  color = "",
}) {
  return (
    <div className={`ed-stat ${color}`}>
      <div className="ed-stat-title">
        {title}
      </div>

      <div className="ed-stat-value">
        {formatNumber(value)}
      </div>

      <div className="ed-stat-subtitle">
        {subtitle}
      </div>
    </div>
  );
}

// ==========================================
// PROGRESS BAR
// ==========================================

function ProgressBar({
  resolved,
  total,
  statusClass,
}) {
  const progress = getPercentage(
    resolved,
    total
  );

  return (
    <div className="ed-progress">
      <div className="ed-progress-info">
        <span>
          {formatNumber(resolved)}
          /
          {formatNumber(total)}
        </span>

        <span
          style={{
            color:
              total > 0 && resolved === total
                ? "#61e6a5"
                : total > 0 && resolved > 0
                ? "#ffab5d"
                : "#9b9eaa",

            fontWeight: 600,
          }}
        >
          {total > 0
            ? `${progress}%`
            : "—"}
        </span>
      </div>

      <div
        className="ed-progress-track"
        role="progressbar"
        aria-label="Completion progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div
          className={`ed-progress-fill ${statusClass}`}
          style={{
            width: `${progress}%`,
          }}
        />
      </div>
    </div>
  );
}

// ==========================================
// SORTABLE PROGRESS HEADER
// ==========================================

function ProgressHeader({
  direction,
  onToggle,
}) {
  return (
    <th
      aria-sort={
        direction === "desc"
          ? "descending"
          : "ascending"
      }
    >
      <button
        type="button"
        onClick={onToggle}
        title={
          direction === "desc"
            ? "Sort lowest percentage first"
            : "Sort highest percentage first"
        }
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          background: "transparent",
          border: "none",
          padding: 0,
          margin: 0,
          color: "inherit",
          font: "inherit",
          letterSpacing: "inherit",
          textTransform: "inherit",
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        Progress

        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#ff8317"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{
            transform:
              direction === "asc"
                ? "rotate(180deg)"
                : "rotate(0deg)",

            transition:
              "transform 0.2s ease",
          }}
        >
          <path d="M12 5v14" />

          <path d="m5 12 7 7 7-7" />
        </svg>
      </button>
    </th>
  );
}

// ==========================================
// DEFENDANT STATUS
// ==========================================

function DefendantStatus({ defendant }) {
  if (defendant.doNotEmail) {
    return (
      <span className="ed-badge do-not-email">
        Do Not Email
      </span>
    );
  }

  if (defendant.emailed) {
    return (
      <span className="ed-badge completed">
        Sent
      </span>
    );
  }

  return (
    <span className="ed-badge in-progress">
      Pending
    </span>
  );
}

// ==========================================
// MAIN EMAIL DASHBOARD
// ==========================================

export default function EmailDashboard() {
  const {
    data,
    loading,
    refreshing,
    error,
    refresh,
  } = useEmailData();

  // ========================================
  // DASHBOARD STATES
  // ========================================

  const [selectedSheet, setSelectedSheet] =
    useState("all");

  const [activeTab, setActiveTab] =
    useState("overview");

  const [expandedCase, setExpandedCase] =
    useState(null);

  const [search, setSearch] =
    useState("");

  const [employeeFilter, setEmployeeFilter] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("");

  const [currentPage, setCurrentPage] =
    useState(1);

  const [pageSize, setPageSize] =
    useState(10);

  // ========================================
  // DEFAULT PERCENTAGE SORTING
  // ========================================

  const [caseSort, setCaseSort] =
    useState("desc");

  const [teamSort, setTeamSort] =
    useState("desc");

  // ========================================
  // SELECTED SHEET
  // ========================================

  const isAllSheets =
    selectedSheet === "all";

  const currentSheet = EMAIL_SHEETS.find(
    sheet => sheet.id === selectedSheet
  );

  // ========================================
  // ALL RECORDS
  // ========================================

  const allRecords = useMemo(() => {
    if (!Array.isArray(data?.records)) {
      return [];
    }

    return data.records
      .filter(item =>
        SOURCE_NAMES.has(item.sheetName)
      )
      .map(normalizeCase);
  }, [data]);

  // ========================================
  // SELECTED SHEET RECORDS
  // ========================================

  const records = useMemo(() => {
    if (isAllSheets) {
      return allRecords;
    }

    return allRecords.filter(
      item =>
        item.sheetName === currentSheet.name
    );
  }, [
    allRecords,
    isAllSheets,
    currentSheet,
  ]);

  // ========================================
  // AVAILABLE SHEETS
  // ========================================

  const selectedSummaries = useMemo(() => {
    const sheets = Array.isArray(data?.sheets)
      ? data.sheets
      : [];

    if (isAllSheets) {
      return sheets.filter(sheet =>
        SOURCE_NAMES.has(sheet.sheetName)
      );
    }

    return sheets.filter(
      sheet =>
        sheet.sheetName === currentSheet.name
    );
  }, [
    data,
    isAllSheets,
    currentSheet,
  ]);

  // ========================================
  // MISSING SHEET DETECTION
  // ========================================

  const missingSheets = useMemo(() => {
    const expected = isAllSheets
      ? SOURCE_SHEETS
      : [currentSheet];

    return expected.filter(
      sheet =>
        !selectedSummaries.some(
          item =>
            item.sheetName === sheet.name
        )
    );
  }, [
    isAllSheets,
    currentSheet,
    selectedSummaries,
  ]);

  // ========================================
  // SHEET COUNTS
  // ========================================

  const sheetCounts = useMemo(() => {
    const counts = {
      all: allRecords.length,
    };

    SOURCE_SHEETS.forEach(sheet => {
      counts[sheet.id] = allRecords.filter(
        item =>
          item.sheetName === sheet.name
      ).length;
    });

    return counts;
  }, [allRecords]);

  // ========================================
  // SUMMARY
  // ========================================

  const summary = useMemo(() => {
    return calculateSummary(records);
  }, [records]);

  // ========================================
  // EMPLOYEES
  // ========================================

  const employees = useMemo(() => {
    return [
      ...new Set(
        records.map(item => item.assignedTo)
      ),
    ].sort((a, b) =>
      a.localeCompare(b)
    );
  }, [records]);

  // ========================================
  // TEAM PERFORMANCE
  // SORTED BY COMPLETION PERCENTAGE
  // ========================================

  const team = useMemo(() => {
    const teamRecords =
      calculateTeam(records);

    return sortByPercentage(
      teamRecords,
      teamSort
    );
  }, [
    records,
    teamSort,
  ]);

  // ========================================
  // DAILY ACTIVITY
  // ========================================

  const dailyActivity = useMemo(() => {
    return calculateDailyActivity(records);
  }, [records]);

  const maxActivity = Math.max(
    1,
    ...dailyActivity.map(item => item.count)
  );

  // ========================================
  // SEARCH AND FILTERING
  // ========================================

  const filteredRecords = useMemo(() => {
    const keyword =
      search.trim().toLowerCase();

    const filtered = records.filter(item => {
      const matchesSearch =
        !keyword ||
        item.plaintiff
          .toLowerCase()
          .includes(keyword) ||
        item.pwsId
          .toLowerCase()
          .includes(keyword) ||
        item.caseNumber
          .toLowerCase()
          .includes(keyword) ||
        item.assignedTo
          .toLowerCase()
          .includes(keyword) ||
        item.sheetName
          .toLowerCase()
          .includes(keyword) ||
        item.defendants.some(defendant =>
          defendant.name
            .toLowerCase()
            .includes(keyword)
        );

      const matchesEmployee =
        !employeeFilter ||
        item.assignedTo === employeeFilter;

      let matchesStatus = true;

      switch (statusFilter) {
        case "Pending Emails":
          matchesStatus = item.pending > 0;
          break;

        case "Do Not Email":
          matchesStatus = item.doNotEmail > 0;
          break;

        case "Undelivered":
          matchesStatus = item.undelivered > 0;
          break;

        case "With Replies":
          matchesStatus = item.replies > 0;
          break;

        default:
          matchesStatus =
            !statusFilter ||
            item.status === statusFilter;
      }

      return (
        matchesSearch &&
        matchesEmployee &&
        matchesStatus
      );
    });

    // Sort all filtered records before pagination.

    return sortByPercentage(
      filtered,
      caseSort
    );
  }, [
    records,
    search,
    employeeFilter,
    statusFilter,
    caseSort,
  ]);

  // ========================================
  // PAGINATION
  // ========================================

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredRecords.length / pageSize
    )
  );

  const page = Math.min(
    currentPage,
    totalPages
  );

  const startIndex =
    (page - 1) * pageSize;

  const displayedRecords =
    filteredRecords.slice(
      startIndex,
      startIndex + pageSize
    );

  // ========================================
  // RESET FILTERS
  // ========================================

  function resetFilters() {
    setSearch("");

    setEmployeeFilter("");

    setStatusFilter("");

    setExpandedCase(null);

    setCurrentPage(1);
  }

  // ========================================
  // CHANGE SHEET
  // ========================================

  function changeSheet(id) {
    setSelectedSheet(id);

    setActiveTab("overview");

    setCaseSort("desc");

    setTeamSort("desc");

    resetFilters();
  }

  // ========================================
  // TOGGLE CASE SORTING
  // ========================================

  function toggleCaseSort() {
    setCaseSort(previous =>
      previous === "desc"
        ? "asc"
        : "desc"
    );

    setExpandedCase(null);

    setCurrentPage(1);
  }

  // ========================================
  // TOGGLE TEAM SORTING
  // ========================================

  function toggleTeamSort() {
    setTeamSort(previous =>
      previous === "desc"
        ? "asc"
        : "desc"
    );
  }

  // ========================================
  // EXPAND CASE
  // ========================================

  function toggleCase(id) {
    setExpandedCase(previous =>
      previous === id ? null : id
    );
  }

  // ========================================
  // EXPORT PENDING EMAILS
  // ========================================

  function exportPending() {
    const output = [
      [
        "Sheet",
        "Plaintiff",
        "PWS ID",
        "Case Number",
        "Assigned To",
        "Defendant",
        "Status",
        "Completion Percentage",
        "Source Row",
      ],
    ];

    const source =
      activeTab === "team"
        ? sortByPercentage(records, "desc")
        : filteredRecords;

    source.forEach(item => {
      item.defendants.forEach(defendant => {
        if (
          defendant.resolved ||
          defendant.emailed ||
          defendant.doNotEmail
        ) {
          return;
        }

        output.push([
          item.sheetName,

          item.plaintiff,

          item.pwsId,

          item.caseNumber,

          item.assignedTo,

          defendant.name,

          "Pending",

          `${item.percentage}%`,

          defendant.sourceRow,
        ]);
      });
    });

    function escapeCSV(value) {
      let text = String(value ?? "");

      if (/^[=+@-]/.test(text.trimStart())) {
        text = "'" + text;
      }

      return `"${text.replace(/"/g, '""')}"`;
    }

    const csv = output
      .map(row =>
        row.map(escapeCSV).join(",")
      )
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF", csv],
      {
        type: "text/csv;charset=utf-8;",
      }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = isAllSheets
      ? "PFAS-All-Sheets-Pending-Emails.csv"
      : `PFAS-${selectedSheet}-Pending-Emails.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  // ========================================
  // LOADING
  // ========================================

  if (loading && !data) {
    return (
      <div className="ed-message">
        <div className="ed-spinner" />

        <h2>Loading Email Dashboard</h2>

        <p>
          Retrieving live email records...
        </p>
      </div>
    );
  }

  // ========================================
  // ERROR
  // ========================================

  if (!data || !selectedSummaries.length) {
    return (
      <div className="ed-message">
        <h2>Email Data Unavailable</h2>

        <p>
          {error ||
            "Unable to retrieve email records."}
        </p>

        <button
          type="button"
          className="ed-primary"
          onClick={refresh}
        >
          Retry Connection
        </button>

        {!isAllSheets && (
          <button
            type="button"
            className="ed-secondary"
            onClick={() => changeSheet("all")}
          >
            Return to All Sheets
          </button>
        )}
      </div>
    );
  }

  // ========================================
  // CHECK APPS SCRIPT COMPATIBILITY
  // ========================================

  if (
    selectedSummaries.some(
      sheet =>
        sheet.resolved === undefined ||
        sheet.doNotEmail === undefined
    )
  ) {
    return (
      <div className="ed-message">
        <h2>Apps Script Update Required</h2>

        <p>
          Deploy the latest version of your
          Email Tracker Apps Script.
        </p>

        <button
          type="button"
          className="ed-primary"
          onClick={refresh}
        >
          Retry Connection
        </button>
      </div>
    );
  }

  // ========================================
  // DONUT CHART CALCULATIONS
  // ========================================

  const sentPercentage =
    summary.totalDefendants > 0
      ? (
          summary.sent /
          summary.totalDefendants
        ) * 100
      : 0;

  const resolvedPercentage =
    summary.totalDefendants > 0
      ? (
          summary.resolved /
          summary.totalDefendants
        ) * 100
      : 0;

  // ========================================
  // DASHBOARD UI
  // ========================================

  return (
    <div className="ed-dashboard">
      <div className="ed-container">

        {/* ==================================
            HEADER
        ================================== */}

        <div className="ed-header">
          <div>
            <div
              className={`ed-source ${
                error
                  ? "error"
                  : refreshing
                  ? "refreshing"
                  : ""
              }`}
              style={{
                color: error
                  ? "#ff8585"
                  : refreshing
                  ? "#ffab5d"
                  : "#61e6a5",
              }}
            >
              <span />

              {error
                ? "RECONNECTING"
                : refreshing
                ? "REFRESHING DATA"
                : "LIVE MONITORING"}
            </div>

            <h1 tabIndex={-1}>
              PFAS Email Tracker
            </h1>

            <p>
              {currentSheet.label}

              {" · "}

              {formatNumber(summary.totalCases)}
              {" "}plaintiffs

              {" · "}

              {formatNumber(summary.completed)}
              {" "}completed

              {" · "}

              {formatNumber(summary.remainingCases)}
              {" "}remaining
            </p>
          </div>

          <div className="ed-actions">
            <button
              type="button"
              className="ed-secondary"
              disabled={refreshing}
              onClick={refresh}
            >
              <svg
                className={
                  refreshing ? "ed-spin" : ""
                }
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 0 1 9-9 9 9 0 0 1 6.74 3.03L21 9" />

                <path d="M21 3v6h-6" />

                <path d="M21 12a9 9 0 0 1-9 9 9 9 0 0 1-6.74-3.03L3 15" />

                <path d="M9 15H3v6" />
              </svg>

              {refreshing
                ? "Refreshing..."
                : "Refresh"}
            </button>

            <button
              type="button"
              className="ed-primary"
              onClick={exportPending}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v12" />

                <path d="m7 10 5 5 5-5" />

                <path d="M4 16v4h16v-4" />
              </svg>

              Export Pending
            </button>
          </div>
        </div>

        {/* ==================================
            GOOGLE SHEET SELECTORS
        ================================== */}

        <div className="ed-workbook-tabs">
          {EMAIL_SHEETS.map(sheet => (
            <button
              key={sheet.id}
              type="button"
              className={`ed-workbook-tab ${
                selectedSheet === sheet.id
                  ? "active"
                  : ""
              } ${
                sheet.id === "all"
                  ? "ed-all-sheets"
                  : ""
              }`}
              onClick={() =>
                changeSheet(sheet.id)
              }
              aria-pressed={
                selectedSheet === sheet.id
              }
            >
              <div className="ed-workbook-info">
                <span className="ed-workbook-title">
                  {sheet.label}
                </span>

                <span className="ed-workbook-caption">
                  {formatNumber(
                    sheetCounts[sheet.id]
                  )}
                  {" "}Cases
                </span>
              </div>

              <span
                className="ed-workbook-arrow"
                aria-hidden="true"
              >
                ›
              </span>
            </button>
          ))}
        </div>

        {/* ==================================
            NAVIGATION TABS
        ================================== */}

        <div className="ed-tabs">
          <button
            type="button"
            className={
              activeTab === "overview"
                ? "active"
                : ""
            }
            onClick={() =>
              setActiveTab("overview")
            }
          >
            Overview
          </button>

          <button
            type="button"
            className={
              activeTab === "team"
                ? "active"
                : ""
            }
            onClick={() =>
              setActiveTab("team")
            }
          >
            Team Performance
          </button>
        </div>

        {/* ==================================
            CONNECTION WARNING
        ================================== */}

        {error && (
          <div className="ed-alert" role="alert">
            {error}

            {" "}Showing last available data.
          </div>
        )}

        {/* ==================================
            MISSING SHEET WARNING
        ================================== */}

        {missingSheets.length > 0 && (
          <div className="ed-alert" role="alert">
            Missing sheets:
            {" "}

            {missingSheets
              .map(sheet => sheet.label)
              .join(", ")}

            . Totals include available sheets only.
          </div>
        )}

        {/* ==================================
            SUMMARY CARDS
        ================================== */}

        <div className="ed-stats ed-six-stats">
          <SummaryCard
            title="Total Plaintiffs"
            value={summary.totalCases}
            subtitle={
              isAllSheets
                ? "Across all sheets"
                : currentSheet.label
            }
          />

          <SummaryCard
            title="Total Defendants"
            value={summary.totalDefendants}
            subtitle="Actual names in Column F"
          />

          <SummaryCard
            title="Emails Sent"
            value={summary.sent}
            subtitle="Checked in Column G"
            color="green"
          />

          <SummaryCard
            title="Do Not Email"
            value={summary.doNotEmail}
            subtitle="Counted as completed"
            color="blue"
          />

          <SummaryCard
            title="Pending Emails"
            value={summary.pending}
            subtitle="Requires email"
            color="orange"
          />

          <SummaryCard
            title="Completed Cases"
            value={summary.completed}
            subtitle="All defendants resolved"
            color="green"
          />
        </div>

        {/* ==================================
            ANALYTICS
        ================================== */}

        <div className="ed-analytics">

          {/* DONUT CHART */}

          <section className="ed-panel">
            <div className="ed-panel-heading">
              <h2>Completion Progress</h2>

              <span>{currentSheet.label}</span>
            </div>

            <div className="ed-donut-layout">
              <div
                className="ed-donut"
                style={{
                  background:
                    summary.totalDefendants > 0
                      ? `conic-gradient(
                          #61e6a5 0% ${sentPercentage}%,
                          #609dff ${sentPercentage}% ${resolvedPercentage}%,
                          #ff8317 ${resolvedPercentage}% 100%
                        )`
                      : "#353740",
                }}
              >
                <div className="ed-donut-center">
                  <strong>
                    {summary.percentage}%
                  </strong>

                  <span>Completed</span>
                </div>
              </div>

              <div className="ed-legend">
                <div>
                  <span>
                    <i className="required" />

                    Actual Defendants
                  </span>

                  <strong>
                    {formatNumber(
                      summary.totalDefendants
                    )}
                  </strong>
                </div>

                <div>
                  <span>
                    <i className="ed-dot-sent" />

                    Sent
                  </span>

                  <strong>
                    {formatNumber(summary.sent)}
                  </strong>
                </div>

                <div>
                  <span>
                    <i className="ed-dot-dne" />

                    Do Not Email
                  </span>

                  <strong>
                    {formatNumber(
                      summary.doNotEmail
                    )}
                  </strong>
                </div>

                <div>
                  <span>
                    <i className="ed-dot-pending" />

                    Pending
                  </span>

                  <strong>
                    {formatNumber(summary.pending)}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          {/* EMAIL ACTIVITY */}

          <section className="ed-panel">
            <div className="ed-panel-heading">
              <h2>Emails Sent</h2>

              <span>Last 7 Days · ET</span>
            </div>

            <div className="ed-chart">
              {dailyActivity.map((item, index) => (
                <div
                  className="ed-chart-column"
                  key={item.date}
                >
                  <div
                    className="ed-chart-bar"
                    title={`${item.label}: ${item.count} emails`}
                    style={{
                      height:
                        `${(item.count / maxActivity) * 85}%`,

                      animationDelay:
                        `${index * 80}ms`,
                    }}
                  >
                    <span>
                      {formatNumber(item.count)}
                    </span>
                  </div>

                  <small>
                    {item.label}
                  </small>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* ==================================
            OVERVIEW
        ================================== */}

        {activeTab === "overview" && (
          <section className="ed-table-panel">

            {/* TOOLBAR */}

            <div className="ed-toolbar">
              <h2>
                Cases ({formatNumber(
                  filteredRecords.length
                )})
              </h2>

              <div className="ed-filters">

                {/* SEARCH */}

                <div className="ed-search">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <circle
                      cx="11"
                      cy="11"
                      r="7"
                    />

                    <path d="m20 20-4-4" />
                  </svg>

                  <input
                    type="search"
                    placeholder="Search cases or defendants..."
                    aria-label="Search cases"
                    value={search}
                    onChange={event => {
                      setSearch(
                        event.target.value
                      );

                      setCurrentPage(1);

                      setExpandedCase(null);
                    }}
                  />
                </div>

                {/* EMPLOYEE FILTER */}

                <select
                  aria-label="Employee"
                  value={employeeFilter}
                  onChange={event => {
                    setEmployeeFilter(
                      event.target.value
                    );

                    setCurrentPage(1);

                    setExpandedCase(null);
                  }}
                >
                  <option value="">
                    All Assignees
                  </option>

                  {employees.map(employee => (
                    <option
                      key={employee}
                      value={employee}
                    >
                      {employee}
                    </option>
                  ))}
                </select>

                {/* STATUS FILTER */}

                <select
                  aria-label="Status"
                  value={statusFilter}
                  onChange={event => {
                    setStatusFilter(
                      event.target.value
                    );

                    setCurrentPage(1);

                    setExpandedCase(null);
                  }}
                >
                  <option value="">
                    All Statuses
                  </option>

                  <option>Completed</option>

                  <option>In Progress</option>

                  <option>Not Started</option>

                  <option>Pending Emails</option>

                  <option>Do Not Email</option>

                  <option>Awaiting Names</option>

                  <option>Undelivered</option>

                  <option>With Replies</option>
                </select>

                {/* PERCENTAGE SORTING */}

                <select
                  aria-label="Sort cases by progress"
                  value={caseSort}
                  onChange={event => {
                    setCaseSort(
                      event.target.value
                    );

                    setCurrentPage(1);

                    setExpandedCase(null);
                  }}
                >
                  <option value="desc">
                    Highest % First
                  </option>

                  <option value="asc">
                    Lowest % First
                  </option>
                </select>

                {/* CLEAR FILTERS */}

                <button
                  type="button"
                  className="ed-secondary"
                  onClick={() => {
                    resetFilters();

                    setCaseSort("desc");
                  }}
                >
                  Clear
                </button>
              </div>
            </div>

            {/* ==================================
                MAIN CASE TABLE
            ================================== */}

            <div className="ed-table-scroll">
              <table className="ed-table">
                <thead>
                  <tr>
                    <th>Plaintiff / Entity</th>

                    <th>Case Number</th>

                    <th>Assigned To</th>

                    <th>Sent</th>

                    <th>Do Not Email</th>

                    <th>Pending</th>

                    <ProgressHeader
                      direction={caseSort}
                      onToggle={toggleCaseSort}
                    />

                    <th>Status</th>

                    <th aria-label="Expand" />
                  </tr>
                </thead>

                <tbody>
                  {displayedRecords.map(item => {
                    const caseId =
                      getCaseId(item);

                    const expanded =
                      expandedCase === caseId;

                    return (
                      <React.Fragment key={caseId}>
                        <tr
                          className={`ed-case ${
                            expanded
                              ? "expanded"
                              : ""
                          }`}
                          onClick={() =>
                            toggleCase(caseId)
                          }
                        >
                          {/* PLAINTIFF */}

                          <td>
                            <div className="ed-plaintiff">
                              <strong>
                                {item.plaintiff}
                              </strong>

                              <span>
                                {item.pwsId || "—"}
                              </span>

                              {isAllSheets && (
                                <span className="ed-sheet-tag">
                                  {getSheetLabel(
                                    item.sheetName
                                  )}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* CASE NUMBER */}

                          <td>
                            {item.caseNumber || "—"}
                          </td>

                          {/* EMPLOYEE */}

                          <td>
                            {item.assignedTo}
                          </td>

                          {/* SENT */}

                          <td>
                            <span className="ed-text-green">
                              {formatNumber(item.sent)}
                            </span>
                          </td>

                          {/* DO NOT EMAIL */}

                          <td>
                            <span className="ed-text-blue">
                              {formatNumber(
                                item.doNotEmail
                              )}
                            </span>
                          </td>

                          {/* PENDING */}

                          <td>
                            <span className="ed-orange">
                              {formatNumber(
                                item.pending
                              )}
                            </span>
                          </td>

                          {/* PROGRESS */}

                          <td>
                            <ProgressBar
                              resolved={item.resolved}
                              total={item.total}
                              statusClass={
                                item.statusClass
                              }
                            />
                          </td>

                          {/* STATUS */}

                          <td>
                            <span
                              className={
                                `ed-badge ${item.statusClass}`
                              }
                            >
                              {item.status}
                            </span>

                            {item.undelivered > 0 && (
                              <div className="ed-delivery-warning">
                                {item.undelivered}
                                {" "}undelivered
                              </div>
                            )}
                          </td>

                          {/* EXPAND BUTTON */}

                          <td>
                            <button
                              type="button"
                              className={`ed-expand ${
                                expanded ? "open" : ""
                              }`}
                              aria-expanded={expanded}
                              aria-label={
                                `Toggle ${item.plaintiff}`
                              }
                            >
                              <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                aria-hidden="true"
                              >
                                <path d="m9 18 6-6-6-6" />
                              </svg>
                            </button>
                          </td>
                        </tr>

                        {/* ==================================
                            EXPANDED DEFENDANTS
                        ================================== */}

                        {expanded && (
                          <tr className="ed-expanded">
                            <td colSpan={9}>
                              <div className="ed-details">

                                {/* DETAILS HEADER */}

                                <div className="ed-details-heading">
                                  <h3>
                                    Defendants ({item.total})

                                    <span>
                                      {item.pending}
                                      {" "}pending
                                    </span>
                                  </h3>

                                  <small>
                                    {item.resolved}
                                    {" "}of{" "}
                                    {item.total}
                                    {" "}completed

                                    {" · "}

                                    {item.total > 0
                                      ? `${item.percentage}%`
                                      : "Awaiting Names"}
                                  </small>
                                </div>

                                {/* BREAKDOWN */}

                                <div className="ed-breakdown">
                                  <span className="ed-text-green">
                                    Sent: {item.sent}
                                  </span>

                                  <span className="ed-text-blue">
                                    Do Not Email: {item.doNotEmail}
                                  </span>

                                  <span className="ed-orange">
                                    Pending: {item.pending}
                                  </span>

                                  {item.hasReplies && (
                                    <span>
                                      Replies: {item.replies}
                                    </span>
                                  )}

                                  {item.undelivered > 0 && (
                                    <span
                                      style={{
                                        color: "#ff8585",
                                      }}
                                    >
                                      Undelivered: {item.undelivered}
                                    </span>
                                  )}

                                  {isAllSheets && (
                                    <span>
                                      {getSheetLabel(
                                        item.sheetName
                                      )}
                                    </span>
                                  )}
                                </div>

                                {/* NO DEFENDANT NAMES */}

                                {item.total === 0 ? (
                                  <div className="ed-no-names">
                                    No defendant names entered
                                    in Column F.
                                  </div>
                                ) : (
                                  <table className="ed-defendants">

                                    {/* DEFENDANT HEADERS */}

                                    <thead>
                                      <tr>
                                        <th>Defendant</th>

                                        <th>Email Status</th>

                                        <th>Date Emailed</th>

                                        {item.hasDeliveryStatus && (
                                          <th>
                                            Delivery Status
                                          </th>
                                        )}

                                        {item.hasEvidence && (
                                          <th>
                                            Email Reference
                                          </th>
                                        )}

                                        {item.hasReplies && (
                                          <th>
                                            Reply Received
                                          </th>
                                        )}

                                        {item.hasNotes && (
                                          <th>Notes</th>
                                        )}
                                      </tr>
                                    </thead>

                                    {/* DEFENDANT RECORDS */}

                                    <tbody>
                                      {[...item.defendants]
                                        .sort(
                                          (a, b) =>
                                            Number(a.resolved) -
                                            Number(b.resolved)
                                        )
                                        .map(
                                          (defendant, index) => (
                                            <tr
                                              key={
                                                defendant.id ??
                                                `${caseId}-${index}`
                                              }
                                            >
                                              {/* DEFENDANT NAME */}

                                              <td>
                                                <label className="ed-checkbox">
                                                  <input
                                                    type="checkbox"
                                                    checked={
                                                      defendant.emailed
                                                    }
                                                    disabled
                                                    readOnly
                                                  />

                                                  <span>
                                                    {defendant.name}
                                                  </span>
                                                </label>
                                              </td>

                                              {/* EMAIL STATUS */}

                                              <td>
                                                <DefendantStatus
                                                  defendant={
                                                    defendant
                                                  }
                                                />
                                              </td>

                                              {/* DATE EMAILED */}

                                              <td>
                                                {defendant.doNotEmail
                                                  ? "Not required"
                                                  : formatDate(
                                                      defendant.dateEmailed
                                                    )}
                                              </td>

                                              {/* DELIVERY STATUS */}

                                              {item.hasDeliveryStatus && (
                                                <td>
                                                  <span
                                                    className={
                                                      defendant.undelivered
                                                        ? "ed-badge review"
                                                        : ""
                                                    }
                                                  >
                                                    {defendant.deliveryStatus ||
                                                      "—"}
                                                  </span>
                                                </td>
                                              )}

                                              {/* EMAIL REFERENCE */}

                                              {item.hasEvidence && (
                                                <td>
                                                  {/^https?:\/\//i.test(
                                                    defendant.evidence
                                                  ) ? (
                                                    <a
                                                      href={
                                                        defendant.evidence
                                                      }
                                                      className="ed-link"
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                    >
                                                      View Link ↗
                                                    </a>
                                                  ) : (
                                                    defendant.evidence ||
                                                    "—"
                                                  )}
                                                </td>
                                              )}

                                              {/* REPLY STATUS */}

                                              {item.hasReplies && (
                                                <td>
                                                  {defendant.doNotEmail ? (
                                                    "—"
                                                  ) : (
                                                    <span
                                                      className={`ed-badge ${
                                                        defendant.acknowledged
                                                          ? "completed"
                                                          : "not-started"
                                                      }`}
                                                    >
                                                      {defendant.acknowledged
                                                        ? "Received"
                                                        : "Awaiting"}
                                                    </span>
                                                  )}
                                                </td>
                                              )}

                                              {/* NOTES */}

                                              {item.hasNotes && (
                                                <td>
                                                  {defendant.notes ||
                                                    "—"}
                                                </td>
                                              )}
                                            </tr>
                                          )
                                        )}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* EMPTY STATE */}

                  {!displayedRecords.length && (
                    <tr>
                      <td
                        className="ed-empty"
                        colSpan={9}
                      >
                        No matching cases found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* ==================================
                PAGINATION
            ================================== */}

            <div className="ed-pagination">
              <div>
                <span>Show</span>

                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={event => {
                    setPageSize(
                      Number(event.target.value)
                    );

                    setCurrentPage(1);

                    setExpandedCase(null);
                  }}
                >
                  {[10, 25, 50, 100].map(size => (
                    <option
                      key={size}
                      value={size}
                    >
                      {size}
                    </option>
                  ))}
                </select>

                <span>
                  Showing{" "}

                  {filteredRecords.length
                    ? formatNumber(startIndex + 1)
                    : 0}

                  –

                  {formatNumber(
                    Math.min(
                      startIndex + pageSize,
                      filteredRecords.length
                    )
                  )}

                  {" "}of{" "}

                  {formatNumber(
                    filteredRecords.length
                  )}
                </span>
              </div>

              <div>
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => {
                    setCurrentPage(page - 1);

                    setExpandedCase(null);
                  }}
                >
                  Previous
                </button>

                <span>
                  {page} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={page === totalPages}
                  onClick={() => {
                    setCurrentPage(page + 1);

                    setExpandedCase(null);
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ==================================
            TEAM PERFORMANCE
        ================================== */}

        {activeTab === "team" && (
          <section className="ed-table-panel">

            {/* TEAM TOOLBAR */}

            <div className="ed-toolbar">
              <h2>
                Team Performance — {currentSheet.label}
              </h2>

              <div className="ed-filters">
                <select
                  aria-label="Sort employees by progress"
                  value={teamSort}
                  onChange={event =>
                    setTeamSort(event.target.value)
                  }
                >
                  <option value="desc">
                    Highest % First
                  </option>

                  <option value="asc">
                    Lowest % First
                  </option>
                </select>
              </div>
            </div>

            {/* TEAM TABLE */}

            <div className="ed-table-scroll">
              <table className="ed-table">
                <thead>
                  <tr>
                    <th>Employee</th>

                    <th>Assigned Cases</th>

                    <th>Completed Cases</th>

                    <th>Actual Defendants</th>

                    <th>Sent</th>

                    <th>Do Not Email</th>

                    <th>Pending</th>

                    <ProgressHeader
                      direction={teamSort}
                      onToggle={toggleTeamSort}
                    />
                  </tr>
                </thead>

                <tbody>
                  {team.map(item => (
                    <tr key={item.employee}>

                      {/* EMPLOYEE */}

                      <td>
                        <button
                          type="button"
                          className="ed-employee"
                          onClick={() => {
                            resetFilters();

                            setEmployeeFilter(
                              item.employee
                            );

                            setCaseSort("desc");

                            setActiveTab("overview");
                          }}
                        >
                          <span className="ed-avatar">
                            {item.employee
                              .split(" ")
                              .filter(Boolean)
                              .slice(0, 2)
                              .map(word => word[0])
                              .join("")
                              .toUpperCase()}
                          </span>

                          {item.employee}
                        </button>
                      </td>

                      {/* ASSIGNED CASES */}

                      <td>
                        {formatNumber(item.cases)}
                      </td>

                      {/* COMPLETED CASES */}

                      <td>
                        <span className="ed-text-green">
                          {formatNumber(
                            item.completed
                          )}
                        </span>
                      </td>

                      {/* ACTUAL DEFENDANTS */}

                      <td>
                        {formatNumber(item.total)}
                      </td>

                      {/* EMAILS SENT */}

                      <td>
                        <span className="ed-text-green">
                          {formatNumber(item.sent)}
                        </span>
                      </td>

                      {/* DO NOT EMAIL */}

                      <td>
                        <span className="ed-text-blue">
                          {formatNumber(
                            item.doNotEmail
                          )}
                        </span>
                      </td>

                      {/* PENDING */}

                      <td>
                        <span className="ed-orange">
                          {formatNumber(
                            item.pending
                          )}
                        </span>
                      </td>

                      {/* PROGRESS */}

                      <td>
                        <ProgressBar
                          resolved={item.resolved}
                          total={item.total}
                          statusClass={
                            item.total > 0 &&
                            item.resolved === item.total
                              ? "completed"
                              : item.resolved > 0
                              ? "in-progress"
                              : "not-started"
                          }
                        />
                      </td>
                    </tr>
                  ))}

                  {/* EMPTY TEAM STATE */}

                  {!team.length && (
                    <tr>
                      <td
                        className="ed-empty"
                        colSpan={8}
                      >
                        No team records available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================================
            FOOTER
        ================================== */}

        <div className="ed-footer">
          {isAllSheets
            ? `${selectedSummaries.length} Google Sheets`
            : currentSheet.name}

          {" · "}

          Last updated{" "}

          {formatTimestamp(data.lastUpdated)} ET

          {" · "}

          Automatic refresh every 15 seconds
        </div>
      </div>
    </div>
  );
}