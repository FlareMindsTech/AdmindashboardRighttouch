// src/api/bankChangeRequests.js — Technician bank change requests (P17 #10).
// Backend: Routes/technician.js
//   GET /technician/kyc/bank-change-requests?status=pending|approved|rejected
//   PUT /technician/kyc/bank-change-requests/:technicianId/review { approve, reason }
import apiClient, { handle } from "./client";

export const listBankChangeRequests = (params) =>
  handle(apiClient.get("/technician/kyc/bank-change-requests", { params }));

export const reviewBankChangeRequest = (technicianId, body) =>
  handle(
    apiClient.put(
      `/technician/kyc/bank-change-requests/${technicianId}/review`,
      body
    )
  );
