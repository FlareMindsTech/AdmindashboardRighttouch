import apiClient, { handle } from "./client";

export const getAdminInsights = (range = "7d") =>
  handle(apiClient.get("/admin/insights", { params: { range } }));
