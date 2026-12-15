import React, { useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Icon,
  Link,
  SimpleGrid,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  FaCalendarAlt,
  FaCheck,
  FaClock,
  FaCopy,
  FaMapMarkerAlt,
  FaPhoneAlt,
  FaWhatsapp,
} from "react-icons/fa";
import { LoadingState, StatusBadge } from "components/common";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { listComplaints } from "api/refundsComplaints";
import { getRecentCancellations } from "api/cancellations";

const normalizeWhatsAppDigits = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
};

export default function OverviewTab({
  selectedUser,
  userId,
  userName,
  userPhone,
  userEmail,
  userBookings = [],
  totalPaidAmount = 0,
  copiedPhone = false,
  onCopyPhone,
  onSelectTab,
}) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;
  const canViewComplaints = canAccessPath(authSubject, "/owner/complaints");
  const canViewCancellations = canAccessPath(authSubject, "/owner/cancellation-management");

  const [issuesLoading, setIssuesLoading] = useState(false);
  const [issuesError, setIssuesError] = useState("");
  const [openComplaintsCount, setOpenComplaintsCount] = useState(0);
  const [cancellationsActionCount, setCancellationsActionCount] = useState(0);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;

    const loadOpenIssues = async () => {
      setIssuesLoading(true);
      setIssuesError("");
      try {
        const [compRes, cancelRes] = await Promise.all([
          canViewComplaints
            ? listComplaints({ customerId: userId, status: "open", page: 1, limit: 1 })
            : Promise.resolve({ data: null, error: null }),
          canViewCancellations
            ? getRecentCancellations({ customerId: userId, needsAction: true, page: 1, limit: 1 })
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (cancelled) return;

        if (compRes?.error && cancelRes?.error) {
          setIssuesError(compRes.error || cancelRes.error);
        }

        const compTotal =
          compRes?.data?.pagination?.total ??
          compRes?.data?.result?.pagination?.total ??
          (Array.isArray(compRes?.data?.result?.reports)
            ? compRes.data.result.reports.length
            : 0);
        const cancelTotal =
          cancelRes?.data?.result?.total ??
          cancelRes?.data?.total ??
          (Array.isArray(cancelRes?.data?.result?.items)
            ? cancelRes.data.result.items.length
            : 0);

        setOpenComplaintsCount(Number(compTotal) || 0);
        setCancellationsActionCount(Number(cancelTotal) || 0);
      } catch (err) {
        if (!cancelled) setIssuesError(err?.message || "Could not load open issues");
      } finally {
        if (!cancelled) setIssuesLoading(false);
      }
    };

    loadOpenIssues();
    return () => {
      cancelled = true;
    };
  }, [userId, canViewComplaints, canViewCancellations]);

  const savedAddresses = Array.isArray(selectedUser?.addresses) ? selectedUser.addresses : [];
  const rawDigits = String(userPhone || "").replace(/\D/g, "");
  const waDigits = normalizeWhatsAppDigits(userPhone);
  const blockedReason =
    selectedUser?.blockedReason ||
    selectedUser?.blockReason ||
    selectedUser?.statusReason ||
    "";
  const isBlocked = String(selectedUser?.status || "").toLowerCase() === "blocked";

  const lastBookingDate = userBookings.reduce((latest, b) => {
    const ts = new Date(b.createdAt || b.scheduledDate || b.date || 0).getTime();
    return Number.isFinite(ts) && ts > latest ? ts : latest;
  }, 0);

  const openIssuesTotal = openComplaintsCount + cancellationsActionCount;

  return (
    <VStack spacing={4} align="stretch">
      {/* Contact & Quick Actions */}
      <Box p={4} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200" shadow="xs">
        <Flex justify="space-between" align="center" flexWrap="wrap" gap={3}>
          <Box>
            <Text fontSize="xs" fontWeight="bold" color="gray.700" letterSpacing="wider" textTransform="uppercase">
              Contact & Status
            </Text>
            <HStack spacing={2} mt={1.5} flexWrap="wrap">
              <StatusBadge
                colorScheme={
                  selectedUser?.status?.toLowerCase() === "active"
                    ? "green"
                    : isBlocked
                    ? "red"
                    : "orange"
                }
                label={selectedUser?.status || "Active"}
                variant="subtle"
                showDot
              />
              {blockedReason && (
                <Text fontSize="xs" color="red.600" fontWeight="600">
                  Reason: {blockedReason}
                </Text>
              )}
            </HStack>
          </Box>

          <HStack spacing={2} flexWrap="wrap">
            {rawDigits && (
              <Button
                as={Link}
                href={`tel:${rawDigits}`}
                size="xs"
                colorScheme="teal"
                variant="outline"
                leftIcon={<FaPhoneAlt />}
                _hover={{ textDecoration: "none", bg: "teal.50" }}
              >
                Call
              </Button>
            )}
            {waDigits.length >= 10 && (
              <Button
                as={Link}
                href={`https://wa.me/91${waDigits}`}
                isExternal
                size="xs"
                colorScheme="green"
                variant="outline"
                leftIcon={<FaWhatsapp />}
                _hover={{ textDecoration: "none", bg: "green.50" }}
              >
                WhatsApp
              </Button>
            )}
            {userPhone && userPhone !== "-" && (
              <Button
                size="xs"
                variant="outline"
                colorScheme="gray"
                leftIcon={copiedPhone ? <FaCheck /> : <FaCopy />}
                onClick={() => onCopyPhone && onCopyPhone(userPhone)}
              >
                {copiedPhone ? "Copied" : "Copy"}
              </Button>
            )}
          </HStack>
        </Flex>
      </Box>

      {/* Key Care KPIs (each number links to its tab) */}
      {issuesLoading ? (
        <LoadingState type="list" rows={2} columns={3} />
      ) : (
        <>
          {issuesError && (
            <Alert status="warning" borderRadius="lg" fontSize="xs">
              <AlertIcon />
              {issuesError}
            </Alert>
          )}
          <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3}>
            <Box
              as="button"
              type="button"
              textAlign="left"
              p={3.5}
              bg="white"
              borderRadius="xl"
              border="1px solid"
              borderColor="gray.200"
              shadow="xs"
              _hover={{ borderColor: "teal.400", bg: "teal.50" }}
              onClick={() => onSelectTab && onSelectTab(1)}
            >
              <Text fontSize="2xs" color="gray.500" fontWeight="bold" textTransform="uppercase">
                Lifetime Value
              </Text>
              <Text fontSize="xl" fontWeight="black" color="teal.700" mt={0.5}>
                ₹{Number(totalPaidAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </Text>
              <Text fontSize="2xs" color="teal.600" mt={0.5}>
                {userBookings.length} bookings →
              </Text>
            </Box>

            <Box
              as="button"
              type="button"
              textAlign="left"
              p={3.5}
              bg="white"
              borderRadius="xl"
              border="1px solid"
              borderColor="gray.200"
              shadow="xs"
              _hover={{ borderColor: "teal.400", bg: "teal.50" }}
              onClick={() => onSelectTab && onSelectTab(1)}
            >
              <Text fontSize="2xs" color="gray.500" fontWeight="bold" textTransform="uppercase">
                Last Booking
              </Text>
              <Text fontSize="md" fontWeight="bold" color="gray.800" mt={1}>
                {lastBookingDate
                  ? new Date(lastBookingDate).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "No bookings"}
              </Text>
              <Text fontSize="2xs" color="teal.600" mt={1}>
                View bookings →
              </Text>
            </Box>

            <Box
              p={3.5}
              bg={openIssuesTotal > 0 ? "orange.50" : "white"}
              borderRadius="xl"
              border="1px solid"
              borderColor={openIssuesTotal > 0 ? "orange.200" : "gray.200"}
              shadow="xs"
            >
              <Text fontSize="2xs" color="gray.600" fontWeight="bold" textTransform="uppercase">
                Open Issues
              </Text>
              <Text fontSize="xl" fontWeight="black" color={openIssuesTotal > 0 ? "orange.700" : "gray.800"} mt={0.5}>
                {openIssuesTotal}
              </Text>
              <HStack spacing={2} mt={0.5} flexWrap="wrap">
                <Button
                  variant="link"
                  size="xs"
                  colorScheme="teal"
                  onClick={() => onSelectTab && onSelectTab(2)}
                >
                  {openComplaintsCount} complaints
                </Button>
                <Text fontSize="2xs" color="gray.400">·</Text>
                <Button
                  variant="link"
                  size="xs"
                  colorScheme="teal"
                  onClick={() => onSelectTab && onSelectTab(3)}
                >
                  {cancellationsActionCount} cancellations
                </Button>
              </HStack>
            </Box>
          </SimpleGrid>
        </>
      )}

      {/* Account Dossier */}
      <Box p={4} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200" shadow="xs">
        <Text fontSize="xs" fontWeight="bold" color="gray.700" letterSpacing="wider" textTransform="uppercase" mb={3}>
          Customer Account Dossier
        </Text>
        <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3} fontSize="xs">
          <Box p={2.5} bg="gray.50" borderRadius="lg">
            <Text color="gray.500" fontSize="2xs">Full Name</Text>
            <Text fontWeight="semibold" color="gray.800" fontSize="sm">{userName}</Text>
          </Box>
          <Box p={2.5} bg="gray.50" borderRadius="lg">
            <Text color="gray.500" fontSize="2xs">Mobile Phone</Text>
            <Text fontWeight="semibold" color="gray.800" fontSize="sm">{userPhone}</Text>
          </Box>
          <Box p={2.5} bg="gray.50" borderRadius="lg">
            <Text color="gray.500" fontSize="2xs">Email Address</Text>
            <Text fontWeight="semibold" color="gray.800" fontSize="sm">{userEmail}</Text>
          </Box>
          <Box p={2.5} bg="gray.50" borderRadius="lg">
            <Text color="gray.500" fontSize="2xs">Gender</Text>
            <Text fontWeight="semibold" color="gray.800" fontSize="sm" textTransform="capitalize">
              {selectedUser?.gender || selectedUser?.profile?.gender || "Not specified"}
            </Text>
          </Box>
          <Box p={2.5} bg="gray.50" borderRadius="lg">
            <Text color="gray.500" fontSize="2xs">Registration Date</Text>
            <HStack spacing={1} color="gray.800" fontWeight="semibold" fontSize="sm" mt={0.5}>
              <FaCalendarAlt size="11px" color="#64748B" />
              <Text>
                {selectedUser?.createdAt
                  ? new Date(selectedUser.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "N/A"}
              </Text>
            </HStack>
          </Box>
          <Box p={2.5} bg="gray.50" borderRadius="lg">
            <Text color="gray.500" fontSize="2xs">Last Login</Text>
            <HStack spacing={1} color="gray.800" fontWeight="semibold" fontSize="sm" mt={0.5}>
              <FaClock size="11px" color="#64748B" />
              <Text>
                {selectedUser?.lastLoginAt
                  ? new Date(selectedUser.lastLoginAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "No record"}
              </Text>
            </HStack>
          </Box>
        </SimpleGrid>
      </Box>

      {/* Saved Addresses */}
      <Box p={4} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200" shadow="xs">
        <Flex align="center" gap={1.5} mb={3}>
          <Icon as={FaMapMarkerAlt} boxSize={3} color="teal.600" />
          <Text fontSize="xs" fontWeight="bold" color="gray.700" letterSpacing="wider" textTransform="uppercase">
            Saved Addresses ({savedAddresses.length})
          </Text>
        </Flex>

        {savedAddresses.length > 0 ? (
          <VStack spacing={2.5} align="stretch">
            {savedAddresses.map((addr, idx) => (
              <Box
                key={addr._id || idx}
                p={3}
                border="1px solid"
                borderColor="gray.200"
                borderRadius="lg"
                bg="gray.50"
              >
                <Flex justify="space-between" align="center" mb={1.5}>
                  <HStack spacing={2}>
                    <Badge colorScheme="teal" variant="subtle" fontSize="2xs" px={2} py={0.5} borderRadius="md">
                      {addr.label || `Address #${idx + 1}`}
                    </Badge>
                    {addr.isDefault && (
                      <Badge colorScheme="green" fontSize="2xs" px={1.5} py={0.5} borderRadius="md">
                        Default
                      </Badge>
                    )}
                  </HStack>
                  {(addr.city || addr.state) && (
                    <Text fontSize="2xs" fontWeight="bold" color="gray.600">
                      {addr.city ? `${addr.city}, ` : ""}{addr.state || ""}
                    </Text>
                  )}
                </Flex>
                <Text fontSize="xs" color="gray.700" lineHeight="short">
                  {addr.addressLine || addr.street || addr.address || "No address line"}
                </Text>
                <HStack spacing={3} mt={2} fontSize="2xs" color="gray.500">
                  {addr.pincode && <Text>PIN: {addr.pincode}</Text>}
                  {addr.phone && <Text>Alt Contact: {addr.phone}</Text>}
                </HStack>
              </Box>
            ))}
          </VStack>
        ) : (
          <Box p={4} bg="gray.50" borderRadius="lg" textAlign="center">
            <Text fontSize="xs" color="gray.500">
              No saved addresses on file. Address snapshots from service bookings will be used for dispatches.
            </Text>
          </Box>
        )}
      </Box>
    </VStack>
  );
}

OverviewTab.propTypes = {
  selectedUser: PropTypes.object.isRequired,
  userId: PropTypes.string,
  userName: PropTypes.string,
  userPhone: PropTypes.string,
  userEmail: PropTypes.string,
  userBookings: PropTypes.array,
  totalPaidAmount: PropTypes.number,
  copiedPhone: PropTypes.bool,
  onCopyPhone: PropTypes.func,
  onSelectTab: PropTypes.func,
};
