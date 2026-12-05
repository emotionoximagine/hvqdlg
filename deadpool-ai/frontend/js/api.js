// Thin wrapper around fetch for the Deadpool AI API.
export async function post(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let data = null;
  try { data = await response.json(); } catch { /* no JSON body */ }
  if (!response.ok) {
    const error = new Error("Request failed");
    error.status = response.status;
    error.detail = data && data.detail;
    throw error;
  }
  return data;
}

/** A readable message for any failed request. */
export function messageOf(error) {
  const d = error.detail;
  if (d && d.message) return d.message;
  if (Array.isArray(d)) return d.map((x) => x.msg.replace(/^Value error, /, "")).join(" ");
  return "Could not reach the Deadpool AI service. Check that the back end is running.";
}

export const assess = (startup) => post("/api/assess", startup);
export const scenarios = (startup) => post("/api/scenarios", startup);
export const advisor = (body) => post("/api/advisor", body);
