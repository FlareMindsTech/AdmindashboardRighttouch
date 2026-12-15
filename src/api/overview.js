import apiClient, { handle } from "./client";

export const getAdminOverview = (range = "today") =>
  handle(apiClient.get("/admin/overview", { params: { range } }));
