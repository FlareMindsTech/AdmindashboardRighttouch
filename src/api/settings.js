// src/api/settings.js  — Global & Payout Settings APIs
import apiClient, { handle } from "./client";

export const getReacceptPenalty = () =>
  handle(apiClient.get("/admin/settings/reaccept-penalty"));

export const setReacceptPenalty = (body) => {
  const payload =
    typeof body === "object"
      ? body
      : { percent: body, penaltyPercent: body };
  return handle(apiClient.put("/admin/settings/reaccept-penalty", payload));
};

export const getAutoPayoutSettings = () =>
  handle(apiClient.get("/admin/settings/auto-payout"));

export const updateAutoPayoutSettings = (body) =>
  handle(apiClient.put("/admin/settings/auto-payout", body));

// Withdrawal Configuration & Limits (Manual Payouts)
// QA R7: served at /admin/settings/auto-payout only. The old catch-all
// fallback re-sent a rejected PUT (403/400) to the second route.
export const getWithdrawalSettings = () =>
  handle(apiClient.get("/admin/settings/auto-payout"));

export const updateWithdrawalSettings = (body) =>
  handle(apiClient.put("/admin/settings/auto-payout", body));


// Global INCLUSIVE GST rate — single source of truth for service pricing.
// The owner-entered price is the customer-facing total; GST is extracted from
// it and never added on top. Changes apply to new bookings only.
export const getGstSetting = () =>
  handle(apiClient.get("/admin/settings/gst"));

export const updateGstSetting = (payload) =>
  handle(
    apiClient.put(
      "/admin/settings/gst",
      typeof payload === "object" && payload !== null ? payload : { gstPercentage: payload }
    )
  );

export const resetGstSetting = () =>
  handle(apiClient.post("/admin/settings/gst/reset"));

// Partner (technician) app Help & Support contacts — Owner only.
// The Partner app reads them from the public /support-contacts/partner.
export const getSupportContacts = () =>
  handle(apiClient.get("/admin/settings/support-contacts"));

export const updateSupportContacts = ({ phone, email }) =>
  handle(apiClient.put("/admin/settings/support-contacts", { phone, email }));
