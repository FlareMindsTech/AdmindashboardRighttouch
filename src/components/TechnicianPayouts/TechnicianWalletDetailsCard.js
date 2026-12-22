import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import PropTypes from "prop-types";
import {
  Box,
  Flex,
  HStack,
  Text,
  Badge,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  VStack,
  SimpleGrid,
  Button,
  Alert,
  AlertIcon,
  AlertTitle,
  AlertDescription,
  Icon,
  Divider,
  Tooltip,
  IconButton,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Avatar,
  Tabs,
  TabList,
  Tab,
  TabPanels,
  TabPanel,
  Center,
  useColorMode,
} from "@chakra-ui/react";
import {
  FaWallet,
  FaLock,
  FaShieldAlt,
  FaExclamationTriangle,
  FaCheckCircle,
  FaCoins,
  FaUniversity,
  FaCopy,
  FaCheck,
  FaQrcode,
  FaEye,
  FaEyeSlash,
  FaSearch,
  FaArrowLeft,
  FaMoneyBillWave,
  FaHistory,
  FaSnowflake,
  FaListAlt,
} from "react-icons/fa";
import { useAppSelector } from "store/hooks";
import { selectKYCRecords } from "store/slices/techniciansSlice";
import { useAppToast } from "components/feedback";
import { getTechnicianWalletOverview } from "api/wallet";
import { formatInr } from "./FinancialBreakdown";
import { TableSkeleton } from "components/common";
import PayoutStatusBadge from "./PayoutStatusBadge";
import TechnicianSearchCombobox from "./TechnicianSearchCombobox";
import Card from "components/Card/Card.js";
import CardBody from "components/Card/CardBody.js";

const formatShortDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
};

const getTechDisplay = (t = {}) => {
  const id = String(t._id || t.id || t.technicianId || "");
  const name =
    t.name ||
    (t.userId?.fname ? `${t.userId.fname} ${t.userId.lname || ""}`.trim() : "") ||
    (t.fname ? `${t.fname} ${t.lname || ""}`.trim() : "") ||
    (t.user?.fname ? `${t.user.fname} ${t.user.lname || ""}`.trim() : "") ||
    "Technician";
  const phone = String(
    t.userId?.mobileNumber ||
      t.mobileNumber ||
      t.phone ||
      t.user?.mobileNumber ||
      ""
  ).trim();
  const workStatus = String(t.workStatus || t.status || "pending").toLowerCase();
  const isFrozen = Boolean(t.payoutBlocked);
  const availablePaise =
    t.availableBalancePaise ??
    (t.walletBalance != null ? Math.round(Number(t.walletBalance) * 100) : null);
  return { id, name, phone, workStatus, isFrozen, availablePaise };
};

export default function TechnicianWalletDetailsCard({
  technicians = [],
  selectedTechId = "",
  refreshKey = 0,
  onSelectTechnician,
  onOpenSendMoney,
  onOpenRecordPayment,
  onOpenFreeze,
  onFilterTableByTech,
  onViewFullHistory,
}) {
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  const toast = useAppToast();
  const reduxKYCRecords = useAppSelector(selectKYCRecords);

  const [techId, setTechId] = useState(selectedTechId || "");
  const [directorySearch, setDirectorySearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedField, setCopiedField] = useState("");
  const [showFullAccount, setShowFullAccount] = useState(false);
  const reqIdRef = useRef(0);

  useEffect(() => {
    setShowFullAccount(false);
    setCopiedField("");
  }, [techId]);

  useEffect(() => {
    setTechId(selectedTechId || "");
  }, [selectedTechId]);

  const fetchOverview = useCallback(async (id) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setErrorMsg("");
    try {
      const { data, error } = await getTechnicianWalletOverview(id);
      if (reqId !== reqIdRef.current) return;
      if (error) {
        setErrorMsg(error);
        setOverview(null);
      } else {
        setOverview(data?.result || data);
      }
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setErrorMsg(err.message || "Failed to load technician wallet overview.");
      setOverview(null);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (techId) {
      fetchOverview(techId);
    } else {
      setOverview(null);
      setErrorMsg("");
      setLoading(false);
    }
  }, [techId, refreshKey, fetchOverview]);

  const handleSelectTech = (id) => {
    setTechId(id || "");
    onSelectTechnician && onSelectTechnician(id || "");
  };

  const handlePayClick = onOpenRecordPayment || onOpenSendMoney;

  const filteredDirectory = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    const qClean = q.replace(/[\s+-]/g, "");
    if (!q) return technicians;
    return technicians.filter((t) => {
      const { name, phone, id } = getTechDisplay(t);
      const cleanPhone = phone.replace(/[\s+-]/g, "");
      return (
        name.toLowerCase().includes(q) ||
        phone.includes(q) ||
        (qClean && cleanPhone.includes(qClean)) ||
        id.toLowerCase().includes(q)
      );
    });
  }, [technicians, directorySearch]);

  const cardStyle = {
    bg: isDark ? "gray.900" : "white",
    borderRadius: "16px",
    border: "1px solid",
    borderColor: isDark ? "gray.700" : "gray.200",
    boxShadow: isDark ? "none" : "0 1px 3px rgba(15, 23, 42, 0.05)",
    overflow: "hidden",
  };

  const wallet = overview?.wallet || {};
  const eligibility = overview?.eligibility || {};
  const user = useMemo(() => overview?.technician?.user || {}, [overview]);
  const activeWd = overview?.activeWithdrawal;
  const recentWds = overview?.recentWithdrawals || [];
  const recentTxs = overview?.recentTransactions || [];
  const totalWds = overview?.historyCounts?.withdrawals ?? recentWds.length;
  const totalTxs = overview?.historyCounts?.transactions ?? recentTxs.length;
  const countLabel = (shown, total) => (total > shown ? `${shown} of ${total}` : `${shown}`);

  const kycRecordsList = useMemo(() => {
    if (Array.isArray(reduxKYCRecords)) return reduxKYCRecords;
    if (Array.isArray(reduxKYCRecords?.records)) return reduxKYCRecords.records;
    if (Array.isArray(reduxKYCRecords?.data)) return reduxKYCRecords.data;
    return [];
  }, [reduxKYCRecords]);

  const selectedTech = useMemo(() => {
    if (!techId) return null;
    return (
      technicians.find((t) => {
        const id = t._id || t.id || t.technicianId;
        return String(id) === String(techId);
      }) || null
    );
  }, [technicians, techId]);

  const kycMatch = useMemo(() => {
    if (!techId && !overview?.technician?._id) return null;
    const targetId = String(techId || overview?.technician?._id || "");
    const targetUserId = String(
      overview?.technician?.user?._id ||
        overview?.technician?.userId?._id ||
        overview?.technician?.userId ||
        selectedTech?.userId?._id ||
        selectedTech?.userId ||
        ""
    );
    return (
      kycRecordsList.find((k) => {
        const kTechId = String(
          k.technicianId?._id || k.technicianId || k.technician?._id || k.technician || ""
        );
        const kUserId = String(k.userId?._id || k.userId || k.user?._id || k.user || "");
        const kRecordId = String(k._id || k.id || "");
        return (
          (targetId && (kTechId === targetId || kRecordId === targetId)) ||
          (targetUserId && kUserId === targetUserId)
        );
      }) || null
    );
  }, [kycRecordsList, techId, overview, selectedTech]);

  const bank = useMemo(() => {
    return (
      overview?.bankDetails ||
      overview?.eligibility?.bankDetails ||
      overview?.technician?.bankDetails ||
      overview?.technician?.profile?.bankDetails ||
      overview?.technician?.kyc?.bankDetails ||
      overview?.activeWithdrawal?.bankDetails ||
      kycMatch?.bankDetails ||
      kycMatch?.bank ||
      kycMatch?.banking ||
      selectedTech?.bankDetails ||
      selectedTech?.profile?.bankDetails ||
      selectedTech?.kyc?.bankDetails ||
      selectedTech?.bankAccount ||
      selectedTech?.bank ||
      {}
    );
  }, [overview, selectedTech, kycMatch]);

  const rawAcc = String(
    bank.accountNumber ||
      bank.accountNo ||
      bank.bankAccountNumber ||
      bank.account_number ||
      bank.accNo ||
      overview?.activeWithdrawal?.payoutDestination ||
      selectedTech?.payoutDestination ||
      ""
  ).trim();
  const ifscCode = String(bank.ifscCode || bank.ifsc || bank.ifsc_code || "").trim().toUpperCase();
  const bankName = String(bank.bankName || bank.bank || bank.bank_name || "").trim();
  const accountHolderName = String(
    bank.accountHolderName ||
      bank.accountName ||
      bank.beneficiaryName ||
      bank.accountHolder ||
      bank.holderName ||
      bank.name ||
      (user.fname ? `${user.fname} ${user.lname || ""}`.trim() : "") ||
      selectedTech?.name ||
      ""
  ).trim();
  const branchName = String(bank.branchName || bank.branch || bank.branch_name || "").trim();
  const upiId = String(bank.upiId || bank.upi || bank.vpa || bank.upi_id || "").trim();
  const isBankKycVerified = Boolean(
    eligibility.bankVerified ||
      bank.bankVerified ||
      bank.verified ||
      kycMatch?.bankDetails?.verified ||
      kycMatch?.bankDetails?.verificationStatus === "verified"
  );
  const hasBankDetails = Boolean(rawAcc || ifscCode || upiId);

  const copyToClipboard = (text, fieldId, label) => {
    if (!text) return;
    const cleanText = String(text).trim();
    try {
      navigator?.clipboard?.writeText?.(cleanText);
      setCopiedField(fieldId);
      setTimeout(() => setCopiedField(""), 1800);
      toast({
        title: "Copied",
        description: `${label || "Value"} copied to clipboard`,
        status: "info",
        duration: 2000,
        isClosable: true,
      });
    } catch {
      toast({
        title: "Copy failed",
        description: "Please copy manually.",
        status: "warning",
        duration: 2000,
      });
    }
  };

  const handleCopyAllBankDetails = () => {
    const lines = [];
    if (accountHolderName) lines.push(`Beneficiary Name: ${accountHolderName}`);
    if (bankName) lines.push(`Bank Name: ${bankName}`);
    if (rawAcc) lines.push(`Account Number: ${rawAcc}`);
    if (ifscCode) lines.push(`IFSC Code: ${ifscCode}`);
    if (branchName) lines.push(`Branch: ${branchName}`);
    if (upiId) lines.push(`UPI ID: ${upiId}`);
    if (lines.length === 0) return;
    copyToClipboard(lines.join("\n"), "all", "All Bank Details");
  };

  const overviewDisplayName =
    (user.fname ? `${user.fname} ${user.lname || ""}`.trim() : "") ||
    selectedTech?.name ||
    "Technician";

  return (
    <Card {...cardStyle} mb="24px">
      <CardBody p={{ base: "16px", md: "24px" }}>
        <VStack spacing={5} align="stretch">
          {/* Header & Quick Switcher */}
          <Flex
            direction={{ base: "column", md: "row" }}
            justify="space-between"
            align={{ base: "stretch", md: "center" }}
            gap={3}
          >
            <HStack spacing={3}>
              <Flex
                w="40px"
                h="40px"
                borderRadius="10px"
                bg="teal.600"
                color="white"
                align="center"
                justify="center"
                flexShrink={0}
              >
                <Icon as={FaWallet} boxSize={4} aria-hidden="true" />
              </Flex>
              <Box>
                <Text fontSize="md" fontWeight="800" color={isDark ? "white" : "gray.800"}>
                  Technician Wallets
                </Text>
                <Text fontSize="xs" color="gray.500">
                  Inspect balances, view bank details, record offline payments, and review history
                </Text>
              </Box>
            </HStack>

            <HStack spacing={2} w={{ base: "full", md: "auto" }}>
              <TechnicianSearchCombobox
                technicians={technicians}
                selectedTechId={techId}
                onSelect={handleSelectTech}
                placeholder="Jump to technician…"
                isDark={isDark}
                showBalance
                width={{ base: "full", md: "320px" }}
              />
              {techId && (
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<FaArrowLeft size={10} />}
                  onClick={() => handleSelectTech("")}
                >
                  All Wallets
                </Button>
              )}
            </HStack>
          </Flex>

          {/* DIRECTORY LIST VIEW WHEN NO TECHNICIAN SELECTED */}
          {!techId && (
            <VStack spacing={4} align="stretch">
              <Flex justify="space-between" align="center" gap={3} flexWrap="wrap">
                <InputGroup size="sm" maxW={{ base: "full", md: "340px" }}>
                  <InputLeftElement pointerEvents="none">
                    <Icon as={FaSearch} color="gray.400" />
                  </InputLeftElement>
                  <Input
                    borderRadius="8px"
                    placeholder="Filter directory by name, mobile, or ID…"
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    bg={isDark ? "gray.800" : "white"}
                  />
                </InputGroup>
                <Text fontSize="xs" color="gray.500" fontWeight="600">
                  Showing {filteredDirectory.length} of {technicians.length} technicians
                </Text>
              </Flex>

              <Box
                borderRadius="12px"
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
                overflowX="auto"
              >
                <Table size="sm" variant="simple">
                  <Thead bg={isDark ? "gray.800" : "gray.50"}>
                    <Tr>
                      <Th fontSize="2xs">Technician</Th>
                      <Th fontSize="2xs">Status</Th>
                      <Th fontSize="2xs" isNumeric>Available Balance</Th>
                      <Th fontSize="2xs">Payouts</Th>
                      <Th fontSize="2xs" textAlign="right">Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {filteredDirectory.length === 0 ? (
                      <Tr>
                        <Td colSpan={5} py={10}>
                          <Center>
                            <Text fontSize="xs" color="gray.500">
                              No technicians match your search.
                            </Text>
                          </Center>
                        </Td>
                      </Tr>
                    ) : (
                      filteredDirectory.slice(0, 50).map((t) => {
                        const info = getTechDisplay(t);
                        return (
                          <Tr
                            key={info.id}
                            _hover={{ bg: isDark ? "gray.800" : "gray.50" }}
                          >
                            <Td>
                              <HStack spacing={2.5}>
                                <Avatar size="xs" name={info.name} bg="teal.700" color="white" />
                                <Box minW={0}>
                                  <Text fontSize="xs" fontWeight="700" isTruncated>
                                    {info.name}
                                  </Text>
                                  <Text fontSize="2xs" color="gray.500" sx={{ fontVariantNumeric: "tabular-nums" }}>
                                    {info.phone || "No phone"}
                                  </Text>
                                </Box>
                              </HStack>
                            </Td>
                            <Td>
                              <Badge
                                colorScheme={
                                  info.workStatus === "approved" || info.workStatus === "active"
                                    ? "green"
                                    : info.workStatus === "suspended"
                                    ? "red"
                                    : "orange"
                                }
                                fontSize="2xs"
                                borderRadius="full"
                                px={2}
                                textTransform="capitalize"
                              >
                                {info.workStatus}
                              </Badge>
                            </Td>
                            <Td isNumeric fontSize="xs" fontWeight="700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                              {info.availablePaise != null ? formatInr(info.availablePaise) : "—"}
                            </Td>
                            <Td>
                              <Badge
                                colorScheme={info.isFrozen ? "red" : "teal"}
                                variant="subtle"
                                fontSize="2xs"
                                borderRadius="full"
                                px={2}
                              >
                                {info.isFrozen ? "Frozen" : "Active"}
                              </Badge>
                            </Td>
                            <Td textAlign="right" whiteSpace="nowrap">
                              <HStack spacing={2} justify="flex-end">
                                <Button
                                  size="xs"
                                  variant="outline"
                                  colorScheme="teal"
                                  onClick={() => handleSelectTech(info.id)}
                                >
                                  Inspect Wallet
                                </Button>
                                {handlePayClick && (
                                  <Button
                                    size="xs"
                                    colorScheme="teal"
                                    leftIcon={<FaMoneyBillWave />}
                                    onClick={() => handlePayClick(t)}
                                  >
                                    Record Payment
                                  </Button>
                                )}
                              </HStack>
                            </Td>
                          </Tr>
                        );
                      })
                    )}
                  </Tbody>
                </Table>
              </Box>
            </VStack>
          )}

          {techId && loading && (
            <Box py={4}>
              <TableSkeleton rows={4} columns={5} />
            </Box>
          )}

          {techId && !loading && errorMsg && (
            <Alert status="error" borderRadius="12px" fontSize="xs">
              <AlertIcon />
              <AlertDescription flex="1">{errorMsg}</AlertDescription>
              <Button size="xs" colorScheme="red" variant="outline" onClick={() => fetchOverview(techId)}>
                Retry
              </Button>
            </Alert>
          )}

          {/* SINGLE TECHNICIAN WALLET CONSOLE */}
          {techId && !loading && overview && (
            <VStack spacing={5} align="stretch">
              {/* Technician Banner + Primary Actions */}
              <Flex
                p={4}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "gray.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
                justify="space-between"
                align={{ base: "flex-start", md: "center" }}
                direction={{ base: "column", md: "row" }}
                gap={3}
              >
                <HStack spacing={3} minW={0}>
                  <Avatar size="md" name={overviewDisplayName} bg="teal.700" color="white" />
                  <Box minW={0}>
                    <HStack spacing={2} align="center" flexWrap="wrap">
                      <Text fontSize="sm" fontWeight="800">
                        {overviewDisplayName}
                      </Text>
                      <Badge
                        colorScheme={overview.technician?.status === "Active" || overview.technician?.workStatus === "approved" ? "green" : "gray"}
                        fontSize="2xs"
                        borderRadius="full"
                      >
                        {(overview.technician?.workStatus || overview.technician?.status || "ACTIVE").toUpperCase()}
                      </Badge>
                      {eligibility.payoutBlocked && (
                        <Badge colorScheme="red" fontSize="2xs" borderRadius="full">
                          Payouts Frozen
                        </Badge>
                      )}
                      <Badge
                        colorScheme={isBankKycVerified ? "green" : "orange"}
                        borderRadius="full"
                        fontSize="2xs"
                      >
                        {isBankKycVerified ? "Bank Verified" : "Bank Pending"}
                      </Badge>
                    </HStack>
                    <HStack spacing={3} fontSize="xs" color="gray.500" mt={0.5} flexWrap="wrap">
                      <Text sx={{ fontVariantNumeric: "tabular-nums" }}>{user.mobileNumber || "No phone"}</Text>
                      <Text>•</Text>
                      <Text isTruncated>{user.email || "No email"}</Text>
                    </HStack>
                  </Box>
                </HStack>

                <HStack spacing={2} flexWrap="wrap">
                  {handlePayClick && (
                    <Button
                      size="sm"
                      colorScheme="teal"
                      fontWeight="700"
                      leftIcon={<FaMoneyBillWave />}
                      onClick={() => handlePayClick(overview.technician || { _id: techId })}
                    >
                      Pay Technician
                    </Button>
                  )}
                  {onFilterTableByTech && (
                    <Button
                      size="sm"
                      variant="outline"
                      colorScheme="teal"
                      leftIcon={<FaListAlt />}
                      onClick={() => onFilterTableByTech(overview.technician?._id || techId)}
                    >
                      View Requests
                    </Button>
                  )}
                  {onOpenFreeze && (
                    <Button
                      size="sm"
                      colorScheme={eligibility.payoutBlocked ? "green" : "red"}
                      variant="outline"
                      leftIcon={<FaSnowflake />}
                      onClick={() => onOpenFreeze(overview.technician || { _id: techId })}
                    >
                      {eligibility.payoutBlocked ? "Unfreeze" : "Freeze"}
                    </Button>
                  )}
                </HStack>
              </Flex>

              {eligibility.payoutBlocked && (
                <Alert status="warning" borderRadius="12px" fontSize="xs">
                  <AlertIcon />
                  <Box>
                    <AlertTitle fontWeight="700">Technician Payout Requests Frozen</AlertTitle>
                    <AlertDescription>
                      Reason: {eligibility.payoutBlockedReason || "Locked by administrator"}. You
                      can still record offline bookkeeping payment entries if needed.
                    </AlertDescription>
                  </Box>
                </Alert>
              )}

              {activeWd && (
                <Alert status="info" borderRadius="12px" fontSize="xs">
                  <AlertIcon />
                  <Box>
                    <AlertTitle fontWeight="700">Active Payout Request in Queue</AlertTitle>
                    <AlertDescription>
                      #{String(activeWd._id).slice(-8)} ({activeWd.status}) for{" "}
                      {formatInr(activeWd.netPayoutAmountPaise)}.
                    </AlertDescription>
                  </Box>
                </Alert>
              )}

              {/* 4 Balance Cards */}
              <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={3.5}>
                <Box p={4} borderRadius="12px" bg={isDark ? "teal.950" : "teal.50"} border="1px solid" borderColor={isDark ? "teal.800" : "teal.200"}>
                  <HStack justify="space-between" mb={1}>
                    <Text fontSize="2xs" fontWeight="700" color="teal.700" textTransform="uppercase">
                      Available Balance
                    </Text>
                    <Icon as={FaCoins} color="teal.600" boxSize={3.5} aria-hidden="true" />
                  </HStack>
                  <Text fontSize="xl" fontWeight="800" color="teal.700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(wallet.availableBalancePaise)}
                  </Text>
                </Box>

                <Box p={4} borderRadius="12px" bg={isDark ? "orange.950" : "orange.50"} border="1px solid" borderColor={isDark ? "orange.800" : "orange.200"}>
                  <HStack justify="space-between" mb={1}>
                    <Text fontSize="2xs" fontWeight="700" color="orange.700" textTransform="uppercase">
                      Pending Hold
                    </Text>
                    <Icon as={FaLock} color="orange.600" boxSize={3.5} aria-hidden="true" />
                  </HStack>
                  <Text fontSize="xl" fontWeight="800" color="orange.700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(wallet.reservedBalancePaise ?? wallet.inTransitPaise)}
                  </Text>
                </Box>

                <Box p={4} borderRadius="12px" bg={isDark ? "purple.950" : "purple.50"} border="1px solid" borderColor={isDark ? "purple.800" : "purple.200"}>
                  <HStack justify="space-between" mb={1}>
                    <Text fontSize="2xs" fontWeight="700" color="purple.700" textTransform="uppercase">
                      Retention Floor
                    </Text>
                    <Icon as={FaShieldAlt} color="purple.600" boxSize={3.5} aria-hidden="true" />
                  </HStack>
                  <Text fontSize="xl" fontWeight="800" color="purple.700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(wallet.reserveBalancePaise || overview.maintenanceFloorPaise)}
                  </Text>
                </Box>

                <Box p={4} borderRadius="12px" bg={isDark ? "red.950" : "red.50"} border="1px solid" borderColor={isDark ? "red.800" : "red.200"}>
                  <HStack justify="space-between" mb={1}>
                    <Text fontSize="2xs" fontWeight="700" color="red.700" textTransform="uppercase">
                      Outstanding Dues
                    </Text>
                    <Icon as={FaExclamationTriangle} color="red.600" boxSize={3.5} aria-hidden="true" />
                  </HStack>
                  <Text fontSize="xl" fontWeight="800" color="red.700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(wallet.outstandingDuesPaise)}
                  </Text>
                </Box>
              </SimpleGrid>

              {/* Cumulative Metrics Strip */}
              <SimpleGrid
                columns={{ base: 2, md: 4 }}
                spacing={3}
                p={3.5}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "gray.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
              >
                <Box>
                  <Text fontSize="2xs" color="gray.500">Lifetime Earnings</Text>
                  <Text fontSize="sm" fontWeight="800" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(wallet.lifetimeEarnedPaise)}
                  </Text>
                </Box>
                <Box>
                  <Text fontSize="2xs" color="gray.500">Lifetime Paid Out</Text>
                  <Text fontSize="sm" fontWeight="800" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(wallet.lifetimeWithdrawnPaise)}
                  </Text>
                </Box>
                <Box>
                  <Text fontSize="2xs" color="gray.500">Withdrawable Now</Text>
                  <Text fontSize="sm" fontWeight="800" color="teal.600" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatInr(overview.maxWithdrawablePaise)}
                  </Text>
                </Box>
                <Box>
                  <Text fontSize="2xs" color="gray.500">Wallet Ledger</Text>
                  <Text fontSize="sm" fontWeight="700" fontFamily="mono">
                    v{wallet.walletVersion ?? 0}
                  </Text>
                </Box>
              </SimpleGrid>

              {/* Bank & UPI Details */}
              <Box
                p={4}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "blue.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "blue.200"}
              >
                <Flex justify="space-between" align="center" mb={3} gap={2} flexWrap="wrap">
                  <HStack spacing={2}>
                    <Icon as={FaUniversity} color="blue.600" aria-hidden="true" />
                    <Text fontSize="sm" fontWeight="700" color={isDark ? "blue.200" : "blue.900"}>
                      Settlement Bank &amp; UPI Details
                    </Text>
                  </HStack>
                  {hasBankDetails && (
                    <Button
                      size="xs"
                      colorScheme={copiedField === "all" ? "green" : "blue"}
                      leftIcon={<Icon as={copiedField === "all" ? FaCheck : FaCopy} />}
                      onClick={handleCopyAllBankDetails}
                    >
                      {copiedField === "all" ? "Copied All" : "Copy All Details"}
                    </Button>
                  )}
                </Flex>

                {!hasBankDetails ? (
                  <Text fontSize="xs" color="gray.600">
                    No bank account or UPI details linked yet. You can still record offline manual
                    payments (Cash / UPI / Cheque) via <strong>Pay Technician</strong>.
                  </Text>
                ) : (
                  <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} spacing={3}>
                    <Box bg={isDark ? "gray.900" : "white"} p={3} borderRadius="10px" border="1px solid" borderColor={isDark ? "gray.700" : "blue.100"}>
                      <Flex justify="space-between" align="center" mb={0.5}>
                        <Text fontSize="2xs" color="gray.500" fontWeight="600">Beneficiary Name</Text>
                        <IconButton
                          size="xs"
                          variant="ghost"
                          aria-label="Copy Beneficiary Name"
                          icon={<Icon as={copiedField === "name" ? FaCheck : FaCopy} />}
                          onClick={() => copyToClipboard(accountHolderName, "name", "Beneficiary Name")}
                        />
                      </Flex>
                      <Text fontWeight="700" fontSize="xs" isTruncated>{accountHolderName || "—"}</Text>
                    </Box>

                    <Box bg={isDark ? "gray.900" : "white"} p={3} borderRadius="10px" border="1px solid" borderColor={isDark ? "gray.700" : "blue.100"}>
                      <Flex justify="space-between" align="center" mb={0.5}>
                        <Text fontSize="2xs" color="gray.500" fontWeight="600">Account Number</Text>
                        <HStack spacing={1}>
                          {rawAcc.length > 4 && (
                            <IconButton
                              size="xs"
                              variant="ghost"
                              aria-label={showFullAccount ? "Mask Account Number" : "Reveal Account Number"}
                              icon={<Icon as={showFullAccount ? FaEyeSlash : FaEye} />}
                              onClick={() => setShowFullAccount((v) => !v)}
                            />
                          )}
                          <IconButton
                            size="xs"
                            variant="ghost"
                            aria-label="Copy Account Number"
                            icon={<Icon as={copiedField === "acc" ? FaCheck : FaCopy} />}
                            onClick={() => copyToClipboard(rawAcc, "acc", "Account Number")}
                          />
                        </HStack>
                      </Flex>
                      <Text fontWeight="700" fontSize="xs" fontFamily="mono">
                        {rawAcc
                          ? showFullAccount || rawAcc.length <= 4
                            ? rawAcc
                            : `••••${rawAcc.slice(-4)}`
                          : "—"}
                      </Text>
                    </Box>

                    <Box bg={isDark ? "gray.900" : "white"} p={3} borderRadius="10px" border="1px solid" borderColor={isDark ? "gray.700" : "blue.100"}>
                      <Flex justify="space-between" align="center" mb={0.5}>
                        <Text fontSize="2xs" color="gray.500" fontWeight="600">IFSC &amp; Bank</Text>
                        {ifscCode && (
                          <IconButton
                            size="xs"
                            variant="ghost"
                            aria-label="Copy IFSC Code"
                            icon={<Icon as={copiedField === "ifsc" ? FaCheck : FaCopy} />}
                            onClick={() => copyToClipboard(ifscCode, "ifsc", "IFSC Code")}
                          />
                        )}
                      </Flex>
                      <Text fontWeight="700" fontSize="xs" isTruncated>
                        {bankName || "Bank"} {ifscCode ? `(${ifscCode})` : ""}
                      </Text>
                    </Box>

                    {upiId && (
                      <Box bg={isDark ? "purple.950" : "purple.50"} p={3} borderRadius="10px" border="1px solid" borderColor={isDark ? "purple.800" : "purple.200"}>
                        <Flex justify="space-between" align="center" mb={0.5}>
                          <HStack spacing={1}>
                            <Icon as={FaQrcode} color="purple.600" boxSize={3} aria-hidden="true" />
                            <Text fontSize="2xs" color="purple.700" fontWeight="600">UPI ID</Text>
                          </HStack>
                          <IconButton
                            size="xs"
                            variant="ghost"
                            colorScheme="purple"
                            aria-label="Copy UPI ID"
                            icon={<Icon as={copiedField === "upi" ? FaCheck : FaCopy} />}
                            onClick={() => copyToClipboard(upiId, "upi", "UPI ID")}
                          />
                        </Flex>
                        <Text fontWeight="700" fontSize="xs" fontFamily="mono" isTruncated>{upiId}</Text>
                      </Box>
                    )}
                  </SimpleGrid>
                )}
              </Box>

              {/* Complete Wallet Transaction History (Payments + Ledger) */}
              <Box
                p={4}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "white"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
              >
                <Tabs size="sm" variant="soft-rounded" colorScheme="teal">
                  <Flex justify="space-between" align="center" mb={3} flexWrap="wrap" gap={2}>
                    <HStack spacing={2}>
                      <Icon as={FaHistory} color="teal.600" aria-hidden="true" />
                      <Text fontSize="sm" fontWeight="700">
                        Transaction History
                      </Text>
                    </HStack>
                    <HStack spacing={2} flexWrap="wrap">
                      <TabList gap={1.5}>
                        <Tab fontSize="xs" borderRadius="full">
                          Recorded Payments &amp; Payouts ({countLabel(recentWds.length, totalWds)})
                        </Tab>
                        <Tab fontSize="xs" borderRadius="full">
                          Wallet Ledger ({countLabel(recentTxs.length, totalTxs)})
                        </Tab>
                      </TabList>
                      {onViewFullHistory && (
                        <Button
                          size="xs"
                          variant="ghost"
                          colorScheme="teal"
                          onClick={() => onViewFullHistory(overview?.technician?._id || techId)}
                        >
                          View full history
                        </Button>
                      )}
                    </HStack>
                  </Flex>

                  <TabPanels>
                    <TabPanel p={0}>
                      {recentWds.length === 0 ? (
                        <Box py={6} textAlign="center" fontSize="xs" color="gray.500">
                          No payments recorded yet for this technician.
                        </Box>
                      ) : (
                        <Box overflowX="auto">
                          <Table size="sm" variant="simple">
                            <Thead bg={isDark ? "gray.800" : "gray.50"}>
                              <Tr>
                                <Th fontSize="2xs">Payment Date</Th>
                                <Th fontSize="2xs" isNumeric>Amount</Th>
                                <Th fontSize="2xs">Method</Th>
                                <Th fontSize="2xs">Status</Th>
                                <Th fontSize="2xs">Reference / UTR</Th>
                                <Th fontSize="2xs">Notes</Th>
                              </Tr>
                            </Thead>
                            <Tbody>
                              {recentWds.map((w) => {
                                const ref = w.utr || w.payoutReference || w.payoutCode || "—";
                                return (
                                  <Tr key={w._id}>
                                    <Td fontSize="xs" whiteSpace="nowrap">
                                      {formatShortDate(w.paidAt || w.createdAt)}
                                    </Td>
                                    <Td fontSize="xs" fontWeight="700" isNumeric sx={{ fontVariantNumeric: "tabular-nums" }}>
                                      {formatInr(w.netPayoutAmountPaise ?? w.amountPaise)}
                                    </Td>
                                    <Td>
                                      <Badge colorScheme="blue" variant="subtle" fontSize="2xs">
                                        {w.payoutMode || "NEFT"}
                                      </Badge>
                                    </Td>
                                    <Td>
                                      <PayoutStatusBadge status={w.status} size="sm" showIcon={false} />
                                      {w.payoutProvider === "manual_record" && w.walletDeducted === false && (
                                        <Text fontSize="2xs" color="gray.500" mt={0.5}>
                                          Not from wallet
                                        </Text>
                                      )}
                                      {w.revertedAt && (
                                        <Text fontSize="2xs" color="orange.500" mt={0.5}>
                                          Reverted
                                        </Text>
                                      )}
                                    </Td>
                                    <Td fontSize="2xs" fontFamily="mono">{ref}</Td>
                                    <Td fontSize="xs" color="gray.500" maxW="200px" isTruncated>
                                      {w.adminNote || "—"}
                                    </Td>
                                  </Tr>
                                );
                              })}
                            </Tbody>
                          </Table>
                        </Box>
                      )}
                    </TabPanel>

                    <TabPanel p={0}>
                      {recentTxs.length === 0 ? (
                        <Box py={6} textAlign="center" fontSize="xs" color="gray.500">
                          No ledger activity found for this technician.
                        </Box>
                      ) : (
                        <Box overflowX="auto">
                          <Table size="sm" variant="simple">
                            <Thead bg={isDark ? "gray.800" : "gray.50"}>
                              <Tr>
                                <Th fontSize="2xs">Date</Th>
                                <Th fontSize="2xs">Type</Th>
                                <Th fontSize="2xs">Method</Th>
                                <Th fontSize="2xs">Status</Th>
                                <Th fontSize="2xs" isNumeric>Amount</Th>
                                <Th fontSize="2xs">Note</Th>
                              </Tr>
                            </Thead>
                            <Tbody>
                              {recentTxs.map((tx) => {
                                const ledgerOnly =
                                  tx.payout?.payoutProvider === "manual_record" && tx.netAmountPaise === 0;
                                return (
                                <Tr key={tx._id}>
                                  <Td fontSize="xs" whiteSpace="nowrap">
                                    {formatShortDate(tx.payout?.paymentDate || tx.createdAt)}
                                  </Td>
                                  <Td>
                                    <Badge colorScheme={tx.type === "credit" ? "green" : "red"} fontSize="2xs">
                                      {tx.entryType || tx.source || tx.type}
                                    </Badge>
                                  </Td>
                                  <Td fontSize="2xs">
                                    {tx.payout?.payoutMode || "Ledger"}
                                  </Td>
                                  <Td>
                                    {tx.payout?.status ? (
                                      <PayoutStatusBadge status={tx.payout.status} size="sm" showIcon={false} />
                                    ) : (
                                      <Badge colorScheme="gray" fontSize="2xs">Posted</Badge>
                                    )}
                                  </Td>
                                  <Td
                                    fontSize="xs"
                                    fontWeight="700"
                                    isNumeric
                                    sx={{ fontVariantNumeric: "tabular-nums" }}
                                    color={ledgerOnly ? "gray.600" : tx.type === "credit" ? "green.600" : "red.600"}
                                  >
                                    {ledgerOnly ? "" : tx.type === "credit" ? "+" : "-"}
                                    {formatInr(tx.amountPaise)}
                                    {ledgerOnly && (
                                      <Text fontSize="2xs" color="gray.500" fontWeight="500">
                                        Not from wallet
                                      </Text>
                                    )}
                                  </Td>
                                  <Td fontSize="xs" color="gray.500" maxW="200px" isTruncated>
                                    {tx.reasonNote || tx.note || "—"}
                                  </Td>
                                </Tr>
                                );
                              })}
                            </Tbody>
                          </Table>
                        </Box>
                      )}
                    </TabPanel>
                  </TabPanels>
                </Tabs>
              </Box>
            </VStack>
          )}
        </VStack>
      </CardBody>
    </Card>
  );
}

TechnicianWalletDetailsCard.propTypes = {
  technicians: PropTypes.array,
  selectedTechId: PropTypes.string,
  refreshKey: PropTypes.number,
  onSelectTechnician: PropTypes.func,
  onOpenSendMoney: PropTypes.func,
  onOpenRecordPayment: PropTypes.func,
  onOpenFreeze: PropTypes.func,
  onFilterTableByTech: PropTypes.func,
  onViewFullHistory: PropTypes.func,
};
