const USERS_KEY = "codecraft_users";
const PROJECTS_KEY = "codecraft_projects";
const SESSION_KEY = "codecraft_session";

const defaultProjects = [
  {
    id: "sample-bounce",
    name: "Sky Jumper",
    title: "Sky Jumper",
    description: "A starter project with left, right, and jump controls.",
    script: `WhenStart
Set(score, 0)
SetSkin("default")

Forever
IfKey("ArrowRight")
MoveCharacter(4)
EndIf

IfKey("ArrowLeft")
MoveCharacter(-4)
EndIf

IfKey("Space")
Jump(14)
EndIf

RotateCharacter(1)
EndForever`,
    published: true,
    author: "CodeCraft Team"
  },
  {
    id: "sample-racer",
    name: "Forest Runner",
    title: "Forest Runner",
    description: "A quick demo showing movement and auto-rotation.",
    script: `WhenStart
GoPos(X(120), Y(260))

Forever
MoveCharacter(2)
IfKey("ArrowUp")
Jump(12)
EndIf
RotateCharacter(2)
EndForever`,
    published: true,
    author: "CodeCraft Team"
  }
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function ensureSeedData() {
  if (!localStorage.getItem(PROJECTS_KEY)) {
    writeJson(PROJECTS_KEY, defaultProjects);
  }
  if (!localStorage.getItem(USERS_KEY)) {
    writeJson(USERS_KEY, []);
  }
}

export function getUsers() {
  return readJson(USERS_KEY, []);
}

export function saveUsers(users) {
  writeJson(USERS_KEY, users);
}

export function getSessionUser() {
  return readJson(SESSION_KEY, null);
}

export function saveSessionUser(user) {
  writeJson(SESSION_KEY, user);
}

export function clearSessionUser() {
  localStorage.removeItem(SESSION_KEY);
}

export function getProjects() {
  return readJson(PROJECTS_KEY, defaultProjects);
}

export function saveProjects(projects) {
  writeJson(PROJECTS_KEY, projects);
}
