import React, {
  useMemo,
  useState,
} from "react";

import useEmailData from "../../hooks/useEmailData";

import "./EmailDashboard.css";

// ==========================================
// THREE INDEPENDENT SHEETS
// ==========================================

const EMAIL_SHEETS = [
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

// ==========================================
// HELPERS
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

function formatTimestamp(value) {
  if (!value) return "—";

  return new Date(value).toLocaleString(
    "en-US",
    {
      timeZone: "America/New_York",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }
  );
}

function getPercentage(value, total) {
  if (!total) return 0;

  return Math.min(
    Math.round((value / total) * 100),
    100
  );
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
        {Number(value || 0).toLocaleString()}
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
          {resolved}/{total}
        </span>

        <span>
          {total ? `${progress}%` : "—"}
        </span>
      </div>

      <div className="ed-progress-track">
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
// MAIN COMPONENT
// ==========================================

export default function EmailDashboard() {
  const {
    data,
    loading,
    refreshing,
    error,
    refresh,
  } = useEmailData();

  const [selectedSheet, setSelectedSheet] =
    useState("18");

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
  // SELECTED SHEET
  // ========================================

  const currentSheet = EMAIL_SHEETS.find(
    sheet => sheet.id === selectedSheet
  );

  const records = useMemo(() => {
    return (data?.records || []).filter(
      item =>
        item.sheetName === currentSheet.name
    );
  }, [data, currentSheet]);

  const summary = useMemo(() => {
    return (data?.sheets || []).find(
      sheet =>
        sheet.sheetName === currentSheet.name
    );
  }, [data, currentSheet]);

  // ========================================
  // SHEET COUNTS
  // ========================================

  const sheetCounts = useMemo(() => {
    const counts = {};

    EMAIL_SHEETS.forEach(sheet => {
      const result = data?.sheets?.find(
        item => item.sheetName === sheet.name
      );

      counts[sheet.id] =
        result?.totalCases || 0;
    });

    return counts;
  }, [data]);

  // ========================================
  // EMPLOYEES
  // ========================================

  const employees = useMemo(() => {
    return [
      ...new Set(
        records.map(item => item.assignedTo)
      ),
    ].sort();
  }, [records]);

  // ========================================
  // TEAM
  // ========================================

  const team = summary?.team || [];

  // ========================================
  // DAILY ACTIVITY
  // ========================================

  const dailyActivity = useMemo(() => {
    return (summary?.dailyActivity || []).map(
      item => ({
        ...item,

        label: new Date(
          `${item.date}T12:00:00Z`
        ).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        }),
      })
    );
  }, [summary]);

  const maxActivity = Math.max(
    1,
    ...dailyActivity.map(item => item.count)
  );

  // ========================================
  // FILTERING
  // ========================================

  const filteredRecords = useMemo(() => {
    const keyword =
      search.trim().toLowerCase();

    return records.filter(item => {
      const matchesSearch =
        item.plaintiff.toLowerCase().includes(keyword) ||
        item.pwsId.toLowerCase().includes(keyword) ||
        item.caseNumber.toLowerCase().includes(keyword) ||
        item.assignedTo.toLowerCase().includes(keyword) ||
        item.defendants.some(defendant =>
          defendant.name.toLowerCase().includes(keyword)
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
  }, [
    records,
    search,
    employeeFilter,
    statusFilter,
  ]);

  // ========================================
  // PAGINATION
  // ========================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRecords.length / pageSize)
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

    resetFilters();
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
  // EXPORT ACTUAL PENDING EMAILS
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
        "Source Row",
      ],
    ];

    const source =
      activeTab === "team"
        ? records
        : filteredRecords;

    source.forEach(item => {
      item.defendants.forEach(defendant => {
        // Exclude Sent and Do Not Email.

        if (defendant.resolved) return;

        output.push([
          item.sheetName,
          item.plaintiff,
          item.pwsId,
          item.caseNumber,
          item.assignedTo,
          defendant.name,
          "Pending",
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

    link.download =
      `PFAS-${selectedSheet}-Pending-Emails.csv`;

    link.click();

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

        <p>Retrieving live email records...</p>
      </div>
    );
  }

  // ========================================
  // ERROR
  // ========================================

  if (!data || !summary) {
    return (
      <div className="ed-message">
        <h2>Email Data Unavailable</h2>

        <p>
          {error ||
            "Unable to retrieve the selected sheet."}
        </p>

        <button
          className="ed-primary"
          onClick={refresh}
        >
          Retry Connection
        </button>
      </div>
    );
  }

  // Detect an outdated Apps Script deployment.

  if (
    summary.resolved === undefined ||
    summary.doNotEmail === undefined
  ) {
    return (
      <div className="ed-message">
        <h2>Apps Script Update Required</h2>

        <p>
          Deploy the latest version of your
          Email Tracker Apps Script.
        </p>

        <button
          className="ed-primary"
          onClick={refresh}
        >
          Retry Connection
        </button>
      </div>
    );
  }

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

        {/* HEADER */}

        <div className="ed-header">
          <div>
            <div
              className="ed-source"
              style={{
                color: error
                  ? "#ff8585"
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

            <h1>PFAS Email Tracker</h1>

            <p>
              {currentSheet.label}
              {" · "}
              {summary.totalCases} plaintiffs
              {" · "}
              {summary.completed} completed
              {" · "}
              {summary.remainingCases} remaining
            </p>
          </div>

          <div className="ed-actions">
            <button
              className="ed-secondary"
              disabled={refreshing}
              onClick={refresh}
            >
              {refreshing
                ? "Refreshing..."
                : "↻ Refresh"}
            </button>

            <button
              className="ed-primary"
              onClick={exportPending}
            >
              ↓ Export Pending
            </button>
          </div>
        </div>

        {/* THREE SEPARATE SHEETS */}

        <div className="ed-workbook-tabs">
          {EMAIL_SHEETS.map(sheet => (
            <button
              key={sheet.id}
              className={`ed-workbook-tab ${
                selectedSheet === sheet.id
                  ? "active"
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
                  {sheetCounts[sheet.id]} Cases
                </span>
              </div>

              <span className="ed-workbook-arrow">
                ›
              </span>
            </button>
          ))}
        </div>

        {/* TABS */}

        <div className="ed-tabs">
          <button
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

        {error && (
          <div className="ed-alert">
            {error}

            {" "}Showing last available data.
          </div>
        )}

        {/* SUMMARY */}

        <div className="ed-stats ed-six-stats">
          <SummaryCard
            title="Total Plaintiffs"
            value={summary.totalCases}
            subtitle={currentSheet.label}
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

        {/* ANALYTICS */}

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
                  background: `conic-gradient(
                    #61e6a5 0% ${sentPercentage}%,
                    #609dff ${sentPercentage}% ${resolvedPercentage}%,
                    #ff8317 ${resolvedPercentage}% 100%
                  )`,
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
                    {summary.totalDefendants.toLocaleString()}
                  </strong>
                </div>

                <div>
                  <span>
                    <i className="ed-dot-sent" />
                    Sent
                  </span>

                  <strong>
                    {summary.sent.toLocaleString()}
                  </strong>
                </div>

                <div>
                  <span>
                    <i className="ed-dot-dne" />
                    Do Not Email
                  </span>

                  <strong>
                    {summary.doNotEmail.toLocaleString()}
                  </strong>
                </div>

                <div>
                  <span>
                    <i className="ed-dot-pending" />
                    Pending
                  </span>

                  <strong>
                    {summary.pending.toLocaleString()}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          {/* DAILY ACTIVITY */}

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
                    title={`${item.label}: ${item.count}`}
                    style={{
                      height:
                        `${(item.count / maxActivity) * 85}%`,
                      animationDelay:
                        `${index * 80}ms`,
                    }}
                  >
                    <span>{item.count}</span>
                  </div>

                  <small>{item.label}</small>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* OVERVIEW */}

        {activeTab === "overview" && (
          <section className="ed-table-panel">
            <div className="ed-toolbar">
              <h2>
                Cases ({filteredRecords.length})
              </h2>

              <div className="ed-filters">
                <div className="ed-search">
                  <input
                    type="search"
                    placeholder="Search cases or defendants..."
                    aria-label="Search cases"
                    value={search}
                    onChange={event => {
                      setSearch(event.target.value);

                      setCurrentPage(1);
                    }}
                  />
                </div>

                <select
                  aria-label="Employee"
                  value={employeeFilter}
                  onChange={event => {
                    setEmployeeFilter(
                      event.target.value
                    );

                    setCurrentPage(1);
                  }}
                >
                  <option value="">
                    All Assignees
                  </option>

                  {employees.map(employee => (
                    <option key={employee}>
                      {employee}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Status"
                  value={statusFilter}
                  onChange={event => {
                    setStatusFilter(
                      event.target.value
                    );

                    setCurrentPage(1);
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

                <button
                  className="ed-secondary"
                  onClick={resetFilters}
                >
                  Clear
                </button>
              </div>
            </div>

            {/* MAIN CASE TABLE */}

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
                    <th>Progress</th>
                    <th>Status</th>
                    <th aria-label="Expand" />
                  </tr>
                </thead>

                <tbody>
                  {displayedRecords.map(item => {
                    const expanded =
                      expandedCase === item.id;

                    return (
                      <React.Fragment key={item.id}>
                        <tr
                          className={`ed-case ${
                            expanded ? "expanded" : ""
                          }`}
                          onClick={() =>
                            toggleCase(item.id)
                          }
                        >
                          <td>
                            <div className="ed-plaintiff">
                              <strong>
                                {item.plaintiff}
                              </strong>

                              <span>
                                {item.pwsId || "—"}
                              </span>
                            </div>
                          </td>

                          <td>
                            {item.caseNumber || "—"}
                          </td>

                          <td>{item.assignedTo}</td>

                          <td>
                            <span className="ed-text-green">
                              {item.sent}
                            </span>
                          </td>

                          <td>
                            <span className="ed-text-blue">
                              {item.doNotEmail}
                            </span>
                          </td>

                          <td>
                            <span className="ed-orange">
                              {item.pending}
                            </span>
                          </td>

                          <td>
                            <ProgressBar
                              resolved={item.resolved}
                              total={item.total}
                              statusClass={
                                item.statusClass
                              }
                            />
                          </td>

                          <td>
                            <span
                              className={`ed-badge ${item.statusClass}`}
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

                          <td>
                            <button
                              className={`ed-expand ${
                                expanded ? "open" : ""
                              }`}
                              aria-expanded={expanded}
                              aria-label={`Toggle ${item.plaintiff}`}
                            >
                              <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                              >
                                <path d="m9 18 6-6-6-6" />
                              </svg>
                            </button>
                          </td>
                        </tr>

                        {/* EXPANDED DEFENDANTS */}

                        {expanded && (
                          <tr className="ed-expanded">
                            <td colSpan={9}>
                              <div className="ed-details">
                                <div className="ed-details-heading">
                                  <h3>
                                    Defendants ({item.total})

                                    <span>
                                      {item.pending} pending
                                    </span>
                                  </h3>

                                  <small>
                                    {item.resolved} of {item.total}
                                    {" "}completed
                                  </small>
                                </div>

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
                                </div>

                                {item.total === 0 ? (
                                  <div className="ed-no-names">
                                    No defendant names entered
                                    in Column F.
                                  </div>
                                ) : (
                                  <table className="ed-defendants">
                                    <thead>
                                      <tr>
                                        <th>Defendant</th>

                                        <th>Email Status</th>

                                        <th>Date Emailed</th>

                                        {item.hasDeliveryStatus && (
                                          <th>Delivery Status</th>
                                        )}

                                        {item.hasEvidence && (
                                          <th>Email Reference</th>
                                        )}

                                        {item.hasReplies && (
                                          <th>Reply Received</th>
                                        )}

                                        {item.hasNotes && (
                                          <th>Notes</th>
                                        )}
                                      </tr>
                                    </thead>

                                    <tbody>
                                      {[...item.defendants]
                                        .sort(
                                          (a, b) =>
                                            Number(a.resolved) -
                                            Number(b.resolved)
                                        )
                                        .map(defendant => (
                                          <tr key={defendant.id}>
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

                                            <td>
                                              <DefendantStatus
                                                defendant={defendant}
                                              />
                                            </td>

                                            <td>
                                              {defendant.doNotEmail
                                                ? "Not required"
                                                : formatDate(
                                                    defendant.dateEmailed
                                                  )}
                                            </td>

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

                                            {item.hasNotes && (
                                              <td>
                                                {defendant.notes || "—"}
                                              </td>
                                            )}
                                          </tr>
                                        ))}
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

            {/* PAGINATION */}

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
                  }}
                >
                  {[10, 25, 50, 100].map(size => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>

                <span>
                  Showing{" "}
                  {filteredRecords.length
                    ? startIndex + 1
                    : 0}
                  –
                  {Math.min(
                    startIndex + pageSize,
                    filteredRecords.length
                  )}
                  {" "}of {filteredRecords.length}
                </span>
              </div>

              <div>
                <button
                  disabled={page === 1}
                  onClick={() =>
                    setCurrentPage(page - 1)
                  }
                >
                  Previous
                </button>

                <span>
                  {page} / {totalPages}
                </span>

                <button
                  disabled={page === totalPages}
                  onClick={() =>
                    setCurrentPage(page + 1)
                  }
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TEAM PERFORMANCE */}

        {activeTab === "team" && (
          <section className="ed-table-panel">
            <div className="ed-toolbar">
              <h2>
                Team Performance — {currentSheet.label}
              </h2>
            </div>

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
                    <th>Progress</th>
                  </tr>
                </thead>

                <tbody>
                  {team.map(item => (
                    <tr key={item.employee}>
                      <td>
                        <button
                          className="ed-employee"
                          onClick={() => {
                            resetFilters();

                            setEmployeeFilter(
                              item.employee
                            );

                            setActiveTab("overview");
                          }}
                        >
                          <span className="ed-avatar">
                            {item.employee
                              .split(" ")
                              .filter(Boolean)
                              .slice(0, 2)
                              .map(word => word[0])
                              .join("")}
                          </span>

                          {item.employee}
                        </button>
                      </td>

                      <td>{item.cases}</td>

                      <td>{item.completed}</td>

                      <td>{item.total}</td>

                      <td>
                        <span className="ed-text-green">
                          {item.sent}
                        </span>
                      </td>

                      <td>
                        <span className="ed-text-blue">
                          {item.doNotEmail}
                        </span>
                      </td>

                      <td>
                        <span className="ed-orange">
                          {item.pending}
                        </span>
                      </td>

                      <td>
                        <ProgressBar
                          resolved={item.resolved}
                          total={item.total}
                          statusClass={
                            item.total > 0 &&
                            item.resolved === item.total
                              ? "completed"
                              : "in-progress"
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* FOOTER */}

        <div className="ed-footer">
          {currentSheet.name}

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