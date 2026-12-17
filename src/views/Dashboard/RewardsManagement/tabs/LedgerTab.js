import React, { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  Badge,
  HStack,
  VStack,
  Select,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Spinner,
  Alert,
  AlertIcon,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Icon,
} from "@chakra-ui/react";
import { FaBook, FaReceipt, FaExchangeAlt } from "react-icons/fa";
import { getRewardTransactions, getRewardRedemptions } from "../../../../api/rewards";
import TablePagination from "../../../../components/common/TablePagination";
import ExportCsvButton from "../../../../components/common/ExportCsvButton";
import useCsvExport from "../../../../hooks/useCsvExport";
import {
  formatISTDateTime,
  getTransactionSignAndColor,
  isRewardAffectingEvent,
} from "../rewardsHelpers";
import { useAdminLiveSync } from "../../../../hooks/useAdminLiveSync";
import { ADMIN_BOOKING_EVENT, ADMIN_FINANCE_EVENT } from "../../../../hooks/useAdminSocket";
import { paiseToRupees } from "../utils/money";

export default function LedgerTab() {
  const { exporting, runExport } = useCsvExport();
  const [subTab, setSubTab] = useState(0); // 0 = Transactions, 1 = Redemptions

  // Transactions state
  const [transactions, setTransactions] = useState([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const [txLimit, setTxLimit] = useState(20);
  const [txTypeFilter, setTxTypeFilter] = useState("ALL");
  const [txLoading, setTxLoading] = useState(false);
  const [txError, setTxError] = useState(null);

  // Redemptions state
  const [redemptions, setRedemptions] = useState([]);
  const [redTotal, setRedTotal] = useState(0);
  const [redPage, setRedPage] = useState(1);
  const [redLimit, setRedLimit] = useState(20);
  const [redStatusFilter, setRedStatusFilter] = useState("ALL");
  const [redLoading, setRedLoading] = useState(false);
  const [redError, setRedError] = useState(null);

  // `silent` = background live refresh: no loading state, and a failed
  // refresh keeps the rows already on screen.
  const loadTransactions = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setTxLoading(true);
        setTxError(null);
      }
      const res = await getRewardTransactions({
        page: txPage,
        limit: txLimit,
        type: txTypeFilter !== "ALL" ? txTypeFilter : undefined,
      });
      const items = res?.result?.items || res?.items || [];
      const total = res?.result?.total ?? res?.total ?? items.length;
      setTransactions(Array.isArray(items) ? items : []);
      setTxTotal(total);
    } catch (err) {
      console.error("[LedgerTab] tx load error:", err);
      if (!silent) setTxError(err?.message || "Failed to load reward transactions");
    } finally {
      if (!silent) setTxLoading(false);
    }
  }, [txPage, txLimit, txTypeFilter]);

  const loadRedemptions = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setRedLoading(true);
        setRedError(null);
      }
      const res = await getRewardRedemptions({
        page: redPage,
        limit: redLimit,
        status: redStatusFilter !== "ALL" ? redStatusFilter : undefined,
      });
      const items = res?.result?.items || res?.items || [];
      const total = res?.result?.total ?? res?.total ?? items.length;
      setRedemptions(Array.isArray(items) ? items : []);
      setRedTotal(total);
    } catch (err) {
      console.error("[LedgerTab] redemptions load error:", err);
      if (!silent) setRedError(err?.message || "Failed to load reward redemptions");
    } finally {
      if (!silent) setRedLoading(false);
    }
  }, [redPage, redLimit, redStatusFilter]);

  useEffect(() => {
    if (subTab === 0) loadTransactions();
    else loadRedemptions();
  }, [subTab, loadTransactions, loadRedemptions]);

  // New earnings, redemptions and reversals appear without a manual refresh.
  useAdminLiveSync(
    [ADMIN_BOOKING_EVENT, ADMIN_FINANCE_EVENT],
    () => {
      if (subTab === 0) loadTransactions({ silent: true });
      else loadRedemptions({ silent: true });
    },
    { debounceMs: 1200, shouldSync: isRewardAffectingEvent }
  );

  const txTotalPages = Math.ceil(txTotal / txLimit) || 1;
  const redTotalPages = Math.ceil(redTotal / redLimit) || 1;

  return (
    <VStack spacing={6} align="stretch">
      <Tabs
        index={subTab}
        onChange={(idx) => setSubTab(idx)}
        variant="soft-rounded"
        colorScheme="teal"
        size="sm"
      >
        <Flex justify="space-between" align="center" flexWrap="wrap" gap={3} mb={4}>
          <TabList bg="gray.100" p={1} borderRadius="lg">
            <Tab fontWeight="bold" fontSize="xs">
              <HStack spacing={1.5}>
                <Icon as={FaBook} />
                <Text>Transactions Ledger</Text>
              </HStack>
            </Tab>
            <Tab fontWeight="bold" fontSize="xs">
              <HStack spacing={1.5}>
                <Icon as={FaReceipt} />
                <Text>Checkout Redemptions</Text>
              </HStack>
            </Tab>
          </TabList>

          {/* Type / Status Filter */}
          <HStack spacing={2}>
            <ExportCsvButton
              size="xs"
              h="32px"
              onClick={() => {
                if (subTab === 0) {
                  return runExport({
                    fileBase: "reward_transactions",
                    sheetName: "Reward Transactions",
                    load: () => ({ rows: transactions }),
                    columns: [
                      { label: "Transaction ID", value: (tx) => tx._id || "" },
                      {
                        label: "Customer",
                        value: (tx) => {
                          const cust = typeof tx.customerId === "object" ? tx.customerId : null;
                          return cust ? `${cust.fname || ""} ${cust.lname || ""}`.trim() || String(cust._id) : String(tx.customerId || "");
                        },
                      },
                      { label: "Type", value: (tx) => tx.type || "" },
                      { label: "Coins", value: (tx) => Number(tx.coins || 0) },
                      { label: "Balance After", value: (tx) => tx.balanceAfterCoins ?? "" },
                      { label: "Booking ID", value: (tx) => String(tx.bookingId?._id || tx.bookingId || "") },
                      { label: "Timestamp", value: (tx) => tx.createdAt, type: "date" },
                    ],
                  });
                }
                return runExport({
                  fileBase: "reward_redemptions",
                  sheetName: "Checkout Redemptions",
                  load: () => ({ rows: redemptions }),
                  columns: [
                    { label: "Redemption ID", value: (r) => r._id || "" },
                    {
                      label: "Customer",
                      value: (r) => {
                        const cust = typeof r.customerId === "object" ? r.customerId : null;
                        return cust ? `${cust.fname || ""} ${cust.lname || ""}`.trim() || String(cust._id) : String(r.customerId || "");
                      },
                    },
                    { label: "Status", value: (r) => r.status || "" },
                    { label: "Coins Applied", value: (r) => Number(r.coinsReserved || r.coins || 0) },
                    { label: "Discount", value: (r) => paiseToRupees(Number(r.coinsReserved || r.coins || 0)) },
                    { label: "Payment Order", value: (r) => r.paymentId || "" },
                    { label: "Created At", value: (r) => r.createdAt, type: "date" },
                  ],
                });
              }}
              isLoading={exporting}
              isDisabled={subTab === 0 ? txLoading || transactions.length === 0 : redLoading || redemptions.length === 0}
              aria-label="Export rewards ledger to Excel"
            />
            {subTab === 0 ? (
              <Select aria-label="Transaction type filter"
                size="sm"
                w="180px"
                value={txTypeFilter}
                onChange={(e) => {
                  setTxTypeFilter(e.target.value);
                  setTxPage(1);
                }}
                borderRadius="md"
                bg="white"
              >
                <option value="ALL">All Event Types</option>
                <option value="EARN">EARN (+)</option>
                <option value="RESTORE">RESTORE (+)</option>
                <option value="REDEEM">REDEEM (-)</option>
                <option value="EXPIRE">EXPIRE (-)</option>
                <option value="REVERSAL">REVERSAL (-)</option>
                <option value="RELEASE">RELEASE (0)</option>
              </Select>
            ) : (
              <Select aria-label="Redemption status filter"
                size="sm"
                w="180px"
                value={redStatusFilter}
                onChange={(e) => {
                  setRedStatusFilter(e.target.value);
                  setRedPage(1);
                }}
                borderRadius="md"
                bg="white"
              >
                <option value="ALL">All Statuses</option>
                <option value="consumed">Used (Confirmed)</option>
                <option value="reserved">Reserved (Pending)</option>
                <option value="released">Released</option>
              </Select>
            )}
          </HStack>
        </Flex>

        <TabPanels>
          {/* Subpanel 0: Transactions Ledger */}
          <TabPanel p={0}>
            <Box bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200" boxShadow="sm" overflow="hidden">
              {txLoading && transactions.length === 0 ? (
                <Flex p={10} justify="center" align="center">
                  <Spinner color="teal.600" size="lg" />
                  <Text ml={3} fontSize="sm" color="gray.500">
                    Loading transactions ledger...
                  </Text>
                </Flex>
              ) : txError ? (
                <Box p={6}>
                  <Alert status="error" borderRadius="md">
                    <AlertIcon />
                    <Text fontSize="xs">{txError}</Text>
                  </Alert>
                </Box>
              ) : transactions.length === 0 ? (
                <Box p={10} textAlign="center">
                  <Icon as={FaExchangeAlt} color="gray.300" boxSize={10} mb={2} />
                  <Text fontSize="sm" fontWeight="bold" color="gray.600">
                    No Transactions Found
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    There are no recorded reward ledger entries matching this filter.
                  </Text>
                </Box>
              ) : (
                <>
                  <Box overflowX="auto">
                    <Table size="sm" variant="simple">
                      <Thead bg="gray.50">
                        <Tr>
                          <Th fontSize="2xs" color="gray.600">Transaction ID</Th>
                          <Th fontSize="2xs" color="gray.600">Customer</Th>
                          <Th fontSize="2xs" color="gray.600">Type</Th>
                          <Th fontSize="2xs" color="gray.600" isNumeric>Coins</Th>
                          <Th fontSize="2xs" color="gray.600" isNumeric>Balance After</Th>
                          <Th fontSize="2xs" color="gray.600">Booking / Origin</Th>
                          <Th fontSize="2xs" color="gray.600">Timestamp</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {transactions.map((tx) => {
                          const { sign, textColor: color } = getTransactionSignAndColor(tx.type);
                          const coins = Number(tx.coins || 0);
                          const cust = typeof tx.customerId === "object" ? tx.customerId : null;
                          const custDisplay = cust
                            ? `${cust.fname || ""} ${cust.lname || ""}`.trim() || String(cust._id).slice(-8)
                            : String(tx.customerId || "").slice(-8);

                          return (
                            <Tr key={tx._id} _hover={{ bg: "gray.50" }}>
                              <Td fontSize="xs" fontFamily="mono" color="gray.600">
                                {String(tx._id).slice(-8)}
                              </Td>
                              <Td fontSize="xs" fontWeight="semibold" color="gray.800">
                                {custDisplay}
                              </Td>
                              <Td>
                                <Badge
                                  colorScheme={
                                    tx.type === "EARN"
                                      ? "green"
                                      : tx.type === "RESTORE"
                                      ? "teal"
                                      : tx.type === "REDEEM"
                                      ? "blue"
                                      : tx.type === "EXPIRE"
                                      ? "red"
                                      : "gray"
                                  }
                                  fontSize="2xs"
                                >
                                  {tx.type}
                                </Badge>
                              </Td>
                              <Td isNumeric fontSize="xs" fontWeight="bold" color={color} fontFamily="mono">
                                {sign}{coins.toLocaleString("en-IN")}
                              </Td>
                              <Td isNumeric fontSize="xs" fontFamily="mono" color="gray.600">
                                {tx.balanceAfterCoins != null
                                  ? Number(tx.balanceAfterCoins).toLocaleString("en-IN")
                                  : "—"}
                              </Td>
                              <Td fontSize="xs" fontFamily="mono" color="gray.500">
                                {tx.bookingId ? `#${String(tx.bookingId._id || tx.bookingId).slice(-8)}` : "—"}
                              </Td>
                              <Td fontSize="xs" color="gray.500">
                                {formatISTDateTime(tx.createdAt)}
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  </Box>

                  <TablePagination
                    page={txPage}
                    totalPages={txTotalPages}
                    totalRows={txTotal}
                    indexOfFirst={(txPage - 1) * txLimit}
                    rowsPerPage={txLimit}
                    onPageChange={(p) => setTxPage(p)}
                    onRowsPerPageChange={(l) => {
                      setTxLimit(l);
                      setTxPage(1);
                    }}
                    label="transactions"
                  />
                </>
              )}
            </Box>
          </TabPanel>

          {/* Subpanel 1: Checkout Redemptions */}
          <TabPanel p={0}>
            <Box bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200" boxShadow="sm" overflow="hidden">
              {redLoading && redemptions.length === 0 ? (
                <Flex p={10} justify="center" align="center">
                  <Spinner color="teal.600" size="lg" />
                  <Text ml={3} fontSize="sm" color="gray.500">
                    Loading redemption events...
                  </Text>
                </Flex>
              ) : redError ? (
                <Box p={6}>
                  <Alert status="error" borderRadius="md">
                    <AlertIcon />
                    <Text fontSize="xs">{redError}</Text>
                  </Alert>
                </Box>
              ) : redemptions.length === 0 ? (
                <Box p={10} textAlign="center">
                  <Icon as={FaReceipt} color="gray.300" boxSize={10} mb={2} />
                  <Text fontSize="sm" fontWeight="bold" color="gray.600">
                    No Redemptions Found
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    No customer checkout redemptions have been recorded yet.
                  </Text>
                </Box>
              ) : (
                <>
                  <Box overflowX="auto">
                    <Table size="sm" variant="simple">
                      <Thead bg="gray.50">
                        <Tr>
                          <Th fontSize="2xs" color="gray.600">Redemption ID</Th>
                          <Th fontSize="2xs" color="gray.600">Customer</Th>
                          <Th fontSize="2xs" color="gray.600">Status</Th>
                          <Th fontSize="2xs" color="gray.600" isNumeric>Coins Applied</Th>
                          <Th fontSize="2xs" color="gray.600" isNumeric>Discount (₹)</Th>
                          <Th fontSize="2xs" color="gray.600">Payment Order</Th>
                          <Th fontSize="2xs" color="gray.600">Created At</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {redemptions.map((r) => {
                          const coins = Number(r.coinsReserved || r.coins || 0);
                          const cust = typeof r.customerId === "object" ? r.customerId : null;
                          const custDisplay = cust
                            ? `${cust.fname || ""} ${cust.lname || ""}`.trim() || String(cust._id).slice(-8)
                            : String(r.customerId || "").slice(-8);

                          return (
                            <Tr key={r._id} _hover={{ bg: "gray.50" }}>
                              <Td fontSize="xs" fontFamily="mono" color="gray.600">
                                {String(r._id).slice(-8)}
                              </Td>
                              <Td fontSize="xs" fontWeight="semibold" color="gray.800">
                                {custDisplay}
                              </Td>
                              <Td>
                                <Badge
                                  colorScheme={
                                    r.status === "consumed"
                                      ? "green"
                                      : r.status === "reserved"
                                      ? "orange"
                                      : r.status === "released"
                                      ? "gray"
                                      : "red"
                                  }
                                  fontSize="2xs"
                                >
                                  {r.status}
                                </Badge>
                              </Td>
                              <Td isNumeric fontSize="xs" fontWeight="bold" color="blue.600" fontFamily="mono">
                                {coins.toLocaleString("en-IN")}
                              </Td>
                              <Td isNumeric fontSize="xs" fontWeight="bold" color="teal.600" fontFamily="mono">
                                {paiseToRupees(coins)}
                              </Td>
                              <Td fontSize="xs" fontFamily="mono" color="gray.500">
                                {r.paymentId ? `#${String(r.paymentId).slice(-8)}` : "—"}
                              </Td>
                              <Td fontSize="xs" color="gray.500">
                                {formatISTDateTime(r.createdAt)}
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  </Box>

                  <TablePagination
                    page={redPage}
                    totalPages={redTotalPages}
                    totalRows={redTotal}
                    indexOfFirst={(redPage - 1) * redLimit}
                    rowsPerPage={redLimit}
                    onPageChange={(p) => setRedPage(p)}
                    onRowsPerPageChange={(l) => {
                      setRedLimit(l);
                      setRedPage(1);
                    }}
                    label="redemptions"
                  />
                </>
              )}
            </Box>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </VStack>
  );
}
