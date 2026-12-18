import React, { useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  SimpleGrid,
  Switch,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import AppModal from "components/common/AppModal";
import { useAppToast } from "components/feedback";
import { recordOfflineTechnicianPayment } from "api/wallet";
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

export default function RecordManualPaymentModal({
  isOpen,
  onClose,
  technicians = [],
  initialTechnicianId = "",
  onSuccess,
}) {
  const toast = useAppToast();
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
  }, [isOpen, initialTechnicianId]);

  const selectedTech = technicians.find(
    (t) => String(t._id || t.id || t.technicianId) === String(technicianId)
  );
  const availablePaise = Number(selectedTech?.availableBalancePaise ?? 0);

  const handleSubmit = async () => {
    const amountNum = Number(amount);
    if (!technicianId) {
      toast.error("Select a technician first");
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      toast.error("Enter a valid payment amount greater than ₹0");
      return;
    }
    setSubmitting(true);
    const { data, error } = await recordOfflineTechnicianPayment(technicianId, {
      amount: amountNum,
      paymentMethod,
      paymentDate,
      status,
      referenceNumber: referenceNumber.trim() || undefined,
      notes: notes.trim() || undefined,
      deductFromWallet,
    });
    setSubmitting(false);
    if (error) {
      toast.error(error, { title: "Failed to record payment entry" });
      return;
    }
    toast.success("Manual payment entry recorded in dashboard ledger");
    onSuccess?.(data);
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Manual Payment Entry"
      size="lg"
      primaryAction={{
        label: "Save Payment Entry",
        onClick: handleSubmit,
        isLoading: submitting,
        colorScheme: "teal",
      }}
      secondaryAction={{ label: "Cancel", onClick: onClose }}
    >
      <VStack spacing={4} align="stretch">
        <Alert status="info" borderRadius="10px" fontSize="xs">
          <AlertIcon />
          <AlertDescription>
            Bookkeeping only: this records a payment made offline to the technician without requiring a withdrawal request and without transferring funds from the dashboard.
          </AlertDescription>
        </Alert>

        <FormControl isRequired>
          <FormLabel fontSize="xs" fontWeight="700">Technician</FormLabel>
          <TechnicianSearchCombobox
            technicians={technicians}
            value={technicianId}
            onChange={(id) => setTechnicianId(id)}
          />
          {selectedTech && (
            <FormHelperText fontSize="xs">
              Current Wallet Balance: <b>{formatInr(availablePaise)}</b>
            </FormHelperText>
          )}
        </FormControl>

        <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Payment Amount (₹)</FormLabel>
            <InputGroup size="sm">
              <InputLeftElement pointerEvents="none" color="gray.500">
                ₹
              </InputLeftElement>
              <Input
                type="number"
                min={1}
                step="0.01"
                placeholder="e.g. 1500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                borderRadius="8px"
              />
            </InputGroup>
          </FormControl>

          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Payment Date</FormLabel>
            <Input
              size="sm"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              borderRadius="8px"
            />
          </FormControl>

          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Payment Method</FormLabel>
            <Select
              size="sm"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              borderRadius="8px"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </FormControl>

          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Payment Status</FormLabel>
            <Select
              size="sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              borderRadius="8px"
            >
              <option value="paid">Paid / Settled</option>
              <option value="pending">Pending Settlement</option>
            </Select>
          </FormControl>
        </SimpleGrid>

        <FormControl>
          <FormLabel fontSize="xs" fontWeight="700">Transaction / UTR Reference (optional)</FormLabel>
          <Input
            size="sm"
            placeholder="e.g. UPI Ref, UTR, Receipt #"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            borderRadius="8px"
          />
        </FormControl>

        <Box p={3} bg="gray.50" borderRadius="10px" border="1px solid" borderColor="gray.200">
          <FormControl display="flex" alignItems="center" justifyContent="space-between">
            <Box pr={3}>
              <FormLabel fontSize="xs" fontWeight="700" mb={0}>
                Deduct from technician wallet balance (if sufficient)
              </FormLabel>
              <Text fontSize="2xs" color="gray.500">
                When enabled and wallet balance covers this amount, the wallet balance is reduced accordingly. Otherwise it is logged purely as a ledger entry.
              </Text>
            </Box>
            <Switch
              colorScheme="teal"
              isChecked={deductFromWallet}
              onChange={(e) => setDeductFromWallet(e.target.checked)}
            />
          </FormControl>
        </Box>

        <FormControl>
          <FormLabel fontSize="xs" fontWeight="700">Notes (optional)</FormLabel>
          <Textarea
            size="sm"
            rows={2}
            placeholder="Remarks for transaction history..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            borderRadius="8px"
          />
        </FormControl>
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
