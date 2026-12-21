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
  VStack,
  HStack,
  Text,
  Box,
  Flex,
  Badge,
  Center,
  Icon,
  Accordion,
  AccordionItem,
  AccordionButton,
  AccordionPanel,
  AccordionIcon,
  useColorMode,
  Alert,
  AlertIcon,
  Tooltip,
  IconButton,
  Link,
  Image,
  Divider,
  SimpleGrid,
  Grid,
} from "@chakra-ui/react";
import {
  FaUser,
  FaFileInvoiceDollar,
  FaUniversity,
  FaCheckCircle,
  FaHistory,
  FaClock,
  FaShieldAlt,
  FaUserCog,
  FaUndoAlt,
  FaCopy,
  FaCheck,
  FaExternalLinkAlt,
  FaExclamationTriangle,
  FaBriefcase,
} from "react-icons/fa";
import { useAppToast } from "components/feedback";
import { getWithdrawalDetails } from "api/wallet";
import PayoutStatusBadge from "./PayoutStatusBadge";
import { DrawerSkeleton } from "components/common";
import FinancialBreakdown, { formatInr } from "./FinancialBreakdown";
import { normalizeWithdrawal } from "./withdrawalNormalize";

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

export default function WithdrawalDetailsDrawer({
  isOpen,
  onClose,
  withdrawalId,
  isOwner = false,
  onOpenRecordTransfer,
  onOpenApprove,
  onOpenReject,
  onOpenCancel,
  onViewReceipt,
  onOpenTechnicianProfile,
  onRevertPaid,
}) {
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";
  const toast = useAppToast();

  const [loading, setLoading] = useState(false);
  const [bodyReady, setBodyReady] = useState(false);
  const [details, setDetails] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedField, setCopiedField] = useState("");

  const fetchDetails = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const { data, error } = await getWithdrawalDetails(id);
      if (error) {
        setErrorMsg(error);
      } else {
        setDetails(normalizeWithdrawal(data?.result || data));
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to load payment details.");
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
      if (withdrawalId) fetchDetails(withdrawalId);
      return undefined;
    }

    const timer = setTimeout(() => {
      setBodyReady(true);
    }, 150);

    if (withdrawalId) {
      fetchDetails(withdrawalId);
    }

    return () => clearTimeout(timer);
  }, [isOpen, withdrawalId, fetchDetails]);

  const handleCloseComplete = () => {
    setDetails(null);
    setErrorMsg("");
    setBodyReady(false);
    setCopiedField("");
  };

  const status = details?.status || "pending";
  const isCancelled = status === "cancelled" || status === "rejected";
  const isManualBookkeeping = details?.payoutProvider === "manual_record";
  const tech = details?.technician || {};
  const fin = details?.financials || {};
  const bank = details?.bankDetails || {};
  const timestamps = details?.timestamps || {};
  const auditLogs = details?.auditHistory || [];

  const isDualApproval = Boolean(
    details?.requiresApproval ||
      details?.requiresDualApproval ||
      (details?.origin === "admin_direct" &&
        !isManualBookkeeping &&
        ((fin.netPayoutAmountPaise ?? 0) >= 1000000 || (fin.requestedAmountPaise ?? 0) >= 1000000))
  );

  const rawAcc = String(bank?.accountNumber || "").replace(/\s/g, "");
  const maskedAcc = rawAcc ? `••••${rawAcc.slice(-4)}` : "Not provided";
  const paymentRef = details?.utr || details?.payoutReference || details?.payoutCode || "";

  const copyToClipboard = (text, fieldId, label) => {
    if (!text) return;
    const clean = String(text).trim();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(clean);
    }
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(""), 1800);
    toast({
      title: "Copied",
      description: `${label || "Value"} copied to clipboard`,
      status: "info",
      duration: 2000,
      isClosable: true,
    });
  };

  const handleCopyAllBankDetails = () => {
    const lines = [];
    if (bank.accountHolderName || tech.name) {
      lines.push(`Beneficiary Name: ${bank.accountHolderName || tech.name}`);
    }
    if (bank.bankName) lines.push(`Bank Name: ${bank.bankName}`);
    if (rawAcc) lines.push(`Account Number: ${rawAcc}`);
    if (bank.ifscCode) lines.push(`IFSC Code: ${bank.ifscCode}`);
    if (bank.branchName) lines.push(`Branch: ${bank.branchName}`);
    if (bank.upiId) lines.push(`UPI ID: ${bank.upiId}`);

    if (lines.length === 0) return;
    navigator?.clipboard?.writeText(lines.join("\n"));
    setCopiedField("all");
    setTimeout(() => setCopiedField(""), 1800);
    toast({
      title: "Bank Details Copied",
      description: "Beneficiary details copied to clipboard.",
      status: "success",
      duration: 2500,
      isClosable: true,
    });
  };

  const steps = [
    {
      label: isManualBookkeeping ? "1. Recorded" : "1. Requested",
      tone: isCancelled ? "red" : "green",
    },
    {
      label: "2. Approved",
      tone: isCancelled
        ? "gray"
        : status === "approved" || status === "paid"
        ? "green"
        : "orange",
    },
    {
      label: "3. Settlement",
      tone: status === "paid" ? "green" : status === "approved" ? "blue" : "gray",
    },
    {
      label: "4. Paid",
      tone: status === "paid" ? "green" : status === "failed" ? "red" : "gray",
    },
  ];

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
        maxW={{ base: "100%", md: "720px", lg: "780px" }}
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
          <Flex justify="space-between" align="center" gap={3} pr={10}>
            <Box minW={0} flex="1">
              <Text fontSize="md" fontWeight="800" isTruncated>
                {isManualBookkeeping ? "Manual Payment Record" : "Payout Details"}
              </Text>
              <HStack spacing={1.5} mt={0.5}>
                <Text fontSize="xs" color="gray.500" fontFamily="mono" isTruncated>
                  #{withdrawalId}
                </Text>
                {withdrawalId && (
                  <IconButton
                    size="xs"
                    variant="ghost"
                    icon={copiedField === "wdId" ? <FaCheck /> : <FaCopy />}
                    aria-label="Copy payout ID"
                    onClick={() => copyToClipboard(withdrawalId, "wdId", "Payout ID")}
                  />
                )}
              </HStack>
            </Box>
            <PayoutStatusBadge status={status} size="sm" />
          </Flex>
        </DrawerHeader>
        <DrawerCloseButton top={4} right={4} aria-label="Close payout details drawer" />

        <DrawerBody p={6}>
          {loading || !bodyReady ? (
            <DrawerSkeleton />
          ) : errorMsg ? (
            <Center py={14}>
              <VStack spacing={3}>
                <Text fontSize="sm" color="red.600" fontWeight="600">
                  {errorMsg}
                </Text>
                <Button size="sm" colorScheme="teal" onClick={() => fetchDetails(withdrawalId)}>
                  Retry
                </Button>
              </VStack>
            </Center>
          ) : details ? (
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
              {/* Lifecycle Stepper */}
              <Box
                p={3.5}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "teal.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "teal.200"}
              >
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  textTransform="uppercase"
                  letterSpacing="0.05em"
                  color="teal.700"
                  mb={2.5}
                >
                  Payment Lifecycle
                </Text>
                <Grid templateColumns={{ base: "repeat(2, 1fr)", sm: "repeat(4, 1fr)" }} gap={2}>
                  {steps.map((step) => (
                    <Badge
                      key={step.label}
                      colorScheme={step.tone}
                      variant="subtle"
                      px={2.5}
                      py={1.5}
                      borderRadius="8px"
                      fontSize="2xs"
                      fontWeight="700"
                      textAlign="center"
                    >
                      {step.label}
                    </Badge>
                  ))}
                </Grid>
              </Box>

              {isDualApproval && (status === "pending" || status === "requested") && (
                <Alert status="warning" borderRadius="12px" fontSize="xs" py={2.5}>
                  <AlertIcon as={FaShieldAlt} color="purple.600" />
                  <Box>
                    <Text fontWeight="700" color="purple.800">
                      Owner / Second-Admin Approval Required
                    </Text>
                    <Text color="gray.600" fontSize="2xs">
                      This high-value direct payout requires approval before disbursement.
                    </Text>
                  </Box>
                </Alert>
              )}

              {/* Financial Breakdown */}
              <Box>
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  textTransform="uppercase"
                  letterSpacing="0.05em"
                  color="gray.500"
                  mb={2}
                >
                  Amount Breakdown
                </Text>
                <FinancialBreakdown financials={fin} isDark={isDark} />
              </Box>

              {/* Technician + Origin */}
              <Box
                p={4}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "gray.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
              >
                <Flex justify="space-between" align="center" mb={3}>
                  <HStack spacing={2}>
                    <Icon as={FaUser} color="teal.600" aria-hidden="true" />
                    <Text fontSize="sm" fontWeight="700">
                      Technician Information
                    </Text>
                  </HStack>
                  {tech.payoutBlocked && (
                    <Badge colorScheme="red" fontSize="2xs" borderRadius="full" px={2}>
                      Payouts Frozen
                    </Badge>
                  )}
                </Flex>
                <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3} fontSize="xs">
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Technician Name
                    </Text>
                    <Text fontWeight="700" mt={0.5}>
                      {tech.name || "—"}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Mobile Number
                    </Text>
                    <Text fontWeight="600" sx={{ fontVariantNumeric: "tabular-nums" }} mt={0.5}>
                      {tech.mobileNumber || "—"}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Email
                    </Text>
                    <Text fontWeight="600" isTruncated mt={0.5}>
                      {tech.email || "—"}
                    </Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">
                      Entry Source
                    </Text>
                    <Box mt={0.5}>
                      <Badge
                        colorScheme={isManualBookkeeping ? "teal" : details.origin === "admin_direct" ? "purple" : "blue"}
                        fontSize="2xs"
                        borderRadius="full"
                        px={2}
                      >
                        {isManualBookkeeping
                          ? "Manual Bookkeeping Entry"
                          : details.origin === "admin_direct"
                          ? "Admin Direct"
                          : "Technician Requested"}
                      </Badge>
                    </Box>
                  </Box>
                </SimpleGrid>

                {onOpenTechnicianProfile && (
                  <Button
                    mt={3.5}
                    size="xs"
                    w="full"
                    variant="outline"
                    colorScheme="teal"
                    leftIcon={<FaUserCog />}
                    onClick={() => {
                      onClose();
                      onOpenTechnicianProfile(tech._id || tech.technicianId || tech.id);
                    }}
                  >
                    Open Technician Wallet Profile
                  </Button>
                )}
              </Box>

              {/* Settlement Destination */}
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
                    <Text fontSize="sm" fontWeight="700">
                      Bank &amp; UPI Destination
                    </Text>
                    <Badge colorScheme={bank.bankVerified ? "green" : "orange"} fontSize="2xs" borderRadius="full">
                      {bank.bankVerified ? "Verified" : "Pending"}
                    </Badge>
                  </HStack>
                  {(rawAcc || bank.upiId) && (
                    <Button
                      size="xs"
                      colorScheme={copiedField === "all" ? "green" : "blue"}
                      variant="solid"
                      leftIcon={<Icon as={copiedField === "all" ? FaCheck : FaCopy} boxSize={3} />}
                      onClick={handleCopyAllBankDetails}
                    >
                      {copiedField === "all" ? "Copied" : "Copy All"}
                    </Button>
                  )}
                </Flex>
                <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3} fontSize="xs">
                  <Box>
                    <Text fontSize="2xs" color="gray.500">Account Holder</Text>
                    <Text fontWeight="600" mt={0.5}>{bank.accountHolderName || tech.name || "—"}</Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">Bank Name</Text>
                    <Text fontWeight="600" mt={0.5}>{bank.bankName || "—"}</Text>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">Account Number</Text>
                    <HStack spacing={1} mt={0.5}>
                      <Text fontWeight="700" fontFamily="mono">{maskedAcc}</Text>
                      {rawAcc && (
                        <Tooltip label="Copy Full Account Number" hasArrow>
                          <IconButton
                            size="xs"
                            icon={copiedField === "account" ? <FaCheck /> : <FaCopy />}
                            variant="ghost"
                            colorScheme="blue"
                            onClick={() => copyToClipboard(rawAcc, "account", "Account Number")}
                            aria-label="Copy account number"
                          />
                        </Tooltip>
                      )}
                    </HStack>
                  </Box>
                  <Box>
                    <Text fontSize="2xs" color="gray.500">IFSC Code</Text>
                    <HStack spacing={1} mt={0.5}>
                      <Text fontWeight="700" fontFamily="mono">{bank.ifscCode || "—"}</Text>
                      {bank.ifscCode && (
                        <IconButton
                          size="xs"
                          icon={copiedField === "ifsc" ? <FaCheck /> : <FaCopy />}
                          variant="ghost"
                          colorScheme="blue"
                          onClick={() => copyToClipboard(bank.ifscCode, "ifsc", "IFSC Code")}
                          aria-label="Copy IFSC code"
                        />
                      )}
                    </HStack>
                  </Box>
                  {bank.upiId && (
                    <Box>
                      <Text fontSize="2xs" color="gray.500">UPI ID</Text>
                      <HStack spacing={1} mt={0.5}>
                        <Text fontWeight="600" fontFamily="mono" color="purple.600">{bank.upiId}</Text>
                        <IconButton
                          size="xs"
                          icon={copiedField === "upi" ? <FaCheck /> : <FaCopy />}
                          variant="ghost"
                          colorScheme="purple"
                          onClick={() => copyToClipboard(bank.upiId, "upi", "UPI ID")}
                          aria-label="Copy UPI ID"
                        />
                      </HStack>
                    </Box>
                  )}
                </SimpleGrid>
              </Box>

              {/* Settlement / Bookkeeping Record */}
              {(paymentRef || status === "paid" || details.payoutMode) && (
                <Box
                  p={4}
                  borderRadius="12px"
                  bg={isDark ? "gray.800" : "green.50"}
                  border="1px solid"
                  borderColor={isDark ? "gray.700" : "green.200"}
                >
                  <HStack spacing={2} mb={3}>
                    <Icon as={FaCheckCircle} color="green.700" aria-hidden="true" />
                    <Text fontSize="sm" fontWeight="700" color="green.800">
                      {isManualBookkeeping ? "Manual Payment Entry Details" : "Settlement Execution Record"}
                    </Text>
                  </HStack>
                  <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3} fontSize="xs">
                    <Box>
                      <Text fontSize="2xs" color="gray.500">Payment Method</Text>
                      <Badge colorScheme="green" fontSize="2xs" mt={0.5}>
                        {details.payoutMode || "NEFT"}
                      </Badge>
                    </Box>
                    <Box>
                      <Text fontSize="2xs" color="gray.500">Reference / UTR</Text>
                      <HStack spacing={1} mt={0.5}>
                        <Text fontWeight="700" fontFamily="mono" color="green.800">
                          {paymentRef || "—"}
                        </Text>
                        {paymentRef && (
                          <IconButton
                            size="xs"
                            variant="ghost"
                            icon={copiedField === "ref" ? <FaCheck /> : <FaCopy />}
                            aria-label="Copy payment reference"
                            onClick={() => copyToClipboard(paymentRef, "ref", "Reference / UTR")}
                          />
                        )}
                      </HStack>
                    </Box>
                    <Box>
                      <Text fontSize="2xs" color="gray.500">Payment Date</Text>
                      <Text fontWeight="600" mt={0.5}>
                        {formatDateTime(timestamps.paidAt || timestamps.createdAt)}
                      </Text>
                    </Box>
                    {details.adminNote && (
                      <Box>
                        <Text fontSize="2xs" color="gray.500">Remarks</Text>
                        <Text fontWeight="500" mt={0.5}>{details.adminNote}</Text>
                      </Box>
                    )}
                  </SimpleGrid>

                  {details.proofUrl && (
                    <Box mt={3} pt={2.5} borderTop="1px solid" borderColor="green.200">
                      <HStack justify="space-between" fontSize="xs">
                        <Text color="gray.600">Receipt Attachment:</Text>
                        <Link
                          href={details.proofUrl}
                          isExternal
                          color="teal.700"
                          fontWeight="700"
                          display="inline-flex"
                          alignItems="center"
                          gap={1}
                        >
                          Open Receipt <FaExternalLinkAlt size={10} />
                        </Link>
                      </HStack>
                      {/\.(png|jpe?g|webp|gif)(\?|$)/i.test(details.proofUrl) && (
                        <Image
                          mt={2}
                          src={details.proofUrl}
                          alt="Payout receipt proof"
                          maxH="120px"
                          borderRadius="8px"
                          border="1px solid"
                          borderColor="green.200"
                        />
                      )}
                    </Box>
                  )}
                </Box>
              )}

              {/* Pre-Payout Context */}
              {details.prePayoutContext && (
                <Box
                  p={4}
                  borderRadius="12px"
                  bg={isDark ? "gray.800" : "orange.50"}
                  border="1px solid"
                  borderColor={
                    details.prePayoutContext.fyTdsThresholdCrossed
                      ? "orange.400"
                      : isDark
                      ? "gray.700"
                      : "orange.200"
                  }
                >
                  <Flex justify="space-between" align="center" mb={2.5} flexWrap="wrap" gap={2}>
                    <HStack spacing={2}>
                      <Icon as={FaExclamationTriangle} color="orange.700" aria-hidden="true" />
                      <Text fontSize="xs" fontWeight="700">
                        Pre-Payout Check ({details.prePayoutContext.fyLabel})
                      </Text>
                    </HStack>
                    <Badge
                      colorScheme={details.prePayoutContext.fyTdsThresholdCrossed ? "red" : "green"}
                      fontSize="2xs"
                    >
                      {details.prePayoutContext.fyTdsThresholdCrossed ? "FY ₹5L+ TDS" : "Below ₹5L FY"}
                    </Badge>
                  </Flex>

                  <HStack justify="space-between" fontSize="xs" mb={2.5}>
                    <Text color="gray.600">FY Cumulative Earnings:</Text>
                    <Text fontWeight="800" sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {formatInr(details.prePayoutContext.fyCumulativeEarningsPaise || 0)}
                    </Text>
                  </HStack>

                  {details.prePayoutContext.recentJobs?.length > 0 && (
                    <>
                      <Divider mb={2} borderColor="orange.200" />
                      <HStack spacing={1.5} mb={1.5}>
                        <Icon as={FaBriefcase} color="teal.600" boxSize={3} aria-hidden="true" />
                        <Text fontSize="2xs" fontWeight="700" color="gray.600" textTransform="uppercase">
                          Recent Completed Jobs ({details.prePayoutContext.recentJobs.length})
                        </Text>
                      </HStack>
                      <VStack spacing={1.5} align="stretch">
                        {details.prePayoutContext.recentJobs.map((job, idx) => (
                          <Flex
                            key={job.bookingId || idx}
                            justify="space-between"
                            align="center"
                            fontSize="2xs"
                            p={2}
                            borderRadius="8px"
                            bg={isDark ? "gray.900" : "white"}
                          >
                            <Box minW={0} pr={2}>
                              <Text fontWeight="700" isTruncated>
                                {job.serviceName || "Service"}
                              </Text>
                              <Text color="gray.500">
                                {job.completedAt ? formatDateTime(job.completedAt) : ""}
                              </Text>
                            </Box>
                            <Text fontWeight="800" color="teal.600" sx={{ fontVariantNumeric: "tabular-nums" }} flexShrink={0}>
                              +{formatInr(job.technicianAmountPaise || 0)}
                            </Text>
                          </Flex>
                        ))}
                      </VStack>
                    </>
                  )}
                </Box>
              )}

              {/* Timestamps */}
              <Box
                p={4}
                borderRadius="12px"
                bg={isDark ? "gray.800" : "gray.50"}
                border="1px solid"
                borderColor={isDark ? "gray.700" : "gray.200"}
              >
                <HStack spacing={2} mb={2.5}>
                  <Icon as={FaClock} color="gray.500" aria-hidden="true" />
                  <Text fontSize="xs" fontWeight="700">
                    Timeline
                  </Text>
                </HStack>
                <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={2.5} fontSize="xs">
                  <Box>
                    <Text fontSize="2xs" color="gray.500">Created / Requested</Text>
                    <Text fontWeight="600">{formatDateTime(timestamps.createdAt)}</Text>
                  </Box>
                  {timestamps.decidedAt && (
                    <Box>
                      <Text fontSize="2xs" color="gray.500">Approved</Text>
                      <Text fontWeight="600">{formatDateTime(timestamps.decidedAt)}</Text>
                    </Box>
                  )}
                  {timestamps.paidAt && (
                    <Box>
                      <Text fontSize="2xs" color="gray.500">Settled / Paid</Text>
                      <Text fontWeight="600">{formatDateTime(timestamps.paidAt)}</Text>
                    </Box>
                  )}
                  {timestamps.failedAt && (
                    <Box>
                      <Text fontSize="2xs" color="gray.500">Failed / Reverted</Text>
                      <Text fontWeight="600" color="red.600">{formatDateTime(timestamps.failedAt)}</Text>
                    </Box>
                  )}
                </SimpleGrid>
              </Box>

              {/* Audit History */}
              {auditLogs.length > 0 && (
                <Accordion allowToggle>
                  <AccordionItem border="none">
                    <AccordionButton px={0} _hover={{ bg: "transparent" }}>
                      <Box flex="1" textAlign="left" fontSize="xs" fontWeight="700" color="gray.600">
                        <HStack spacing={2}>
                          <Icon as={FaHistory} aria-hidden="true" />
                          <Text>Audit Trail ({auditLogs.length})</Text>
                        </HStack>
                      </Box>
                      <AccordionIcon />
                    </AccordionButton>
                    <AccordionPanel px={0} pb={2}>
                      <VStack spacing={2} align="stretch" fontSize="2xs">
                        {auditLogs.map((log, idx) => (
                          <Box
                            key={idx}
                            p={2.5}
                            borderRadius="8px"
                            bg={isDark ? "gray.800" : "gray.100"}
                            borderLeft="3px solid"
                            borderColor="teal.500"
                          >
                            <HStack justify="space-between" mb={1}>
                              <Badge fontSize="2xs" colorScheme="teal">
                                {log.action}
                              </Badge>
                              <Text color="gray.500">{formatDateTime(log.createdAt)}</Text>
                            </HStack>
                            {log.reason && <Text color="gray.700">Note: {log.reason}</Text>}
                            <Text color="gray.500" fontFamily="mono">
                              Actor: {log.actorRole || "Owner"}
                            </Text>
                          </Box>
                        ))}
                      </VStack>
                    </AccordionPanel>
                  </AccordionItem>
                </Accordion>
              )}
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
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
            <HStack spacing={2} justify="flex-end" flexWrap="wrap">
              {details && !loading && bodyReady && (
                <>
                  {(status === "paid" || status === "approved") && onViewReceipt && (
                    <Button
                      size="sm"
                      variant="outline"
                      colorScheme={status === "paid" ? "teal" : "blue"}
                      leftIcon={<FaFileInvoiceDollar />}
                      onClick={() => {
                        onClose();
                        onViewReceipt(details);
                      }}
                    >
                      {status === "paid" ? "View Receipt" : "Approval Summary"}
                    </Button>
                  )}

                  {status === "approved" && onOpenRecordTransfer && (
                    <Button
                      size="sm"
                      colorScheme="teal"
                      fontWeight="700"
                      onClick={() => {
                        onClose();
                        onOpenRecordTransfer(details);
                      }}
                    >
                      Complete Payout
                    </Button>
                  )}

                  {status === "paid" && isOwner && onRevertPaid && (
                    <Button
                      size="sm"
                      colorScheme="red"
                      variant="outline"
                      leftIcon={<FaUndoAlt />}
                      onClick={() => {
                        onClose();
                        onRevertPaid(details);
                      }}
                    >
                      Revert Paid
                    </Button>
                  )}

                  {(status === "pending" || status === "requested") && onOpenApprove && (
                    <Button
                      size="sm"
                      colorScheme={isDualApproval ? "purple" : "blue"}
                      leftIcon={isDualApproval ? <FaShieldAlt /> : undefined}
                      fontWeight="700"
                      onClick={() => {
                        onClose();
                        onOpenApprove(details);
                      }}
                    >
                      {isDualApproval ? "Dual Approve" : "Approve"}
                    </Button>
                  )}

                  {(status === "pending" || status === "requested" || status === "approved") &&
                    (onOpenCancel || onOpenReject) && (
                      <Button
                        size="sm"
                        colorScheme="red"
                        variant="outline"
                        fontWeight="700"
                        onClick={() => {
                          onClose();
                          const handler = onOpenCancel || onOpenReject;
                          handler && handler(details);
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                </>
              )}
            </HStack>
          </Flex>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

WithdrawalDetailsDrawer.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  withdrawalId: PropTypes.string,
  isOwner: PropTypes.bool,
  onOpenRecordTransfer: PropTypes.func,
  onOpenApprove: PropTypes.func,
  onOpenReject: PropTypes.func,
  onOpenCancel: PropTypes.func,
  onViewReceipt: PropTypes.func,
  onOpenTechnicianProfile: PropTypes.func,
  onRevertPaid: PropTypes.func,
};
