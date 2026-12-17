import { useCallback, useEffect, useRef, useState } from "react";
import { getAdminOverview } from "api/overview";
import { getErrorMessage } from "errors/normalizeError";
import {
  ADMIN_BOOKING_EVENT,
  ADMIN_COMPLAINT_EVENT,
  ADMIN_FINANCE_EVENT,
  ADMIN_TECHNICIAN_EVENT,
  ADMIN_TECH_REQUEST_EVENT,
} from "hooks/useAdminSocket";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";

const OVERVIEW_SYNC_EVENTS = [
  ADMIN_BOOKING_EVENT,
  ADMIN_COMPLAINT_EVENT,
  ADMIN_FINANCE_EVENT,
  ADMIN_TECHNICIAN_EVENT,
  ADMIN_TECH_REQUEST_EVENT,
];

export default function useAdminOverview(
  range = "today",
  { enabled = true, debounceMs = 1500 } = {}
) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const reqIdRef = useRef(0);
  const hasDataRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadOverview = useCallback(
    async ({ silent = false } = {}) => {
      if (!enabled || !mountedRef.current) return null;
      const reqId = ++reqIdRef.current;
      if (silent) {
        setRefreshing(true);
      } else if (!hasDataRef.current) {
        setLoading(true);
      }
      setError("");

      const { data, error: apiErr } = await getAdminOverview(range);
      if (!mountedRef.current || reqId !== reqIdRef.current) return null;

      if (apiErr) {
        setError(getErrorMessage(apiErr, "Could not load overview metrics"));
        setLoading(false);
        setRefreshing(false);
        return null;
      }

      const result = data?.result || data || null;
      hasDataRef.current = Boolean(result);
      setOverview(result);
      setLoading(false);
      setRefreshing(false);
      return result;
    },
    [range, enabled]
  );

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    loadOverview({ silent: false });
  }, [enabled, loadOverview]);

  useAdminLiveSync(
    OVERVIEW_SYNC_EVENTS,
    () => {
      loadOverview({ silent: true });
    },
    { debounceMs, enabled }
  );

  const refresh = useCallback(() => loadOverview({ silent: true }), [loadOverview]);

  return {
    overview,
    attention: overview?.attention || null,
    health: overview?.health || null,
    loading,
    refreshing,
    error,
    refresh,
  };
}
