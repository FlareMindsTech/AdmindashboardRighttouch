import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Flex,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  HStack,
  Icon,
  Input,
  InputGroup,
  InputLeftAddon,
  SimpleGrid,
  Text,
  VStack,
} from "@chakra-ui/react";
import { MdEmail, MdPhone, MdSupportAgent } from "react-icons/md";
import { getSupportContacts, updateSupportContacts } from "api/settings";
import { PageHeader, SectionCard, LoadingState } from "components/common";
import { ErrorState, useAppToast } from "components/feedback";

// Same rules as the server (Utils/supportContacts.js).
const toTenDigits = (raw) => {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
};
const isValidPhone = (raw) => /^[1-9]\d{9}$/.test(toTenDigits(raw));
const isValidEmail = (raw) => {
  const email = String(raw || "").trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
};
const displayPhone = (raw) => {
  const d = toTenDigits(raw);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : raw;
};
const formatWhen = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function SupportContacts() {
  const toast = useAppToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saved, setSaved] = useState(null); // last server state
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState({ phone: false, email: false });

  const applyServerState = useCallback((result) => {
    setSaved(result);
    setPhone(toTenDigits(result?.phone));
    setEmail(result?.email || "");
    setTouched({ phone: false, email: false });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await getSupportContacts();
    if (error) {
      setLoadError(error);
    } else {
      applyServerState(data?.result || data);
    }
    setLoading(false);
  }, [applyServerState]);

  useEffect(() => {
    load();
  }, [load]);

  const phoneError = touched.phone && !isValidPhone(phone) ? "Enter a valid 10-digit phone number." : null;
  const emailError = touched.email && !isValidEmail(email) ? "Enter a valid email address." : null;
  const isDirty = useMemo(
    () =>
      Boolean(saved) &&
      (toTenDigits(phone) !== toTenDigits(saved.phone) ||
        email.trim().toLowerCase() !== String(saved.email || "").toLowerCase()),
    [phone, email, saved]
  );
  const canSave = isDirty && isValidPhone(phone) && isValidEmail(email) && !saving;
  const defaults = saved?.defaults;
  const matchesDefaults =
    defaults &&
    toTenDigits(phone) === toTenDigits(defaults.phone) &&
    email.trim().toLowerCase() === String(defaults.email || "").toLowerCase();

  const handleSave = async () => {
    setTouched({ phone: true, email: true });
    if (!isValidPhone(phone) || !isValidEmail(email)) return;
    setSaving(true);
    const { data, error } = await updateSupportContacts({
      phone: toTenDigits(phone),
      email: email.trim(),
    });
    setSaving(false);
    if (error) {
      toast.error(error, { title: "Could not save" });
      return;
    }
    applyServerState(data?.result || data);
    toast.success("The Partner app will show the new contacts the next time Help & Support is opened.", {
      title: "Support contacts saved",
    });
  };

  const handleUseDefaults = () => {
    if (!defaults) return;
    setPhone(toTenDigits(defaults.phone));
    setEmail(defaults.email || "");
    setTouched({ phone: true, email: true });
  };

  const lastChanged = formatWhen(saved?.updatedAt);

  return (
    <Box pb={8}>
      <PageHeader
        title="Support Contacts"
        subtitle="The phone number and email technicians see in the Partner app under Help & Support."
      />

      {loading ? (
        <LoadingState />
      ) : loadError ? (
        <ErrorState error={loadError} title="Could not load support contacts" onRetry={load} />
      ) : (
        <SimpleGrid columns={{ base: 1, lg: 3 }} spacing={6} alignItems="start">
          <SectionCard gridColumn={{ base: "auto", lg: "span 2" }} p={{ base: 4, md: 6 }}>
            <VStack align="stretch" spacing={5}>
              <FormControl isInvalid={Boolean(phoneError)}>
                <FormLabel fontWeight="600">Support phone number</FormLabel>
                <InputGroup>
                  <InputLeftAddon>+91</InputLeftAddon>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d\s-]/g, "").slice(0, 14))}
                    onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                    placeholder="95000 72683"
                    inputMode="tel"
                    aria-label="Support phone number"
                  />
                </InputGroup>
                {phoneError ? (
                  <FormErrorMessage>{phoneError}</FormErrorMessage>
                ) : (
                  <FormHelperText>10 digits. Technicians tap it to call.</FormHelperText>
                )}
              </FormControl>

              <FormControl isInvalid={Boolean(emailError)}>
                <FormLabel fontWeight="600">Support email</FormLabel>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  placeholder="support@righttouchpartner.com"
                  aria-label="Support email"
                />
                {emailError ? (
                  <FormErrorMessage>{emailError}</FormErrorMessage>
                ) : (
                  <FormHelperText>Opens the technician's email app.</FormHelperText>
                )}
              </FormControl>

              <Flex
                direction={{ base: "column", sm: "row" }}
                justify="space-between"
                align={{ base: "stretch", sm: "center" }}
                gap={3}
                pt={2}
              >
                <Text fontSize="sm" color="gray.500">
                  {saved?.isDefault
                    ? "Using the default contacts. They have not been changed yet."
                    : lastChanged
                    ? `Last changed ${lastChanged}.`
                    : null}
                </Text>
                <HStack spacing={3} justify="flex-end">
                  {defaults && !matchesDefaults && (
                    <Button variant="ghost" size="sm" onClick={handleUseDefaults}>
                      Use defaults
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => applyServerState(saved)}
                    isDisabled={!isDirty || saving}
                  >
                    Undo changes
                  </Button>
                  <Button
                    colorScheme="teal"
                    size="sm"
                    onClick={handleSave}
                    isLoading={saving}
                    loadingText="Saving"
                    isDisabled={!canSave}
                  >
                    Save
                  </Button>
                </HStack>
              </Flex>
            </VStack>
          </SectionCard>

          <SectionCard p={{ base: 4, md: 6 }}>
            <Text fontSize="xs" fontWeight="700" color="gray.500" textTransform="uppercase" mb={3}>
              Preview in the Partner app
            </Text>
            <VStack spacing={3} align="stretch">
              <HStack spacing={3}>
                <Icon as={MdSupportAgent} boxSize={6} color="teal.500" />
                <Text fontWeight="700">Help & Support</Text>
              </HStack>
              <HStack spacing={3} p={3} borderRadius="12px" bg="gray.50">
                <Icon as={MdPhone} color="teal.600" />
                <Text fontWeight="600">{isValidPhone(phone) ? displayPhone(phone) : "—"}</Text>
              </HStack>
              <HStack spacing={3} p={3} borderRadius="12px" bg="gray.50">
                <Icon as={MdEmail} color="teal.600" />
                <Text fontWeight="600" wordBreak="break-all">
                  {isValidEmail(email) ? email.trim().toLowerCase() : "—"}
                </Text>
              </HStack>
            </VStack>
          </SectionCard>
        </SimpleGrid>
      )}
    </Box>
  );
}
