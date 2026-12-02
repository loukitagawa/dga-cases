
import { School } from "lucide-react";

import CaseTable from "../CaseTable/CaseTable";

import "./SchoolDistrictsTable.css";

// ==========================================
// TABLE COLUMNS
// ==========================================

const COLUMNS = [
  {
    key: "plaintiff",
    label: "Plaintiff"
  },
  {
    key: "filer",
    label: "Filer"
  },
  {
    key: "caseNumber",
    label: "Case number"
  },
  {
    key: "complaintCcsFiled",
    label: "Complaint + CCS Filed",
    checkbox: true
  },
  {
    key: "dateFiled",
    label: "Date filed"
  },
  {
    key: "caseAssignmentToYgr",
    label: "Case Assignment to YGR",
    checkbox: true
  },
  {
    key: "proposedSummonsFiled",
    label: "Proposed Summons Filed",
    checkbox: true
  },
  {
    key: "summonsIssued",
    label: "Summons Issued",
    checkbox: true
  },
  {
    key: "emailSummonsToDefendantGroup",
    label: "Email Summons to Defendant Group",
    checkbox: true
  }
];

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function SchoolDistrictsTable({
  records,
  loading,
  error,
  viewport
}) {
  const connected =
    Array.isArray(records);

  const missingFeed =
    !connected && !loading && !error;

  return (
    <div className="school-districts-wrapper">

      <CaseTable
        id="school-districts"

        title="SMA School Districts"

        description={
          missingFeed
            ? "Waiting for the Google Sheets feed"
            : "Case records and filing checklist"
        }

        icon={School}

        columns={COLUMNS}

        records={
          connected
            ? records
            : []
        }

        viewport={viewport}

        loading={loading}

        error={
          error ||
          (missingFeed
            ? "School District feed unavailable."
            : "")
        }
      />

    </div>
  );
}
