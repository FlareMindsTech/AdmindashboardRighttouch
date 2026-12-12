// src/api/rewards.js — Rewards Policy, Wallets & Metrics (Admin)
// Matches Postman folder "16. Rewards Policy & Metrics" (Routes/rewardRoutes.js)
import apiClient, { handle } from "./client";

// The rewards screens read the response body directly and rely on try/catch,
// so unwrap handle()'s { data, error } here.
const body = async (request) => {
  const { data, error } = await handle(request);
  if (error) throw new Error(error);
  return data;
};

export const getRewardPolicy = () =>
  body(apiClient.get("/admin/rewards/policy"));

export const createRewardPolicy = (policy) =>
  body(apiClient.post("/admin/rewards/policy", policy));

export const getRewardMetrics = (params) =>
  body(apiClient.get("/admin/rewards/metrics", { params }));

export const getRewardWallets = (params) =>
  body(apiClient.get("/admin/rewards/wallets", { params }));

export const getCustomerRewardOverview = (customerId) =>
  body(apiClient.get(`/admin/rewards/wallets/${customerId}`));

export const getRewardTransactions = (params) =>
  body(apiClient.get("/admin/rewards/transactions", { params }));

export const getRewardRedemptions = (params) =>
  body(apiClient.get("/admin/rewards/redemptions", { params }));

export const getRewardReconciliation = () =>
  body(apiClient.get("/admin/rewards/reconciliation"));
