const KEY = "manageit.admin.session.v1";

export function getAdminCode() {
  return (import.meta.env.VITE_ADMIN_CODE || "manageit-admin").trim();
}

export function isAdminAuthed() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setAdminAuthed(v) {
  try {
    sessionStorage.setItem(KEY, v ? "1" : "0");
  } catch {}
}

export function clearAdminAuth() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
