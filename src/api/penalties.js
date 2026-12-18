// src/api/penalties.js — Technician Penalty Management & Cancel Penalty Policy APIs
import apiClient, { handle } from "./client";

export const listPenalties = (params = {}) =>
  handle(apiClient.get("/admin/penalties", { params }));

export const getPenaltyDetail = (id) =>
  handle(apiClient.get(`/admin/penalties/${id}`));

export const createPenalty = (body) =>
  handle(apiClient.post("/admin/penalties", body));

export const reversePenalty = (id, body) =>
  handle(apiClient.post(`/admin/penalties/${id}/reverse`, body));

export const reviewPenaltyDispute = (id, body) =>
  handle(apiClient.post(`/admin/penalties/${id}/dispute/review`, body));

export const getTechnicianCancelPolicy = () =>
  handle(apiClient.get("/admin/penalties/technician-cancel-policy"));

export const updateTechnicianCancelPolicy = (body) =>
  handle(apiClient.put("/admin/penalties/technician-cancel-policy", body));

export const getReacceptPenalty = () =>
  handle(apiClient.get("/admin/settings/reaccept-penalty"));

export const updateReacceptPenalty = (body) =>
  handle(apiClient.put("/admin/settings/reaccept-penalty", body));
