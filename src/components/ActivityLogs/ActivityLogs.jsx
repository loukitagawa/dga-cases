import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  Square,
  SquareCheck
} from "lucide-react";
import useTeamActivity from "../../hooks/useTeamActivity";
import "./ActivityLogs.css";

const PAGE_SIZE = 10;

function ActivityRow({ entry }) {
  const { recordName, sheet, field, cell, action, date } = entry;
  const checked = action === "Checked";
  const StatusIcon = checked ? SquareCheck : Square;

  return (
    <tr role="row">
      <th scope="row" role="rowheader">{recordName || "Unnamed record"}</th>
      <td role="cell"><span className="log-campaign">{sheet || "—"}</span></td>
      <td role="cell" className="log-change">
        {field || "—"}
        {cell && <span className="log-cell">Cell {cell}</span>}
      </td>
      <td role="cell">
        <span className="log-action" data-checked={checked}>
          <StatusIcon aria-hidden="true" size={15} />
          {action || "—"}
        </span>
      </td>
      <td role="cell" className="log-date">{date || "—"}</td>
    </tr>
  );
}

export default function ActivityLogs() {
  const { activities, loading, error } = useTeamActivity();
  const [requestedPage, setRequestedPage] = useState(0);
  const tableHeading = useRef(null);
  const total = activities.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount - 1);
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, total);
  const status = error ? "Connection unavailable" : loading ? "Connecting" : "Refreshes every 15 seconds";

  function goToPage(nextPage) {
    setRequestedPage(nextPage);
    tableHeading.current?.focus();
  }

  return (
    <div className="activity-logs">
      <header className="log-heading">
        <div className="log-heading-title">
          <span className="log-heading-icon"><History aria-hidden="true" size={23} /></span>
          <h1 tabIndex={-1}>Activity Logs</h1>
        </div>
        <span className="log-feed-status" data-error={Boolean(error)} role="status">
          <RefreshCw aria-hidden="true" size={14} />
          {status}
        </span>
      </header>

      <section className="log-panel" aria-labelledby="log-panel-title" aria-busy={loading}>
        <div className="log-panel-heading">
          <h2 id="log-panel-title" ref={tableHeading} tabIndex={-1}>Team Activity</h2>
          {!loading && <span>{total} {total === 1 ? "update" : "updates"}</span>}
        </div>

        {error && <p className="log-message" role="alert">{String(error)}</p>}

        {total > 0 ? (
          <>
            <table className="log-table" aria-labelledby="log-panel-title" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Record</th>
                  <th scope="col" role="columnheader">Campaign</th>
                  <th scope="col" role="columnheader">Field updated</th>
                  <th scope="col" role="columnheader">Action</th>
                  <th scope="col" role="columnheader">Updated at</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {activities.slice(start, end).map((entry, index) => (
                  <ActivityRow key={entry.id ?? start + index} entry={entry} />
                ))}
              </tbody>
            </table>

            <footer className="log-footer">
              <span aria-live="polite">Showing {start + 1}–{end} of {total}</span>
              {pageCount > 1 && (
                <nav className="log-pagination" aria-label="Activity pagination">
                  <button type="button" disabled={page === 0} onClick={() => goToPage(page - 1)}>
                    <ChevronLeft size={15} aria-hidden="true" />
                    Previous
                  </button>
                  <span>Page {page + 1} of {pageCount}</span>
                  <button type="button" disabled={page === pageCount - 1} onClick={() => goToPage(page + 1)}>
                    Next
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </footer>
          </>
        ) : (
          <div className="log-empty" role="status">
            <History size={24} aria-hidden="true" />
            <strong>{loading ? "Loading activity…" : error ? "Activity unavailable" : "No activity yet"}</strong>
            {!loading && !error && <p>Checkbox updates will appear here.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
