
class Personality {
  constructor(color, fleeSpeed) {
    this.color = color;
    this.fleeSpeed = fleeSpeed;
  }

  chase(creature, target) {}

  // fly away from the disturbance
  flee(creature, target) {
    let angle = atan2(creature.y - target.y,
        creature.x - target.x);

    creature.x += cos(angle) * this.fleeSpeed;
    creature.y += sin(angle) * this.fleeSpeed;
  }
}

class Brave extends Personality {
  constructor() {
    super([230, 181, 100], 2);
  }

  // flies directly towards the light and flutters close to it
  chase(creature, target) {
    let x = target.x + cos(frameCount * 0.1 + creature.phase) * 15;
    let y = target.y + sin(frameCount * 0.1 + creature.phase) * 15;

    creature.x = lerp(creature.x, x, 0.09);
    creature.y = lerp(creature.y, y, 0.09);
  }
}

class Timid extends Personality {
  constructor() {
    super([160, 195, 220], 5);
  }

  // hovers at a safe distance from the lantern
  chase(creature, target) {
    let angle = atan2(creature.y - target.y,
        creature.x - target.x);

    let distance = 75 + sin(frameCount * 0.06 + creature.phase) * 12;

    let x = target.x + cos(angle) * distance;
    let y = target.y + sin(angle) * distance;

    creature.x = lerp(creature.x, x, 0.04);
    creature.y = lerp(creature.y, y, 0.04);
  }
}

class Flutterer extends Personality {
  constructor() {
    super([205, 160, 225], 3);
  }

  // continuously circles around the lantern
  chase(creature, target) {
    let angle = atan2(creature.y - target.y,
        creature.x - target.x);

    angle += 0.07;

    let radius = 45 + sin(creature.phase) * 8;

    let x = target.x + cos(angle) * radius;
    let y = target.y + sin(angle) * radius;

    creature.x = lerp(creature.x, x, 0.4);
    creature.y = lerp(creature.y, y, 0.4);
  }
}

function randomPersonality() {
  return random([
    new Brave(),
    new Timid(),
    new Flutterer()
  ]);
}
