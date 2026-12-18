import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  Divider,
  FormControl,
  FormLabel,
  Grid,
  HStack,
  Input,
  Select,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import AppModal from "components/common/AppModal";
import StatusBadge from "components/common/StatusBadge";
import { useAppToast } from "components/feedback";
import { createRefund, listRefunds, previewRefund } from "api/refundsComplaints";
import {
  formatDateTime,
  formatINR,
  getBookingNumber,
  getBookingPaidPaise,
  getBookingTotalPaise,
  getCustomer,
  getProduct,
  unwrapResult,
} from "./productFlowUtils";

const REASON_OPTIONS = [
  { value: "customer_cancelled", label: "Customer cancelled" },
  { value: "product_defective", label: "Defective / damaged product" },
  { value: "service_issue", label: "Delivery or installation issue" },
  { value: "duplicate_payment", label: "Duplicate payment" },
  { value: "admin_goodwill", label: "Admin goodwill refund" },
];

const DetailRow = ({ label, children }) => (
  <Grid templateColumns={{ base: "1fr", sm: "150px 1fr" }} gap={1} py={1}>
    <Text fontSize="xs" fontWeight="700" color="gray.500">
      {label}
    </Text>
    <Box fontSize="sm" color="gray.800" minW={0}>
      {children || "—"}
    </Box>
  </Grid>
);

export default function ProductRefundModal({
  isOpen,
  onClose,
  booking,
  onSaved,
}) {
  const toast = useAppToast();
  const navigate = useNavigate();
  const [amountRupees, setAmountRupees] = useState("");
  const [reason, setReason] = useState("customer_cancelled");
  const [faultParty, setFaultParty] = useState("platform");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [existingRefunds, setExistingRefunds] = useState([]);

  const paidPaise = getBookingPaidPaise(booking || {}) || getBookingTotalPaise(booking || {});
  const maxRupees = Math.max(0, Math.round(paidPaise) / 100);
  const customer = getCustomer(booking || {});
  const product = getProduct(booking || {});

  const loadExistingRefunds = useCallback(async () => {
    if (!booking?._id) {
      setExistingRefunds([]);
      return;
    }
    const customerId = booking?.customerId?._id || booking?.customerId || undefined;
    const { data } = await listRefunds({
      ...(customerId ? { customerId } : {}),
      limit: 50,
    });
    const list = data?.result?.refunds ?? data?.data?.refunds ?? [];
    setExistingRefunds(
      Array.isArray(list)
        ? list.filter((r) => String(r.bookingId) === String(booking._id))
        : []
    );
  }, [booking]);

  useEffect(() => {
    if (!isOpen || !booking) return;
    setAmountRupees(maxRupees > 0 ? String(maxRupees) : "");
    setReason("customer_cancelled");
    setFaultParty("platform");
    setNote("");
    setPreview(null);
    loadExistingRefunds();
  }, [isOpen, booking, maxRupees, loadExistingRefunds]);

  const parsedRupees = Number(amountRupees);
  const requestedPaise = Number.isFinite(parsedRupees) && parsedRupees > 0
    ? Math.round(parsedRupees * 100)
    : 0;
  const paymentId = booking?.paymentId?._id || booking?.paymentId || undefined;

  const handlePreview = async () => {
    if (!booking?._id || requestedPaise <= 0) {
      toast.warning("Enter a valid positive refund amount.");
      return null;
    }
    setPreviewing(true);
    const { data, error } = await previewRefund({
      bookingId: booking._id,
      ...(paymentId ? { paymentId } : {}),
      requestedPaise,
      reason,
      faultParty,
    });
    setPreviewing(false);
    if (error) {
      toast.error(error, { title: "Refund preview failed" });
      return null;
    }
    const unwrapped = unwrapResult(data);
    const nextPreview = unwrapped?.preview || unwrapped || null;
    setPreview(nextPreview);
    return nextPreview;
  };

  const handleSubmit = async () => {
    if (!booking?._id) return;
    if (requestedPaise <= 0 || (maxRupees > 0 && parsedRupees > maxRupees + 0.01)) {
      toast.warning(`Enter a refund amount between ₹1 and ₹${maxRupees}.`);
      return;
    }
    let currentPreview = preview;
    if (!currentPreview) {
      currentPreview = await handlePreview();
      if (!currentPreview) return;
    }
    setSubmitting(true);
    const { error } = await createRefund({
      bookingId: booking._id,
      ...(paymentId ? { paymentId } : {}),
      requestedPaise,
      reason,
      faultParty,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(currentPreview?.netRefundPaise != null
        ? { confirmNetRefundPaise: currentPreview.netRefundPaise }
        : {}),
    });
    setSubmitting(false);
    if (error) {
      toast.error(error, { title: "Could not create refund draft" });
      return;
    }
    toast.success("Refund draft created", {
      description: "Approve and execute it in Admin Payments to complete the refund.",
    });
    await onSaved?.();
    onClose?.();
  };

  const hasOpenRefund = existingRefunds.some(
    (r) => !["rejected", "abandoned", "failed"].includes(String(r.status || "").toLowerCase())
  );

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Issue Product Refund"
      subtitle={booking ? `${getBookingNumber(booking)} · ${product.name}` : "Product booking refund"}
      size="lg"
      footer={
        <HStack spacing={2} flexWrap="wrap" justify="flex-end">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onClose?.();
              navigate("/owner/admin-payments");
            }}
          >
            Open Admin Payments
          </Button>
          <Button size="sm" variant="outline" onClick={handlePreview} isLoading={previewing} isDisabled={!booking || requestedPaise <= 0}>
            Preview breakdown
          </Button>
          <Button
            size="sm"
            colorScheme="red"
            onClick={handleSubmit}
            isLoading={submitting}
            isDisabled={!booking || requestedPaise <= 0 || hasOpenRefund}
          >
            Create refund draft
          </Button>
        </HStack>
      }
    >
      {booking ? (
        <VStack align="stretch" spacing={3}>
          <DetailRow label="Customer">
            <Text fontWeight="700">{customer.name}</Text>
            <Text fontSize="xs" color="gray.500">{customer.phone}</Text>
          </DetailRow>
          <DetailRow label="Paid amount">
            <Text fontWeight="800" color="teal.700">
              {formatINR(paidPaise, { fromPaise: true })}
            </Text>
          </DetailRow>

          {existingRefunds.length > 0 && (
            <Alert status="info" borderRadius="md" fontSize="xs">
              <AlertIcon />
              <Box>
                <Text fontWeight="700">Existing refund records ({existingRefunds.length})</Text>
                {existingRefunds.map((r) => (
                  <HStack key={r._id} spacing={2} mt={1} flexWrap="wrap">
                    <StatusBadge colorScheme={r.status === "processed" ? "green" : "orange"} label={r.status} fontSize="2xs" />
                    <Text>{formatINR(r.netRefundPaise || 0, { fromPaise: true })}</Text>
                    <Text color="gray.500">{formatDateTime(r.createdAt)}</Text>
                  </HStack>
                ))}
              </Box>
            </Alert>
          )}

          <Divider />

          <Grid templateColumns={{ base: "1fr", sm: "1fr 1fr" }} gap={3}>
            <FormControl isRequired>
              <FormLabel fontSize="xs" fontWeight="700">Refund amount (₹)</FormLabel>
              <Input
                size="sm"
                type="number"
                min={1}
                max={maxRupees || undefined}
                step="0.01"
                value={amountRupees}
                onChange={(e) => {
                  setAmountRupees(e.target.value);
                  setPreview(null);
                }}
              />
            </FormControl>

            <FormControl isRequired>
              <FormLabel fontSize="xs" fontWeight="700">Reason</FormLabel>
              <Select
                size="sm"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setPreview(null);
                }}
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <FormControl>
            <FormLabel fontSize="xs" fontWeight="700">Fault party</FormLabel>
            <Select
              size="sm"
              value={faultParty}
              onChange={(e) => {
                setFaultParty(e.target.value);
                setPreview(null);
              }}
            >
              <option value="platform">Platform</option>
              <option value="customer">Customer</option>
            </Select>
          </FormControl>

          <FormControl>
            <FormLabel fontSize="xs" fontWeight="700">Admin note (optional)</FormLabel>
            <Textarea
              size="sm"
              rows={2}
              placeholder="Explain why this product refund is being issued..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </FormControl>

          {preview && (
            <Box p={3} bg="gray.50" borderRadius="md" border="1px solid" borderColor="gray.200">
              <Text fontSize="xs" fontWeight="800" color="gray.700" mb={1.5}>
                Refund preview
              </Text>
              <Grid templateColumns="1fr 1fr" gap={1.5} fontSize="xs">
                <Text color="gray.600">Net customer refund</Text>
                <Text fontWeight="700" textAlign="right">
                  {formatINR(preview.netRefundPaise || 0, { fromPaise: true })}
                </Text>
                <Text color="gray.600">Product portion</Text>
                <Text textAlign="right">
                  {formatINR(preview.breakdown?.productPaise ?? preview.netRefundPaise ?? 0, { fromPaise: true })}
                </Text>
                <Text color="gray.600">GST component</Text>
                <Text textAlign="right">
                  {formatINR(preview.breakdown?.gstPaise || 0, { fromPaise: true })}
                </Text>
              </Grid>
            </Box>
          )}
        </VStack>
      ) : null}
    </AppModal>
  );
}
