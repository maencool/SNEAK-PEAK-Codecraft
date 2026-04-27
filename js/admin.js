import { getProjects, getUsers, saveProjects, saveUsers } from "./storage.js";
import { isSupabaseConfigured, supabase } from "./supabase.js";
import { OWNER_EMAIL, isOwnerEmail } from "./auth.js";

function dedupeBy(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function normalizeEmail(email) {
  return (email ?? "").trim().toLowerCase();
}

function mapProfileRow(row) {
  return {
    id: row.id,
    email: row.email ?? "",
    displayName: row.display_name ?? row.email ?? "Creator",
    isAdmin: Boolean(row.is_admin) || isOwnerEmail(row.email),
    isBanned: Boolean(row.is_banned)
  };
}

export async function syncCurrentUserProfile(user) {
  if (!user || !isSupabaseConfigured()) {
    return { ok: true };
  }

  try {
    const payload = {
      id: user.id,
      email: user.email,
      display_name: isOwnerEmail(user.email) ? "Codecraft Team" : user.displayName,
      is_admin: isOwnerEmail(user.email)
    };

    const { error } = await supabase.from("profiles").upsert(payload);
    if (error) {
      return { ok: false, message: error.message };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

export async function getAdminData() {
  if (isSupabaseConfigured()) {
    try {
      const [{ data: profiles, error: profileError }, { data: projects, error: projectError }] =
        await Promise.all([
          supabase.from("profiles").select("*").order("created_at", { ascending: false }),
          supabase.from("projects").select("*").order("updated_at", { ascending: false })
        ]);

      if (profileError) {
        return { ok: false, message: profileError.message };
      }
      if (projectError) {
        return { ok: false, message: projectError.message };
      }

      const mappedUsers = profiles.map(mapProfileRow);
      const mappedProjects = projects.map((project) => ({
        id: project.id,
        title: project.title ?? project.name,
        name: project.name,
        description: project.description ?? "",
        author: project.author ?? "Unknown creator",
        published: project.published ?? project.is_published ?? false
      }));

      return {
        ok: true,
        users: mappedUsers,
        projects: mappedProjects
      };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  }

  const localUsers = getUsers().map((user) => ({
    id: user.id,
    email: user.email ?? "",
    displayName: user.displayName ?? user.email ?? "Creator",
    isAdmin: Boolean(user.isAdmin) || isOwnerEmail(user.email),
    isBanned: Boolean(user.isBanned)
  }));

  const localProjects = getProjects().map((project) => ({
    id: project.id,
    title: project.title ?? project.name,
    name: project.name,
    description: project.description ?? "",
    author: project.author ?? "Unknown creator",
    published: Boolean(project.published)
  }));

  return {
    ok: true,
    users: dedupeBy(localUsers, (user) => normalizeEmail(user.email) || user.displayName),
    projects: localProjects
  };
}

export async function setBanStatus(userId, banned) {
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ is_banned: banned })
        .eq("id", userId);

      if (error) {
        return { ok: false, message: error.message };
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  }

  const users = getUsers();
  const index = users.findIndex((user) => user.id === userId);
  if (index === -1) {
    return { ok: false, message: "User not found." };
  }
  users[index] = {
    ...users[index],
    isBanned: banned
  };
  saveUsers(users);
  return { ok: true };
}

export async function deleteProjectAsAdmin(projectId) {
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("projects").delete().eq("id", projectId);
      if (error) {
        return { ok: false, message: error.message };
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  }

  const projects = getProjects();
  const nextProjects = projects.filter((project) => project.id !== projectId);
  saveProjects(nextProjects);
  return { ok: true };
}

export function getAdminSqlHelp() {
  return `Run this in Supabase SQL if admin tools are blocked:

alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists is_banned boolean not null default false;

drop policy if exists "profiles_admin_read_all" on public.profiles;
create policy "profiles_admin_read_all"
on public.profiles
for select
to authenticated
using (
  exists (
    select 1 from public.profiles viewer
    where viewer.id = auth.uid() and viewer.email = '${OWNER_EMAIL}'
  )
);

drop policy if exists "profiles_admin_update_all" on public.profiles;
create policy "profiles_admin_update_all"
on public.profiles
for update
to authenticated
using (
  exists (
    select 1 from public.profiles viewer
    where viewer.id = auth.uid() and viewer.email = '${OWNER_EMAIL}'
  )
)
with check (
  exists (
    select 1 from public.profiles viewer
    where viewer.id = auth.uid() and viewer.email = '${OWNER_EMAIL}'
  )
);

drop policy if exists "projects_admin_all" on public.projects;
create policy "projects_admin_all"
on public.projects
for all
to authenticated
using (
  exists (
    select 1 from public.profiles viewer
    where viewer.id = auth.uid() and viewer.email = '${OWNER_EMAIL}'
  )
)
with check (
  exists (
    select 1 from public.profiles viewer
    where viewer.id = auth.uid() and viewer.email = '${OWNER_EMAIL}'
  )
);`;
}
