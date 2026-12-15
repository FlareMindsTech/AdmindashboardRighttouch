import { useCallback, useEffect, useState } from "react";
import { getAllBookings } from "api/bookingsReports";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";
import { ADMIN_BOOKING_EVENT } from "hooks/useAdminSocket";

const PAGE_SIZE = 50;

export default function useBookings() {
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchPage = useCallback(async (skip, append) => {
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
      setError(null);
    }

    try {
      const { data, error: apiError } = await getAllBookings({
        limit: PAGE_SIZE,
        skip,
      });
      if (apiError) throw new Error(apiError);

      const result = data?.result || {};
      const list = Array.isArray(result.bookings)
        ? result.bookings
        : Array.isArray(result)
        ? result
        : [];

      setBookings((previous) => (append ? [...previous, ...list] : list));
      setHasMore(list.length === PAGE_SIZE);
      setLastUpdated(new Date());
    } catch (loadError) {
      if (!append) {
        setError(loadError);
        setBookings([]);
      }
    } finally {
      if (append) {
        setIsLoadingMore(false);
      } else {
        setIsLoading(false);
      }
    }
  }, []);

  const reload = useCallback(() => fetchPage(0, false), [fetchPage]);
  const loadMore = useCallback(
    () => fetchPage(bookings.length, true),
    [bookings.length, fetchPage]
  );

  // Background live refresh: fetch the newest page quietly and merge it into
  // what is loaded (newest first, updated rows replaced), so "Load more" pages
  // stay and no spinner flashes. A failed refresh keeps the current rows.
  const refreshLive = useCallback(async () => {
    const { data, error: apiError } = await getAllBookings({
      limit: PAGE_SIZE,
      skip: 0,
    });
    if (apiError) return;
    const result = data?.result || {};
    const list = Array.isArray(result.bookings)
      ? result.bookings
      : Array.isArray(result)
      ? result
      : [];
    const idOf = (b) => String(b?._id || b?.id || "");
    setBookings((previous) => {
      const fresh = new Set(list.map(idOf));
      return [...list, ...previous.filter((b) => !fresh.has(idOf(b)))];
    });
    setLastUpdated(new Date());
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Overrides apply to bookings, so keep the list in step with new bookings
  // and status changes.
  useAdminLiveSync([ADMIN_BOOKING_EVENT], refreshLive, { debounceMs: 1500 });

  return {
    bookings,
    isLoading,
    isLoadingMore,
    error,
    hasMore,
    lastUpdated,
    reload,
    loadMore,
  };
}
