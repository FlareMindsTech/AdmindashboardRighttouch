export const customerUrl = (id) =>
  id
    ? `/owner/user-management?customer=${encodeURIComponent(String(id))}`
    : "/owner/user-management";

export const technicianUrl = (id) =>
  id
    ? `/owner/admin-management?technician=${encodeURIComponent(String(id))}`
    : "/owner/admin-management";

export const complaintUrl = (id) =>
  id
    ? `/owner/complaints?complaint=${encodeURIComponent(String(id))}`
    : "/owner/complaints";

export const bookingUrl = (id) =>
  id
    ? `/owner/scheduling-ops?booking=${encodeURIComponent(String(id))}`
    : "/owner/scheduling-ops";
