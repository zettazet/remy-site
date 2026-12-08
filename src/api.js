export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";
export async function api(path, options = {}) {
  if (DEMO_MODE) {
    const { demoApi } = await import("./demoStore.js");
    return demoApi(path, options);
  }
  const response = await fetch("/api" + path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  if (response.status === 204) return null;
  let data;
  try {
    data = await response.json();
  } catch {
    throw Error("Unexpected server response. Please try again.");
  }
  if (!response.ok)
    throw Error(data.error || "Request failed. Please try again.");
  return data;
}
