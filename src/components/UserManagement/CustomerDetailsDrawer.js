import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerCloseButton,
  DrawerBody,
  DrawerFooter,
  Flex,
  Box,
  Heading,
  Text,
  Badge,
  Button,
  Avatar,
  SimpleGrid,
  VStack,
  HStack,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  IconButton,
  Tooltip,
  Icon,
  Divider,
} from "@chakra-ui/react";
import {
  FaUsers,
  FaPhoneAlt,
  FaEnvelope,
  FaCalendarAlt,
  FaCheck,
  FaCopy,
  FaCalendarCheck,
  FaTools,
  FaTrash,
  FaExclamationTriangle,
  FaBan,
  FaGift,
  FaStar,
} from "react-icons/fa";
import StatusBadge from "components/common/StatusBadge";
import RecordLink from "components/common/RecordLink";
import { EmptyState } from "components/common";
import { bookingUrl } from "utils/recordLinks";
import OverviewTab from "./customer360/OverviewTab";
import ComplaintsRefundsTab from "./customer360/ComplaintsRefundsTab";
import CancellationsTab from "./customer360/CancellationsTab";
import RewardsTab from "./customer360/RewardsTab";
import RatingsTab from "./customer360/RatingsTab";
import {
  getUserDisplayName,
  getUserDisplayEmail,
  getUserDisplayPhone,
} from "views/Dashboard/UserManagement";

export default function CustomerDetailsDrawer({
  isOpen,
  onClose,
  selectedUser,
  allBookings = [],
  isOwner = false,
  onDeleteClick,
  onToggleBlock,
  customColor = "#008080",
}) {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const navigate = useNavigate();

  const userId = selectedUser?._id || selectedUser?.id || "";

  useEffect(() => {
    setActiveTab(0);
  }, [userId]);

  const userName = selectedUser ? getUserDisplayName(selectedUser) : "";
  const userEmail = selectedUser ? getUserDisplayEmail(selectedUser) : "";
  const userPhone = selectedUser ? getUserDisplayPhone(selectedUser) : "";
  const shortId = userId ? String(userId).slice(-8).toUpperCase() : "UNKNOWN";

  // Match all bookings for this customer (hooks must run unconditionally before early return)
  const userBookings = useMemo(() => {
    if (!userId) return [];
    return (allBookings || []).filter((b) => {
      const custId = b.customerId?._id || b.customerId;
      return String(custId) === String(userId);
    });
  }, [allBookings, userId]);

  // Calculate customer financial metrics
  const totalPaidAmount = useMemo(() => userBookings
    .filter((b) => b.paymentStatus === "paid" || b.paymentStatus === "success")
    .reduce((sum, b) => {
      const amount = parseFloat(b.paidAmount || b.totalAmount || 0);
      return sum + (isNaN(amount) ? 0 : amount);
    }, 0), [userBookings]);

  const completedCount = useMemo(() => userBookings.filter((b) => b.status === "completed").length, [userBookings]);
  const activeCount = useMemo(() => userBookings.filter(
    (b) => b.status === "pending" || b.status === "confirmed" || b.status === "in-progress"
  ).length, [userBookings]);
  const cancelledCount = useMemo(() => userBookings.filter((b) => b.status === "cancelled").length, [userBookings]);

  if (!selectedUser) return null;

  const handleCopy = (text, type) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    if (type === "id") {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } else if (type === "phone") {
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    }
  };

  return (
    <Drawer isOpen={isOpen} placement="right" onClose={onClose} size="lg">
      <DrawerOverlay bg="blackAlpha.600" />
      <DrawerContent maxW={{ base: "100%", md: "640px", lg: "700px" }} bg="gray.50" overflowX="hidden" willChange="transform">
        <DrawerCloseButton zIndex="10" color="white" top={4} right={4} />

        {/* ==================== DRAWER HEADER ==================== */}
        <DrawerHeader p={0} bg="gray.900" color="white" borderBottom="1px solid" borderColor="gray.800">
          <Box p={6} pb={5}>
            <Flex justify="space-between" align="flex-start" gap={4}>
              <Flex gap={4} align="center" flex="1" minW={0}>
                <Avatar
                  size="xl"
                  name={userName}
                  src={selectedUser.profileImage}
                  border="3px solid"
                  borderColor={customColor}
                  shadow="lg"
                  bg="teal.700"
                />
                <Box minW={0} flex="1">
                  <HStack spacing={2} align="center" flexWrap="wrap">
                    <Heading size="md" color="white" isTruncated maxW="320px">
                      {userName}
                    </Heading>
                    <StatusBadge
                      colorScheme={selectedUser.status?.toLowerCase() === "active" ? "green" : "red"}
                      label={selectedUser.status || "Active"}
                      variant="subtle"
                      showDot
                    />
                  </HStack>

                  <HStack spacing={3} mt={1.5} fontSize="xs" color="gray.300" flexWrap="wrap">
                    <Flex align="center" gap={1}>
                      <FaPhoneAlt size="11px" color="#38bdf8" />
                      <Text fontFamily="mono">{userPhone}</Text>
                      {userPhone !== "-" && (
                        <Tooltip label={copiedPhone ? "Copied!" : "Copy mobile number"} fontSize="2xs">
                          <IconButton
                            aria-label="Copy phone"
                            icon={copiedPhone ? <FaCheck /> : <FaCopy />}
                            size="xs"
                            variant="ghost"
                            color="gray.500"
                            _hover={{ color: "white" }}
                            h="18px"
                            minW="18px"
                            onClick={() => handleCopy(userPhone, "phone")}
                          />
                        </Tooltip>
                      )}
                    </Flex>
                    <Text color="gray.600">•</Text>
                    <Flex align="center" gap={1}>
                      <FaEnvelope size="11px" color="#fbbf24" />
                      <Text isTruncated maxW="190px">{userEmail}</Text>
                    </Flex>
                  </HStack>

                  <HStack spacing={2} mt={2.5}>
                    <Tooltip label={copiedId ? "Copied!" : "Copy full user ID"} fontSize="2xs">
                      <Badge
                        fontFamily="mono"
                        fontSize="2xs"
                        px={2}
                        py={0.5}
                        borderRadius="md"
                        bg="gray.800"
                        color="teal.600"
                        cursor="pointer"
                        border="1px solid"
                        borderColor="teal.500"
                        onClick={() => handleCopy(userId, "id")}
                        display="inline-flex"
                        alignItems="center"
                        gap={1}
                      >
                        <Text as="span">ID: #{shortId}</Text>
                        <Icon as={copiedId ? FaCheck : FaCopy} boxSize={2.5} />
                      </Badge>
                    </Tooltip>
                    <Badge colorScheme="blue" variant="subtle" fontSize="2xs" px={2} py={0.5} borderRadius="md">
                      {selectedUser.role || "Customer"}
                    </Badge>
                  </HStack>
                </Box>
              </Flex>
            </Flex>
          </Box>
        </DrawerHeader>

        {/* ==================== DRAWER BODY & TABS ==================== */}
        <DrawerBody p={0} overflowY="auto" overflowX="hidden">
          <Tabs
            colorScheme="teal"
            index={activeTab}
            onChange={(idx) => setActiveTab(idx)}
            isLazy
          >
            <TabList
              bg="white"
              px={4}
              borderBottom="1px solid"
              borderColor="gray.200"
              position="sticky"
              top={0}
              zIndex={5}
              overflowX="auto"
              overflowY="hidden"
              whiteSpace="nowrap"
              css={{
                scrollbarWidth: "none",
                msOverflowStyle: "none",
                "&::-webkit-scrollbar": { display: "none" },
              }}
            >
              <Tab fontWeight="bold" fontSize="xs" py={3} flexShrink={0}>
                <HStack spacing={1.5}>
                  <FaUsers size="12px" />
                  <Text>Overview</Text>
                </HStack>
              </Tab>
              <Tab fontWeight="bold" fontSize="xs" py={3} flexShrink={0}>
                <HStack spacing={1.5}>
                  <FaCalendarCheck size="12px" />
                  <Text>Bookings ({userBookings.length})</Text>
                </HStack>
              </Tab>
              <Tab fontWeight="bold" fontSize="xs" py={3} flexShrink={0}>
                <HStack spacing={1.5}>
                  <FaExclamationTriangle size="12px" />
                  <Text>Complaints &amp; refunds</Text>
                </HStack>
              </Tab>
              <Tab fontWeight="bold" fontSize="xs" py={3} flexShrink={0}>
                <HStack spacing={1.5}>
                  <FaBan size="12px" />
                  <Text>Cancellations</Text>
                </HStack>
              </Tab>
              <Tab fontWeight="bold" fontSize="xs" py={3} flexShrink={0}>
                <HStack spacing={1.5}>
                  <FaGift size="12px" />
                  <Text>Rewards</Text>
                </HStack>
              </Tab>
              <Tab fontWeight="bold" fontSize="xs" py={3} flexShrink={0}>
                <HStack spacing={1.5}>
                  <FaStar size="12px" />
                  <Text>Ratings</Text>
                </HStack>
              </Tab>
            </TabList>

            <TabPanels p={5}>
              {/* ==================== TAB 1: OVERVIEW ==================== */}
              <TabPanel p={0}>
                <OverviewTab
                  selectedUser={selectedUser}
                  userId={userId}
                  userName={userName}
                  userPhone={userPhone}
                  userEmail={userEmail}
                  userBookings={userBookings}
                  totalPaidAmount={totalPaidAmount}
                  copiedPhone={copiedPhone}
                  onCopyPhone={(phone) => handleCopy(phone, "phone")}
                  onSelectTab={setActiveTab}
                />
              </TabPanel>

              {/* ==================== TAB 2: BOOKINGS ==================== */}
              <TabPanel p={0}>
                <VStack spacing={4} align="stretch">
                  {/* Summary Metric Ribbon */}
                  <SimpleGrid columns={{ base: 2, sm: 4 }} spacing={2.5}>
                    <Box p={3} bg="white" borderRadius="lg" border="1px solid" borderColor="gray.200" textAlign="center">
                      <Text fontSize="2xs" color="gray.500" fontWeight="bold">TOTAL</Text>
                      <Text fontSize="xl" fontWeight="black" color="gray.800">{userBookings.length}</Text>
                    </Box>
                    <Box p={3} bg="white" borderRadius="lg" border="1px solid" borderColor="gray.200" textAlign="center">
                      <Text fontSize="2xs" color="blue.600" fontWeight="bold">ACTIVE</Text>
                      <Text fontSize="xl" fontWeight="black" color="blue.600">{activeCount}</Text>
                    </Box>
                    <Box p={3} bg="white" borderRadius="lg" border="1px solid" borderColor="gray.200" textAlign="center">
                      <Text fontSize="2xs" color="green.700" fontWeight="bold">COMPLETED</Text>
                      <Text fontSize="xl" fontWeight="black" color="green.700">{completedCount}</Text>
                    </Box>
                    <Box p={3} bg="white" borderRadius="lg" border="1px solid" borderColor="gray.200" textAlign="center">
                      <Text fontSize="2xs" color="red.600" fontWeight="bold">CANCELLED</Text>
                      <Text fontSize="xl" fontWeight="black" color="red.600">{cancelledCount}</Text>
                    </Box>
                  </SimpleGrid>

                  {/* Booking Item Cards */}
                  {userBookings.length > 0 ? (
                    <VStack spacing={3} align="stretch">
                      {userBookings.map((booking, idx) => {
                        const rawBookingId = booking._id || booking.id;
                        const bId = rawBookingId || `booking-${idx}`;
                        const serviceName =
                          booking.serviceName ||
                          booking.serviceId?.serviceName ||
                          booking.serviceId?.name ||
                          "Field Service";
                        const scheduledDate = booking.scheduledDate || booking.date;
                        const slot = booking.timeSlot || booking.slot || "Regular Slot";
                        const status = booking.status || "pending";

                        const techRecordId =
                          typeof booking.technicianId === "object" && booking.technicianId
                            ? booking.technicianId._id || booking.technicianId.id || ""
                            : typeof booking.technicianId === "string"
                            ? booking.technicianId
                            : "";
                        const techObj =
                          typeof booking.technicianId === "object" && booking.technicianId
                            ? booking.technicianId.userId || booking.technicianId
                            : null;
                        const techName = techObj
                          ? `${techObj.fname || techObj.firstName || ""} ${techObj.lname || techObj.lastName || ""}`.trim() || techObj.name
                          : booking.technicianName || null;
                        const techPhone = techObj?.mobileNumber || techObj?.phone || booking.technicianPhone || null;

                        return (
                          <Box
                            key={bId}
                            p={4}
                            bg="white"
                            borderRadius="xl"
                            border="1px solid"
                            borderColor="gray.200"
                            shadow="xs"
                            cursor={rawBookingId ? "pointer" : "default"}
                            _hover={rawBookingId ? { borderColor: "teal.400", shadow: "sm" } : undefined}
                            onClick={() => {
                              if (rawBookingId) navigate(bookingUrl(rawBookingId));
                            }}
                          >
                            <Flex justify="space-between" align="flex-start" mb={2}>
                              <Box>
                                <HStack spacing={2}>
                                  <RecordLink
                                    type="booking"
                                    id={rawBookingId}
                                    label={serviceName}
                                    fontWeight="bold"
                                    fontSize="sm"
                                  />
                                  <Badge fontFamily="mono" fontSize="3xs" px={1.5} py={0.5} borderRadius="md" colorScheme="gray">
                                    #{String(bId).slice(-6).toUpperCase()}
                                  </Badge>
                                </HStack>
                                <HStack spacing={2} fontSize="2xs" color="gray.500" mt={1}>
                                  <FaCalendarAlt size="10px" />
                                  <Text>
                                    {scheduledDate
                                      ? new Date(scheduledDate).toLocaleDateString("en-IN", {
                                          day: "numeric",
                                          month: "short",
                                          year: "numeric",
                                        })
                                      : "Date not specified"}{" "}
                                    • {slot}
                                  </Text>
                                </HStack>
                              </Box>
                              <StatusBadge
                                colorScheme={
                                  status === "completed"
                                    ? "green"
                                    : status === "cancelled"
                                    ? "red"
                                    : status === "in-progress"
                                    ? "purple"
                                    : "orange"
                                }
                                label={status}
                                variant="subtle"
                              />
                            </Flex>

                            <Divider my={2.5} borderColor="gray.100" />

                            <Box p={2.5} bg="gray.50" borderRadius="lg" fontSize="xs">
                              <Flex justify="space-between" align="center">
                                <Flex align="center" gap={2}>
                                  <Icon as={FaTools} color={techName ? "teal.500" : "gray.400"} boxSize={3} />
                                  {techName ? (
                                    <Text fontWeight="semibold" color="gray.800">
                                      Tech:{" "}
                                      <RecordLink
                                        type="technician"
                                        id={techRecordId}
                                        label={techName}
                                        fontWeight="semibold"
                                      />
                                    </Text>
                                  ) : (
                                    <Text fontWeight="semibold" color="gray.500">
                                      Technician: Unassigned / Pool
                                    </Text>
                                  )}
                                </Flex>
                                {techPhone && (
                                  <Text fontSize="2xs" color="gray.600" fontFamily="mono">
                                    {techPhone}
                                  </Text>
                                )}
                              </Flex>
                            </Box>

                            <Flex justify="space-between" align="center" mt={2.5} fontSize="2xs" color="gray.600">
                              <Text isTruncated maxW="280px">
                                {booking.address?.addressLine || booking.address?.city || "Customer Service Location"}
                              </Text>
                              <Text fontWeight="bold" fontSize="xs" color="teal.700">
                                ₹{Number(booking.paidAmount || booking.totalAmount || 0).toLocaleString("en-IN")}
                              </Text>
                            </Flex>
                          </Box>
                        );
                      })}
                    </VStack>
                  ) : (
                    <EmptyState
                      icon={FaCalendarAlt}
                      title="No Service Bookings"
                      description="This customer has not placed any service orders yet."
                    />
                  )}
                </VStack>
              </TabPanel>

              {/* ==================== TAB 3: COMPLAINTS & REFUNDS ==================== */}
              <TabPanel p={0}>
                <ComplaintsRefundsTab customerId={userId} />
              </TabPanel>

              {/* ==================== TAB 4: CANCELLATIONS ==================== */}
              <TabPanel p={0}>
                <CancellationsTab customerId={userId} />
              </TabPanel>

              {/* ==================== TAB 5: REWARDS ==================== */}
              <TabPanel p={0}>
                <RewardsTab customerId={userId} />
              </TabPanel>

              {/* ==================== TAB 6: RATINGS ==================== */}
              <TabPanel p={0}>
                <RatingsTab customerId={userId} />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </DrawerBody>

        {/* ==================== DRAWER FOOTER ==================== */}
        <DrawerFooter bg="white" borderTop="1px solid" borderColor="gray.200" px={6} py={3}>
          <Flex justify="space-between" align="center" w="100%">
            {isOwner ? (
              <HStack spacing={2}>
                <Button
                  size="sm"
                  variant="outline"
                  colorScheme="red"
                  leftIcon={<FaTrash />}
                  onClick={() => {
                    onClose();
                    if (onDeleteClick) onDeleteClick(selectedUser);
                  }}
                >
                  Delete Account
                </Button>
                {onToggleBlock && (
                  <Button
                    size="sm"
                    variant="outline"
                    colorScheme={selectedUser.status === "Blocked" ? "teal" : "orange"}
                    onClick={() => onToggleBlock(selectedUser)}
                  >
                    {selectedUser.status === "Blocked" ? "Unblock Customer" : "Block Customer"}
                  </Button>
                )}
              </HStack>
            ) : (
              <Box />
            )}
            <Button size="sm" onClick={onClose} px={6} colorScheme="teal">
              Done
            </Button>
          </Flex>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
