import React, { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaGavel } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink, StatusBadge } from "components/common";
import { getTechnicianPenalties } from "api/wallet";

const formatINR = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function PenaltiesTab({ technicianId }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [penalties, setPenalties] = useState([]);

  const loadData = useCallback(async () => {
    if (!technicianId) return;
    setLoading(true);
    setError("");
    const { data, error: apiErr } = await getTechnicianPenalties(technicianId);
    if (apiErr) {
      setError(apiErr);
      setPenalties([]);
    } else {
      const list =
        data?.result?.penalties ||
        data?.penalties ||
        data?.result ||
        data?.data ||
        [];
      setPenalties(Array.isArray(list) ? list : []);
    }
    setLoading(false);
  }, [technicianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return <LoadingState type="list" rows={4} columns={3} />;
  }

  if (error) {
    return (
      <Alert status="error" borderRadius="xl" flexDirection="column" alignItems="flex-start" gap={2}>
        <HStack>
          <AlertIcon />
          <Text fontSize="sm" fontWeight="bold">Failed to load penalties</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (penalties.length === 0) {
    return (
      <EmptyState
        icon={FaGavel}
        title="No penalties"
        description="No penalties or deductions are recorded for this technician."
      />
    );
  }

  return (
    <VStack spacing={2.5} align="stretch">
      {penalties.map((p, idx) => {
        const pid = p._id || p.id || idx;
        const totalPaise = p.totalAmountPaise ?? p.baseAmountPaise ?? p.amountPaise ?? 0;
        const bId = p.bookingId?._id || p.bookingId || "";
        const reportId = p.reportId?._id || p.reportId || "";
        const statusStr = String(p.status || "applied");

        return (
          <Box
            key={pid}
            p={3.5}
            bg="white"
            borderRadius="xl"
            border="1px solid"
            borderColor="gray.200"
            shadow="xs"
          >
            <Flex justify="space-between" align="flex-start" gap={2} flexWrap="wrap">
              <Box minW={0} flex="1">
                <HStack spacing={2} flexWrap="wrap">
                  <Text fontSize="sm" fontWeight="bold" color="red.600">
                    {formatINR(totalPaise)}
                  </Text>
                  {p.referenceCode && (
                    <Badge fontFamily="mono" fontSize="2xs" colorScheme="gray">
                      {p.referenceCode}
                    </Badge>
                  )}
                  <Badge colorScheme="orange" variant="subtle" fontSize="2xs">
                    {(p.category || "penalty").replace(/_/g, " ")}
                  </Badge>
                </HStack>
                <Text fontSize="xs" color="gray.700" mt={1}>
                  {p.description || p.reason || "Technician deduction"}
                </Text>
                <HStack spacing={3} mt={1.5} fontSize="2xs" color="gray.500" flexWrap="wrap">
                  {bId && (
                    <RecordLink
                      type="booking"
                      id={bId}
                      label={`Booking #${String(bId).slice(-6).toUpperCase()}`}
                      fontFamily="mono"
                      fontSize="2xs"
                    />
                  )}
                  {reportId && (
                    <RecordLink
                      type="complaint"
                      id={reportId}
                      label={`Complaint #${String(reportId).slice(-6).toUpperCase()}`}
                      fontFamily="mono"
                      fontSize="2xs"
                    />
                  )}
                  <Text>
                    {p.createdAt ? new Date(p.createdAt).toLocaleDateString("en-IN") : "—"}
                  </Text>
                </HStack>
              </Box>
              <StatusBadge
                colorScheme={statusStr === "reversed" || statusStr === "waived" ? "green" : "red"}
                label={statusStr.replace(/_/g, " ")}
                variant="subtle"
              />
            </Flex>
          </Box>
        );
      })}
    </VStack>
  );
}

PenaltiesTab.propTypes = {
  technicianId: PropTypes.string,
};
