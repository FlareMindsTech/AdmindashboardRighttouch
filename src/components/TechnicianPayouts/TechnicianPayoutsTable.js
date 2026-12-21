import React from "react";
import { useAppToast, ErrorState } from "components/feedback";
import {
  Portal,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Box,
  Text,
  Badge,
  HStack,
  VStack,
  IconButton,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Button,
  Skeleton,
  Center,
  Icon,
  Tooltip,
  useColorMode,
  Flex,
  Select,
  Avatar,
} from "@chakra-ui/react";
import {
  FaEllipsisV,
  FaCheck,
  FaTimes,
  FaMoneyCheckAlt,
  FaEye,
  FaFileInvoice,
  FaCopy,
  FaUniversity,
  FaMobileAlt,
  FaUndoAlt,
  FaUserCog,
  FaSnowflake,
  FaShieldAlt,
} from "react-icons/fa";
import StatusBadge from "components/common/StatusBadge";
import RecordLink from "components/common/RecordLink";
import PayoutStatusBadge from "./PayoutStatusBadge";
import { formatInr } from "./FinancialBreakdown";
import { normalizeWithdrawal } from "./withdrawalNormalize";

export default function TechnicianPayoutsTable({
  withdrawals = [],
  loading = false,
  error = null,
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 25,
  isOwner = false,
  onPageChange,
  onLimitChange,
  onViewDetails,
  onViewReceipt,
  onRecordTransfer,
  onApprove,
  onReject,
  onCancel,
  onViewTechnician,
  onRevertPaid,
  onFreezeTechnician,
  onRetry,
  onOpenDirectPayout,
  onResetFilters,
}) {
  const toast = useAppToast();
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  const copyToClipboard = (text, label) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast({
      title: `${label} copied`,
      status: "info",
      duration: 2000,
      isClosable: true,
    });
  };

  const getTechName = (item) => {
    if (typeof item.technicianName === "string" && item.technicianName) return item.technicianName;
    const tech = item.technicianId || item.technician;
    if (tech && typeof tech === "object") {
      const user = tech.userId;
      if (user && typeof user === "object") {
        return `${user.fname || ""} ${user.lname || ""}`.trim() || user.mobileNumber || "Technician";
      }
      if (tech.fname) return `${tech.fname} ${tech.lname || ""}`.trim();
      if (tech.name) return tech.name;
    }
    return "Technician";
  };

  const getTechPhone = (item) => {
    const tech = item.technicianId || item.technician;
    if (tech && typeof tech === "object") {
      const user = tech.userId;
      if (user && typeof user === "object") return user.mobileNumber || "";
      if (tech.mobileNumber) return tech.mobileNumber;
    }
    return "";
  };

  const getBankDetails = (item) => {
    return (
      item?.bankDetails ||
      item?.technician?.bankDetails ||
      item?.technicianId?.bankDetails ||
      {}
    );
  };

  return (
    <Box
      overflowX="auto"
      borderRadius="16px"
      border="1px solid"
      borderColor={isDark ? "gray.700" : "gray.200"}
      boxShadow="sm"
    >
      <Table variant="simple" size="sm" bg={isDark ? "gray.850" : "white"}>
        <Thead bg={isDark ? "gray.800" : "gray.50"} borderBottom="2px solid" borderColor={isDark ? "gray.700" : "gray.200"}>
          <Tr>
            <Th py={4} fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.06em" color={isDark ? "gray.400" : "gray.600"}>
              <HStack spacing={1.5}>
                <Icon as={FaFileInvoice} color="teal.600" boxSize={3} />
                <Text>Withdrawal Info</Text>
              </HStack>
            </Th>
            <Th py={4} fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.06em" color={isDark ? "gray.400" : "gray.600"}>
              <HStack spacing={1.5}>
                <Icon as={FaMobileAlt} color="blue.600" boxSize={3} />
                <Text>Technician</Text>
              </HStack>
            </Th>
            <Th py={4} fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.06em" color={isDark ? "gray.400" : "gray.600"}>
              <HStack spacing={1.5}>
                <Icon as={FaMoneyCheckAlt} color="green.700" boxSize={3} />
                <Text>Net Payable</Text>
              </HStack>
            </Th>
            <Th py={4} fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.06em" color={isDark ? "gray.400" : "gray.600"}>
              <HStack spacing={1.5}>
                <Icon as={FaUniversity} color="purple.600" boxSize={3} />
                <Text>Beneficiary Bank / Account</Text>
              </HStack>
            </Th>
            <Th py={4} fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.06em" color={isDark ? "gray.400" : "gray.600"}>
              <HStack spacing={1.5}>
                <Icon as={FaShieldAlt} color="orange.700" boxSize={3} />
                <Text>Status & UTR</Text>
              </HStack>
            </Th>
            <Th py={4} fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.06em" textAlign="center" color={isDark ? "gray.400" : "gray.600"}>
              Quick Actions
            </Th>
          </Tr>
        </Thead>

        <Tbody>
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <Tr key={i}>
                <Td colSpan={6} py={4}>
                  <Skeleton height="36px" borderRadius="8px" />
                </Td>
              </Tr>
            ))
          ) : error ? (
            <Tr>
              <Td colSpan={6} py={10}>
                <ErrorState
                  error={error}
                  onRetry={onRetry}
                  retryLabel="Reload Withdrawals"
                />
              </Td>
            </Tr>
          ) : withdrawals.length === 0 ? (
            <Tr>
              <Td colSpan={6} py={16} textAlign="center">
                <Center>
                  <VStack spacing={4} maxW="460px">
                    <Flex
                      w="72px"
                      h="72px"
                      borderRadius="22px"
                      bg={isDark ? "teal.900" : "teal.50"}
                      color="teal.600"
                      align="center"
                      justify="center"
                      boxShadow="0 8px 24px rgba(0, 128, 128, 0.15)"
                      border="1.5px solid"
                      borderColor={isDark ? "teal.700" : "teal.200"}
                    >
                      <Icon as={FaMoneyCheckAlt} boxSize={8} />
                    </Flex>
                    <Box>
                      <Text fontSize="lg" fontWeight="900" color={isDark ? "white" : "gray.800"}>
                        No Withdrawal Requests In This View
                      </Text>
                      <Text fontSize="xs" color="gray.500" mt={1} lineHeight="1.6">
                        No transactions match the selected lifecycle stage or filters. You can initiate an admin-direct payout or clear your filters to view all records.
                      </Text>
                    </Box>
                    <HStack spacing={3} pt={2} flexWrap="wrap" justify="center">
                      {onOpenDirectPayout && (
                        <Button
                          size="sm"
                          colorScheme="teal"
                          leftIcon={<FaMoneyCheckAlt />}
                          onClick={onOpenDirectPayout}
                          fontWeight="700"
                          borderRadius="10px"
                        >
                          + Record Manual Payment
                        </Button>
                      )}
                      {onResetFilters && (
                        <Button
                          size="sm"
                          variant="outline"
                          borderRadius="10px"
                          onClick={onResetFilters}
                        >
                          View All Withdrawals
                        </Button>
                      )}
                      {onRetry && (
                        <Button
                          size="sm"
                          variant="ghost"
                          borderRadius="10px"
                          onClick={onRetry}
                        >
                          Refresh Desk
                        </Button>
                      )}
                    </HStack>
                  </VStack>
                </Center>
              </Td>
            </Tr>
          ) : (
            withdrawals.map((item) => {
              const id = String(item._id || item.withdrawalId || "");
              const status = String(item.status || "").toLowerCase().trim();
              const normalizedItem = normalizeWithdrawal(item);
              const grossPaise = normalizedItem.requestedAmountPaise;
              const netPaise = normalizedItem.netPayoutAmountPaise;
              const totalDeductionsPaise =
                (normalizedItem.commissionDeductionPaise || 0) +
                (normalizedItem.penaltyDeductionPaise || 0) +
                (normalizedItem.otherDeductionsPaise || 0);

              const techName = getTechName(item);
              const techPhone = getTechPhone(item);
              const techObj = item.technicianId || item.technician || {};
              const resolvedTechId =
                techObj._id ||
                techObj.id ||
                techObj.technicianId ||
                (typeof item.technicianId === "string" ? item.technicianId : null) ||
                (typeof item.technician === "string" ? item.technician : null);
              const isDualApproval = Boolean(
                item.requiresApproval ||
                item.requiresDualApproval ||
                (item.origin === "admin_direct" && (netPaise >= 1000000 || grossPaise >= 1000000))
              );
              const bank = getBankDetails(item);
              const rawAcc = String(bank?.accountNumber || item?.payoutDestination || "").replace(/\s/g, "");
              const maskedAcc = rawAcc.length >= 4 ? `••••${rawAcc.slice(-4)}` : rawAcc || "—";
              const bankName = bank?.bankName || "Bank Account";
              const ifscCode = bank?.ifscCode || "";
              const upiId = bank?.upiId || "";

                  const paymentRef = item.utr || item.payoutReference || item.payoutCode || "";
                  const isManualRecord = item.payoutProvider === "manual_record";
                  return (
                <Tr
                  key={id}
                  onClick={() => onViewDetails && onViewDetails(item)}
                  cursor="pointer"
                  _hover={{ bg: isDark ? "gray.800" : "teal.50" }}
                  transitionProperty="background-color"
                  transitionDuration="0.15s"
                >
                  {/* Withdrawal Info */}
                  <Td py={3}>
                    <VStack align="flex-start" spacing={1}>
                      <HStack spacing={1}>
                        <Text
                          fontSize="xs"
                          fontWeight="700"
                          fontFamily="mono"
                          color="teal.600"
                        >
                          #{id.length > 8 ? id.slice(-8) : id}
                        </Text>
                        <Tooltip label="Copy Payout ID" hasArrow placement="top">
                          <IconButton
                            aria-label="Copy ID"
                            icon={<FaCopy />}
                            size="xs"
                            variant="ghost"
                            color="gray.500"
                            _hover={{ color: "teal.600" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(id, "Payout ID");
                            }}
                          />
                        </Tooltip>
                      </HStack>

                      <HStack spacing={1.5} flexWrap="wrap">
                        <StatusBadge
                          colorScheme={isManualRecord ? "teal" : item.origin === "admin_direct" ? "purple" : "gray"}
                          variant="subtle"
                        >
                          {isManualRecord
                            ? "Manual Entry"
                            : item.origin === "admin_direct"
                            ? "Direct Dispatch"
                            : "Requested"}
                        </StatusBadge>
                        <Text fontSize="2xs" color="gray.500" whiteSpace="nowrap">
                          {(item.paidAt || item.createdAt)
                            ? new Date(item.paidAt || item.createdAt).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "N/A"}
                        </Text>
                      </HStack>
                    </VStack>
                  </Td>

                  {/* Technician */}
                  <Td py={3} onClick={(e) => e.stopPropagation()}>
                    <HStack spacing={2.5} align="center">
                      <Avatar
                        size="sm"
                        name={techName}
                        bg="teal.700"
                        color="white"
                        fontWeight="700"
                        fontSize="xs"
                      />
                      <Box minW={0}>
                        <HStack spacing={1.5} flexWrap="wrap">
                          <RecordLink
                            type="technician"
                            id={resolvedTechId}
                            label={techName}
                            fontSize="xs"
                            fontWeight="700"
                            noOfLines={1}
                          />
                          {onViewTechnician && (
                            <Button
                              size="xs"
                              variant="ghost"
                              colorScheme="teal"
                              h="20px"
                              px={1.5}
                              fontSize="2xs"
                              onClick={() => onViewTechnician(resolvedTechId, techObj)}
                            >
                              Wallet
                            </Button>
                          )}
                          {techObj.payoutBlocked && (
                            <StatusBadge
                              colorScheme="red"
                              variant="subtle"
                              minH="auto"
                              px={2}
                              py={0.5}
                            >
                              Frozen
                            </StatusBadge>
                          )}
                        </HStack>
                        {techPhone && (
                          <HStack spacing={1} color="gray.500" fontSize="2xs" mt={0.5}>
                            <Icon as={FaMobileAlt} boxSize={2.5} aria-hidden="true" />
                            <Text sx={{ fontVariantNumeric: "tabular-nums" }}>{techPhone}</Text>
                            <Tooltip label="Copy Phone Number" hasArrow>
                              <IconButton
                                size="xs"
                                icon={<FaCopy />}
                                variant="ghost"
                                aria-label="Copy phone number"
                                onClick={() => copyToClipboard(techPhone, "Mobile Number")}
                              />
                            </Tooltip>
                          </HStack>
                        )}
                      </Box>
                    </HStack>
                  </Td>

                  {/* Net Payable */}
                  <Td py={3}>
                    <VStack align="flex-start" spacing={0.5}>
                      <Badge
                        colorScheme="teal"
                        variant="solid"
                        bg="teal.600"
                        fontSize="xs"
                        fontWeight="800"
                        px={2.5}
                        py={0.5}
                        borderRadius="6px"
                        sx={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {formatInr(netPaise)}
                      </Badge>
                      <HStack spacing={1.5} fontSize="2xs" color="gray.500" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        <Text>Gross: {formatInr(grossPaise)}</Text>
                        {totalDeductionsPaise > 0 && (
                          <Text color="red.600" fontWeight="600">
                            • Ded: -{formatInr(totalDeductionsPaise)}
                          </Text>
                        )}
                      </HStack>
                    </VStack>
                  </Td>

                  {/* Beneficiary Bank / Account */}
                  <Td py={3}>
                    <VStack align="flex-start" spacing={0.5}>
                      <HStack spacing={1.5}>
                        <Icon as={FaUniversity} boxSize={3} color="blue.600" aria-hidden="true" />
                        <Text fontSize="xs" fontWeight="700" color={isDark ? "gray.200" : "gray.800"} noOfLines={1}>
                          {bankName}
                        </Text>
                        <Badge variant="outline" colorScheme="blue" fontSize="2xs" px={1.5} py={0} borderRadius="4px">
                          {item.payoutMode || "NEFT"}
                        </Badge>
                      </HStack>

                      <HStack spacing={1.5} fontSize="2xs">
                        <Text fontFamily="mono" color="gray.600" fontWeight="600">
                          {maskedAcc}
                        </Text>
                        {ifscCode && (
                          <Text fontFamily="mono" color="gray.500">
                            ({ifscCode})
                          </Text>
                        )}
                        {rawAcc && (
                          <Tooltip label="Copy Account Number" hasArrow>
                            <IconButton
                              size="xs"
                              icon={<FaCopy />}
                              variant="ghost"
                              aria-label="Copy account number"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyToClipboard(rawAcc, "Account Number");
                              }}
                            />
                          </Tooltip>
                        )}
                      </HStack>

                      {upiId && (
                        <Text fontSize="2xs" color="purple.600" fontFamily="mono" noOfLines={1}>
                          UPI: {upiId}
                        </Text>
                      )}
                    </VStack>
                  </Td>

                  {/* Status & UTR */}
                  <Td py={3}>
                    <VStack align="flex-start" spacing={1}>
                      <HStack spacing={1} flexWrap="wrap">
                        <PayoutStatusBadge status={status} size="sm" />
                      </HStack>
                      {paymentRef ? (
                        <HStack spacing={1}>
                          <Text fontSize="2xs" fontFamily="mono" color="green.700" fontWeight="700">
                            Ref: {paymentRef.length > 16 ? `${paymentRef.slice(0, 16)}…` : paymentRef}
                          </Text>
                          <Tooltip label="Copy Reference / UTR" hasArrow placement="top">
                            <IconButton
                              aria-label="Copy Reference or UTR"
                              icon={<FaCopy />}
                              size="xs"
                              variant="ghost"
                              color="green.700"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyToClipboard(paymentRef, "Reference / UTR");
                              }}
                            />
                          </Tooltip>
                        </HStack>
                      ) : status === "approved" ? (
                        <StatusBadge colorScheme="blue" variant="subtle">
                          Ready for Transfer
                        </StatusBadge>
                      ) : null}
                    </VStack>
                  </Td>

                  {/* Quick Action Buttons */}
                  <Td py={3} textAlign="center" onClick={(e) => e.stopPropagation()}>
                    <HStack spacing={1.5} justify="center">
                      {(status === "pending" || status === "requested") && (
                        <>
                          <Button
                            size="sm"
                            minH="34px"
                            px={3.5}
                            fontSize="xs"
                            colorScheme="blue"
                            bg="blue.600"
                            _hover={{ bg: "blue.700" }}
                            _active={{ bg: "blue.800" }}
                            leftIcon={<FaCheck />}
                            fontWeight="bold"
                            borderRadius="8px"
                            onClick={(e) => {
                              e.stopPropagation();
                              onApprove && onApprove(item);
                            }}
                          >
                            Approve
                          </Button>
                          <Tooltip label="Cancel & Refund Reserve" hasArrow>
                            <IconButton
                              size="sm"
                              minH="34px"
                              colorScheme="red"
                              variant="outline"
                              borderColor="red.200"
                              _hover={{ bg: "red.50" }}
                              icon={<FaTimes />}
                              aria-label="Cancel Request"
                              borderRadius="8px"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCancel && onCancel(item);
                              }}
                            />
                          </Tooltip>
                        </>
                      )}

                      {status === "approved" && (
                        <>
                          <Button
                            size="sm"
                            minH="34px"
                            px={3.5}
                            fontSize="xs"
                            colorScheme="teal"
                            bg="teal.600"
                            _hover={{ bg: "teal.700" }}
                            _active={{ bg: "teal.800" }}
                            leftIcon={<FaMoneyCheckAlt />}
                            fontWeight="bold"
                            borderRadius="8px"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRecordTransfer && onRecordTransfer(item);
                            }}
                          >
                            Complete Payout
                          </Button>
                          <Tooltip label="Cancel Payout & Refund Reserve" hasArrow>
                            <IconButton
                              size="sm"
                              minH="34px"
                              colorScheme="red"
                              variant="outline"
                              borderColor="red.200"
                              _hover={{ bg: "red.50" }}
                              icon={<FaTimes />}
                              aria-label="Cancel Payout"
                              borderRadius="8px"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCancel && onCancel(item);
                              }}
                            />
                          </Tooltip>
                        </>
                      )}

                      {/* Paid -> Quick Receipt Button */}
                      {status === "paid" && (
                        <Button
                          size="xs"
                          variant="outline"
                          colorScheme="teal"
                          borderColor="teal.300"
                          _hover={{ bg: "teal.50" }}
                          leftIcon={<FaFileInvoice />}
                          fontWeight="600"
                          borderRadius="8px"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewReceipt && onViewReceipt(item);
                          }}
                        >
                          Receipt
                        </Button>
                      )}

                      {/* Secondary Options Menu */}
                      <Menu placement="bottom-end">
                        <Tooltip label="More Options" hasArrow>
                          <MenuButton
                            as={IconButton}
                            icon={<FaEllipsisV />}
                            variant="ghost"
                            size="xs"
                            borderRadius="8px"
                            aria-label="More Options"
                          />
                        </Tooltip>
                        <Portal>
                        <MenuList fontSize="xs" shadow="xl" borderRadius="12px" py={1} minW="210px" zIndex={1400}>
                          <MenuItem icon={<FaEye />} onClick={() => onViewDetails && onViewDetails(item)}>
                            View Full Details Drawer
                          </MenuItem>
                          <MenuItem
                            icon={<FaUserCog color="#008080" />}
                            onClick={() => onViewTechnician && onViewTechnician(resolvedTechId, techObj)}
                          >
                            Technician Wallet & Profile
                          </MenuItem>
                          {status === "paid" && (
                            <MenuItem
                              icon={<FaFileInvoice color="teal" />}
                              onClick={() => onViewReceipt && onViewReceipt(item)}
                            >
                              View Official Receipt
                            </MenuItem>
                          )}
                          {status === "paid" && isOwner && (
                            <MenuItem
                              icon={<FaUndoAlt color="red" />}
                              color="red.600"
                              fontWeight="700"
                              onClick={() => onRevertPaid && onRevertPaid(item)}
                            >
                              Revert Paid (Owner Only)
                            </MenuItem>
                          )}
                          {status === "approved" && (
                            <MenuItem
                              icon={<FaMoneyCheckAlt color="teal" />}
                              color="teal.700"
                              fontWeight="700"
                              onClick={() => onRecordTransfer && onRecordTransfer(item)}
                            >
                              Record Bank Transfer (Mark Paid)
                            </MenuItem>
                          )}
                          {(status === "pending" || status === "requested") && (
                            <MenuItem
                              icon={<FaCheck color="green" />}
                              color="green.700"
                              fontWeight="600"
                              onClick={() => onApprove && onApprove(item)}
                            >
                              {isDualApproval ? "Approve High-Value Payout" : "Approve Request"}
                            </MenuItem>
                          )}
                          {(status === "pending" || status === "requested" || status === "approved") && (
                            <MenuItem
                              icon={<FaTimes color="red" />}
                              color="red.600"
                              onClick={() => onCancel && onCancel(item)}
                            >
                              {status === "approved" ? "Cancel Payout" : "Cancel Request"}
                            </MenuItem>
                          )}
                          <MenuItem
                            icon={<FaSnowflake color={techObj.payoutBlocked ? "green" : "red"} />}
                            onClick={() => onFreezeTechnician && onFreezeTechnician(techObj)}
                          >
                            {techObj.payoutBlocked ? "Unfreeze Technician Payouts" : "Freeze Technician Payouts"}
                          </MenuItem>
                          <MenuItem icon={<FaCopy />} onClick={() => copyToClipboard(id, "Withdrawal ID")}>
                            Copy Withdrawal ID
                          </MenuItem>
                        </MenuList>
                        </Portal>
                      </Menu>
                    </HStack>
                  </Td>
                </Tr>
                  );
                })
          )}
        </Tbody>
      </Table>

      {/* Pagination Bar */}
      {total > 0 && (
        <Flex
          px={5}
          py={3.5}
          align="center"
          justify="space-between"
          borderTop="1px solid"
          borderColor={isDark ? "gray.700" : "gray.200"}
          bg={isDark ? "gray.800" : "gray.50"}
          flexWrap="wrap"
          gap={3}
        >
          <HStack spacing={2} fontSize="xs" color="gray.500">
            <Text>
              Showing <strong>{withdrawals.length}</strong> of <strong>{total.toLocaleString()}</strong> total withdrawals
            </Text>
            <Text>•</Text>
            <HStack spacing={1}>
              <Text>Rows per page:</Text>
              <Select aria-label="Rows per page"
                size="xs"
                w="68px"
                borderRadius="6px"
                value={limit}
                onChange={(e) => onLimitChange && onLimitChange(Number(e.target.value))}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </Select>
            </HStack>
          </HStack>

          <HStack spacing={2}>
            <Button
              size="xs"
              variant="outline"
              isDisabled={page <= 1}
              onClick={() => onPageChange && onPageChange(page - 1)}
            >
              Previous
            </Button>
            <Text fontSize="xs" fontWeight="700" px={2} color={isDark ? "white" : "gray.700"}>
              Page {page} of {totalPages || 1}
            </Text>
            <Button
              size="xs"
              variant="outline"
              isDisabled={page >= totalPages}
              onClick={() => onPageChange && onPageChange(page + 1)}
            >
              Next
            </Button>
          </HStack>
        </Flex>
      )}
    </Box>
  );
}
