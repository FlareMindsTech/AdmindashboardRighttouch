import React, { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Box,
  Button,
  Flex,
  HStack,
  VStack,
  Text,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Badge,
  Icon,
  Skeleton,
  Center,
  useColorMode,
} from "@chakra-ui/react";
import { FaDownload, FaRedo, FaSearch, FaWallet } from "react-icons/fa";
import { getWalletTransactions } from "api/wallet";
import { useAppToast } from "components/feedback";
import { formatInr } from "./FinancialBreakdown";
import { formatCsvDate } from "utils/exportCsv";
import { downloadExcelFromGrid } from "utils/exportXlsx";
import PayoutStatusBadge from "./PayoutStatusBadge";
import TechnicianSearchCombobox from "./TechnicianSearchCombobox";

const SOURCES = [
  "job",
  "tip",
  "withdraw",
  "adjustment",
  "bonus",
  "penalty",
  "refund",
  "penalty_reversal",
];

const formatSignedInr = (paise) => {
  if (paise == null) return "—";
  const num = Number(paise);
  if (!Number.isFinite(num)) return "—";
  if (num < 0) return `-${formatInr(Math.abs(num))}`;
  return formatInr(num);
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
};

const downloadCsv = (rows) => {
  const headers = [
    "Reference ID",
    "Payment Date",
    "Technician",
    "Phone",
    "Type",
    "Entry Type",
    "Source",
    "Payment Method",
    "Payment Status",
    "Payment Reference / UTR",
    "Gross (INR)",
    "Net (INR)",
    "Balance After (INR)",
    "Recorded By",
    "Note",
  ];
  const gridRows = rows.map((row) => {
    const grossPaise = row.grossAmountPaise ?? row.amountPaise ?? 0;
    const netPaise =
      row.netAmountPaise != null
        ? row.netAmountPaise
        : row.type === "credit"
        ? row.amountPaise
        : -(row.amountPaise || 0);
    const paymentMethod = row.payout?.payoutMode || "Ledger";
    const paymentStatus = row.payout?.status || "posted";
    const paymentRef =
      row.payout?.utr || row.payout?.payoutReference || row.referenceId || "";
    return [
      row.referenceId || "",
      formatCsvDate(row.payout?.paymentDate || row.createdAt),
      row.technicianName || "",
      row.technicianPhone || "",
      row.type || "",
      row.entryType || "",
      row.source || "",
      paymentMethod,
      paymentStatus,
      paymentRef,
      Number((grossPaise / 100).toFixed(2)),
      Number((netPaise / 100).toFixed(2)),
      row.balanceAfterPaise != null
        ? Number((row.balanceAfterPaise / 100).toFixed(2))
        : "",
      row.payout?.paidBy || row.createdBy?.label || "SYSTEM",
      row.reasonNote || row.note || row.reason || "",
    ];
  });
  downloadExcelFromGrid({
    headers,
    rows: gridRows,
    fileBase: "RightTouch_Transaction_History",
    sheetName: "Transaction History",
  });
};

export default function WalletTransactionsTab({
  technicians = [],
  initialTechnicianId = "",
  refreshKey = 0,
}) {
  const toast = useAppToast();
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState({
    creditPaise: 0,
    debitPaise: 0,
    creditCount: 0,
    debitCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(25);
  const [technicianFilter, setTechnicianFilter] = useState(
    initialTechnicianId || ""
  );
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [source, setSource] = useState("");
  const [preset, setPreset] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  useEffect(() => {
    if (initialTechnicianId !== undefined) {
      setTechnicianFilter(initialTechnicianId || "");
      setPage(1);
    }
  }, [initialTechnicianId]);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit };
      if (technicianFilter) params.technicianId = technicianFilter;
      if (search.trim()) params.search = search.trim();
      if (type) params.type = type;
      if (source) params.source = source;
      if (preset) params.preset = preset;
      if (minAmount !== "" && Number.isFinite(Number(minAmount))) {
        params.minAmount = Number(minAmount);
      }
      if (maxAmount !== "" && Number.isFinite(Number(maxAmount))) {
        params.maxAmount = Number(maxAmount);
      }
      const { data, error } = await getWalletTransactions(params);
      if (error) {
        toast.error(error, { title: "Failed to load transaction history" });
        setRows([]);
      } else {
        setRows(Array.isArray(data?.result) ? data.result : []);
        setTotal(Number(data?.total) || 0);
        setTotalPages(Number(data?.totalPages) || 1);
        setTotals(
          data?.meta?.totals ||
            data?.totals || {
              creditPaise: 0,
              debitPaise: 0,
              creditCount: 0,
              debitCount: 0,
            }
        );
      }
    } catch (err) {
      toast.error(err, { title: "Failed to load transaction history" });
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    technicianFilter,
    search,
    type,
    source,
    preset,
    minAmount,
    maxAmount,
    toast,
  ]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows, refreshKey]);

  const resetFilters = () => {
    setTechnicianFilter("");
    setSearch("");
    setType("");
    setSource("");
    setPreset("");
    setMinAmount("");
    setMaxAmount("");
    setPage(1);
  };

  const hasFilters = Boolean(
    technicianFilter || search || type || source || preset || minAmount || maxAmount
  );

  return (
    <VStack spacing={5} align="stretch">
      {/* Filter Toolbar */}
      <Flex
        direction={{ base: "column", md: "row" }}
        gap={3}
        align={{ base: "stretch", md: "center" }}
        justify="space-between"
        bg={isDark ? "gray.800" : "gray.50"}
        p={3.5}
        borderRadius="12px"
        border="1px solid"
        borderColor={isDark ? "gray.700" : "gray.200"}
      >
        <HStack spacing={2.5} flexWrap="wrap" flex={1}>
          {technicians.length > 0 && (
            <TechnicianSearchCombobox
              technicians={technicians}
              selectedTechId={technicianFilter}
              onSelect={(id) => {
                setTechnicianFilter(id);
                setPage(1);
              }}
              allowAll
              allLabel="All Technicians"
              placeholder="Filter by technician…"
              isDark={isDark}
              width={{ base: "full", sm: "240px" }}
            />
          )}

          <InputGroup size="sm" maxW={{ base: "full", md: "250px" }}>
            <InputLeftElement pointerEvents="none">
              <Icon as={FaSearch} color="gray.500" />
            </InputLeftElement>
            <Input
              borderRadius="8px"
              placeholder="Search ref, UTR, or note…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              bg={isDark ? "gray.900" : "white"}
              fontSize="xs"
            />
          </InputGroup>

          <Select
            aria-label="Entry Type"
            size="sm"
            maxW="130px"
            borderRadius="8px"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            bg={isDark ? "gray.900" : "white"}
            fontSize="xs"
          >
            <option value="">All Types</option>
            <option value="credit">Credit</option>
            <option value="debit">Debit</option>
          </Select>

          <Select
            aria-label="Source"
            size="sm"
            maxW="160px"
            borderRadius="8px"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            bg={isDark ? "gray.900" : "white"}
            fontSize="xs"
          >
            <option value="">All Sources</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Date range"
            size="sm"
            maxW="145px"
            borderRadius="8px"
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value);
              setPage(1);
            }}
            bg={isDark ? "gray.900" : "white"}
            fontSize="xs"
          >
            <option value="">All Dates</option>
            <option value="today">Today</option>
            <option value="last7days">Last 7 days</option>
            <option value="last30days">Last 30 days</option>
            <option value="thismonth">This month</option>
          </Select>

          <Input
            aria-label="Minimum amount"
            size="sm"
            type="number"
            min="0"
            placeholder="Min ₹"
            value={minAmount}
            onChange={(e) => {
              setMinAmount(e.target.value);
              setPage(1);
            }}
            maxW="96px"
            borderRadius="8px"
            bg={isDark ? "gray.900" : "white"}
            fontSize="xs"
          />
          <Input
            aria-label="Maximum amount"
            size="sm"
            type="number"
            min="0"
            placeholder="Max ₹"
            value={maxAmount}
            onChange={(e) => {
              setMaxAmount(e.target.value);
              setPage(1);
            }}
            maxW="96px"
            borderRadius="8px"
            bg={isDark ? "gray.900" : "white"}
            fontSize="xs"
          />
        </HStack>

        <HStack spacing={2} flexShrink={0}>
          {hasFilters && (
            <Button
              size="xs"
              variant="ghost"
              colorScheme="red"
              leftIcon={<FaRedo />}
              onClick={resetFilters}
            >
              Reset
            </Button>
          )}
          <Button
            size="xs"
            variant="outline"
            leftIcon={<FaDownload />}
            onClick={() => downloadCsv(rows)}
            isDisabled={rows.length === 0}
          >
            Export Excel
          </Button>
        </HStack>
      </Flex>

      {/* Summary Badges */}
      <HStack spacing={3} flexWrap="wrap">
        <Badge colorScheme="green" px={3} py={1} borderRadius="full" sx={{ fontVariantNumeric: "tabular-nums" }}>
          Credits: {formatInr(totals.creditPaise)} ({totals.creditCount})
        </Badge>
        <Badge colorScheme="red" px={3} py={1} borderRadius="full" sx={{ fontVariantNumeric: "tabular-nums" }}>
          Debits: {formatInr(totals.debitPaise)} ({totals.debitCount})
        </Badge>
        <Badge colorScheme="blue" px={3} py={1} borderRadius="full" sx={{ fontVariantNumeric: "tabular-nums" }}>
          Records: {total}
        </Badge>
      </HStack>

      {/* History Table */}
      <Box
        overflowX="auto"
        borderRadius="12px"
        border="1px solid"
        borderColor={isDark ? "gray.700" : "gray.200"}
        bg={isDark ? "gray.900" : "white"}
      >
        <Table variant="simple" size="sm">
          <Thead bg={isDark ? "gray.800" : "gray.50"}>
            <Tr>
              <Th fontSize="2xs">Payment Date</Th>
              <Th fontSize="2xs">Technician</Th>
              <Th fontSize="2xs">Type &amp; Source</Th>
              <Th fontSize="2xs">Payment Method</Th>
              <Th fontSize="2xs">Payment Status</Th>
              <Th fontSize="2xs" isNumeric>Amount</Th>
              <Th fontSize="2xs" isNumeric>Balance After</Th>
              <Th fontSize="2xs">Reference / UTR</Th>
              <Th fontSize="2xs">Note</Th>
            </Tr>
          </Thead>
          <Tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <Tr key={i}>
                  <Td colSpan={9}>
                    <Skeleton height="30px" borderRadius="6px" />
                  </Td>
                </Tr>
              ))
            ) : rows.length === 0 ? (
              <Tr>
                <Td colSpan={9} py={12}>
                  <Center>
                    <VStack spacing={2}>
                      <Icon as={FaWallet} boxSize={8} color="gray.400" aria-hidden="true" />
                      <Text fontSize="sm" fontWeight="700" color="gray.500">
                        No transactions match these filters
                      </Text>
                    </VStack>
                  </Center>
                </Td>
              </Tr>
            ) : (
              rows.map((row) => {
                const isCredit = row.type === "credit";
                const netPaise =
                  row.netAmountPaise != null
                    ? row.netAmountPaise
                    : isCredit
                    ? row.amountPaise
                    : -(row.amountPaise || 0);
                const grossPaise = row.grossAmountPaise ?? row.amountPaise ?? 0;
                const paymentMethod = row.payout?.payoutMode || (row.source === "withdraw" ? "Bank / Manual" : "Wallet Ledger");
                const paymentStatus = row.payout?.status || null;
                const displayRef =
                  row.payout?.utr ||
                  row.payout?.payoutReference ||
                  row.payout?.payoutCode ||
                  row.referenceId ||
                  "—";
                const displayDate = row.payout?.paymentDate || row.createdAt;
                const isBookkeepingOnly =
                  row.payout?.payoutProvider === "manual_record" && netPaise === 0;

                return (
                  <Tr key={row._id} _hover={{ bg: isDark ? "gray.800" : "gray.50" }}>
                    <Td fontSize="xs" whiteSpace="nowrap" color="gray.600">
                      {formatDateTime(displayDate)}
                    </Td>
                    <Td fontSize="xs">
                      <Text fontWeight="700">{row.technicianName || "Technician"}</Text>
                      {row.technicianPhone && (
                        <Text fontSize="2xs" color="gray.500" sx={{ fontVariantNumeric: "tabular-nums" }}>
                          {row.technicianPhone}
                        </Text>
                      )}
                    </Td>
                    <Td>
                      <VStack align="start" spacing={0.5}>
                        <Badge colorScheme={isCredit ? "green" : "red"} fontSize="2xs">
                          {row.entryType || row.type}
                        </Badge>
                        <Text fontSize="2xs" color="gray.500" textTransform="capitalize">
                          {row.payout?.payoutProvider === "manual_record"
                            ? "Manual Entry"
                            : String(row.source || "").replace(/_/g, " ")}
                        </Text>
                      </VStack>
                    </Td>
                    <Td>
                      <Badge colorScheme="blue" variant="subtle" fontSize="2xs">
                        {paymentMethod}
                      </Badge>
                    </Td>
                    <Td>
                      {paymentStatus ? (
                        <PayoutStatusBadge status={paymentStatus} size="sm" showIcon={false} />
                      ) : (
                        <Badge colorScheme="gray" variant="subtle" fontSize="2xs">
                          Posted
                        </Badge>
                      )}
                    </Td>
                    <Td
                      fontSize="xs"
                      fontWeight="800"
                      isNumeric
                      whiteSpace="nowrap"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                      color={isBookkeepingOnly ? "gray.700" : isCredit ? "green.600" : "red.600"}
                    >
                      {isBookkeepingOnly
                        ? formatInr(grossPaise)
                        : `${netPaise >= 0 ? "+" : "-"}${formatInr(Math.abs(netPaise))}`}
                      {isBookkeepingOnly && (
                        <Text fontSize="2xs" color="gray.500" fontWeight="500">
                          Ledger only
                        </Text>
                      )}
                    </Td>
                    <Td
                      fontSize="xs"
                      fontWeight="700"
                      isNumeric
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                      color={row.balanceAfterPaise < 0 ? "red.500" : undefined}
                    >
                      {formatSignedInr(row.balanceAfterPaise)}
                    </Td>
                    <Td fontSize="2xs" fontFamily="mono" maxW="150px" isTruncated>
                      {displayRef}
                    </Td>
                    <Td fontSize="2xs" color="gray.600" maxW="220px">
                      <Text noOfLines={2}>{row.reasonNote || row.note || row.reason || "—"}</Text>
                    </Td>
                  </Tr>
                );
              })
            )}
          </Tbody>
        </Table>
      </Box>

      {total > 0 && (
        <Flex align="center" justify="space-between" flexWrap="wrap" gap={3}>
          <HStack fontSize="xs" color="gray.500">
            <Text>
              Page {page} of {totalPages}
            </Text>
            <Text>·</Text>
            <Text>Rows per page:</Text>
            <Select
              aria-label="Rows per page"
              size="xs"
              w="68px"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </Select>
          </HStack>
          <HStack spacing={2}>
            <Button
              size="xs"
              variant="outline"
              isDisabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              size="xs"
              variant="outline"
              isDisabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </HStack>
        </Flex>
      )}
    </VStack>
  );
}

WalletTransactionsTab.propTypes = {
  technicians: PropTypes.array,
  initialTechnicianId: PropTypes.string,
  refreshKey: PropTypes.number,
};
