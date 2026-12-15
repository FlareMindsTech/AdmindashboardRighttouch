import React, { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Link as RouterLink } from "react-router-dom";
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
import { FaExternalLinkAlt, FaMoneyBillWave } from "react-icons/fa";
import { EmptyState, LoadingState, StatusBadge } from "components/common";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { getWithdrawals } from "api/wallet";

const formatINR = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function WalletPayoutsTab({ technicianId }) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;
  const canViewPayouts = canAccessPath(authSubject, "/owner/technician-payouts");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [withdrawals, setWithdrawals] = useState([]);

  const loadData = useCallback(async () => {
    if (!technicianId || !canViewPayouts) return;
    setLoading(true);
    setError("");
    const { data, error: apiErr } = await getWithdrawals({
      technicianId,
      page: 1,
      limit: 25,
    });
    if (apiErr) {
      setError(apiErr);
      setWithdrawals([]);
    } else {
      const list = data?.result || data?.requests || data?.data || [];
      setWithdrawals(Array.isArray(list) ? list : []);
    }
    setLoading(false);
  }, [technicianId, canViewPayouts]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canViewPayouts) {
    return (
      <EmptyState
        icon={FaMoneyBillWave}
        title="Owner access required"
        description="Only Owner accounts can view withdrawal history and payouts."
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
          <Text fontSize="sm" fontWeight="bold">Failed to load withdrawals</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  const allPayoutsUrl = `/owner/technician-payouts?technician=${encodeURIComponent(
    String(technicianId || "")
  )}`;

  return (
    <VStack spacing={3} align="stretch">
      <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
        <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase">
          Withdrawals ({withdrawals.length})
        </Text>
        <Button
          as={RouterLink}
          to={allPayoutsUrl}
          size="xs"
          colorScheme="teal"
          variant="outline"
          rightIcon={<FaExternalLinkAlt size="10px" />}
        >
          View all payouts
        </Button>
      </Flex>

      {withdrawals.length === 0 ? (
        <EmptyState
          icon={FaMoneyBillWave}
          title="No withdrawals"
          description="This technician has no withdrawal requests yet."
        />
      ) : (
        withdrawals.map((w) => {
          const id = w._id || w.withdrawalId;
          const amountPaise =
            w.netPayoutAmountPaise ??
            w.requestedAmountPaise ??
            w.amountPaise ??
            (Number(w.amount) || 0) * 100;
          const status = String(w.status || "pending").toLowerCase();
          const scheme =
            status === "paid"
              ? "green"
              : ["rejected", "cancelled", "failed"].includes(status)
              ? "red"
              : status === "approved"
              ? "teal"
              : "orange";

          return (
            <Box
              key={id}
              p={3.5}
              bg="white"
              borderRadius="xl"
              border="1px solid"
              borderColor="gray.200"
              shadow="xs"
            >
              <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                <Box>
                  <HStack spacing={2}>
                    <Text fontSize="sm" fontWeight="bold" color="gray.800">
                      {formatINR(amountPaise)}
                    </Text>
                    <Badge fontFamily="mono" fontSize="2xs" colorScheme="gray">
                      #{String(id).slice(-8).toUpperCase()}
                    </Badge>
                  </HStack>
                  <Text fontSize="2xs" color="gray.500" mt={1}>
                    {w.origin === "admin_direct" ? "Admin Direct" : "Requested"} ·{" "}
                    {w.createdAt ? new Date(w.createdAt).toLocaleDateString("en-IN") : "—"}
                    {w.utr ? ` · UTR: ${w.utr}` : ""}
                  </Text>
                </Box>
                <StatusBadge
                  colorScheme={scheme}
                  label={status.replace(/_/g, " ")}
                  variant="subtle"
                />
              </Flex>
            </Box>
          );
        })
      )}
    </VStack>
  );
}

WalletPayoutsTab.propTypes = {
  technicianId: PropTypes.string,
};
