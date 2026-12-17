import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  Heading,
  HStack,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import {
  FaChartBar,
  FaRedo,
  FaStar,
  FaUserCheck,
  FaUserPlus,
} from "react-icons/fa";
import { getAdminInsights } from "api/insights";
import { getErrorMessage } from "errors/normalizeError";
import BarChart from "components/Charts/BarChart";
import Card from "components/Card/Card";
import CardBody from "components/Card/CardBody";
import {
  DataTable,
  EmptyState,
  ExportCsvButton,
  KpiCard,
  LoadingState,
  PageHeader,
  RecordLink,
} from "components/common";
import RefreshButton from "components/common/RefreshButton";
import useCsvExport from "hooks/useCsvExport";
import { ErrorState } from "components/feedback";
import {
  ADMIN_BOOKING_EVENT,
  ADMIN_COMPLAINT_EVENT,
  ADMIN_RATING_EVENT,
} from "hooks/useAdminSocket";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";

const RANGE_OPTIONS = [
  { label: "7D", value: "7d" },
  { label: "30D", value: "30d" },
  { label: "90D", value: "90d" },
];

const formatCategoryLabel = (value) =>
  String(value || "other")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

export default function Insights() {
  const [range, setRange] = useState("7d");
  const { exporting, runExport } = useCsvExport();
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const reqIdRef = useRef(0);
  const hasDataRef = useRef(false);

  const loadInsights = useCallback(
    async ({ silent = false } = {}) => {
      const reqId = ++reqIdRef.current;
      if (silent) setRefreshing(true);
      else if (!hasDataRef.current) setLoading(true);
      setError("");

      const { data, error: apiErr } = await getAdminInsights(range);
      if (reqId !== reqIdRef.current) return;

      if (apiErr) {
        setError(getErrorMessage(apiErr, "Failed to load insights"));
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const payload = data?.result || data || null;
      hasDataRef.current = Boolean(payload);
      setInsights(payload);
      setLoading(false);
      setRefreshing(false);
    },
    [range]
  );

  useEffect(() => {
    loadInsights({ silent: false });
  }, [loadInsights]);

  useAdminLiveSync(
    [ADMIN_BOOKING_EVENT, ADMIN_COMPLAINT_EVENT, ADMIN_RATING_EVENT],
    () => loadInsights({ silent: true }),
    { debounceMs: 1500 }
  );

  const categoryChart = useMemo(() => {
    const items = Array.isArray(insights?.topComplaintCategories)
      ? insights.topComplaintCategories
      : [];
    return {
      hasData: items.length > 0,
      series: [
        {
          name: "Complaints",
          data: items.map((item) => item.count || 0),
        },
      ],
      options: {
        chart: { toolbar: { show: false } },
        plotOptions: {
          bar: { horizontal: true, borderRadius: 4, barHeight: "55%" },
        },
        colors: ["#E53E3E"],
        dataLabels: { enabled: true },
        xaxis: {
          categories: items.map((item) => formatCategoryLabel(item.category)),
        },
        grid: { borderColor: "#EDF2F7" },
      },
    };
  }, [insights]);

  const ratingChart = useMemo(() => {
    const dist = insights?.ratingDistribution || {};
    const stars = [5, 4, 3, 2, 1];
    const counts = stars.map((s) => Number(dist[s] || dist[String(s)] || 0));
    const total = counts.reduce((sum, n) => sum + n, 0);
    return {
      hasData: total > 0,
      total,
      series: [
        {
          name: "Ratings",
          data: counts,
        },
      ],
      options: {
        chart: { toolbar: { show: false } },
        plotOptions: {
          bar: { borderRadius: 6, columnWidth: "45%" },
        },
        colors: ["#D69E2E"],
        dataLabels: { enabled: true },
        xaxis: {
          categories: stars.map((s) => `${s} ★`),
        },
        grid: { borderColor: "#EDF2F7" },
      },
    };
  }, [insights]);

  const districtRows = useMemo(
    () => (Array.isArray(insights?.byDistrict) ? insights.byDistrict : []),
    [insights]
  );

  const districtChart = useMemo(() => {
    const top = districtRows.slice(0, 10);
    return {
      hasData: top.some((d) => d.bookings > 0 || d.complaints > 0 || d.cancellations > 0),
      series: [
        { name: "Bookings", data: top.map((d) => d.bookings || 0) },
        { name: "Complaints", data: top.map((d) => d.complaints || 0) },
        { name: "Cancellations", data: top.map((d) => d.cancellations || 0) },
      ],
      options: {
        chart: { toolbar: { show: false } },
        plotOptions: {
          bar: { borderRadius: 4, columnWidth: "55%" },
        },
        colors: ["#0F766E", "#DD6B20", "#E53E3E"],
        dataLabels: { enabled: false },
        xaxis: {
          categories: top.map((d) => d.name || d.districtId),
        },
        legend: { position: "top" },
        grid: { borderColor: "#EDF2F7" },
      },
    };
  }, [districtRows]);

  const techComplaintColumns = useMemo(
    () => [
      {
        key: "technician",
        label: "Technician",
        cell: (row) => (
          <RecordLink
            type="technician"
            id={row.technicianId}
            label={row.name || "Technician"}
            fontSize="sm"
            fontWeight="700"
          />
        ),
      },
      {
        key: "count",
        label: "Complaints",
        align: "right",
        cell: (row) => (
          <Text fontSize="sm" fontWeight="700" color="red.600">
            {row.count || 0}
          </Text>
        ),
      },
    ],
    []
  );

  const techCancelColumns = useMemo(
    () => [
      {
        key: "technician",
        label: "Technician",
        cell: (row) => (
          <RecordLink
            type="technician"
            id={row.technicianId}
            label={row.name || "Technician"}
            fontSize="sm"
            fontWeight="700"
          />
        ),
      },
      {
        key: "count",
        label: "Cancellations",
        align: "right",
        cell: (row) => (
          <Text fontSize="sm" fontWeight="700" color="orange.600">
            {row.count || 0}
          </Text>
        ),
      },
    ],
    []
  );

  const districtColumns = useMemo(
    () => [
      {
        key: "name",
        label: "City / District",
        cell: (row) => (
          <Text fontSize="sm" fontWeight="600">
            {row.name || row.districtId}
          </Text>
        ),
      },
      {
        key: "bookings",
        label: "Bookings",
        align: "right",
        cell: (row) => <Text fontSize="sm">{(row.bookings || 0).toLocaleString("en-IN")}</Text>,
      },
      {
        key: "complaints",
        label: "Complaints",
        align: "right",
        cell: (row) => (
          <Text fontSize="sm" color={row.complaints > 0 ? "orange.600" : undefined}>
            {(row.complaints || 0).toLocaleString("en-IN")}
          </Text>
        ),
      },
      {
        key: "cancellations",
        label: "Cancellations",
        align: "right",
        cell: (row) => (
          <Text fontSize="sm" color={row.cancellations > 0 ? "red.600" : undefined}>
            {(row.cancellations || 0).toLocaleString("en-IN")}
          </Text>
        ),
      },
    ],
    []
  );

  if (loading) {
    return <LoadingState label="Loading Insights..." />;
  }

  return (
    <Box pt={0} pb={{ base: 6, md: 8 }} px={0}>
      <Stack spacing={{ base: 5, md: 6 }} maxW="1600px" mx="auto">
        <PageHeader
          title="Insights"
          subtitle="Customer retention, complaint drivers, rating breakdown, and district health"
          mb={0}
          actions={
            <HStack spacing={2.5} align="center" wrap="wrap">
              <HStack
                bg="gray.100"
                p={1}
                borderRadius="10px"
                spacing={1}
                border="1px solid"
                borderColor="gray.200"
                boxShadow="xs"
              >
                {RANGE_OPTIONS.map((opt) => (
                  <Button
                    key={opt.value}
                    size="xs"
                    h="30px"
                    px={4}
                    borderRadius="8px"
                    variant="unstyled"
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    bg={range === opt.value ? "white" : "transparent"}
                    color={range === opt.value ? "#0F766E" : "gray.600"}
                    fontWeight={range === opt.value ? "800" : "600"}
                    fontSize="xs"
                    boxShadow={range === opt.value ? "0 2px 6px rgba(0, 0, 0, 0.08)" : "none"}
                    onClick={() => setRange(opt.value)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </HStack>

              <ExportCsvButton
                onClick={() =>
                  runExport({
                    fileBase: `insights_districts_${range}`,
                    sheetName: "District Breakdown",
                    load: () => ({ rows: districtRows }),
                    columns: [
                      { label: "City / District", value: (r) => r.name || r.districtId || "" },
                      { label: "Bookings", value: (r) => Number(r.bookings || 0) },
                      { label: "Complaints", value: (r) => Number(r.complaints || 0) },
                      { label: "Cancellations", value: (r) => Number(r.cancellations || 0) },
                    ],
                  })
                }
                isLoading={exporting}
                isDisabled={districtRows.length === 0}
                aria-label="Export district insights to Excel"
              />

              <RefreshButton
                isLoading={refreshing}
                onClick={() => loadInsights({ silent: true })}
                label="Refresh"
                aria-label="Refresh insights"
              />
            </HStack>
          }
        />

        {error ? (
          <ErrorState
            error={error}
            title="Could not load insights"
            onRetry={() => loadInsights({ silent: false })}
          />
        ) : (
          <>
            <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={{ base: 3, md: 4 }}>
              <KpiCard
                title="New customers"
                value={(insights?.newCustomers ?? 0).toLocaleString("en-IN")}
                footnote="First booking in selected range"
                icon={FaUserPlus}
                iconBg="teal.50"
                iconColor="teal.700"
              />
              <KpiCard
                title="Returning customers"
                value={(insights?.returningCustomers ?? 0).toLocaleString("en-IN")}
                footnote="Had prior bookings before this range"
                icon={FaUserCheck}
                iconBg="blue.50"
                iconColor="blue.600"
              />
              <KpiCard
                title="Repeat rate"
                value={`${Number(insights?.repeatRate ?? 0).toFixed(1)}%`}
                footnote="Returning / total active customers"
                icon={FaRedo}
                iconBg="purple.50"
                iconColor="purple.600"
              />
            </SimpleGrid>

            <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={{ base: 4, md: 5 }}>
              <Card borderRadius="14px" border="1px solid" borderColor="gray.200">
                <CardBody p={5}>
                  <Heading size="sm" mb={4}>
                    Top complaint categories
                  </Heading>
                  {categoryChart.hasData ? (
                    <Box h="280px" w="100%">
                      <BarChart
                        chartData={categoryChart.series}
                        chartOptions={categoryChart.options}
                      />
                    </Box>
                  ) : (
                    <EmptyState
                      icon={FaChartBar}
                      title="No complaints in range"
                      description="Complaint categories will appear here once reports are filed in the selected window."
                    />
                  )}
                </CardBody>
              </Card>

              <Card borderRadius="14px" border="1px solid" borderColor="gray.200">
                <CardBody p={5}>
                  <Heading size="sm" mb={4}>
                    Rating distribution
                  </Heading>
                  {ratingChart.hasData ? (
                    <Box h="280px" w="100%">
                      <BarChart
                        chartData={ratingChart.series}
                        chartOptions={ratingChart.options}
                      />
                    </Box>
                  ) : (
                    <EmptyState
                      icon={FaStar}
                      title="No ratings in range"
                      description="Customer ratings from 1 to 5 stars will appear here for the selected window."
                    />
                  )}
                </CardBody>
              </Card>
            </SimpleGrid>

            <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={{ base: 4, md: 5 }}>
              <Card borderRadius="14px" border="1px solid" borderColor="gray.200">
                <CardBody p={5}>
                  <HStack justify="space-between" mb={4}>
                    <Heading size="sm">
                      Technicians with most complaints (top 10)
                    </Heading>
                    <ExportCsvButton
                      size="xs"
                      h="26px"
                      onClick={() =>
                        runExport({
                          fileBase: `insights_tech_complaints_${range}`,
                          sheetName: "Tech Complaints",
                          load: () => ({ rows: insights?.techniciansMostComplaints || [] }),
                          columns: [
                            { label: "Technician ID", value: (r) => r.technicianId || "" },
                            { label: "Technician", value: (r) => r.name || "Technician" },
                            { label: "Complaints", value: (r) => Number(r.count || 0) },
                          ],
                        })
                      }
                      isDisabled={!(insights?.techniciansMostComplaints || []).length}
                      aria-label="Export technician complaints to Excel"
                    />
                  </HStack>
                  <DataTable
                    columns={techComplaintColumns}
                    rows={insights?.techniciansMostComplaints || []}
                    keyExtractor={(row, idx) => String(row.technicianId || idx)}
                    emptyTitle="No technician complaints"
                    emptyDescription="No technician-linked complaints in this range."
                  />
                </CardBody>
              </Card>

              <Card borderRadius="14px" border="1px solid" borderColor="gray.200">
                <CardBody p={5}>
                  <HStack justify="space-between" mb={4}>
                    <Heading size="sm">
                      Technicians with most cancellations (top 10)
                    </Heading>
                    <ExportCsvButton
                      size="xs"
                      h="26px"
                      onClick={() =>
                        runExport({
                          fileBase: `insights_tech_cancellations_${range}`,
                          sheetName: "Tech Cancellations",
                          load: () => ({ rows: insights?.techniciansMostCancellations || [] }),
                          columns: [
                            { label: "Technician ID", value: (r) => r.technicianId || "" },
                            { label: "Technician", value: (r) => r.name || "Technician" },
                            { label: "Cancellations", value: (r) => Number(r.count || 0) },
                          ],
                        })
                      }
                      isDisabled={!(insights?.techniciansMostCancellations || []).length}
                      aria-label="Export technician cancellations to Excel"
                    />
                  </HStack>
                  <DataTable
                    columns={techCancelColumns}
                    rows={insights?.techniciansMostCancellations || []}
                    keyExtractor={(row, idx) => String(row.technicianId || idx)}
                    emptyTitle="No technician cancellations"
                    emptyDescription="No technician-linked cancellations in this range."
                  />
                </CardBody>
              </Card>
            </SimpleGrid>

            <Card borderRadius="14px" border="1px solid" borderColor="gray.200">
              <CardBody p={5}>
                <Heading size="sm" mb={4}>
                  District breakdown
                </Heading>
                <Stack spacing={5}>
                  {districtChart.hasData && (
                    <Box h="280px" w="100%">
                      <BarChart
                        chartData={districtChart.series}
                        chartOptions={districtChart.options}
                      />
                    </Box>
                  )}
                  <DataTable
                    columns={districtColumns}
                    rows={districtRows}
                    keyExtractor={(row) => String(row.districtId)}
                    emptyTitle="No district activity"
                    emptyDescription="No bookings, complaints, or cancellations found in this range."
                  />
                </Stack>
              </CardBody>
            </Card>
          </>
        )}
      </Stack>
    </Box>
  );
}
