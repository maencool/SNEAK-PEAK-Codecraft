import { jumpCharacter } from "./physics.js";

function parseArgs(rawArgs) {
  if (!rawArgs.trim()) {
    return [];
  }

  const args = [];
  let current = "";
  let depth = 0;
  let inQuote = false;

  for (const char of rawArgs) {
    if (char === "\"") {
      inQuote = !inQuote;
    }

    if (!inQuote) {
      if (char === "(") {
        depth += 1;
      } else if (char === ")") {
        depth -= 1;
      } else if (char === "," && depth === 0) {
        args.push(current.trim());
        current = "";
        continue;
      }
    }

    current += char;
  }

  if (current.trim()) {
    args.push(current.trim());
  }

  return args.map((item) => item.replace(/^"(.*)"$/, "$1"));
}

function resolveValue(token, runtime) {
  if (token === undefined) {
    return 0;
  }

  if (token.startsWith("X(") || token.startsWith("Y(")) {
    return Number(token.slice(2, -1));
  }

  if (token.startsWith("\"") && token.endsWith("\"")) {
    return token.slice(1, -1);
  }

  if (!Number.isNaN(Number(token))) {
    return Number(token);
  }

  return runtime.variables[token] ?? token;
}

function compareExpression(expression, runtime) {
  const sanitized = expression.replace(/\b([a-zA-Z_][\w]*)\b/g, (match) => {
    if (Object.hasOwn(runtime.variables, match)) {
      return JSON.stringify(runtime.variables[match]);
    }
    return match;
  });

  try {
    return Function(`return (${sanitized});`)();
  } catch {
    return false;
  }
}

function collectBlock(lines, startIndex, startTokens, endToken) {
  const block = [];
  let depth = 1;
  let index = startIndex;

  while (index + 1 < lines.length && depth > 0) {
    index += 1;
    const line = lines[index];

    if (startTokens.some((token) => line.startsWith(token))) {
      depth += 1;
    } else if (line === endToken) {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    }

    if (depth > 0) {
      block.push(line);
    }
  }

  return { block, index };
}

function splitBlocks(lines) {
  const blocks = { start: [], forever: [] };
  let current = blocks.start;

  for (const line of lines) {
    if (line === "WhenStart") {
      current = blocks.start;
      continue;
    }
    if (line === "Forever") {
      current = blocks.forever;
      continue;
    }
    if (line === "EndForever") {
      current = blocks.start;
      continue;
    }
    current.push(line);
  }

  return blocks;
}

function runCommand(command, args, runtime) {
  const { character, variables } = runtime;

  switch (command) {
    case "MoveCharacter":
      character.vx += resolveValue(args[0], runtime);
      character.direction = character.vx >= 0 ? 0 : 180;
      break;
    case "GoPos":
      character.x = resolveValue(args[0], runtime);
      character.y = resolveValue(args[1], runtime);
      break;
    case "Jump":
      jumpCharacter(character, resolveValue(args[0], runtime));
      break;
    case "RotateCharacter":
      character.rotation += resolveValue(args[0], runtime);
      break;
    case "Set":
      variables[args[0]] = resolveValue(args[1], runtime);
      break;
    case "Change":
      variables[args[0]] = Number(variables[args[0]] ?? 0) + Number(resolveValue(args[1], runtime));
      break;
    case "SetSkin":
      character.skin = args[0];
      character.color = args[0] === "winner" ? "#22a447" : "#1c1c1c";
      break;
    case "NextSkin":
      character.skin = character.skin === "default" ? "winner" : "default";
      character.color = character.skin === "winner" ? "#22a447" : "#1c1c1c";
      break;
    case "SetSize":
      character.width = Number(resolveValue(args[0], runtime));
      character.height = Number(resolveValue(args[0], runtime));
      break;
    case "SetGravity":
      character.gravity = Number(resolveValue(args[0], runtime));
      break;
    default:
      break;
  }
}

function executeLines(lines, runtime) {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line || line.startsWith("//")) {
      continue;
    }

    const ifMatch = line.match(/^If\((.+)\)$/);
    const ifKeyMatch = line.match(/^IfKey\("(.+)"\)$/);
    const repeatMatch = line.match(/^Repeat\((.+)\)$/);
    const functionMatch = line.match(/^Function\((.+)\)$/);
    const callMatch = line.match(/^Call\((.+)\)$/);

    if (ifMatch || ifKeyMatch) {
      const { block, index: endIndex } = collectBlock(lines, index, ["If(", "IfKey("], "EndIf");
      index = endIndex;

      const shouldRun = ifMatch
        ? compareExpression(ifMatch[1], runtime)
        : runtime.keys.has(ifKeyMatch[1]);

      if (shouldRun) {
        executeLines(block, runtime);
      }
      continue;
    }

    if (repeatMatch) {
      const { block, index: endIndex } = collectBlock(lines, index, ["Repeat("], "EndRepeat");
      index = endIndex;
      const count = Number(resolveValue(repeatMatch[1], runtime));
      for (let repeatIndex = 0; repeatIndex < count; repeatIndex += 1) {
        executeLines(block, runtime);
      }
      continue;
    }

    if (functionMatch) {
      const { block, index: endIndex } = collectBlock(lines, index, ["Function("], "EndFunction");
      index = endIndex;
      runtime.functions[functionMatch[1]] = block;
      continue;
    }

    if (callMatch) {
      const block = runtime.functions[callMatch[1]] ?? [];
      executeLines(block, runtime);
      continue;
    }

    if (line === "EndIf" || line === "EndRepeat" || line === "EndFunction") {
      continue;
    }

    const commandMatch = line.match(/^([A-Za-z]+)\((.*)\)$/);
    if (!commandMatch) {
      continue;
    }

    const [, command, rawArgs] = commandMatch;
    runCommand(command, parseArgs(rawArgs), runtime);
  }
}

export function createRuntime(script, character, keys) {
  const lines = script
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const blocks = splitBlocks(lines);
  const runtime = {
    character,
    keys,
    variables: {},
    functions: {}
  };

  executeLines(blocks.start, runtime);

  return {
    tick() {
      executeLines(blocks.forever, runtime);
      return runtime;
    },
    runtime
  };
}
