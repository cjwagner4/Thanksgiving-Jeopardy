// Shared helpers for every page.
import { injectArt, icon } from "/js/art.js";
export { icon, catIcon, fallingLeaves, leafBurst } from "/js/art.js";

const FAMILY_KEY = "tj.family";

export function getFamily() {
  try {
    return JSON.parse(localStorage.getItem(FAMILY_KEY) || "null");
  } catch {
    return null;
  }
}

export function setFamily(f) {
  try {
    if (f) localStorage.setItem(FAMILY_KEY, JSON.stringify({ id: f.id, name: f.name, code: f.code }));
    else localStorage.removeItem(FAMILY_KEY);
  } catch {
    /* private mode: the family just won't be remembered */
  }
}

export async function api(path, { method = "GET", body, admin } = {}) {
  const headers = { "content-type": "application/json" };
  const fam = getFamily();
  if (fam?.code) headers["x-family-code"] = fam.code;
  if (admin) headers["x-admin-code"] = admin;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

let configPromise;
export function getConfig() {
  configPromise ||= api("/api/config");
  return configPromise;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function toast(msg, isError = false) {
  const el = document.createElement("div");
  el.className = "toast" + (isError ? " err" : "");
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

export const wordCount = (t) => String(t || "").trim().split(/\s+/).filter(Boolean).length;

/** Header with the brand and the current family. */
export function renderTopbar() {
  const fam = getFamily();
  const bar = document.createElement("header");
  bar.className = "topbar";
  injectArt();
  bar.innerHTML = `
    <a class="brand" href="/"><span class="brand-mark">${icon("pumpkin")}</span><span class="brand-name">Thanksgiving <em>Jeopardy</em></span></a>
    ${fam ? `<a class="family-chip" href="/family" title="Family settings"><span class="fam-name">${esc(fam.name)}</span><span class="code">${esc(fam.code)}</span></a>` : ""}`;
  document.querySelector("header.topbar")?.remove();
  document.querySelector(".garland")?.remove();
  const garland = document.createElement("div");
  garland.className = "garland";
  garland.setAttribute("aria-hidden", "true");
  document.body.prepend(garland);
  document.body.prepend(bar);
}

/**
 * Pages that need a family send people home to join one first.
 * Also refreshes the stored family in case an admin renamed it or changed its code.
 */
export async function requireFamily() {
  const fam = getFamily();
  if (!fam) {
    location.href = "/";
    return new Promise(() => {});
  }
  try {
    const fresh = await api("/api/family");
    setFamily(fresh);
    return fresh;
  } catch (err) {
    if (err.status === 401) {
      setFamily(null);
      location.href = "/?expired=1";
      return new Promise(() => {});
    }
    throw err;
  }
}

/** A link that logs someone straight into this family and opens the submit page. */
export function inviteLink(fam) {
  return `${location.origin}/join?family=${encodeURIComponent(fam.name)}&code=${encodeURIComponent(fam.code)}`;
}

/** Share the invite link with the phone's share sheet, or copy it. */
export async function shareInvite(fam) {
  const url = inviteLink(fam);
  const text = `Join our Thanksgiving Jeopardy and add your answers (family "${fam.name}", code ${fam.code}).`;
  if (navigator.share) {
    try { await navigator.share({ title: "Thanksgiving Jeopardy", text, url }); return; }
    catch (err) { if (err?.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast("Invite link copied"); }
  catch { toast("Couldn't copy. The link is " + url); }
}
