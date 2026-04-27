import {
  clearSessionUser,
  getSessionUser,
  getUsers,
  saveSessionUser,
  saveUsers
} from "./storage.js";
import { isSupabaseConfigured, supabase } from "./supabase.js";

export const OWNER_EMAIL = "maencodecraft@gmail.com";
export const OWNER_DISPLAY_NAME = "Codecraft Team";

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

export function isOwnerEmail(email) {
  return normalizeEmail(email ?? "") === OWNER_EMAIL;
}

async function loadProfileState(user) {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const { data } = await supabase
    .from("profiles")
    .select("display_name, is_admin, is_banned")
    .eq("id", user.id)
    .maybeSingle();

  return data ?? null;
}

async function mapSupabaseUser(user) {
  const email = user.email ?? "";
  const profile = await loadProfileState(user);
  const displayName = isOwnerEmail(email)
    ? OWNER_DISPLAY_NAME
    : profile?.display_name ?? user.user_metadata?.display_name ?? user.email ?? "Creator";

  return {
    id: user.id,
    email,
    displayName,
    isAdmin: Boolean(profile?.is_admin) || isOwnerEmail(email),
    isBanned: Boolean(profile?.is_banned)
  };
}

export function usingSupabaseAuth() {
  return isSupabaseConfigured();
}

export async function registerUser(email, password, displayName) {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName
        }
      }
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    return {
      ok: true,
      verificationRequired: true,
      message: "Account created. Check your email for the verification link.",
      user: data.user ? mapSupabaseUser(data.user) : null
    };
  }

  const users = getUsers();
  const normalizedEmail = normalizeEmail(email);

  if (users.some((user) => (user.email ? normalizeEmail(user.email) : "") === normalizedEmail)) {
    return { ok: false, message: "That email is already registered." };
  }

  const newUser = {
    id: crypto.randomUUID(),
    email: email.trim(),
    displayName: displayName.trim(),
    password,
    verified: false
  };

  users.push(newUser);
  saveUsers(users);

  return {
    ok: true,
    verificationRequired: true,
    message: "Account created in local demo mode. Add Supabase keys for real email verification.",
    user: newUser
  };
}

export async function loginUser(email, password) {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    if (!data.user) {
      return { ok: false, message: "Could not load user details." };
    }

    const mappedUser = await mapSupabaseUser(data.user);
    if (mappedUser.isBanned) {
      await supabase.auth.signOut();
      return { ok: false, message: "This account has been banned from CodeCraft." };
    }
    return { ok: true, message: "Signed in successfully.", user: mappedUser };
  }

  const users = getUsers();
  const found = users.find(
    (user) =>
      normalizeEmail(user.email ?? "") === normalizeEmail(email) &&
      user.password === password
  );

  if (!found) {
    return { ok: false, message: "Invalid email or password." };
  }

  if (!found.verified) {
    return {
      ok: false,
      message: "Local demo mode cannot send verification emails. Add Supabase keys to enable real verification."
    };
  }

  saveSessionUser({
    id: found.id,
    email: found.email,
    displayName: found.displayName
  });
  return { ok: true, message: "Signed in successfully.", user: found };
}

export async function logoutUser() {
  if (isSupabaseConfigured()) {
    await supabase.auth.signOut();
    return;
  }
  clearSessionUser();
}

export async function getCurrentUser() {
  if (isSupabaseConfigured()) {
    const {
      data: { user }
    } = await supabase.auth.getUser();
    return user ? mapSupabaseUser(user) : null;
  }

  return getSessionUser();
}
