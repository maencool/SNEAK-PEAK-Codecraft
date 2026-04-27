import {
  getCurrentUser,
  isOwnerEmail,
  loginUser,
  logoutUser,
  registerUser,
  usingSupabaseAuth
} from "./auth.js";
import { generateAiSuggestion } from "./ai.js";
import {
  deleteProjectAsAdmin,
  getAdminData,
  getAdminSqlHelp,
  setBanStatus,
  syncCurrentUserProfile
} from "./admin.js";
import { createRuntime } from "./interpreter.js";
import { createInitialCharacter, drawStage, resetCharacter, updatePhysics } from "./physics.js";
import {
  createBlankProject,
  getProjectById,
  getPublishedProjects,
  getSavedProjectsForUser,
  publishProject,
  upsertProject
} from "./projects.js";
import { ensureSeedData } from "./storage.js";

ensureSeedData();

const state = {
  authMode: "login",
  currentUser: null,
  currentProject: createBlankProject("Guest"),
  detailProject: null,
  keys: new Set(),
  character: createInitialCharacter(),
  detailCharacter: createInitialCharacter(),
  runtimeController: null,
  detailRuntimeController: null,
  animationId: null
  ,
  detailAnimationId: null
};

const pages = {
  home: document.getElementById("homePage"),
  explore: document.getElementById("explorePage"),
  projects: document.getElementById("projectsPage"),
  admin: document.getElementById("adminPage"),
  projectDetail: document.getElementById("projectDetailPage"),
  editor: document.getElementById("editorPage")
};

const featuredProjectsEl = document.getElementById("featuredProjects");
const exploreProjectsEl = document.getElementById("exploreProjects");
const myProjectsGridEl = document.getElementById("myProjectsGrid");
const savedProjectsEl = document.getElementById("savedProjects");
const detailProjectTitle = document.getElementById("detailProjectTitle");
const detailCodeViewer = document.getElementById("detailCodeViewer");
const detailProjectDescription = document.getElementById("detailProjectDescription");
const detailStageCanvas = document.getElementById("detailStageCanvas");
const detailStageReadout = document.getElementById("detailStageReadout");
const adminUserCount = document.getElementById("adminUserCount");
const adminProjectCount = document.getElementById("adminProjectCount");
const adminPublishedCount = document.getElementById("adminPublishedCount");
const adminStatusBox = document.getElementById("adminStatusBox");
const adminUserSearch = document.getElementById("adminUserSearch");
const adminUsersList = document.getElementById("adminUsersList");
const adminProjectsList = document.getElementById("adminProjectsList");
const adminNavLink = document.getElementById("adminNavLink");
const authActionsEl = document.getElementById("authActions");
const authModal = document.getElementById("authModal");
const publishModal = document.getElementById("publishModal");
const authModeLabel = document.getElementById("authModeLabel");
const authTitle = document.getElementById("authTitle");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const authHint = document.getElementById("authHint");
const authMessage = document.getElementById("authMessage");
const authForm = document.getElementById("authForm");
const authDisplayNameField = document.getElementById("authDisplayNameField");
const authDisplayName = document.getElementById("authDisplayName");
const authIdentityLabel = document.getElementById("authIdentityLabel");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const publishForm = document.getElementById("publishForm");
const publishMessage = document.getElementById("publishMessage");
const projectTitleDisplay = document.getElementById("projectTitleDisplay");
const codeEditor = document.getElementById("codeEditor");
const stageCanvas = document.getElementById("stageCanvas");
const stageReadout = document.getElementById("stageReadout");
const aiPrompt = document.getElementById("aiPrompt");
const aiResponse = document.getElementById("aiResponse");
const characterSummary = document.getElementById("characterSummary");
const skinLabel = document.getElementById("skinLabel");
const editorStatus = document.getElementById("editorStatus");
const importProjectInput = document.getElementById("importProjectInput");
const characterPosX = document.getElementById("characterPosX");
const characterPosY = document.getElementById("characterPosY");
const characterSize = document.getElementById("characterSize");
const characterDirection = document.getElementById("characterDirection");

const ctx = stageCanvas.getContext("2d");
const detailCtx = detailStageCanvas.getContext("2d");

function setStatus(message) {
  editorStatus.textContent = message;
}

function setAdminStatus(message) {
  adminStatusBox.textContent = message;
}

function route() {
  const hash = location.hash || "#home";
  Object.values(pages).forEach((page) => page.classList.remove("active"));
  const isOwner = Boolean(state.currentUser && isOwnerEmail(state.currentUser.email));

  if (hash.startsWith("#project-")) {
    pages.projectDetail.classList.add("active");
  } else if (hash === "#admin" && isOwner) {
    pages.admin.classList.add("active");
  } else if (hash === "#editor") {
    pages.editor.classList.add("active");
  } else if (hash === "#projects") {
    pages.projects.classList.add("active");
  } else if (hash === "#explore") {
    pages.explore.classList.add("active");
  } else {
    pages.home.classList.add("active");
  }
}

function bindAuthTriggers() {
  document.querySelectorAll("[data-open-auth]").forEach((button) => {
    button.addEventListener("click", () => openAuthModal(button.dataset.openAuth));
  });
}

function renderAuthActions() {
  const isOwner = Boolean(state.currentUser && isOwnerEmail(state.currentUser.email));
  adminNavLink.classList.toggle("hidden", !isOwner);

  if (state.currentUser) {
    const greetingName = state.currentUser.displayName ?? state.currentUser.email ?? "Creator";
    const ownerClass = isOwnerEmail(state.currentUser.email) ? " owner-name" : "";
    authActionsEl.innerHTML = `
      <span class="muted${ownerClass}">Hi, ${greetingName}</span>
      <button class="secondary-btn" id="logoutBtn">Log Out</button>
    `;
    document.getElementById("logoutBtn").addEventListener("click", async () => {
      await logoutUser();
      state.currentUser = null;
      state.currentProject.author = "Guest";
      await renderAll();
      setStatus("Signed out. AI, saving, and publishing now require login.");
    });
  } else {
    authActionsEl.innerHTML = `
      <button class="secondary-btn" data-open-auth="login">Sign In</button>
      <button class="primary-btn" data-open-auth="register">Join</button>
    `;
    bindAuthTriggers();
  }
}

function openAuthModal(mode) {
  state.authMode = mode;
  const login = mode === "login";
  authModeLabel.textContent = login ? "Sign In" : "Join";
  authTitle.textContent = login ? "Welcome back" : "Create your account";
  authSubmitBtn.textContent = login ? "Sign In" : "Join";
  authIdentityLabel.textContent = "Email";
  authDisplayNameField.classList.toggle("hidden", login);
  authDisplayNameField.style.display = login ? "none" : "grid";
  authDisplayName.required = !login;
  authHint.textContent = login
    ? "Need an account? Use Join in the top bar."
    : usingSupabaseAuth()
      ? "Use your real email. Supabase will send a verification email."
      : "Add your Supabase URL and anon key in js/supabase-config.js for real email verification.";
  authMessage.textContent = "";
  authForm.reset();
  authModal.classList.remove("hidden");
}

function closeModal(modal) {
  modal.classList.add("hidden");
}

function projectCardMarkup(project) {
  const ownerClass = project.author === "Codecraft Team" ? " owner-author" : "";
  return `
    <article class="project-card" data-view-project="${project.id}">
      <div class="thumbnail"></div>
      <div>
        <p class="eyebrow${ownerClass}">${project.author ?? "Unknown creator"}</p>
        <h3>${project.title ?? project.name}</h3>
        <p class="muted">${project.description ?? "No description yet."}</p>
      </div>
      <button class="primary-btn" data-open-project="${project.id}">View Project</button>
    </article>
  `;
}

async function openProjectDetail(projectId) {
  const project = await getProjectById(projectId);
  if (!project) {
    setStatus("Could not open that project.");
    return;
  }
  state.detailProject = { ...project };
  detailProjectTitle.textContent = project.title ?? project.name;
  detailCodeViewer.value = project.script ?? "";
  detailProjectDescription.textContent = project.description ?? "No description yet.";
  location.hash = `#project-${project.id}`;
  runDetailProject();
}

async function renderProjects() {
  const published = await getPublishedProjects();
  featuredProjectsEl.innerHTML = published.slice(0, 3).map(projectCardMarkup).join("");
  exploreProjectsEl.innerHTML = published.map(projectCardMarkup).join("");

  document.querySelectorAll("[data-view-project]").forEach((card) => {
    card.addEventListener("click", async (event) => {
      if (event.target.closest("button")) {
        return;
      }
      await openProjectDetail(card.dataset.viewProject);
    });
  });

  document.querySelectorAll("[data-open-project]").forEach((button) => {
    button.addEventListener("click", async () => {
      await openProjectDetail(button.dataset.openProject);
    });
  });
}

async function renderSavedProjects() {
  const savedProjects = await getSavedProjectsForUser(state.currentUser);
  if (!savedProjects.length) {
    savedProjectsEl.innerHTML = `<p class="muted">Sign in to save, reload, import, and publish your projects.</p>`;
    myProjectsGridEl.innerHTML = `<article class="project-card"><div class="project-meta"><h3>No saved projects yet</h3><p class="muted">Save a project in the editor and it will appear here. Sign in first if you want it stored in Supabase.</p></div></article>`;
    return;
  }

  savedProjectsEl.innerHTML = savedProjects
    .map(
      (project) => `
        <div class="saved-project-item">
          <div>
            <strong>${project.name}</strong>
            <p class="muted">${project.published ? "Published" : "Draft"}</p>
          </div>
          <button class="secondary-btn" data-load-saved="${project.id}">Load</button>
        </div>
      `
    )
    .join("");

  document.querySelectorAll("[data-load-saved]").forEach((button) => {
    button.addEventListener("click", async () => {
      const project = await getProjectById(button.dataset.loadSaved);
      if (project) {
        loadProject(project);
        setStatus(`Loaded saved project "${project.name}".`);
      }
    });
  });

  myProjectsGridEl.innerHTML = savedProjects
    .map(
      (project) => `
          <article class="project-card">
            <div class="thumbnail"></div>
            <div class="project-meta">
              <p class="eyebrow${project.author === "Codecraft Team" ? " owner-author" : ""}">${project.published ? "Published project" : "Draft project"}</p>
              <h3>${project.title ?? project.name}</h3>
              <p class="muted">${project.description ?? "No description yet."}</p>
            </div>
          <div class="project-actions">
            <button class="primary-btn" data-open-owned="${project.id}">Open</button>
            <button class="secondary-btn" data-copy-script="${project.id}">Copy Code</button>
            <button class="secondary-btn" data-duplicate-project="${project.id}">Duplicate</button>
          </div>
        </article>
      `
    )
    .join("");

  document.querySelectorAll("[data-open-owned]").forEach((button) => {
    button.addEventListener("click", async () => {
      const project = await getProjectById(button.dataset.openOwned);
      if (project) {
        loadProject(project);
        location.hash = "#editor";
        setStatus(`Opened "${project.name}" in the editor.`);
      }
    });
  });

  document.querySelectorAll("[data-copy-script]").forEach((button) => {
    button.addEventListener("click", async () => {
      const project = await getProjectById(button.dataset.copyScript);
      if (!project) {
        return;
      }
      await navigator.clipboard.writeText(project.script ?? "");
      setStatus(`Copied the code from "${project.name}".`);
    });
  });

  document.querySelectorAll("[data-duplicate-project]").forEach((button) => {
    button.addEventListener("click", async () => {
      const project = await getProjectById(button.dataset.duplicateProject);
      if (!project) {
        return;
      }
      state.currentProject = {
        ...project,
        id: crypto.randomUUID(),
        name: `${project.name} Copy`,
        title: `${project.title ?? project.name} Copy`,
        published: false,
        author: state.currentUser?.displayName ?? project.author
      };
      updateProjectView();
      runProject();
      location.hash = "#editor";
      setStatus(`Created a copy of "${project.name}". Save it to keep it as a new project.`);
    });
  });
}

function renderAiPanel() {
  aiResponse.textContent = state.currentUser
    ? "Ask the assistant for CodeCraft Language snippets."
    : "Sign in to use the AI assistant.";
}

async function refreshAdminPanel() {
  if (!(state.currentUser && isOwnerEmail(state.currentUser.email))) {
    return;
  }

  const result = await getAdminData();
  if (!result.ok) {
    adminUserCount.textContent = "-";
    adminProjectCount.textContent = "-";
    adminPublishedCount.textContent = "-";
    adminUsersList.innerHTML = "";
    adminProjectsList.innerHTML = "";
    setAdminStatus(`${result.message} ${getAdminSqlHelp()}`);
    return;
  }

  const searchTerm = (adminUserSearch.value || "").trim().toLowerCase();
  const filteredUsers = result.users.filter((user) => {
    const haystack = `${user.displayName} ${user.email}`.toLowerCase();
    return haystack.includes(searchTerm);
  });

  adminUserCount.textContent = String(result.users.length);
  adminProjectCount.textContent = String(result.projects.length);
  adminPublishedCount.textContent = String(result.projects.filter((project) => project.published).length);
  setAdminStatus("Owner tools loaded. You can search users, ban/unban them, and delete projects.");

  adminUsersList.innerHTML = filteredUsers.length
    ? filteredUsers
        .map(
          (user) => `
            <div class="admin-item">
              <div class="admin-item-copy">
                <strong>${user.displayName}</strong>
                <span class="muted">${user.email || "No email stored"}</span>
                ${user.isAdmin ? '<span class="admin-tag">Owner</span>' : ""}
                ${user.isBanned ? '<span class="admin-tag">Banned</span>' : ""}
              </div>
              <div class="admin-item-actions">
                ${
                  user.isAdmin
                    ? '<button class="secondary-btn" disabled>Protected</button>'
                    : `<button class="secondary-btn" data-toggle-ban="${user.id}" data-banned="${user.isBanned ? "yes" : "no"}">${user.isBanned ? "Unban" : "Ban"}</button>`
                }
              </div>
            </div>
          `
        )
        .join("")
    : `<div class="admin-item"><div class="admin-item-copy"><strong>No matching users</strong><span class="muted">Try a different display name or email.</span></div></div>`;

  adminProjectsList.innerHTML = result.projects.length
    ? result.projects
        .map(
          (project) => `
            <div class="admin-item">
              <div class="admin-item-copy">
                <strong>${project.title ?? project.name}</strong>
                <span class="muted">Author: ${project.author}</span>
                <span class="muted">${project.published ? "Published in Explore" : "Draft project"}</span>
              </div>
              <div class="admin-item-actions">
                <button class="secondary-btn" data-admin-open-project="${project.id}">Open</button>
                <button class="secondary-btn" data-admin-delete-project="${project.id}">Delete</button>
              </div>
            </div>
          `
        )
        .join("")
    : `<div class="admin-item"><div class="admin-item-copy"><strong>No projects found</strong><span class="muted">Projects will appear here once creators save them.</span></div></div>`;

  document.querySelectorAll("[data-toggle-ban]").forEach((button) => {
    button.addEventListener("click", async () => {
      const shouldBan = button.dataset.banned !== "yes";
      const action = await setBanStatus(button.dataset.toggleBan, shouldBan);
      if (!action.ok) {
        setAdminStatus(`Ban update failed: ${action.message}`);
        return;
      }
      setAdminStatus(shouldBan ? "User banned successfully." : "User unbanned successfully.");
      await refreshAdminPanel();
    });
  });

  document.querySelectorAll("[data-admin-delete-project]").forEach((button) => {
    button.addEventListener("click", async () => {
      const action = await deleteProjectAsAdmin(button.dataset.adminDeleteProject);
      if (!action.ok) {
        setAdminStatus(`Project delete failed: ${action.message}`);
        return;
      }
      setAdminStatus("Project deleted successfully.");
      await renderProjects();
      await renderSavedProjects();
      await refreshAdminPanel();
    });
  });

  document.querySelectorAll("[data-admin-open-project]").forEach((button) => {
    button.addEventListener("click", async () => {
      await openProjectDetail(button.dataset.adminOpenProject);
    });
  });
}

function syncCharacterControls() {
  characterPosX.value = Math.round(state.character.x);
  characterPosY.value = Math.round(state.character.y);
  characterSize.value = state.character.width;
  characterDirection.value = state.character.direction;
}

function updateProjectView() {
  projectTitleDisplay.textContent = state.currentProject.name;
  codeEditor.value = state.currentProject.script;
}

function loadProject(project) {
  state.currentProject = { ...project };
  state.character = createInitialCharacter();
  updateProjectView();
  syncCharacterControls();
  runProject();
}

function stopDetailLoop() {
  if (state.detailAnimationId) {
    cancelAnimationFrame(state.detailAnimationId);
    state.detailAnimationId = null;
  }
}

function stopLoop() {
  if (state.animationId) {
    cancelAnimationFrame(state.animationId);
    state.animationId = null;
  }
}

function updateStageReadout() {
  const { x, y, vx, vy, rotation, skin, direction } = state.character;
  stageReadout.textContent = `Position: (${Math.round(x)}, ${Math.round(y)}) | Velocity: (${vx.toFixed(2)}, ${vy.toFixed(2)}) | Rotation: ${rotation.toFixed(0)} | Grounded: ${state.character.onGround}`;
  characterSummary.textContent = `Position: (${Math.round(x)}, ${Math.round(y)}) | Size: ${state.character.width} | Direction: ${direction}`;
  skinLabel.textContent = skin;
  syncCharacterControls();
}

function applyCharacterSettings({ restart = true } = {}) {
  state.character.x = Number(characterPosX.value);
  state.character.y = Number(characterPosY.value);
  state.character.width = Number(characterSize.value);
  state.character.height = Number(characterSize.value);
  state.character.direction = Number(characterDirection.value);
  state.character.rotation = Number(characterDirection.value);

  if (restart) {
    drawStage(ctx, stageCanvas, state.character);
    updateStageReadout();
    setStatus("Updated the current character settings.");
  }
}

function runProject() {
  stopLoop();
  resetCharacter(state.character);
  applyCharacterSettings({ restart: false });
  state.currentProject.script = codeEditor.value;

  try {
    state.runtimeController = createRuntime(codeEditor.value, state.character, state.keys);
    setStatus("Running CodeCraft script.");
  } catch (error) {
    setStatus(`Could not run script: ${error.message}`);
    return;
  }

  function frame() {
    state.runtimeController.tick();
    updatePhysics(state.character, stageCanvas);
    drawStage(ctx, stageCanvas, state.character);
    updateStageReadout();
    state.animationId = requestAnimationFrame(frame);
  }

  frame();
}

function runDetailProject() {
  if (!state.detailProject) {
    return;
  }

  stopDetailLoop();
  state.detailCharacter = createInitialCharacter();

  try {
    state.detailRuntimeController = createRuntime(
      state.detailProject.script ?? "",
      state.detailCharacter,
      state.keys
    );
  } catch (error) {
    detailStageReadout.textContent = `Could not run project: ${error.message}`;
    return;
  }

  function frame() {
    state.detailRuntimeController.tick();
    updatePhysics(state.detailCharacter, detailStageCanvas);
    drawStage(detailCtx, detailStageCanvas, state.detailCharacter);
    detailStageReadout.textContent = `Position: (${Math.round(state.detailCharacter.x)}, ${Math.round(state.detailCharacter.y)}) | Velocity: (${state.detailCharacter.vx.toFixed(2)}, ${state.detailCharacter.vy.toFixed(2)}) | Grounded: ${state.detailCharacter.onGround}`;
    state.detailAnimationId = requestAnimationFrame(frame);
  }

  frame();
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const email = authEmail.value;
  const password = authPassword.value;
  const displayName = authDisplayName.value;
  const result = state.authMode === "login"
    ? await loginUser(email, password)
    : await registerUser(email, password, displayName);

  authMessage.textContent = result.message;

  if (!result.ok) {
    return;
  }

  if (result.verificationRequired) {
    setStatus(result.message);
    return;
  }

  state.currentUser = {
    id: result.user.id,
    email: result.user.email,
    displayName: result.user.displayName
  };
  state.currentProject.author = result.user.displayName;
  await renderAll();
  closeModal(authModal);
  authForm.reset();
  setStatus(`Signed in as ${result.user.displayName}.`);
}

function handleAuthRedirectState() {
  const hash = window.location.hash || "";

  if (hash.includes("access_token=") || hash.includes("refresh_token=")) {
    closeModal(authModal);
    setStatus("Email verified. You can now use your account in CodeCraft.");
    history.replaceState(null, "", window.location.pathname);
    return true;
  }

  if (hash.includes("error=") || hash.includes("error_code=")) {
    setStatus("The auth redirect returned an error. Try the email link again or sign in manually.");
    return true;
  }

  return false;
}

async function handleSaveProject() {
  if (!state.currentUser) {
    openAuthModal("login");
    authMessage.textContent = "Please sign in before saving projects.";
    return;
  }

  const name = prompt("Project name:", state.currentProject.name) ?? state.currentProject.name;
  state.currentProject = {
    ...state.currentProject,
    name: name.trim() || "Untitled Project",
    author: state.currentUser.displayName,
    script: codeEditor.value
  };
  const saveResult = await upsertProject(state.currentProject, state.currentUser);
  if (!saveResult.ok) {
    setStatus(`Save failed: ${saveResult.message}`);
    return;
  }
  state.currentProject = saveResult.project;
  updateProjectView();
  await renderSavedProjects();
  setStatus(
    saveResult.source === "supabase"
      ? `Saved "${state.currentProject.name}" to Supabase.`
      : `Saved "${state.currentProject.name}" locally.`
  );
}

function handlePublishProject() {
  if (!state.currentUser) {
    openAuthModal("login");
    authMessage.textContent = "Please sign in before publishing.";
    return;
  }
  publishMessage.textContent = "";
  document.getElementById("publishTitle").value = state.currentProject.title ?? state.currentProject.name;
  document.getElementById("publishDescription").value = state.currentProject.description ?? "";
  publishModal.classList.remove("hidden");
}

async function handlePublishSubmit(event) {
  event.preventDefault();
  if (!state.currentUser) {
    publishMessage.textContent = "You must be signed in to publish.";
    return;
  }

  const title = document.getElementById("publishTitle").value.trim();
  const description = document.getElementById("publishDescription").value.trim();

  state.currentProject = {
    ...state.currentProject,
    name: state.currentProject.name || title,
    script: codeEditor.value,
    author: state.currentUser.displayName
  };
  const saveResult = await upsertProject(state.currentProject, state.currentUser);
  if (!saveResult.ok) {
    publishMessage.textContent = `Save before publish failed: ${saveResult.message}`;
    return;
  }
  state.currentProject = saveResult.project;

  const result = await publishProject(
    state.currentProject.id,
    title,
    description,
    state.currentUser.displayName,
    state.currentUser
  );

  publishMessage.textContent = result.ok ? "Project published successfully." : result.message;
  if (result.ok) {
    state.currentProject = result.project;
    await renderProjects();
    await renderSavedProjects();
    closeModal(publishModal);
    setStatus(`Published "${result.project.title}".`);
  }
}

function handleNewProject() {
  state.currentProject = createBlankProject(state.currentUser?.displayName ?? "Guest");
  updateProjectView();
  syncCharacterControls();
  runProject();
  setStatus("Created a new project.");
}

function handleAiRequest() {
  if (!state.currentUser) {
    aiResponse.textContent = "Sign in to use the AI assistant.";
    openAuthModal("login");
    authMessage.textContent = "AI access requires an account.";
    return;
  }

  aiResponse.textContent = generateAiSuggestion(aiPrompt.value, codeEditor.value);
  setStatus("Generated a CodeCraft Language suggestion.");
}

async function handleRemixProject() {
  if (!state.detailProject) {
    return;
  }
  if (!state.currentUser) {
    openAuthModal("login");
    authMessage.textContent = "Sign in to save this project to your account.";
    return;
  }

  state.currentProject = {
    ...state.detailProject,
    id: crypto.randomUUID(),
    name: `${state.detailProject.name} Copy`,
    title: `${state.detailProject.title ?? state.detailProject.name} Copy`,
    published: false,
    author: state.currentUser.displayName
  };
  updateProjectView();
  runProject();
  location.hash = "#editor";
  setStatus(`Copied "${state.detailProject.name}" into your editor. Save it to keep it in your account.`);
}

async function copyDetailCode() {
  if (!state.detailProject) {
    return;
  }
  await navigator.clipboard.writeText(state.detailProject.script ?? "");
  setStatus(`Copied the code from "${state.detailProject.name}".`);
}

function exportProject() {
  const payload = {
    id: state.currentProject.id,
    name: state.currentProject.name,
    title: state.currentProject.title ?? state.currentProject.name,
    description: state.currentProject.description ?? "",
    script: codeEditor.value,
    author: state.currentUser?.displayName ?? state.currentProject.author ?? "Guest"
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${payload.name.replace(/\s+/g, "-").toLowerCase() || "codecraft-project"}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  setStatus(`Exported "${payload.name}" as JSON.`);
}

function handleImportFile(event) {
  const [file] = event.target.files ?? [];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(String(reader.result));
      state.currentProject = {
        id: imported.id || crypto.randomUUID(),
        name: imported.name || "Imported Project",
        title: imported.title || imported.name || "Imported Project",
        description: imported.description || "",
        script: imported.script || "",
        author: state.currentUser?.displayName ?? imported.author ?? "Guest",
        published: false
      };
      updateProjectView();
      syncCharacterControls();
      runProject();
      setStatus(`Imported "${state.currentProject.name}" from JSON.`);
    } catch {
      setStatus("That JSON file could not be imported.");
    }
  };
  reader.readAsText(file);
  importProjectInput.value = "";
}

async function renderAll() {
  renderAuthActions();
  await renderProjects();
  await renderSavedProjects();
  await refreshAdminPanel();
  renderAiPanel();
  updateProjectView();
  syncCharacterControls();
  route();

  const hash = location.hash || "";
  if (hash.startsWith("#project-")) {
    const projectId = hash.replace("#project-", "");
    if (!state.detailProject || state.detailProject.id !== projectId) {
      await openProjectDetail(projectId);
    }
  }
}

function bindEvents() {
  window.addEventListener("hashchange", route);
  authForm.addEventListener("submit", (event) => {
    void handleAuthSubmit(event);
  });
  publishForm.addEventListener("submit", (event) => {
    void handlePublishSubmit(event);
  });
  importProjectInput.addEventListener("change", handleImportFile);
  document.getElementById("closeAuthModal").addEventListener("click", () => closeModal(authModal));
  document.getElementById("closePublishModal").addEventListener("click", () => closeModal(publishModal));
  document.getElementById("runBtn").addEventListener("click", runProject);
  document.getElementById("resetStageBtn").addEventListener("click", runProject);
  document.getElementById("saveProjectBtn").addEventListener("click", () => {
    void handleSaveProject();
  });
  document.getElementById("publishProjectBtn").addEventListener("click", handlePublishProject);
  document.getElementById("newProjectBtn").addEventListener("click", handleNewProject);
  document.getElementById("askAiBtn").addEventListener("click", handleAiRequest);
  document.getElementById("refreshAdminBtn").addEventListener("click", () => {
    void refreshAdminPanel();
  });
  adminUserSearch.addEventListener("input", () => {
    void refreshAdminPanel();
  });
  document.getElementById("copyDetailCodeBtn").addEventListener("click", () => {
    void copyDetailCode();
  });
  document.getElementById("remixProjectBtn").addEventListener("click", () => {
    void handleRemixProject();
  });
  document.getElementById("rerunDetailBtn").addEventListener("click", runDetailProject);
  document.getElementById("exportProjectBtn").addEventListener("click", exportProject);
  document.getElementById("importProjectBtn").addEventListener("click", () => importProjectInput.click());
  document.getElementById("applyCharacterBtn").addEventListener("click", () => applyCharacterSettings());
  document.getElementById("createLink").addEventListener("click", () => {
    if (!state.currentProject.script) {
      handleNewProject();
    }
  });

  window.addEventListener("keydown", (event) => state.keys.add(event.key));
  window.addEventListener("keyup", (event) => state.keys.delete(event.key));

  window.addEventListener("click", (event) => {
    if (event.target === authModal) {
      closeModal(authModal);
    }
    if (event.target === publishModal) {
      closeModal(publishModal);
    }
  });
}

async function init() {
  handleAuthRedirectState();
  state.currentUser = await getCurrentUser();
  if (state.currentUser) {
    state.currentProject.author = state.currentUser.displayName;
    const syncResult = await syncCurrentUserProfile(state.currentUser);
    if (!syncResult.ok && isOwnerEmail(state.currentUser.email)) {
      setStatus(`Profile sync warning: ${syncResult.message}`);
    }
  }

  bindEvents();
  await renderAll();
  runProject();

  if (usingSupabaseAuth()) {
    setStatus("Supabase mode is ready. Add your tables from supabase/schema.sql if you have not done that yet.");
  } else {
    setStatus("Local demo mode is active. Add your Supabase URL and anon key in js/supabase-config.js to enable real email verification.");
  }
}

void init();
