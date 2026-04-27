import { getProjects, saveProjects } from "./storage.js";
import { isSupabaseConfigured, supabase } from "./supabase.js";

export function createBlankProject(ownerName = "Guest") {
  return {
    id: crypto.randomUUID(),
    name: "Untitled Project",
    script: `WhenStart
Set(score, 0)
GoPos(X(120), Y(260))
SetSkin("default")
Function(JumpBoost)
Jump(14)
EndFunction

Repeat(2)
RotateCharacter(3)
EndRepeat

Forever
IfKey("ArrowRight")
MoveCharacter(4)
EndIf

IfKey("ArrowLeft")
MoveCharacter(-4)
EndIf

IfKey("Space")
Call(JumpBoost)
EndIf
EndForever`,
    published: false,
    author: ownerName
  };
}

function mapRowToProject(row) {
  return {
    id: row.id,
    name: row.name,
    title: row.title,
    description: row.description,
    script: row.script,
    published: row.published ?? row.is_published ?? false,
    author: row.author ?? row.display_name ?? "Unknown creator"
  };
}

function localUpsertProject(project) {
  const projects = getProjects();
  const index = projects.findIndex((item) => item.id === project.id);

  if (index >= 0) {
    projects[index] = { ...projects[index], ...project };
  } else {
    projects.unshift(project);
  }

  saveProjects(projects);
  return project;
}

function makeFailure(message, code = "unknown") {
  return {
    ok: false,
    code,
    message
  };
}

export async function upsertProject(project, user = null) {
  if (isSupabaseConfigured() && user) {
    try {
      const basePayload = {
        id: project.id,
        user_id: user.id,
        name: project.name,
        title: project.title ?? project.name,
        description: project.description ?? "",
        script: project.script
      };

      let { data, error } = await supabase
        .from("projects")
        .upsert({
          ...basePayload,
          author: project.author
        })
        .select()
        .single();

      if (error && error.message.includes("author")) {
        const retry = await supabase
          .from("projects")
          .upsert(basePayload)
          .select()
          .single();

        data = retry.data;
        error = retry.error;
      }

      if (error) {
        return makeFailure(error.message, error.code ?? "supabase_upsert_error");
      }

      if (data) {
        return {
          ok: true,
          project: mapRowToProject(data),
          source: "supabase"
        };
      }
      return makeFailure("Supabase did not return saved project data.", "empty_upsert_result");
    } catch {
      return makeFailure("Could not reach Supabase while saving.", "supabase_network_error");
    }
  }

  return {
    ok: true,
    project: localUpsertProject(project),
    source: "local"
  };
}

export async function publishProject(projectId, title, description, author, user = null) {
  if (isSupabaseConfigured() && user) {
    try {
      const baseUpdate = {
        title,
        description
      };

      let { data, error } = await supabase
        .from("projects")
        .update({
          ...baseUpdate,
          author,
          published: true
        })
        .eq("id", projectId)
        .eq("user_id", user.id)
        .select()
        .maybeSingle();

      if (error && error.message.includes("author")) {
        const retry = await supabase
          .from("projects")
          .update({
            ...baseUpdate,
            published: true
          })
          .eq("id", projectId)
          .eq("user_id", user.id)
          .select()
          .maybeSingle();

        data = retry.data;
        error = retry.error;
      }

      if (error && error.message.includes("published")) {
        const retry = await supabase
          .from("projects")
          .update({
            ...baseUpdate,
            is_published: true
          })
          .eq("id", projectId)
          .eq("user_id", user.id)
          .select()
          .maybeSingle();

        data = retry.data;
        error = retry.error;
      }

      if (error && error.message.includes("author") && error.message.includes("published")) {
        const retry = await supabase
          .from("projects")
          .update({
            ...baseUpdate,
            is_published: true
          })
          .eq("id", projectId)
          .eq("user_id", user.id)
          .select()
          .maybeSingle();

        data = retry.data;
        error = retry.error;
      }

      if (error) {
        return { ok: false, message: error.message, code: error.code ?? "supabase_publish_error" };
      }

      if (data) {
        return { ok: true, project: mapRowToProject(data) };
      }
      return { ok: false, message: "Supabase did not return published project data.", code: "empty_publish_result" };
    } catch {
      return { ok: false, message: "Could not reach Supabase while publishing.", code: "supabase_network_error" };
    }
  }

  const projects = getProjects();
  const index = projects.findIndex((item) => item.id === projectId);

  if (index === -1) {
    return { ok: false, message: "Project not found." };
  }

  projects[index] = {
    ...projects[index],
    title,
    description,
    published: true,
    author
  };
  saveProjects(projects);
  return { ok: true, project: projects[index] };
}

export async function getSavedProjectsForUser(user) {
  if (!user) {
    return [];
  }

  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (!error && data) {
        return data.map(mapRowToProject);
      }
      if (error) {
        console.error("Supabase saved projects error:", error.message);
      }
    } catch (error) {
      console.error("Supabase saved projects network error:", error);
    }
  }

  const projects = getProjects();
  const authorName = user.displayName ?? user.email;
  return projects.filter((project) => project.author === authorName);
}

export async function getPublishedProjects() {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("updated_at", { ascending: false });

      if (!error && data) {
        return data
          .map(mapRowToProject)
          .filter((project) => project.published);
      }
      if (error) {
        console.error("Supabase published projects error:", error.message);
      }
    } catch (error) {
      console.error("Supabase published projects network error:", error);
    }
  }

  return getProjects().filter((project) => project.published);
}

export async function getProjectById(projectId) {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("id", projectId)
        .maybeSingle();

      if (!error && data) {
        return mapRowToProject(data);
      }
      if (error) {
        console.error("Supabase project lookup error:", error.message);
      }
    } catch (error) {
      console.error("Supabase project lookup network error:", error);
    }
  }

  return getProjects().find((project) => project.id === projectId) ?? null;
}
