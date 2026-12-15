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
import { FaBan } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink } from "components/common";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { getRecentCancellations } from "api/cancellations";

const formatINR = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function CancellationsTab({ customerId }) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;
  const canView = canAccessPath(authSubject, "/owner/cancellation-management");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);

  const loadData = useCallback(async () => {
    if (!customerId || !canView) return;
    setLoading(true);
    setError("");
    const { data, error: apiErr } = await getRecentCancellations({
      customerId,
      page: 1,
      limit: 50,
    });
    if (apiErr) {
      setError(apiErr);
      setItems([]);
    } else {
      const list = data?.result?.items || data?.items || [];
      setItems(Array.isArray(list) ? list : []);
    }
    setLoading(false);
  }, [customerId, canView]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canView) {
    return (
      <EmptyState
        icon={FaBan}
        title="Permission required"
        description="Your account does not have access to Cancellations."
      />
    );
  }

  if (loading) {
    return <LoadingState type="list" rows={4} columns={3} />;
  }

  if (error) {
    return (
      <Alert status="error" borderRadius="xl" flexDirection="column" alignItems="flex-start" gap={2}>
        <HStack>
          <AlertIcon />
          <Text fontSize="sm" fontWeight="bold">Failed to load cancellations</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={FaBan}
        title="No cancellations"
        description="This customer has no cancelled bookings."
      />
    );
  }

  return (
    <VStack spacing={3} align="stretch">
      {items.map((item) => {
        const bId = item.bookingId || item._id;
        return (
          <Box
            key={String(bId)}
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
                  <RecordLink
                    type="booking"
                    id={bId}
                    label={item.serviceName || "Service"}
                    fontSize="sm"
                    fontWeight="bold"
                  />
                  <Badge fontFamily="mono" fontSize="2xs" colorScheme="gray">
                    #{item.bookingCode || String(bId).slice(-6).toUpperCase()}
                  </Badge>
                  {item.needsAction && (
                    <Badge colorScheme="orange" fontSize="2xs">
                      Needs action
                    </Badge>
                  )}
                </HStack>
                <Text fontSize="xs" color="gray.500" mt={1}>
                  Cancelled by {item.cancelledBy || "system"} ·{" "}
                  {item.cancelledAt
                    ? new Date(item.cancelledAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "—"}
                </Text>
                {item.reason && (
                  <Text fontSize="xs" color="gray.700" mt={1}>
                    {item.reason}
                  </Text>
                )}
              </Box>

              <VStack align="flex-end" spacing={1}>
                <Badge colorScheme={item.feePaise > 0 ? "orange" : "gray"} fontSize="2xs">
                  Fee: {item.feePaise > 0 ? formatINR(item.feePaise) : "No fee"} ({(item.feeStatus || "waived").replace(/_/g, " ")})
                </Badge>
                {item.refundAmountPaise > 0 && (
                  <Badge
                    colorScheme={item.refundStatus === "processed" ? "green" : "blue"}
                    fontSize="2xs"
                  >
                    Refund: {formatINR(item.refundAmountPaise)} ({(item.refundStatus || "pending").replace(/_/g, " ")})
                  </Badge>
                )}
              </VStack>
            </Flex>
          </Box>
        );
      })}
    </VStack>
  );
}

CancellationsTab.propTypes = {
  customerId: PropTypes.string,
};
