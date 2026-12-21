import React, { useState, useEffect, useCallback } from "react";
import PropTypes from "prop-types";
import {
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerCloseButton,
  DrawerBody,
  DrawerFooter,
  Button,
  Flex,
  VStack,
  HStack,
  Text,
  Box,
  Badge,
  Center,
  Icon,
  Avatar,
  SimpleGrid,
  IconButton,
  Tooltip,
  useColorMode,
  Alert,
  AlertIcon,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
} from "@chakra-ui/react";
import {
  FaWallet,
  FaUniversity,
  FaShieldAlt,
  FaCoins,
  FaCopy,
  FaCheck,
  FaSnowflake,
  FaCheckCircle,
  FaMobileAlt,
  FaEnvelope,
  FaReceipt,
  FaHistory,
  FaMoneyBillWave,
} from "react-icons/fa";
import { getTechnicianWalletOverview } from "api/wallet";
import { formatInr } from "./FinancialBreakdown";
import PayoutStatusBadge from "./PayoutStatusBadge";
import { useAppToast } from "components/feedback";
import { DrawerSkeleton } from "components/common";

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

/**
 * TechnicianProfileDrawer
 * Slide-over 360° Wallet & Payout Profile Console for Owner/Admin.
 * Uses GPU-only slide animation + deferred body readiness to prevent mid-slide frame drops.
 */
export default function TechnicianProfileDrawer({
  isOpen,
  onClose,
  technicianId,
  onOpenSendMoney,
  onOpenRecordPayment,
  onOpenFreeze,
  onViewReceipt,
  onViewWithdrawalDetails,
}) {
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";
  const toast = useAppToast();

  const [loading, setLoading] = useState(false);
  const [bodyReady, setBodyReady] = useState(false);
  const [overview, setOverview] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedField, setCopiedField] = useState("");

  const fetchOverview = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const { data, error } = await getTechnicianWalletOverview(id);
      if (error) {
        setErrorMsg(error);
      } else {
        setOverview(data?.result || data);
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to load technician wallet profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setBodyReady(false);
      return undefined;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setBodyReady(true);
      if (technicianId) fetchOverview(technicianId);
      return undefined;
    }

    // Let the slide transform complete cleanly before hydrating heavy grids/tables
    const timer = setTimeout(() => {
      setBodyReady(true);
    }, 150);

    if (technicianId) {
      fetchOverview(technicianId);
    }

    return () => clearTimeout(timer);
  }, [isOpen, technicianId, fetchOverview]);

  const handleCloseComplete = () => {
    setOverview(null);
    setErrorMsg("");
    setBodyReady(false);
    setCopiedField("");
  };

  const copyToClipboard = (text, fieldKey, label = "Details") => {
    if (!text) return;
    navigator.clipboard?.writeText(String(text).trim());
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(""), 1800);
    toast({
      title: "Copied",
      description: `${label} copied to clipboard`,
      status: "info",
      duration: 2000,
      isClosable: true,
    });
  };

  const wallet = overview?.wallet || {};
  const eligibility = overview?.eligibility || {};
  const tech = overview?.technician || {};
  const user = tech?.user || {};
  const bank = eligibility?.bankDetails || overview?.bankDetails || {};
  const recentWds = overview?.recentWithdrawals || [];

  const techName =
    tech?.name ||
    (user.fname ? `${user.fname} ${user.lname || ""}`.trim() : "") ||
    "Technician";
  const techMobile = user.mobileNumber || tech?.mobileNumber || "Not provided";
  const techEmail = user.email || tech?.email || "Not provided";
  const isPayoutFrozen = Boolean(eligibility.payoutBlocked || tech?.payoutBlocked);

  const availablePaise =
    wallet.availableBalancePaise ??
    (wallet.availableBalance ? wallet.availableBalance * 100 : 0);
  const reservedPaise =
    wallet.reservedBalancePaise ??
    wallet.inTransitPaise ??
    (wallet.reservedBalance ? wallet.reservedBalance * 100 : 0);
  const maintenancePaise = Math.max(
    0,
    overview?.maintenanceFloorPaise ?? eligibility.minimumMaintenancePaise ?? 0
  );
  const availableToWithdrawPaise = Math.max(
    0,
    overview?.maxWithdrawablePaise ?? availablePaise - maintenancePaise
  );
  const totalEarnedPaise =
    wallet.lifetimeEarnedPaise ??
    wallet.totalEarnedPaise ??
    (wallet.totalEarned ? wallet.totalEarned * 100 : 0);
  const totalWithdrawnPaise =
    wallet.lifetimeWithdrawnPaise ??
    wallet.totalWithdrawnPaise ??
    (wallet.totalWithdrawn ? wallet.totalWithdrawn * 100 : 0);
  const outstandingDuesPaise = wallet.outstandingDuesPaise ?? 0;

  const rawAcc = String(bank.accountNumber || "").replace(/\s/g, "");
  const maskedAcc = rawAcc ? `••••${rawAcc.slice(-4)}` : "Not provided";
  const bankName = bank.bankName || "Not linked";
  const ifsc = bank.ifscCode || "";
  const upiId = bank.upiId || "";

  const handlePayAction = onOpenRecordPayment || onOpenSendMoney;

  return (
    <Drawer
      isOpen={isOpen}
      placement="right"
      size="lg"
      motionPreset="slideInRight"
      preserveScrollBarGap
      onClose={onClose}
      onCloseComplete={handleCloseComplete}
    >
      <DrawerOverlay />
      <DrawerContent
        maxW={{ base: "100%", md: "740px", lg: "800px" }}
        bg={isDark ? "gray.900" : "white"}
        color={isDark ? "gray.100" : "gray.800"}
        overflowX="hidden"
      >
        <DrawerHeader
          borderBottomWidth="1px"
          borderColor={isDark ? "gray.700" : "gray.200"}
          bg={isDark ? "gray.800" : "white"}
          py={4}
          px={6}
        >
          <Flex align="center" justify="space-between" gap={3} pr={10}>
            <HStack spacing={3} minW={0} flex="1">
              <Avatar
                size="md"
                name={techName}
                bg="teal.700"
                color="white"
                fontWeight="700"
                flexShrink={0}
              />
              <Box minW={0} flex="1">
                <HStack spacing={2} align="center" flexWrap="wrap">
                  <Text fontSize="md" fontWeight="800" isTruncated>
                    {techName}
                  </Text>
                  {isPayoutFrozen ? (
                    <Badge
                      colorScheme="red"
                      variant="solid"
                      fontSize="2xs"
                      px={2}
                      py={0.5}
                      borderRadius="full"
                    >
                      FROZEN
                    </Badge>
                  ) : (
                    <Badge
                      colorScheme="green"
                      variant="subtle"
                      fontSize="2xs"
                      px={2}
                      py={0.5}
                      borderRadius="full"
                    >
                      ACTIVE
                    </Badge>
                  )}
                </HStack>
                <HStack spacing={3} fontSize="xs" color="gray.500" mt={1} flexWrap="wrap">
                  <HStack spacing={1} minW={0}>
                    <Icon as={FaMobileAlt} boxSize={3} aria-hidden="true" />
                    <Text sx={{ fontVariantNumeric: "tabular-nums" }}>{techMobile}</Text>
                  </HStack>
                  <HStack spacing={1} minW={0} maxW="260px">
                    <Icon as={FaEnvelope} boxSize={3} aria-hidden="true" />
                    <Text isTruncated>{techEmail}</Text>
                  </HStack>
                </HStack>
              </Box>
            </HStack>
          </Flex>
        </DrawerHeader>
        <DrawerCloseButton top={4} right={4} aria-label="Close wallet profile drawer" />

        <DrawerBody p={6}>
          {loading || !bodyReady ? (
            <DrawerSkeleton />
          ) : errorMsg ? (
            <Center py={14}>
              <VStack spacing={3} maxW="380px" textAlign="center">
                <Alert status="error" borderRadius="12px" fontSize="xs">
                  <AlertIcon />
                  <Text>{errorMsg}</Text>
                </Alert>
                <Button size="sm" colorScheme="teal" onClick={() => fetchOverview(technicianId)}>
                  Retry Loading
                </Button>
              </VStack>
            </Center>
          ) : overview ? (
            <VStack
              spacing={5}
              align="stretch"
              sx={{
                animation: "drawerBodyFade 0.16s ease-out",
                "@keyframes drawerBodyFade": {
                  from: { opacity: 0, transform: "translateY(4px)" },
                  to: { opacity: 1, transform: "translateY(0)" },
                },
                "@media (prefers-reduced-motion: reduce)": {
                  animation: "none",
                },
              }}
            >
              {isPayoutFrozen && (
                <Alert status="error" borderRadius="12px" py={3}>
                  <AlertIcon />
                  <Box fontSize="xs">
                    <Text fontWeight="700">Payouts Currently Frozen</Text>
                    <Text color={isDark ? "red.200" : "gray.700"} mt={0.5}>
                      {eligibility.payoutBlockedReason ||
                        "Administrative hold placed on automated or requested payouts."}
                    </Text>
                  </Box>
                </Alert>
              )}

              {/* 1. Balance Summary Grid */}
              <Box>
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  textTransform="uppercase"
                  letterSpacing="0.05em"
                  color="gray.500"
                  mb={3}
                >
                  Wallet Balances &amp; Liquidity
                </Text>
                <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3}>
                  <Box
                    p={4}
                    borderRadius="12px"
                    bg={isDark ? "gray.800" : "teal.50"}
                    border="1px solid"
                    borderColor={isDark ? "gray.700" : "teal.200"}
                  >
                    <HStack justify="space-between" mb={1.5}>
                      <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color="teal.700">
                        Available Balance
                      </Text>
                      <Icon as={FaWallet} color="teal.600" boxSize={3.5} aria-hidden="true" />
                    </HStack>
                    <Text
                      fontSize="lg"
                      fontWeight="800"
                      color="teal.700"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatInr(availablePaise)}
                    </Text>
                    <Text fontSize="2xs" color="gray.500" mt={0.5}>
                      Current unreserved balance
                    </Text>
                  </Box>

                  <Box
                    p={4}
                    borderRadius="12px"
                    bg={isDark ? "gray.800" : "orange.50"}
                    border="1px solid"
                    borderColor={isDark ? "gray.700" : "orange.200"}
                  >
                    <HStack justify="space-between" mb={1.5}>
                      <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color="orange.700">
                        Pending Hold
                      </Text>
                      <Icon as={FaShieldAlt} color="orange.600" boxSize={3.5} aria-hidden="true" />
                    </HStack>
                    <Text
                      fontSize="lg"
                      fontWeight="800"
                      color="orange.700"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatInr(reservedPaise)}
                    </Text>
                    <Text fontSize="2xs" color="gray.500" mt={0.5}>
                      Reserved for active payouts
                    </Text>
                  </Box>

                  <Box
                    p={4}
                    borderRadius="12px"
                    bg={isDark ? "gray.800" : "green.50"}
                    border="1px solid"
                    borderColor={isDark ? "gray.700" : "green.200"}
                  >
                    <HStack justify="space-between" mb={1.5}>
                      <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color="green.700">
                        Withdrawable Net
                      </Text>
                      <Icon as={FaCoins} color="green.600" boxSize={3.5} aria-hidden="true" />
                    </HStack>
                    <Text
                      fontSize="lg"
                      fontWeight="800"
                      color="green.700"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatInr(availableToWithdrawPaise)}
                    </Text>
                    <Text fontSize="2xs" color="gray.500" mt={0.5}>
                      Floor: {formatInr(maintenancePaise)}
                    </Text>
                  </Box>
                </SimpleGrid>

                <SimpleGrid
                  columns={{ base: 1, sm: 3 }}
                  spacing={3}
                  mt={3}
                  p={3}
                  borderRadius="10px"
                  bg={isDark ? "gray.800" : "gray.50"}
                  border="1px solid"
                  borderColor={isDark ? "gray.700" : "gray.200"}
                  fontSize="xs"
                >
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Lifetime Earned
                    </Text>
                    <Text fontWeight="700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {formatInr(totalEarnedPaise)}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Total Disbursed
                    </Text>
                    <Text fontWeight="700" sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {formatInr(totalWithdrawnPaise)}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Outstanding Dues
                    </Text>
                    <Text
                      fontWeight="700"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                      color={outstandingDuesPaise > 0 ? "red.600" : undefined}
                    >
                      {formatInr(outstandingDuesPaise)}
                    </Text>
                  </Box>
                </SimpleGrid>
              </Box>

              {/* 2. Bank Details Reference */}
              <Box
                p={4}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "gray.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
              >
                <Flex justify="space-between" align="center" mb={3} gap={2} flexWrap="wrap">
                  <HStack spacing={2}>
                    <Icon as={FaUniversity} color="blue.600" aria-hidden="true" />
                    <Text fontSize="sm" fontWeight="700">
                      Bank &amp; UPI Reference
                    </Text>
                  </HStack>
                  <Badge
                    colorScheme={eligibility.bankVerified ? "green" : "orange"}
                    fontSize="2xs"
                    px={2.5}
                    py={0.5}
                    borderRadius="full"
                  >
                    {eligibility.bankVerified ? "Bank Verified" : "Verification Pending"}
                  </Badge>
                </Flex>

                <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3} fontSize="xs">
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Bank Name
                    </Text>
                    <Text fontWeight="600" mt={0.5}>
                      {bankName}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Account Holder
                    </Text>
                    <Text fontWeight="600" mt={0.5}>
                      {bank.accountHolderName || techName}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Account Number
                    </Text>
                    <HStack spacing={1.5} mt={0.5}>
                      <Text fontWeight="700" fontFamily="mono">
                        {maskedAcc}
                      </Text>
                      {rawAcc && (
                        <Tooltip label={copiedField === "acc" ? "Copied" : "Copy Account Number"} hasArrow>
                          <IconButton
                            size="xs"
                            variant="ghost"
                            icon={copiedField === "acc" ? <FaCheck /> : <FaCopy />}
                            aria-label="Copy account number"
                            onClick={() => copyToClipboard(rawAcc, "acc", "Account Number")}
                          />
                        </Tooltip>
                      )}
                    </HStack>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      IFSC / UPI
                    </Text>
                    <HStack spacing={2} mt={0.5} flexWrap="wrap">
                      <Text fontWeight="600" fontFamily="mono">
                        {ifsc || upiId || "—"}
                      </Text>
                      {(ifsc || upiId) && (
                        <IconButton
                          size="xs"
                          variant="ghost"
                          icon={copiedField === "ifsc" ? <FaCheck /> : <FaCopy />}
                          aria-label="Copy IFSC or UPI"
                          onClick={() => copyToClipboard(ifsc || upiId, "ifsc", ifsc ? "IFSC Code" : "UPI ID")}
                        />
                      )}
                    </HStack>
                  </Box>
                </SimpleGrid>
              </Box>

              {/* 3. Recent Payment History */}
              <Box>
                <Flex justify="space-between" align="center" mb={2.5}>
                  <HStack spacing={2}>
                    <Icon as={FaHistory} color="teal.600" aria-hidden="true" />
                    <Text
                      fontSize="xs"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="gray.500"
                    >
                      Recent Payment History
                    </Text>
                  </HStack>
                  <Badge fontSize="2xs" colorScheme="teal" borderRadius="full" px={2.5}>
                    {recentWds.length} {recentWds.length === 1 ? "record" : "records"}
                  </Badge>
                </Flex>

                {recentWds.length === 0 ? (
                  <Box
                    p={5}
                    borderRadius="12px"
                    bg={isDark ? "gray.800" : "gray.50"}
                    border="1px dashed"
                    borderColor={isDark ? "gray.700" : "gray.200"}
                    textAlign="center"
                    fontSize="xs"
                    color="gray.500"
                  >
                    No recorded payments or withdrawal requests yet.
                  </Box>
                ) : (
                  <Box
                    borderRadius="12px"
                    border="1px solid"
                    borderColor={isDark ? "gray.700" : "gray.200"}
                    overflowX="auto"
                  >
                    <Table size="sm" variant="simple">
                      <Thead bg={isDark ? "gray.800" : "gray.50"}>
                        <Tr>
                          <Th fontSize="2xs">Date</Th>
                          <Th fontSize="2xs" isNumeric>Amount</Th>
                          <Th fontSize="2xs">Method</Th>
                          <Th fontSize="2xs">Status</Th>
                          <Th fontSize="2xs">Reference</Th>
                          <Th fontSize="2xs" textAlign="right">Action</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {recentWds.map((w, idx) => {
                          const wId = w._id || w.withdrawalId;
                          const amount = w.netPayoutAmountPaise ?? (w.amount ? w.amount * 100 : 0);
                          const ref = w.utr || w.payoutReference || w.payoutCode || "—";
                          return (
                            <Tr key={wId || idx}>
                              <Td fontSize="xs" color="gray.600" whiteSpace="nowrap">
                                {formatShortDate(w.paidAt || w.createdAt)}
                              </Td>
                              <Td fontSize="xs" fontWeight="700" isNumeric sx={{ fontVariantNumeric: "tabular-nums" }}>
                                {formatInr(amount)}
                              </Td>
                              <Td fontSize="xs">
                                <Badge variant="subtle" colorScheme="blue" fontSize="2xs">
                                  {w.payoutMode || "NEFT"}
                                </Badge>
                              </Td>
                              <Td>
                                <PayoutStatusBadge status={w.status} size="sm" showIcon={false} />
                              </Td>
                              <Td fontSize="2xs" fontFamily="mono" maxW="120px" isTruncated>
                                {ref}
                              </Td>
                              <Td textAlign="right" whiteSpace="nowrap">
                                <HStack spacing={1} justify="flex-end">
                                  {w.status === "paid" && onViewReceipt && (
                                    <IconButton
                                      size="xs"
                                      icon={<FaReceipt />}
                                      variant="ghost"
                                      colorScheme="teal"
                                      aria-label="View payment receipt"
                                      onClick={() => {
                                        onClose();
                                        onViewReceipt(wId);
                                      }}
                                    />
                                  )}
                                  {onViewWithdrawalDetails && (
                                    <Button
                                      size="xs"
                                      variant="link"
                                      colorScheme="teal"
                                      onClick={() => {
                                        onClose();
                                        onViewWithdrawalDetails(wId);
                                      }}
                                    >
                                      Details
                                    </Button>
                                  )}
                                </HStack>
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  </Box>
                )}
              </Box>
            </VStack>
          ) : null}
        </DrawerBody>

        <DrawerFooter
          borderTopWidth="1px"
          borderColor={isDark ? "gray.700" : "gray.200"}
          bg={isDark ? "gray.800" : "gray.50"}
          px={6}
          py={3.5}
        >
          <Flex justify="space-between" align="center" w="full" flexWrap="wrap" gap={2}>
            <Button
              size="sm"
              variant="outline"
              colorScheme={isPayoutFrozen ? "green" : "red"}
              leftIcon={<Icon as={isPayoutFrozen ? FaCheckCircle : FaSnowflake} aria-hidden="true" />}
              onClick={() => {
                onClose();
                onOpenFreeze &&
                  onOpenFreeze(
                    tech || { _id: technicianId, name: techName, payoutBlocked: isPayoutFrozen }
                  );
              }}
            >
              {isPayoutFrozen ? "Unfreeze Payouts" : "Freeze Payouts"}
            </Button>

            <HStack spacing={2}>
              <Button size="sm" variant="ghost" onClick={onClose}>
                Close
              </Button>
              {handlePayAction && (
                <Button
                  size="sm"
                  colorScheme="teal"
                  fontWeight="700"
                  leftIcon={<Icon as={FaMoneyBillWave} aria-hidden="true" />}
                  onClick={() => {
                    onClose();
                    handlePayAction(tech || { _id: technicianId });
                  }}
                >
                  Record Payment
                </Button>
              )}
            </HStack>
          </Flex>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

TechnicianProfileDrawer.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  technicianId: PropTypes.string,
  onOpenSendMoney: PropTypes.func,
  onOpenRecordPayment: PropTypes.func,
  onOpenFreeze: PropTypes.func,
  onViewReceipt: PropTypes.func,
  onViewWithdrawalDetails: PropTypes.func,
};
