import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Divider,
  FormControl,
  FormLabel,
  Heading,
  Image,
  Input,
  SimpleGrid,
  Switch,
  Text,
  useToast,
} from "@chakra-ui/react";
import axiosInstance from "views/utils/axiosInstance";

export default function CompanySettingsCard() {
  const toast = useToast();
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [savingReminders, setSavingReminders] = useState(false);
  const [savingEcommerce, setSavingEcommerce] = useState(false);

  const [invoice, setInvoice] = useState({
    brandName: "RightTouch",
    legalName: "RightTouch Services Private Limited",
    tagline: "",
    gstin: "",
    logoUrl: "",
    address: "",
    supportEmail: "support@righttouchservice.com",
    serviceSacCode: "998311",
    productSacCode: "9971",
  });

  const [reminders, setReminders] = useState({
    scheduledReminderMinutes: 60,
    scheduledReminderWindowMinutes: 10,
    travelOpenMinutes: 35,
    paymentReminderIntervalHours: 6,
    enableCustomerReminder: true,
    enableTechnicianReminder: true,
  });

  const [ecommerce, setEcommerce] = useState({
    maxDeliveryDays: 7,
    defaultDeliveryDays: 5,
    defaultCodAdvancePercent: 10,
    codEnabledGlobally: true,
    defaultDeliveryFeePaise: 0,
    freeDeliveryAbovePaise: 0,
  });

  useEffect(() => {
    const loadAll = async () => {
      try {
        const [invRes, remRes, ecoRes] = await Promise.all([
          axiosInstance.get("/api/config/company-invoice-profile"),
          axiosInstance.get("/api/config/reminders"),
          axiosInstance.get("/api/config/ecommerce"),
        ]);
        if (invRes.data?.result) setInvoice((prev) => ({ ...prev, ...invRes.data.result }));
        if (remRes.data?.result) setReminders((prev) => ({ ...prev, ...remRes.data.result }));
        if (ecoRes.data?.result) setEcommerce((prev) => ({ ...prev, ...ecoRes.data.result }));
      } catch (err) {
        // Keep defaults if config endpoints are not yet reachable
      }
    };
    loadAll();
  }, []);

  const saveInvoice = async () => {
    setSavingInvoice(true);
    try {
      await axiosInstance.put("/api/config/company-invoice-profile", invoice);
      toast({ title: "Invoice branding & GSTIN saved", status: "success", duration: 3000 });
    } catch (err) {
      toast({
        title: "Failed to save invoice profile",
        description: err?.response?.data?.message || err.message,
        status: "error",
      });
    } finally {
      setSavingInvoice(false);
    }
  };

  const saveReminders = async () => {
    setSavingReminders(true);
    try {
      await axiosInstance.put("/api/config/reminders", reminders);
      toast({ title: "Reminder settings saved", status: "success", duration: 3000 });
    } catch (err) {
      toast({
        title: "Failed to save reminder settings",
        description: err?.response?.data?.message || err.message,
        status: "error",
      });
    } finally {
      setSavingReminders(false);
    }
  };

  const saveEcommerce = async () => {
    setSavingEcommerce(true);
    try {
      await axiosInstance.put("/api/config/ecommerce", ecommerce);
      toast({ title: "E-commerce & COD settings saved", status: "success", duration: 3000 });
    } catch (err) {
      toast({
        title: "Failed to save e-commerce settings",
        description: err?.response?.data?.message || err.message,
        status: "error",
      });
    } finally {
      setSavingEcommerce(false);
    }
  };

  return (
    <Box mt={6}>
      {/* Company Invoice Branding & GSTIN */}
      <Box bg="white" boxShadow="sm" borderRadius="xl" p={5} mb={6}>
        <Box mb={4}>
          <Heading size="sm">Company & Invoice Branding (Dynamic GSTIN & Logo)</Heading>
          <Text fontSize="xs" color="gray.500">
            Shown live on Customer Tax Invoices and PDF Receipts.
          </Text>
        </Box>
        <Box>
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
            <FormControl>
              <FormLabel fontSize="sm">Brand Name</FormLabel>
              <Input
                value={invoice.brandName}
                onChange={(e) => setInvoice({ ...invoice, brandName: e.target.value })}
                placeholder="e.g. RightTouch / Yes Yes"
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Legal Entity Name</FormLabel>
              <Input
                value={invoice.legalName}
                onChange={(e) => setInvoice({ ...invoice, legalName: e.target.value })}
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">GST Number (GSTIN)</FormLabel>
              <Input
                value={invoice.gstin}
                onChange={(e) => setInvoice({ ...invoice, gstin: e.target.value.toUpperCase() })}
                placeholder="e.g. 33AABCR1234F1Z5"
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Support Email</FormLabel>
              <Input
                value={invoice.supportEmail}
                onChange={(e) => setInvoice({ ...invoice, supportEmail: e.target.value })}
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Company Logo URL (PNG/JPG)</FormLabel>
              <Input
                value={invoice.logoUrl}
                onChange={(e) => setInvoice({ ...invoice, logoUrl: e.target.value })}
                placeholder="https://..."
              />
              {invoice.logoUrl ? (
                <Image
                  src={invoice.logoUrl}
                  alt="Company logo preview"
                  maxH="48px"
                  mt={2}
                  objectFit="contain"
                />
              ) : null}
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Registered Office Address</FormLabel>
              <Input
                value={invoice.address}
                onChange={(e) => setInvoice({ ...invoice, address: e.target.value })}
              />
            </FormControl>
          </SimpleGrid>
          <Button mt={4} colorScheme="teal" size="sm" isLoading={savingInvoice} onClick={saveInvoice}>
            Save Invoice Branding
          </Button>
        </Box>
      </Box>

      {/* Dynamic Notification & Reminder Timings */}
      <Box bg="white" boxShadow="sm" borderRadius="xl" p={5} mb={6}>
        <Box mb={4}>
          <Heading size="sm">Booking Reminders & Travel Window</Heading>
          <Text fontSize="xs" color="gray.500">
            Controls automatic push reminders sent to both Customers and Technicians.
          </Text>
        </Box>
        <Box>
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
            <FormControl>
              <FormLabel fontSize="sm">Scheduled Reminder (mins before)</FormLabel>
              <Input
                type="number"
                value={reminders.scheduledReminderMinutes}
                onChange={(e) =>
                  setReminders({ ...reminders, scheduledReminderMinutes: Number(e.target.value) })
                }
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Travel Opens (mins before slot)</FormLabel>
              <Input
                type="number"
                value={reminders.travelOpenMinutes}
                onChange={(e) =>
                  setReminders({ ...reminders, travelOpenMinutes: Number(e.target.value) })
                }
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Payment Reminder Interval (hrs)</FormLabel>
              <Input
                type="number"
                value={reminders.paymentReminderIntervalHours}
                onChange={(e) =>
                  setReminders({ ...reminders, paymentReminderIntervalHours: Number(e.target.value) })
                }
              />
            </FormControl>
          </SimpleGrid>
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4} mt={4}>
            <FormControl display="flex" alignItems="center">
              <FormLabel fontSize="sm" mb="0">
                Notify Customer 1 Hour Before
              </FormLabel>
              <Switch
                colorScheme="teal"
                isChecked={reminders.enableCustomerReminder}
                onChange={(e) =>
                  setReminders({ ...reminders, enableCustomerReminder: e.target.checked })
                }
              />
            </FormControl>
            <FormControl display="flex" alignItems="center">
              <FormLabel fontSize="sm" mb="0">
                Notify Technician 1 Hour Before
              </FormLabel>
              <Switch
                colorScheme="teal"
                isChecked={reminders.enableTechnicianReminder}
                onChange={(e) =>
                  setReminders({ ...reminders, enableTechnicianReminder: e.target.checked })
                }
              />
            </FormControl>
          </SimpleGrid>
          <Button mt={4} colorScheme="teal" size="sm" isLoading={savingReminders} onClick={saveReminders}>
            Save Reminder Rules
          </Button>
        </Box>
      </Box>

      {/* Dynamic E-Commerce & COD Rules */}
      <Box bg="white" boxShadow="sm" borderRadius="xl" p={5}>
        <Box mb={4}>
          <Heading size="sm">Product Store & COD Defaults</Heading>
          <Text fontSize="xs" color="gray.500">
            Applies to Direct Shopping products (Project Quote products remain separate).
          </Text>
        </Box>
        <Box>
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
            <FormControl>
              <FormLabel fontSize="sm">Max Delivery Window (days)</FormLabel>
              <Input
                type="number"
                value={ecommerce.maxDeliveryDays}
                onChange={(e) =>
                  setEcommerce({ ...ecommerce, maxDeliveryDays: Number(e.target.value) })
                }
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Default Delivery Estimate (days)</FormLabel>
              <Input
                type="number"
                value={ecommerce.defaultDeliveryDays}
                onChange={(e) =>
                  setEcommerce({ ...ecommerce, defaultDeliveryDays: Number(e.target.value) })
                }
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Default COD Advance (%)</FormLabel>
              <Input
                type="number"
                value={ecommerce.defaultCodAdvancePercent}
                onChange={(e) =>
                  setEcommerce({ ...ecommerce, defaultCodAdvancePercent: Number(e.target.value) })
                }
              />
            </FormControl>
          </SimpleGrid>
          <Divider my={4} />
          <FormControl display="flex" alignItems="center">
            <FormLabel fontSize="sm" mb="0">
              Enable Cash on Delivery (COD) Globally
            </FormLabel>
            <Switch
              colorScheme="teal"
              isChecked={ecommerce.codEnabledGlobally}
              onChange={(e) =>
                setEcommerce({ ...ecommerce, codEnabledGlobally: e.target.checked })
              }
            />
          </FormControl>
          <Button mt={4} colorScheme="teal" size="sm" isLoading={savingEcommerce} onClick={saveEcommerce}>
            Save Store Defaults
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
