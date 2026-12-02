
import {
  useEffect,
  useState
} from "react";

import {
  getPacerData
} from "../services/pacerApi";

// ==========================================
// CONFIGURATION
// ==========================================

const REFRESH_INTERVAL = 30000;

const INITIAL_DATA = {
  pfas: [],

  sma: [],

  schoolDistricts: null,

  activities: [],

  summary: {
    // PFAS
    pfasFiled: null,
    pfasDropboxUploads: null,
    pfasPendingDocuments: null,
    pfasNotFiled: null,
    totalPfasRecords: null,

    // SMA
    smaFiled: null,
    smaCaseAssignmentToYgr: null,
    smaFiledSummons: null,
    smaConfirmationIssued: null,
    smaEmailSummons: null,
    totalSmaRecords: null,

    // SCHOOL DISTRICTS
    schoolDistrictFiled: null,
    schoolDistrictNotFiled: null,
    schoolDistrictCaseAssignmentToYgr: null,
    schoolDistrictProposedSummonsFiled: null,
    schoolDistrictSummonsIssued: null,
    schoolDistrictEmailSummons: null,
    totalSchoolDistrictRecords: null
  },

  schoolDistrictLastSync: null,

  lastUpdated: null
};

// ==========================================
// MAIN HOOK
// ==========================================

export default function usePacerData() {
  const [data, setData] =
    useState(INITIAL_DATA);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {
    let active = true;
    let controller = null;
    let pending = false;

    async function loadData() {
      if (!active || pending) return;

      pending = true;

      const currentController =
        new AbortController();

      controller = currentController;

      try {
        const result = await getPacerData(
          currentController.signal
        );

        if (
          active &&
          !currentController.signal.aborted
        ) {
          setData({
            ...INITIAL_DATA,

            ...result,

            summary: {
              ...INITIAL_DATA.summary,
              ...result.summary
            }
          });

          setError("");
        }

      } catch (err) {
        if (
          active &&
          !currentController.signal.aborted
        ) {
          setError(
            err.message ||
            "Unable to retrieve PACER records."
          );
        }

      } finally {
        pending = false;

        if (
          active &&
          !currentController.signal.aborted
        ) {
          setLoading(false);
        }
      }
    }

    loadData();

    const interval = setInterval(
      loadData,
      REFRESH_INTERVAL
    );

    return () => {
      active = false;

      clearInterval(interval);

      controller?.abort();
    };

  }, []);

  return {
    data,
    loading,
    error
  };
}
