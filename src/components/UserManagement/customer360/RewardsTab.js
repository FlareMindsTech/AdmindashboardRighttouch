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
  SimpleGrid,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaGift } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink } from "components/common";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { getCustomerRewardOverview } from "api/rewards";

export default function RewardsTab({ customerId }) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;
  const canViewRewards = canAccessPath(authSubject, "/owner/rewards");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState(null);

  const loadData = useCallback(async () => {
    if (!customerId || !canViewRewards) return;
    setLoading(true);
    setError("");
    try {
      const data = await getCustomerRewardOverview(customerId);
      setOverview(data?.result || data || null);
    } catch (err) {
      setError(err?.message || "Failed to load customer rewards");
    } finally {
      setLoading(false);
    }
  }, [customerId, canViewRewards]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canViewRewards) {
    return (
      <EmptyState
        icon={FaGift}
        title="Owner access required"
        description="Only Owner accounts can view customer reward wallets."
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
          <Text fontSize="sm" fontWeight="bold">Failed to load rewards</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  const wallet = overview?.wallet || {};
  const available = overview?.balance?.availableCoins ?? wallet.availableCoins ?? 0;
  const reserved = overview?.balance?.reservedCoins ?? wallet.reservedCoins ?? 0;
  const earned = wallet.lifetimeEarnedCoins ?? 0;
  const redeemed = wallet.lifetimeRedeemedCoins ?? 0;
  const txns = Array.isArray(overview?.recentTransactions) ? overview.recentTransactions : [];

  if (!overview || (available === 0 && earned === 0 && txns.length === 0)) {
    return (
      <EmptyState
        icon={FaGift}
        title="No reward activity"
        description="This customer has no reward coins or transactions yet."
      />
    );
  }

  return (
    <VStack spacing={4} align="stretch">
      <SimpleGrid columns={{ base: 2, sm: 4 }} spacing={2.5}>
        <Box p={3} bg="teal.50" borderRadius="xl" border="1px solid" borderColor="teal.200">
          <Text fontSize="2xs" color="teal.700" fontWeight="bold" textTransform="uppercase">
            Available Coins
          </Text>
          <Text fontSize="xl" fontWeight="black" color="teal.800">{available}</Text>
        </Box>
        <Box p={3} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
          <Text fontSize="2xs" color="gray.500" fontWeight="bold" textTransform="uppercase">
            Reserved
          </Text>
          <Text fontSize="xl" fontWeight="black" color="gray.800">{reserved}</Text>
        </Box>
        <Box p={3} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
          <Text fontSize="2xs" color="gray.500" fontWeight="bold" textTransform="uppercase">
            Lifetime Earned
          </Text>
          <Text fontSize="xl" fontWeight="black" color="green.700">{earned}</Text>
        </Box>
        <Box p={3} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
          <Text fontSize="2xs" color="gray.500" fontWeight="bold" textTransform="uppercase">
            Redeemed
          </Text>
          <Text fontSize="xl" fontWeight="black" color="purple.700">{redeemed}</Text>
        </Box>
      </SimpleGrid>

      <Box p={4} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200" shadow="xs">
        <Text fontSize="xs" fontWeight="bold" color="gray.700" textTransform="uppercase" mb={3}>
          Reward History ({txns.length})
        </Text>
        {txns.length === 0 ? (
          <Text fontSize="xs" color="gray.500">No reward transactions found.</Text>
        ) : (
          <VStack spacing={2} align="stretch">
            {txns.map((txn, idx) => {
              const coins = Number(txn.coins || 0);
              const isPositive = coins >= 0;
              return (
                <Flex
                  key={txn._id || idx}
                  p={2.5}
                  bg="gray.50"
                  borderRadius="lg"
                  justify="space-between"
                  align="center"
                  gap={2}
                >
                  <Box minW={0}>
                    <HStack spacing={2}>
                      <Badge colorScheme={isPositive ? "green" : "orange"} fontSize="2xs">
                        {String(txn.type || "event").replace(/_/g, " ")}
                      </Badge>
                      {txn.bookingId && (
                        <RecordLink
                          type="booking"
                          id={txn.bookingId?._id || txn.bookingId}
                          label={`#${String(txn.bookingId?._id || txn.bookingId).slice(-6).toUpperCase()}`}
                          fontSize="2xs"
                          fontFamily="mono"
                        />
                      )}
                    </HStack>
                    {(txn.reason || txn.description || txn.note) && (
                      <Text fontSize="xs" color="gray.600" mt={0.5} noOfLines={1}>
                        {txn.reason || txn.description || txn.note}
                      </Text>
                    )}
                  </Box>
                  <Box textAlign="right">
                    <Text fontSize="sm" fontWeight="bold" color={isPositive ? "green.600" : "orange.600"}>
                      {isPositive ? `+${coins}` : coins}
                    </Text>
                    <Text fontSize="2xs" color="gray.500">
                      {txn.createdAt ? new Date(txn.createdAt).toLocaleDateString("en-IN") : "—"}
                    </Text>
                  </Box>
                </Flex>
              );
            })}
          </VStack>
        )}
      </Box>
    </VStack>
  );
}

RewardsTab.propTypes = {
  customerId: PropTypes.string,
};
