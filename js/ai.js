function makeSnippet(prompt) {
  const text = prompt.toLowerCase();

  if (text.includes("jump")) {
    return `IfKey("Space")
Jump(15)
EndIf`;
  }

  if (text.includes("movement") || text.includes("move")) {
    return `IfKey("ArrowRight")
MoveCharacter(4)
EndIf

IfKey("ArrowLeft")
MoveCharacter(-4)
EndIf`;
  }

  if (text.includes("score")) {
    return `Set(score, 0)

If(score > 100)
SetSkin("winner")
EndIf`;
  }

  if (text.includes("spin") || text.includes("rotate")) {
    return `Forever
RotateCharacter(2)
EndForever`;
  }

  return `WhenStart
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
EndForever`;
}

export function generateAiSuggestion(prompt, currentCode) {
  const trimmed = prompt.trim();
  const snippet = makeSnippet(trimmed);
  const hasStarterLoop = currentCode.includes("Forever");
  const intro = hasStarterLoop
    ? "I found the current gameplay loop and generated a matching CCL addition:"
    : "I generated a beginner-friendly CCL starter script:";

  return `${intro}

${snippet}

Tip: paste this into your script and press Run.`;
}
