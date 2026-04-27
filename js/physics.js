export function createInitialCharacter() {
  return {
    x: 120,
    y: 260,
    width: 48,
    height: 48,
    rotation: 0,
    vx: 0,
    vy: 0,
    gravity: 0.7,
    groundY: 310,
    onGround: false,
    color: "#1c1c1c",
    skin: "default",
    direction: 0
  };
}

export function resetCharacter(character) {
  Object.assign(character, createInitialCharacter());
}

export function jumpCharacter(character, strength) {
  if (character.onGround) {
    character.vy = -Math.abs(strength);
    character.onGround = false;
  }
}

export function updatePhysics(character, canvas) {
  character.vy += character.gravity;
  character.x += character.vx;
  character.y += character.vy;

  character.x = Math.max(0, Math.min(canvas.width - character.width, character.x));

  if (character.y + character.height >= character.groundY) {
    character.y = character.groundY - character.height;
    character.vy = 0;
    character.onGround = true;
  }

  if (character.y < 0) {
    character.y = 0;
    character.vy = 0;
  }

  character.vx *= 0.86;
}

export function drawStage(ctx, canvas, character) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#eef8f0");
  gradient.addColorStop(1, "#d7eddc");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#9cc07c";
  ctx.fillRect(0, character.groundY, canvas.width, canvas.height - character.groundY);

  ctx.save();
  ctx.translate(character.x + character.width / 2, character.y + character.height / 2);
  ctx.rotate((character.rotation * Math.PI) / 180);
  ctx.fillStyle = character.color;
  ctx.fillRect(-character.width / 2, -character.height / 2, character.width, character.height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-8, -8, 6, 6);
  ctx.fillRect(2, -8, 6, 6);
  ctx.restore();
}
