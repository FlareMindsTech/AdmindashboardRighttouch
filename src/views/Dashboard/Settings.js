import React, { useMemo, useState } from "react";
import CompanySettingsCard from "views/Dashboard/CompanySettingsCard";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Checkbox,
  CheckboxGroup,
  Divider,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Heading,
  HStack,
  Icon,
  IconButton,
  Input,
  InputGroup,
  InputRightElement,
  Radio,
  RadioGroup,
  SimpleGrid,
  Stack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import {
  MdAdminPanelSettings,
  MdDownload,
  MdLock,
  MdSecurity,
  MdSettings,
  MdShield,
  MdStorage,
  MdSupportAgent,
  MdVisibility,
  MdVisibilityOff,
} from "react-icons/md";
import { AppModal, PageHeader, SectionCard } from "components/common";
import { useAppToast } from "components/feedback";
import { downloadDatabaseZip } from "api/settings";
import { useAppSelector } from "store/hooks";
import { selectIsOwner } from "store/slices/authSlice";

const DATASET_GROUPS = [
  {
    title: "Users & Technicians",
    items: [
      { value: "users", label: "Users (safe profile fields)" },
      { value: "addresses", label: "Customer Addresses" },
      { value: "technicians", label: "Technicians" },
      { value: "technician_kyc", label: "Technician KYC" },
      { value: "technician_skill_requests", label: "Skill Requests" },
      { value: "technician_district_permissions", label: "District Permissions" },
    ],
  },
  {
    title: "Services, Zones & Products",
    items: [
      { value: "categories", label: "Categories" },
      { value: "services", label: "Services" },
      { value: "service_availability", label: "Service Availability" },
      { value: "service_commission_rules", label: "Commission Rules" },
      { value: "operational_cities", label: "Operational Districts" },
      { value: "city_zones", label: "City Micro-Zones" },
      { value: "zone_service_mappings", label: "Zone Service Mappings" },
      { value: "products", label: "Products" },
      { value: "product_quote_requests", label: "Quote Requests" },
      { value: "quotations", label: "Quotations" },
      { value: "carts", label: "Carts" },
    ],
  },
  {
    title: "Bookings & Technician Acceptance",
    items: [
      { value: "service_bookings", label: "Service Bookings" },
      { value: "technician_broadcasts", label: "Technician Broadcasts" },
      { value: "technician_booking_offers", label: "Technician Booking Offers" },
      { value: "product_bookings", label: "Product Bookings" },
    ],
  },
  {
    title: "Money Transfers, Payouts & Refunds",
    items: [
      { value: "payments", label: "Payments" },
      { value: "payment_attempts", label: "Payment Attempts" },
      { value: "payment_events", label: "Payment Events" },
      { value: "withdrawal_requests", label: "Withdrawal Requests" },
      { value: "wallet_transactions", label: "Wallet Transactions" },
      { value: "platform_ledger_entries", label: "Platform Ledger Entries" },
      { value: "technician_penalties", label: "Technician Penalties" },
      { value: "refunds", label: "Refunds" },
      { value: "customer_refund_payouts", label: "Customer Refund Payouts" },
      { value: "receipts", label: "Receipts" },
      { value: "credit_notes", label: "Credit Notes" },
      { value: "chargebacks", label: "Chargebacks" },
    ],
  },
  {
    title: "Feedback & Audit",
    items: [
      { value: "ratings", label: "Ratings & Reviews" },
      { value: "reports", label: "Complaints & Reports" },
      { value: "audit_logs", label: "Audit Logs" },
    ],
  },
];

const ALL_DATASET_KEYS = DATASET_GROUPS.flatMap((group) =>
  group.items.map((item) => item.value)
);

export default function Settings() {
  const isOwner = useAppSelector(selectIsOwner);
  const toast = useAppToast();

  const [exportScope, setExportScope] = useState("all");
  const [selectedDatasets, setSelectedDatasets] = useState(ALL_DATASET_KEYS);

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [modalError, setModalError] = useState("");

  const activeCount = useMemo(
    () => (exportScope === "all" ? ALL_DATASET_KEYS.length : selectedDatasets.length),
    [exportScope, selectedDatasets]
  );

  if (!isOwner) {
    return (
      <Box pb={8}>
        <PageHeader
          title="Settings"
          subtitle="Platform configuration and Owner-only system tools"
        />
        <Alert status="warning" borderRadius="12px">
          <AlertIcon />
          Only the Owner account can access system settings and full database exports.
        </Alert>
      </Box>
    );
  }

  const openConfirmModal = () => {
    if (exportScope === "custom" && selectedDatasets.length === 0) {
      toast.warning("Select at least one dataset table to export.", {
        title: "No datasets selected",
      });
      return;
    }
    setPassword("");
    setShowPassword(false);
    setModalError("");
    setIsPasswordModalOpen(true);
  };

  const closeConfirmModal = () => {
    if (downloading) return;
    setIsPasswordModalOpen(false);
    setPassword("");
    setModalError("");
  };

  const handleConfirmDownload = async (event) => {
    if (event) event.preventDefault();
    if (!password) {
      setModalError("Password is required to download the database");
      return;
    }

    setDownloading(true);
    setModalError("");
    try {
      const result = await downloadDatabaseZip({
        password,
        datasets: exportScope === "custom" ? selectedDatasets : undefined,
      });
      setIsPasswordModalOpen(false);
      setPassword("");
      toast.success(`Downloaded ${result.filename}`, {
        title: "Database ZIP ready",
      });
    } catch (err) {
      setModalError(err?.message || "Failed to export database");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Box pb={8}>
      <PageHeader
        title="Settings"
        subtitle="System backup, full database export, and Owner configuration tools"
      />
      <CompanySettingsCard />

      <SimpleGrid columns={{ base: 1, lg: 3 }} spacing={6} alignItems="start">
        <SectionCard gridColumn={{ base: "auto", lg: "span 2" }} p={{ base: 4, md: 6 }}>
          <VStack align="stretch" spacing={5}>
            <Flex
              justify="space-between"
              align={{ base: "flex-start", sm: "center" }}
              gap={4}
              wrap="wrap"
            >
              <HStack spacing={3}>
                <Flex
                  w="42px"
                  h="42px"
                  borderRadius="12px"
                  bg="teal.50"
                  color="#0F766E"
                  align="center"
                  justify="center"
                  flexShrink={0}
                >
                  <Icon as={MdStorage} boxSize={5} />
                </Flex>
                <Box>
                  <HStack spacing={2}>
                    <Heading size="sm" color="gray.800">
                      Database Download (ZIP)
                    </Heading>
                    <Badge colorScheme="purple" borderRadius="full" px={2} fontSize="2xs">
                      Owner Only
                    </Badge>
                  </HStack>
                  <Text fontSize="xs" color="gray.500" mt={0.5}>
                    Exports clean CSV files for every collection plus a manifest.json snapshot.
                  </Text>
                </Box>
              </HStack>

              <Button
                colorScheme="teal"
                size="sm"
                leftIcon={<MdDownload size={16} />}
                onClick={openConfirmModal}
                borderRadius="8px"
                fontWeight="700"
              >
                Download Database
              </Button>
            </Flex>

            <Alert status="info" borderRadius="10px" fontSize="xs">
              <AlertIcon />
              Owner password confirmation is required for every backup. Sensitive credential hashes
              and lockout fields are automatically excluded from users.csv. Rate limited to 10
              exports per 15 minutes.
            </Alert>

            <Box>
              <FormLabel fontSize="xs" fontWeight="700" color="gray.700" mb={2}>
                Export Scope
              </FormLabel>
              <RadioGroup value={exportScope} onChange={setExportScope}>
                <Stack direction={{ base: "column", sm: "row" }} spacing={5}>
                  <Radio value="all" colorScheme="teal" size="sm">
                    <Text fontSize="sm" fontWeight="600">
                      Full Database ({ALL_DATASET_KEYS.length} CSVs + manifest.json)
                    </Text>
                  </Radio>
                  <Radio value="custom" colorScheme="teal" size="sm">
                    <Text fontSize="sm" fontWeight="600">
                      Select Specific Tables ({selectedDatasets.length} selected)
                    </Text>
                  </Radio>
                </Stack>
              </RadioGroup>
            </Box>

            {exportScope === "custom" ? (
              <Box
                p={4}
                borderRadius="12px"
                border="1px solid"
                borderColor="gray.200"
                bg="gray.50"
              >
                <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
                  <Text fontSize="xs" fontWeight="700" color="gray.700">
                    Choose datasets to include in the ZIP archive
                  </Text>
                  <HStack spacing={2}>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setSelectedDatasets(ALL_DATASET_KEYS)}
                    >
                      Select all
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setSelectedDatasets([])}
                    >
                      Clear all
                    </Button>
                  </HStack>
                </Flex>

                <CheckboxGroup
                  colorScheme="teal"
                  value={selectedDatasets}
                  onChange={(vals) => setSelectedDatasets(vals)}
                >
                  <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                    {DATASET_GROUPS.map((group) => (
                      <Box
                        key={group.title}
                        p={3}
                        bg="white"
                        borderRadius="10px"
                        border="1px solid"
                        borderColor="gray.200"
                      >
                        <Text
                          fontSize="11px"
                          fontWeight="800"
                          color="#0F766E"
                          textTransform="uppercase"
                          letterSpacing="0.04em"
                          mb={2}
                        >
                          {group.title}
                        </Text>
                        <VStack align="flex-start" spacing={1.5}>
                          {group.items.map((item) => (
                            <Checkbox key={item.value} value={item.value} size="sm">
                              <Text fontSize="xs" color="gray.700">
                                {item.label}
                              </Text>
                            </Checkbox>
                          ))}
                        </VStack>
                      </Box>
                    ))}
                  </SimpleGrid>
                </CheckboxGroup>
              </Box>
            ) : (
              <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
                {DATASET_GROUPS.map((group) => (
                  <Box
                    key={group.title}
                    p={3.5}
                    borderRadius="10px"
                    border="1px solid"
                    borderColor="gray.200"
                    bg="gray.50"
                  >
                    <HStack justify="space-between" mb={1}>
                      <Text fontSize="xs" fontWeight="700" color="gray.800">
                        {group.title}
                      </Text>
                      <Badge colorScheme="teal" variant="subtle" borderRadius="full" fontSize="2xs">
                        {group.items.length} CSVs
                      </Badge>
                    </HStack>
                    <Text fontSize="11px" color="gray.600" noOfLines={2}>
                      {group.items.map((item) => item.label).join(", ")}
                    </Text>
                  </Box>
                ))}
              </SimpleGrid>
            )}

            <Divider />

            <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
              <HStack spacing={2} color="gray.500" fontSize="xs">
                <Icon as={MdSecurity} color="teal.600" />
                <Text>
                  Ready to archive {activeCount} CSV {activeCount === 1 ? "table" : "tables"} +{" "}
                  <code>manifest.json</code>
                </Text>
              </HStack>
              <Button
                colorScheme="teal"
                size="sm"
                leftIcon={<MdDownload size={16} />}
                onClick={openConfirmModal}
                isDisabled={exportScope === "custom" && selectedDatasets.length === 0}
              >
                Download Database ZIP
              </Button>
            </Flex>
          </VStack>
        </SectionCard>

        <SectionCard p={{ base: 4, md: 6 }}>
          <VStack align="stretch" spacing={3}>
            <HStack spacing={2}>
              <Icon as={MdSettings} color="#0F766E" boxSize={5} />
              <Text fontSize="xs" fontWeight="800" color="gray.600" textTransform="uppercase">
                Related Settings &amp; Access
              </Text>
            </HStack>
            <Button
              as={RouterLink}
              to="/owner/permissions"
              variant="outline"
              size="sm"
              justifyContent="flex-start"
              leftIcon={<MdAdminPanelSettings size={16} color="#0F766E" />}
            >
              Admin Permissions
            </Button>
            <Button
              as={RouterLink}
              to="/owner/credentials"
              variant="outline"
              size="sm"
              justifyContent="flex-start"
              leftIcon={<MdShield size={16} color="#0F766E" />}
            >
              Credentials Management
            </Button>
            <Button
              as={RouterLink}
              to="/owner/support-contacts"
              variant="outline"
              size="sm"
              justifyContent="flex-start"
              leftIcon={<MdSupportAgent size={16} color="#0F766E" />}
            >
              Support Contacts
            </Button>
          </VStack>
        </SectionCard>
      </SimpleGrid>

      <AppModal
        isOpen={isPasswordModalOpen}
        onClose={closeConfirmModal}
        title="Confirm Owner Password"
        subtitle="Verify your Owner login password to stream the full database archive"
        icon={MdLock}
        closeOnOverlayClick={!downloading}
        footer={
          <HStack spacing={2} justify="flex-end" w="100%">
            <Button
              size="sm"
              variant="outline"
              onClick={closeConfirmModal}
              isDisabled={downloading}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              colorScheme="teal"
              leftIcon={<MdDownload size={16} />}
              isLoading={downloading}
              loadingText="Preparing ZIP export..."
              isDisabled={downloading || !password}
              onClick={handleConfirmDownload}
            >
              Confirm &amp; Download
            </Button>
          </HStack>
        }
      >
        <Box as="form" onSubmit={handleConfirmDownload}>
          <VStack align="stretch" spacing={4}>
            <Text fontSize="xs" color="gray.600">
              Archive scope:{" "}
              <strong>
                {exportScope === "all"
                  ? "Full Database (36 CSVs + manifest.json)"
                  : `${selectedDatasets.length} selected table(s) + manifest.json`}
              </strong>
            </Text>

            {modalError ? (
              <Alert status="error" borderRadius="10px" fontSize="xs">
                <AlertIcon />
                {modalError}
              </Alert>
            ) : null}

            <FormControl isRequired>
              <FormLabel fontSize="xs" fontWeight="700">
                Owner Login Password
              </FormLabel>
              <InputGroup size="md">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (modalError) setModalError("");
                  }}
                  placeholder="Enter your Owner password"
                  autoComplete="current-password"
                  autoFocus
                  isDisabled={downloading}
                  aria-label="Owner Login Password"
                />
                <InputRightElement>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    icon={showPassword ? <MdVisibilityOff /> : <MdVisibility />}
                    onClick={() => setShowPassword((prev) => !prev)}
                    isDisabled={downloading}
                  />
                </InputRightElement>
              </InputGroup>
              <FormHelperText fontSize="11px">
                Your password is verified on the server and never stored in browser history.
              </FormHelperText>
            </FormControl>
          </VStack>
        </Box>
      </AppModal>
    </Box>
  );
}
