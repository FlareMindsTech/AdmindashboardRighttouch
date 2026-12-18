import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  AlertIcon,
  Box,
  Flex,
  Heading,
  SimpleGrid,
  Stack,
  Text,
  HStack,
  Button,
  Badge,
} from "@chakra-ui/react";
import {
  FaBan,
  FaBoxOpen,
  FaCalendarCheck,
  FaCheckCircle,
  FaExclamationTriangle,
  FaIdCard,
  FaRupeeSign,
  FaStar,
  FaTimesCircle,
  FaTools,
  FaUndoAlt,
  FaUserClock,
  FaWallet,
} from "react-icons/fa";
import { useAppDispatch, useAppSelector } from "store/hooks";
import {
  isOwnerRole,
  selectAssignedDistrictIds,
  selectAssignedDistricts,
  selectRole,
  selectUser,
} from "store/slices/authSlice";
import { canAccessPath } from "config/accessPolicy";
import {
  fetchCategories,
  fetchProducts,
  fetchServices,
  selectServices,
  selectServiceCategories,
  selectProductCategories,
  selectProducts,
} from "store/slices/referenceSlice";
import {
  fetchServiceBookings,
  fetchProductBookings,
  selectServiceBookings,
  selectProductBookings,
} from "store/slices/bookingsSlice";
import LoadingState from "components/common/LoadingState";
import RefreshButton from "components/common/RefreshButton";
import { KpiCard, PageHeader } from "components/common";
import RevenueTrendCard from "components/Dashboard/RevenueTrendCard";
import RevenueMixCard from "components/Dashboard/RevenueMixCard";
import CategoryPerformancePanel from "components/Dashboard/CategoryPerformancePanel";
import RecentBookingsCard from "components/Dashboard/RecentBookingsCard";
import {
  buildDomainAnalytics,
  buildMonthlyTrend,
  buildTimeframeTrend,
  formatCurrency,
  isActiveCatalogItem,
  percentChange,
} from "components/Dashboard/dashboardUtils";
import {
  fetchDashboardInsights,
  normalizeMonthlySeries,
} from "components/Dashboard/dashboardInsights";
import {
  ADMIN_BOOKING_EVENT,
  ADMIN_FINANCE_EVENT,
  ADMIN_PRODUCT_FLOW_EVENT,
  ADMIN_TECHNICIAN_EVENT,
} from "hooks/useAdminSocket";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";
import useAdminOverview from "hooks/useAdminOverview";

const TIMEFRAME_OPTIONS = [
  { label: "Today", value: "today" },
  { label: "7D", value: "7d" },
  { label: "30D", value: "30d" },
];


export default function Dashboard() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const userRole = useAppSelector(selectRole);
  const authUser = useAppSelector(selectUser);
  const subject = authUser || userRole;
  const isOwner = isOwnerRole(userRole);
  const assignedDistricts = useAppSelector(selectAssignedDistricts);
  const assignedDistrictIds = useAppSelector(selectAssignedDistrictIds);
  const rawServiceBookings = useAppSelector(selectServiceBookings);
  const serviceBookings = useMemo(() => {
    const list = Array.isArray(rawServiceBookings) ? rawServiceBookings : [];
    if (isOwner) return list;
    if (!assignedDistrictIds || assignedDistrictIds.length === 0) return [];
    const allowedSet = new Set(assignedDistrictIds.map(String));
    return list.filter((b) => {
      const distId = String(b?.districtId?._id || b?.districtId || "").trim();
      return distId && allowedSet.has(distId);
    });
  }, [rawServiceBookings, isOwner, assignedDistrictIds]);
  const productBookings = useAppSelector(selectProductBookings);
  const serviceCategories = useAppSelector(selectServiceCategories);
  const productCategories = useAppSelector(selectProductCategories);
  const products = useAppSelector(selectProducts);
  const services = useAppSelector(selectServices);

  const hasExistingData =
    (serviceBookings && serviceBookings.length > 0) ||
    (productBookings && productBookings.length > 0);
  const [loading, setLoading] = useState(!hasExistingData);
  const [insights, setInsights] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [timeframe, setTimeframe] = useState("today");

  const {
    attention,
    health,
    loading: overviewLoading,
    error: overviewError,
    refresh: refreshOverview,
  } = useAdminOverview(timeframe);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const [, insightData] = await Promise.all([
        dispatchDashboardData(true),
        isOwner ? fetchDashboardInsights(true) : Promise.resolve(null),
        refreshOverview(),
      ]);
      setInsights(insightData);
    } catch (err) {
      console.error("Dashboard refresh error:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const textColor = "gray.800";
  const subTextColor = "gray.500";

  const dispatchDashboardData = useCallback(
    (force = false) => {
      const requests = [
        dispatch(fetchServiceBookings({ force }))
          .unwrap()
          .catch((error) => {
            console.warn("Service bookings fetch warning:", error);
          }),
        dispatch(fetchCategories({ categoryType: "service", force }))
          .unwrap()
          .catch((error) => {
            console.warn("Service categories fetch warning:", error);
          }),
        dispatch(fetchServices({ force }))
          .unwrap()
          .catch((error) => {
            console.warn("Services fetch warning:", error);
          }),
      ];

      if (isOwner) {
        requests.push(
          dispatch(fetchProductBookings({ force }))
            .unwrap()
            .catch((error) => {
              console.warn("Product bookings fetch warning:", error);
            }),
          dispatch(fetchCategories({ categoryType: "product", force }))
            .unwrap()
            .catch((error) => {
              console.warn("Product categories fetch warning:", error);
            }),
          dispatch(fetchProducts({ force }))
            .unwrap()
            .catch((error) => {
              console.warn("Products fetch warning:", error);
            })
        );
      }

      return Promise.all(requests);
    },
    [dispatch, isOwner]
  );

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      if (!hasExistingData) {
        setLoading(true);
      }
      try {
        const [, insightData] = await Promise.all([
          dispatchDashboardData(false),
          isOwner ? fetchDashboardInsights(false) : Promise.resolve(null),
        ]);
        if (isMounted) {
          setInsights(insightData);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    load();
    return () => {
      isMounted = false;
    };
  }, [dispatchDashboardData, hasExistingData, isOwner]);

  useAdminLiveSync(
    [
      ADMIN_BOOKING_EVENT,
      ADMIN_PRODUCT_FLOW_EVENT,
      ADMIN_FINANCE_EVENT,
      ADMIN_TECHNICIAN_EVENT,
    ],
    () => {
      dispatchDashboardData(true);
      if (isOwner) {
        fetchDashboardInsights(true).then((data) => {
          if (data) setInsights(data);
        });
      }
    },
    { debounceMs: 600 }
  );

  const serviceAnalytics = useMemo(
    () => buildDomainAnalytics(
        serviceBookings,
        serviceCategories,
        "service",
        services
      ),
    [serviceBookings, serviceCategories, services]
  );

  const productAnalytics = useMemo(
    () => buildDomainAnalytics(
        productBookings,
        productCategories,
        "product",
        products
      ),
    [productBookings, productCategories, products]
  );

  const catalog = useMemo(() => {
    const list = Array.isArray(products) ? products : [];
    return {
      total: list.length,
      active: list.filter(isActiveCatalogItem).length,
    };
  }, [products]);

  const monthlyTrend = useMemo(() => {
    const base = buildMonthlyTrend(serviceBookings, productBookings, 6);
    if (!insights) return base;

    const serviceSeries = normalizeMonthlySeries(
      insights.serviceEarnings,
      base
    );
    const productSeries = normalizeMonthlySeries(insights.salesRows, base);

    return base.map((month, index) => {
      const apiService = serviceSeries?.[index];
      const apiProduct = productSeries?.[index];
      const serviceRevenue = apiService?.revenue ?? month.serviceRevenue;
      const productRevenue = apiProduct?.revenue ?? month.productRevenue;
      const serviceBookingsForMonth =
        month.serviceBookings || apiService?.bookings || 0;
      const productBookingsForMonth =
        month.productBookings || apiProduct?.bookings || 0;

      return {
        ...month,
        serviceRevenue,
        productRevenue,
        serviceBookings: serviceBookingsForMonth,
        productBookings: productBookingsForMonth,
        totalRevenue: serviceRevenue + productRevenue,
        totalBookings: serviceBookingsForMonth + productBookingsForMonth,
      };
    });
  }, [serviceBookings, productBookings, insights]);

  const displayedTrend = useMemo(
    () => buildTimeframeTrend(serviceBookings, productBookings, timeframe),
    [serviceBookings, productBookings, timeframe]
  );

  const kpiData = useMemo(() => {
    const apiServiceRevenue = insights?.finance?.revenue || 0;
    const apiProductRevenue = insights?.product?.revenue || 0;
    const apiServicePaid = insights?.finance?.paidCount || 0;
    const apiProductPaid = insights?.product?.paidCount || 0;

    // Revenue and paid counts must come from the same source, otherwise a
    // pending order can be shown as revenue with zero successful payments.
    const useApiServiceNumbers = apiServiceRevenue > 0 && apiServicePaid > 0;
    const useApiProductNumbers = apiProductRevenue > 0 && apiProductPaid > 0;

    const serviceRevenue = useApiServiceNumbers
      ? apiServiceRevenue
      : serviceAnalytics.revenue;
    const productRevenue = useApiProductNumbers
      ? apiProductRevenue
      : productAnalytics.revenue;

    const apiServiceBookings = insights?.finance?.bookings || 0;
    const apiProductBookings = insights?.product?.bookings || 0;
    const serviceBookingsCount =
      apiServiceBookings > 0
        ? apiServiceBookings
        : serviceAnalytics.totalBookings;
    const productBookingsCount =
      apiProductBookings > 0
        ? apiProductBookings
        : productAnalytics.totalBookings;

    const servicePaid = useApiServiceNumbers
      ? apiServicePaid
      : serviceAnalytics.successPayments;
    const productPaid = useApiProductNumbers
      ? apiProductPaid
      : productAnalytics.successPayments;

    const totalBookings = serviceBookingsCount + productBookingsCount;
    const successPayments = servicePaid + productPaid;
    const totalRevenue = serviceRevenue + productRevenue;
    const successRate =
      totalBookings > 0 ? (successPayments / totalBookings) * 100 : 0;

    const currentMonth = monthlyTrend[monthlyTrend.length - 1] || {};
    const previousMonth = monthlyTrend[monthlyTrend.length - 2] || {};

    return {
      totalBookings,
      successPayments,
      totalRevenue,
      successRate,
      serviceBookings: serviceBookingsCount,
      productBookings: productBookingsCount,
      serviceRevenue,
      productRevenue,
      servicePaid,
      productPaid,
      serviceCategories: serviceAnalytics.categoryCount,
      activeProducts:
        insights?.product?.products > 0
          ? insights.product.products
          : catalog.active,
      revenueTrend: percentChange(
        currentMonth.totalRevenue,
        previousMonth.totalRevenue
      ),
      bookingsTrend: percentChange(
        currentMonth.totalBookings,
        previousMonth.totalBookings
      ),
      successTrend: percentChange(
        currentMonth.totalSuccess,
        previousMonth.totalSuccess
      ),
    };
  }, [serviceAnalytics, productAnalytics, monthlyTrend, insights, catalog]);

  const recentActivity = useMemo(() => {
    const combined = [
      ...(Array.isArray(serviceBookings)
        ? serviceBookings.map((booking) => ({ booking, kind: "service" }))
        : []),
      ...(isOwner && Array.isArray(productBookings)
        ? productBookings.map((booking) => ({ booking, kind: "product" }))
        : []),
    ];

    return combined
      .sort((a, b) => {
        const dateA = new Date(
          a.booking?.createdAt || a.booking?.scheduledAt || 0
        ).getTime();
        const dateB = new Date(
          b.booking?.createdAt || b.booking?.scheduledAt || 0
        ).getTime();
        return (dateB || 0) - (dateA || 0);
      })
      .slice(0, 8);
  }, [serviceBookings, productBookings, isOwner]);

  const attentionCards = useMemo(() => {
    const overdueCount = attention?.overdueComplaints ?? 0;
    const cards = [
      {
        key: "openComplaints",
        title: "Open complaints",
        value: (attention?.openComplaints ?? 0).toLocaleString("en-IN"),
        delta: overdueCount > 0 ? `${overdueCount} overdue` : undefined,
        deltaType: overdueCount > 0 ? "decrease" : "neutral",
        footnote: overdueCount > 0 ? "Needs review" : "0 overdue",
        icon: FaExclamationTriangle,
        iconBg: overdueCount > 0 ? "red.50" : "orange.50",
        iconColor: overdueCount > 0 ? "red.600" : "orange.600",
        permissionPath: "/complaints",
        to: "/owner/complaints?status=active",
      },
      {
        key: "bookingsWaitingForTechnician",
        title: "Bookings waiting for a technician",
        value: (attention?.bookingsWaitingForTechnician ?? 0).toLocaleString("en-IN"),
        footnote: "Unassigned dispatch queue",
        icon: FaUserClock,
        iconBg: "yellow.50",
        iconColor: "yellow.700",
        permissionPath: "/scheduling-ops",
        to: "/owner/scheduling-ops?assignment=unassigned",
      },
      {
        key: "failedOrNoShowToday",
        title: "Failed / no-show today",
        value: (attention?.failedOrNoShowToday ?? 0).toLocaleString("en-IN"),
        footnote: "Expired or no-show claims",
        icon: FaBan,
        iconBg: "red.50",
        iconColor: "red.600",
        permissionPath: "/scheduling-ops",
        to: "/owner/scheduling-ops?failedOrNoShow=true",
      },
      {
        key: "pendingKyc",
        title: "Pending KYC",
        value: (attention?.pendingKyc ?? 0).toLocaleString("en-IN"),
        footnote: "Technician verifications",
        icon: FaIdCard,
        iconBg: "blue.50",
        iconColor: "blue.600",
        permissionPath: "/admin-management",
        to: "/owner/admin-management?kyc=pending",
      },
      {
        key: "pendingWithdrawals",
        title: "Pending withdrawals",
        value: (attention?.pendingWithdrawals ?? 0).toLocaleString("en-IN"),
        footnote: "Awaiting payout review",
        icon: FaWallet,
        iconBg: "purple.50",
        iconColor: "purple.600",
        permissionPath: "/technician-payouts",
        to: "/owner/technician-payouts?status=requested",
      },
      {
        key: "refundsToApprove",
        title: "Refunds to approve",
        value: (attention?.refundsToApprove ?? 0).toLocaleString("en-IN"),
        footnote: "Pending approval queue",
        icon: FaUndoAlt,
        iconBg: "teal.50",
        iconColor: "teal.700",
        permissionPath: "/complaints",
        to: "/owner/complaints?tab=refunds",
      },
    ];
    return cards.filter((card) => canAccessPath(subject, card.permissionPath));
  }, [attention, subject]);

  const healthCards = useMemo(() => {
    const bookingsCount = health?.bookings ?? 0;
    const completedCount = health?.completed ?? 0;
    const cancelledCount = health?.cancelled ?? 0;
    const ratingCount = health?.ratingCount ?? 0;
    const rangeLabel =
      timeframe === "today" ? "Today" : timeframe === "7d" ? "Last 7 days" : "Last 30 days";
    return [
      {
        key: "bookings",
        title: "Bookings",
        value: bookingsCount.toLocaleString("en-IN"),
        footnote: `${completedCount.toLocaleString("en-IN")} completed (${rangeLabel})`,
        icon: FaCalendarCheck,
      },
      {
        key: "completionRate",
        title: "Completion rate",
        value: `${Number(health?.completionRate ?? 0).toFixed(1)}%`,
        footnote: `${completedCount} of ${bookingsCount} bookings`,
        icon: FaCheckCircle,
        iconBg: "green.50",
        iconColor: "green.600",
      },
      {
        key: "averageRating",
        title: "Average rating",
        value: ratingCount > 0 ? Number(health?.averageRating ?? 0).toFixed(2) : "—",
        footnote: `${ratingCount.toLocaleString("en-IN")} reviews`,
        icon: FaStar,
        iconBg: "yellow.50",
        iconColor: "yellow.600",
      },
      {
        key: "cancellationRate",
        title: "Cancellation rate",
        value: `${Number(health?.cancellationRate ?? 0).toFixed(1)}%`,
        footnote: `${cancelledCount.toLocaleString("en-IN")} cancelled`,
        icon: FaTimesCircle,
        iconBg: "red.50",
        iconColor: "red.600",
      },
      {
        key: "revenue",
        title: "Revenue",
        value: formatCurrency((health?.revenuePaise || 0) / 100),
        footnote: rangeLabel,
        icon: FaRupeeSign,
      },
    ];
  }, [health, timeframe]);

  if (loading && overviewLoading) {
    return <LoadingState label="Loading Today..." />;
  }

  return (
    <Box
      pt={0}
      pb={{ base: 6, md: 8 }}
      px={0}
    >
      <Stack spacing={{ base: 5, md: 6 }} maxW="1600px" mx="auto">
        <Box
          position={{ base: "static", md: "sticky" }}
          top={{ base: "0", md: "64px" }}
          zIndex="900"
          bg="gray.50"
          pt={{ base: 1, md: 2 }}
          pb={{ base: 2, md: 3 }}
        >
          <PageHeader
            title="Today"
            subtitle="Live attention queue, operational health, and revenue trends"
            mb={0}
            badge={
              <HStack spacing={2}>
                <HStack
                  spacing={1.5}
                  px={2}
                  py={0.5}
                  borderRadius="full"
                  bg="teal.50"
                  border="1px solid"
                  borderColor="teal.200"
                >
                  <Box boxSize="6px" borderRadius="full" bg="#10B981" />
                  <Text fontSize="2xs" fontWeight="700" color="#0F766E">
                    Live
                  </Text>
                </HStack>
                {!isOwner && assignedDistricts.length > 0 && (
                  <Badge colorScheme="teal" borderRadius="full" px={2.5} py={0.5} fontSize="2xs">
                    {assignedDistricts.map((d) => d.name).join(", ")}
                  </Badge>
                )}
              </HStack>
            }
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
                  {TIMEFRAME_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      size="xs"
                      h="30px"
                      px={{ base: 3, md: 4 }}
                      minW={{ base: "48px", md: "52px" }}
                      borderRadius="8px"
                      variant="unstyled"
                      display="flex"
                      alignItems="center"
                      justifyContent="center"
                      bg={timeframe === opt.value ? "white" : "transparent"}
                      color={timeframe === opt.value ? "#0F766E" : "gray.600"}
                      fontWeight={timeframe === opt.value ? "800" : "600"}
                      fontSize="xs"
                      boxShadow={timeframe === opt.value ? "0 2px 6px rgba(0, 0, 0, 0.08)" : "none"}
                      onClick={() => setTimeframe(opt.value)}
                      _hover={{
                        color: timeframe === opt.value ? "#0F766E" : "gray.900",
                        bg: timeframe === opt.value ? "white" : "whiteAlpha.600",
                      }}
                      transition="all 0.15s ease"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </HStack>

                <RefreshButton
                  isLoading={isRefreshing}
                  onClick={handleRefresh}
                  label="Refresh"
                  aria-label="Refresh dashboard"
                />
              </HStack>
            }
          />
        </Box>

        {overviewError && (
          <Alert status="warning" borderRadius="12px" variant="left-accent">
            <AlertIcon />
            <Flex justify="space-between" align="center" flex="1" gap={3} wrap="wrap">
              <Text fontSize="sm" fontWeight="600">
                Could not load live Today overview ({overviewError}). Metrics may be incomplete.
              </Text>
              <Button size="xs" colorScheme="teal" onClick={refreshOverview}>
                Retry
              </Button>
            </Flex>
          </Alert>
        )}

        {attentionCards.length > 0 && (
          <Box>
            <Heading
              size="sm"
              fontSize={{ base: "md", md: "lg" }}
              fontWeight="800"
              color={textColor}
              letterSpacing="-0.02em"
              mb={3}
            >
              Needs attention
            </Heading>
            <SimpleGrid
              columns={{ base: 1, sm: 2, lg: 3, xl: 6 }}
              spacing={{ base: 3, md: 4 }}
            >
              {attentionCards.map((card) => (
                <KpiCard
                  key={card.key}
                  as="button"
                  type="button"
                  textAlign="left"
                  w="100%"
                  cursor="pointer"
                  onClick={() => navigate(card.to)}
                  _hover={{ borderColor: "teal.400", boxShadow: "sm" }}
                  title={card.title}
                  value={(overviewLoading || Boolean(overviewError)) && !attention ? "—" : card.value}
                  delta={card.delta}
                  deltaType={card.deltaType}
                  footnote={card.footnote}
                  icon={card.icon}
                  iconBg={card.iconBg}
                  iconColor={card.iconColor}
                />
              ))}
            </SimpleGrid>
          </Box>
        )}

        <Box>
          <Heading
            size="sm"
            fontSize={{ base: "md", md: "lg" }}
            fontWeight="800"
            color={textColor}
            letterSpacing="-0.02em"
            mb={3}
          >
            Health
          </Heading>
          <SimpleGrid
            columns={{ base: 1, sm: 2, lg: 3, xl: 5 }}
            spacing={{ base: 3, md: 4 }}
          >
            {healthCards.map((card) => (
              <KpiCard
                key={card.key}
                title={card.title}
                value={(overviewLoading || Boolean(overviewError)) && !health ? "—" : card.value}
                footnote={card.footnote}
                icon={card.icon}
                iconBg={card.iconBg}
                iconColor={card.iconColor}
              />
            ))}
          </SimpleGrid>
        </Box>

        {isOwner && (
          <>
            <SimpleGrid
              columns={{ base: 1, xl: 3 }}
              spacing={{ base: 4, md: 5 }}
              alignItems="stretch"
            >
              <RevenueTrendCard
                months={displayedTrend}
                timeframe={timeframe}
                gridColumn={{ xl: "span 2" }}
              />
              <RevenueMixCard
                serviceRevenue={kpiData.serviceRevenue}
                productRevenue={kpiData.productRevenue}
              />
            </SimpleGrid>

            <Box>
              <Flex
                justify="space-between"
                align={{ base: "flex-start", sm: "center" }}
                direction={{ base: "column", sm: "row" }}
                gap={2}
                mb={3}
              >
                <Box>
                  <Heading
                    size="sm"
                    fontSize={{ base: "md", md: "lg" }}
                    fontWeight="800"
                    color={textColor}
                    letterSpacing="-0.02em"
                  >
                    Category Performance
                  </Heading>
                </Box>
                <Text
                  fontSize="2xs"
                  fontWeight="800"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={subTextColor}
                >
                  All time
                </Text>
              </Flex>

              <SimpleGrid
                columns={{ base: 1, xl: 2 }}
                spacing={{ base: 4, md: 5 }}
                alignItems="stretch"
              >
                <CategoryPerformancePanel
                  kind="service"
                  title="Service Performance"
                  icon={FaTools}
                  analytics={serviceAnalytics}
                  revenue={kpiData.serviceRevenue}
                  successPayments={kpiData.servicePaid}
                  totalRevenue={kpiData.totalRevenue}
                />
                <CategoryPerformancePanel
                  kind="product"
                  title="Product Performance"
                  icon={FaBoxOpen}
                  analytics={productAnalytics}
                  revenue={kpiData.productRevenue}
                  successPayments={kpiData.productPaid}
                  totalRevenue={kpiData.totalRevenue}
                  catalog={catalog}
                />
              </SimpleGrid>
            </Box>
          </>
        )}

        <RecentBookingsCard items={recentActivity} />
      </Stack>
    </Box>
  );
}
