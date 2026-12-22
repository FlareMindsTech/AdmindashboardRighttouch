import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  HStack,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  SimpleGrid,
  Skeleton,
  Switch,
  Text,
  Textarea,
  VStack,
  Wrap,
  WrapItem,
  useColorMode,
} from "@chakra-ui/react";
import {
  FaCheckCircle,
  FaMoneyBillWave,
  FaUniversity,
  FaWallet,
} from "react-icons/fa";
import AppModal from "components/common/AppModal";
import { useAppToast } from "components/feedback";
import {
  getTechnicianWalletOverview,
  recordOfflineTechnicianPayment,
} from "api/wallet";
import { formatInr } from "./FinancialBreakdown";
import TechnicianSearchCombobox from "./TechnicianSearchCombobox";

const PAYMENT_METHODS = [
  { value: "UPI", label: "UPI" },
  { value: "NEFT", label: "Bank Transfer (NEFT)" },
  { value: "IMPS", label: "Bank Transfer (IMPS)" },
  { value: "RTGS", label: "Bank Transfer (RTGS)" },
  { value: "CASH", label: "Cash" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

const createIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `manual-pay-${crypto.randomUUID()}`;
  }
  return `manual-pay-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export default function RecordManualPaymentModal({
  isOpen,
  onClose,
  technicians = [],
  initialTechnicianId = "",
  onSuccess,
}) {
  const toast = useAppToast();
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  const [technicianId, setTechnicianId] = useState(initialTechnicianId || "");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState("paid");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [deductFromWallet, setDeductFromWallet] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overview, setOverview] = useState(null);

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  useEffect(() => {
    if (!isOpen) return;
    setTechnicianId(initialTechnicianId || "");
    setAmount("");
    setPaymentMethod("UPI");
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setStatus("paid");
    setReferenceNumber("");
    setNotes("");
    setDeductFromWallet(true);
    setErrorMsg("");
    setOverview(null);
    idempotencyKeyRef.current = createIdempotencyKey();
  }, [isOpen, initialTechnicianId]);

  useEffect(() => {
    let active = true;
    if (!isOpen || !technicianId) {
      setOverview(null);
      setOverviewLoading(false);
      return undefined;
    }
    setOverviewLoading(true);
    getTechnicianWalletOverview(technicianId)
      .then(({ data }) => {
        if (!active) return;
        setOverview(data?.result || data || null);
      })
      .catch(() => {
        if (active) setOverview(null);
      })
      .finally(() => {
        if (active) setOverviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, technicianId]);

  const selectedTech = technicians.find(
    (t) => String(t._id || t.id || t.technicianId) === String(technicianId)
  );

  const availablePaise = Number(
    overview?.wallet?.availableBalancePaise ??
      selectedTech?.availableBalancePaise ??
      0
  );
  const bankDetails =
    overview?.eligibility?.bankDetails || overview?.bankDetails || {};
  const rawAcc = String(bankDetails.accountNumber || "").replace(/\s/g, "");
  const maskedAcc = rawAcc.length >= 4 ? `••••${rawAcc.slice(-4)}` : "";

  const amountNum = Number.parseFloat(amount || "0");
  const amountPaise = Math.round(
    (Number.isFinite(amountNum) ? Math.max(0, amountNum) : 0) * 100
  );
  // Matches the backend rules: a deduction never silently turns into a
  // "no deduction" entry, and a pending payout always holds the money.
  const insufficientForDeduct =
    deductFromWallet && Boolean(technicianId) && amountPaise > 0 && amountPaise > availablePaise;
  const pendingNeedsDeduct = status === "pending" && !deductFromWallet;
  const willDeductWallet =
    deductFromWallet &&
    amountPaise > 0 &&
    availablePaise >= amountPaise;

  const techDisplayName =
    overview?.technician?.user?.fname
      ? `${overview.technician.user.fname} ${overview.technician.user.lname || ""}`.trim()
      : selectedTech?.name ||
        (selectedTech?.userId?.fname
          ? `${selectedTech.userId.fname} ${selectedTech.userId.lname || ""}`.trim()
          : "Technician");

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg("");

    if (!technicianId) {
      setErrorMsg("Select a technician before recording a payment entry.");
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setErrorMsg("Enter a valid payment amount greater than ₹0.");
      return;
    }
    if (!paymentDate) {
      setErrorMsg("Select the payment date.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const { data, error } = await recordOfflineTechnicianPayment(technicianId, {
        amount: amountNum,
        amountPaise,
        paymentMethod,
        paymentDate,
        status,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        deductFromWallet,
        clientIdempotencyKey: idempotencyKeyRef.current,
      });
      if (error) {
        setErrorMsg(error);
        toast.error(error, { title: "Could not record payment entry" });
        return;
      }

      toast.success(
        `${formatInr(amountPaise)} recorded for ${techDisplayName} (${paymentMethod})`,
        { title: "Payment Entry Recorded" }
      );
      idempotencyKeyRef.current = createIdempotencyKey();
      onSuccess?.(data);
      onClose();
    } catch (err) {
      const msg = err?.message || "Failed to save manual payment entry.";
      setErrorMsg(msg);
      toast.error(msg, { title: "Could not record payment entry" });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <HStack spacing={3}>
          <Flex
            w="36px"
            h="36px"
            borderRadius="10px"
            bg="teal.600"
            color="white"
            align="center"
            justify="center"
            flexShrink={0}
          >
            <Icon as={FaMoneyBillWave} boxSize={4} aria-hidden="true" />
          </Flex>
          <Box>
            <Text fontSize="md" fontWeight="800">
              Record Manual Payment
            </Text>
            <Text fontSize="xs" color="gray.500" fontWeight="500">
              Dashboard bookkeeping entry — no live funds transfer
            </Text>
          </Box>
        </HStack>
      }
      size="xl"
      maxW={{ base: "96vw", md: "680px" }}
      bodyMaxH="78vh"
      isCentered
      closeOnOverlayClick={!submitting}
      footer={
        <Flex justify="space-between" align="center" w="full" flexWrap="wrap" gap={3}>
          <Text fontSize="xs" color="gray.500">
            {amountPaise > 0 && technicianId
              ? willDeductWallet
                ? status === "paid"
                  ? `Deducts ${formatInr(amountPaise)} from wallet`
                  : `Holds ${formatInr(amountPaise)} from wallet until marked paid`
                : "Logs in payment history without wallet deduction"
              : "No withdrawal request required"}
          </Text>
          <HStack spacing={2.5}>
            <Button size="sm" variant="ghost" onClick={onClose} isDisabled={submitting}>
              Cancel
            </Button>
            <Button
              size="sm"
              colorScheme="teal"
              fontWeight="700"
              px={5}
              onClick={handleSubmit}
              isLoading={submitting}
              loadingText="Saving…"
              isDisabled={
                !technicianId ||
                !Number.isFinite(amountNum) ||
                amountNum <= 0 ||
                insufficientForDeduct ||
                pendingNeedsDeduct
              }
            >
              Save Payment Entry
              {amountPaise > 0 ? ` (${formatInr(amountPaise)})` : ""}
            </Button>
          </HStack>
        </Flex>
      }
    >
      <VStack spacing={4} align="stretch" as="form" onSubmit={handleSubmit}>
        {errorMsg && (
          <Alert status="error" borderRadius="10px" fontSize="xs" aria-live="polite">
            <AlertIcon />
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}

        <Alert status="info" borderRadius="10px" fontSize="xs" py={2.5}>
          <AlertIcon />
          <AlertDescription>
            Record payments made directly to a technician (UPI, Bank, or Cash) without requiring a
            withdrawal request. Strictly bookkeeping — no money leaves the dashboard.
          </AlertDescription>
        </Alert>

        {/* Technician Picker */}
        <FormControl isRequired>
          <FormLabel fontSize="xs" fontWeight="700" mb={1.5}>
            Technician
          </FormLabel>
          <TechnicianSearchCombobox
            technicians={technicians}
            selectedTechId={technicianId}
            onSelect={(id) => {
              setTechnicianId(id);
              setErrorMsg("");
            }}
            placeholder="Search technician by name or mobile…"
            width="full"
            size="md"
            showBalance
            isDark={isDark}
            isDisabled={submitting}
          />
        </FormControl>

        {/* Live Wallet & Bank Context Card */}
        {technicianId && (
          <Box
            p={3.5}
            borderRadius="12px"
            bg={isDark ? "gray.800" : "gray.50"}
            border="1px solid"
            borderColor={isDark ? "gray.700" : "gray.200"}
          >
            {overviewLoading ? (
              <Skeleton height="44px" borderRadius="8px" />
            ) : (
              <Flex justify="space-between" align="center" flexWrap="wrap" gap={3}>
                <HStack spacing={2.5}>
                  <Icon as={FaWallet} color="teal.600" boxSize={4} aria-hidden="true" />
                  <Box>
                    <Text fontSize="2xs" color="gray.500" fontWeight="600">
                      Available Wallet Balance
                    </Text>
                    <Text
                      fontSize="sm"
                      fontWeight="800"
                      color="teal.700"
                      sx={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatInr(availablePaise)}
                    </Text>
                  </Box>
                </HStack>

                {(maskedAcc || bankDetails.upiId) && (
                  <HStack spacing={2} fontSize="xs" color="gray.600">
                    <Icon as={FaUniversity} color="blue.600" boxSize={3.5} aria-hidden="true" />
                    <Text fontFamily="mono" fontSize="2xs">
                      {[bankDetails.bankName, maskedAcc, bankDetails.upiId]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </HStack>
                )}
              </Flex>
            )}
          </Box>
        )}

        {/* Payment Fields Grid */}
        <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3.5}>
          <FormControl isRequired>
            <FormLabel htmlFor="manual-pay-amount" fontSize="xs" fontWeight="700">
              Payment Amount (₹)
            </FormLabel>
            <InputGroup size="sm">
              <InputLeftElement pointerEvents="none" color="gray.500">
                ₹
              </InputLeftElement>
              <Input
                id="manual-pay-amount"
                name="amount"
                type="number"
                inputMode="decimal"
                min={1}
                step="0.01"
                autoComplete="off"
                placeholder="e.g. 1500…"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                borderRadius="8px"
                fontWeight="700"
              />
            </InputGroup>
            <Wrap spacing={1.5} mt={2}>
              {QUICK_AMOUNTS.map((val) => (
                <WrapItem key={val}>
                  <Button
                    type="button"
                    size="xs"
                    borderRadius="full"
                    variant={Number(amount) === val ? "solid" : "outline"}
                    colorScheme="teal"
                    onClick={() => setAmount(String(val))}
                  >
                    ₹{val.toLocaleString("en-IN")}
                  </Button>
                </WrapItem>
              ))}
              {availablePaise > 0 && (
                <WrapItem>
                  <Button
                    type="button"
                    size="xs"
                    borderRadius="full"
                    variant="subtle"
                    colorScheme="green"
                    onClick={() => setAmount((availablePaise / 100).toFixed(2))}
                  >
                    Use Balance
                  </Button>
                </WrapItem>
              )}
            </Wrap>
          </FormControl>

          <FormControl isRequired>
            <FormLabel htmlFor="manual-pay-date" fontSize="xs" fontWeight="700">
              Payment Date
            </FormLabel>
            <Input
              id="manual-pay-date"
              name="paymentDate"
              size="sm"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              borderRadius="8px"
            />
            <FormHelperText fontSize="2xs">
              Actual date the offline transfer or cash payout was made.
            </FormHelperText>
          </FormControl>

          <FormControl isRequired>
            <FormLabel htmlFor="manual-pay-method" fontSize="xs" fontWeight="700">
              Payment Method
            </FormLabel>
            <Select
              id="manual-pay-method"
              name="paymentMethod"
              size="sm"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              borderRadius="8px"
              bg={isDark ? "gray.900" : "white"}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </FormControl>

          <FormControl isRequired>
            <FormLabel htmlFor="manual-pay-status" fontSize="xs" fontWeight="700">
              Payment Status
            </FormLabel>
            <Select
              id="manual-pay-status"
              name="status"
              size="sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              borderRadius="8px"
              bg={isDark ? "gray.900" : "white"}
            >
              <option value="paid">Paid / Settled</option>
              <option value="pending">Pending Settlement</option>
            </Select>
          </FormControl>
        </SimpleGrid>

        <FormControl>
          <FormLabel htmlFor="manual-pay-ref" fontSize="xs" fontWeight="700">
            Transaction / UTR Reference (optional)
          </FormLabel>
          <Input
            id="manual-pay-ref"
            name="referenceNumber"
            size="sm"
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. UPI Ref, UTR, Receipt #…"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            borderRadius="8px"
          />
        </FormControl>

        <Box
          p={3.5}
          bg={isDark ? "gray.800" : "gray.50"}
          borderRadius="10px"
          border="1px solid"
          borderColor={isDark ? "gray.700" : "gray.200"}
        >
          <FormControl display="flex" alignItems="center" justifyContent="space-between" gap={3}>
            <Box flex="1">
              <FormLabel htmlFor="manual-pay-deduct" fontSize="xs" fontWeight="700" mb={0.5}>
                Deduct from technician wallet balance
              </FormLabel>
              <Text fontSize="2xs" color={insufficientForDeduct || pendingNeedsDeduct ? "orange.500" : "gray.500"}>
                {pendingNeedsDeduct
                  ? "Pending Settlement holds the amount from the wallet until you mark it paid, so this must be on."
                  : insufficientForDeduct
                  ? `Available balance (${formatInr(availablePaise)}) is less than ${formatInr(
                      amountPaise
                    )}. Lower the amount, or turn this off to record the payment without touching the wallet.`
                  : status === "paid"
                  ? "On: the amount comes out of the wallet. Off: recorded in history only, wallet unchanged."
                  : "Pending Settlement holds the amount from the wallet until you mark it paid."}
              </Text>
            </Box>
            <Switch
              id="manual-pay-deduct"
              colorScheme="teal"
              isChecked={deductFromWallet}
              onChange={(e) => setDeductFromWallet(e.target.checked)}
            />
          </FormControl>
        </Box>

        <FormControl>
          <FormLabel htmlFor="manual-pay-notes" fontSize="xs" fontWeight="700">
            Notes / Remarks (optional)
          </FormLabel>
          <Textarea
            id="manual-pay-notes"
            name="notes"
            size="sm"
            rows={2}
            placeholder="Optional remarks shown in transaction history…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            borderRadius="8px"
          />
        </FormControl>

        {technicianId && amountPaise > 0 && (
          <Flex
            p={3}
            borderRadius="10px"
            bg={isDark ? "teal.950" : "teal.50"}
            border="1px solid"
            borderColor={isDark ? "teal.800" : "teal.200"}
            justify="space-between"
            align="center"
            gap={2}
            flexWrap="wrap"
          >
            <HStack spacing={2} fontSize="xs">
              <Icon as={FaCheckCircle} color="teal.600" aria-hidden="true" />
              <Text>
                Recording <strong style={{ fontVariantNumeric: "tabular-nums" }}>{formatInr(amountPaise)}</strong> for{" "}
                <strong>{techDisplayName}</strong> via <strong>{paymentMethod}</strong> on{" "}
                <strong>{paymentDate}</strong>
              </Text>
            </HStack>
            <Badge
              colorScheme={status === "paid" ? "green" : "orange"}
              borderRadius="full"
              px={2.5}
              py={0.5}
              fontSize="2xs"
            >
              {status === "paid" ? "Paid / Settled" : "Pending Settlement"}
            </Badge>
          </Flex>
        )}
      </VStack>
    </AppModal>
  );
}

RecordManualPaymentModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  technicians: PropTypes.array,
  initialTechnicianId: PropTypes.string,
  onSuccess: PropTypes.func,
};
