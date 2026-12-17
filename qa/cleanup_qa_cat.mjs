// Verify created QA Test Category via API, update it, and delete it cleanly via API + UI follow-up read
const API_BASE = (process.env.QA_API_BASE || "https://13.206.118.180").replace(/\/+$/, "") + "/api";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

async function main() {
  const loginRes = await fetch(`${API_BASE}/user/login/owner`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: OWNER_ID, password: OWNER_PW, role: "Owner" }),
  }).then((r) => r.json());
  const token = loginRes?.result?.token;

  const getCats = async () => {
    const j = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json());
    const arr = j?.result?.categories || j?.result || j?.categories || j?.data || [];
    return { keys: Object.keys(j || {}), arr: Array.isArray(arr) ? arr : [] };
  };

  const c1 = await getCats();
  const qaCat = c1.arr.find((c) => /QA Test Category/i.test(c.category || c.name || ""));
  console.log("1. After UI Create -> API read:", { total: c1.arr.length, found: qaCat ? { _id: qaCat._id, category: qaCat.category, description: qaCat.description, categoryType: qaCat.categoryType } : null });

  if (qaCat) {
    // Update via PUT /user/updatecategory/:id
    const updRes = await fetch(`${API_BASE}/user/updatecategory/${qaCat._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ category: "QA Test Category Edited", description: "QA edited description" }),
    });
    console.log("2. PUT updatecategory status:", updRes.status);

    const c2 = await getCats();
    const qaCat2 = c2.arr.find((c) => c._id === qaCat._id);
    console.log("   After Update -> API read:", qaCat2 ? { _id: qaCat2._id, category: qaCat2.category } : null);

    // Delete via DELETE /user/deletecategory/:id
    const delRes = await fetch(`${API_BASE}/user/deletecategory/${qaCat._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    console.log("3. DELETE deletecategory status:", delRes.status);

    const c3 = await getCats();
    const qaCat3 = c3.arr.find((c) => c._id === qaCat._id);
    console.log("   After Delete -> API read (should be null):", qaCat3 || null);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
