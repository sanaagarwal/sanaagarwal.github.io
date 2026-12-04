
const STATES = {
  wandering: "wandering",
  chasing: "chasing",
  fleeing: "fleeing",
  confused: "confused",
};

let creatures = [];
let gardenLantern = null;

let flash = 0;

function setup() {
  let canvas = createCanvas(600, 400);
  canvas.parent("sketch-holder");

  for (let i = 0; i < 20; i++) {
    creatures.push(
        new Creature(random(width), random(height), randomPersonality()),
    );
  }
}

function draw() {
  background(20, 42, 34);
  drawGarden();

  // the mouse is a handheld lantern
  let target = { x: mouseX, y: mouseY };
  drawLantern(target);

  // bright flash when the mouse is clicked
  if (flash > 0) {
    noStroke();
    fill(255, 240, 180, flash);
    circle(mouseX, mouseY, 200);

    flash -= 15;
  }

  if (gardenLantern) {
    drawLantern(gardenLantern);
  }

  for (let c of creatures) {
    let closest = target;

    // each moth follows whichever lantern is closer
    if (gardenLantern) {
      let d1 = dist(c.x, c.y, target.x, target.y);
      let d2 = dist(c.x, c.y, gardenLantern.x, gardenLantern.y);

      if (d2 < d1) {
        closest = gardenLantern;
      }
    }

    c.target = closest;
    c.update(closest);
  }

  // prevent moths from overlapping
  separateMoths();

  for (let c of creatures) {
    c.show(c.target);
  }

  noStroke();
  fill(225, 235, 210);
  textSize(20);
  text("After Dark: A Moth Garden", 15, 27);
  textSize(12);
  text("Move: carry lantern   •   Click: disturb moths", 15, 46);
  text("F: place garden lantern   •   R: remove it", 15, 62);
}

function keyPressed() {
  if (key === "f" || key === "F") {
    gardenLantern = { x: mouseX, y: mouseY };
  }

  if (key === "r" || key === "R") {
    gardenLantern = null;
  }
}

function mousePressed() {
  flash = 255;
  for (let c of creatures) {
    if (dist(c.x, c.y, mouseX, mouseY) < 150) {
      c.state = STATES.fleeing;
      c.scareTarget = { x: mouseX, y: mouseY };
      c.fleeFrames = 60;
    }
  }
}

class Creature {
  constructor(x, y, personality) {
    this.x = x;
    this.y = y;
    this.personality = personality;
    this.state = STATES.wandering;
    this.scareTarget = null;
    this.fleeFrames = 0;

    // gives each moth slightly different movement
    this.phase = random(TWO_PI);
  }

  update(target) {
    let d = dist(this.x, this.y, target.x, target.y);

    // check if both lanterns are similarly attractive
      let confused = false;

      if (gardenLantern) {
        let d1 = dist(this.x, this.y, mouseX, mouseY);
        let d2 = dist(this.x, this.y, gardenLantern.x, gardenLantern.y);
        let separation = dist(mouseX, mouseY, gardenLantern.x, gardenLantern.y);

        confused = d1 < 150 && d2 < 150 &&
            abs(d1 - d2) < 65 && separation > 40;
      }

    if (confused && this.state !== STATES.fleeing) {
      this.state = STATES.confused;
    }

    switch (this.state) {
      case STATES.wandering:
        this.wander();

        if (d < 100) {
          this.state = STATES.chasing;
        }
        break;

      case STATES.chasing:
        this.personality.chase(this, target);

        if (d > 150) {
          this.state = STATES.wandering;
        }
        break;

      case STATES.confused:
        if (confused) {
          // find the midpoint between the lanterns
          let x = (mouseX + gardenLantern.x) / 2;
          let y = (mouseY + gardenLantern.y) / 2;

          let angle = atan2(gardenLantern.y - mouseY,
              gardenLantern.x - mouseX);

          // move back and forth without moving in sync
          let sway = sin(frameCount * 0.08 + this.phase) * 25;
          let spread = cos(this.phase) * 35;

          this.x = lerp(this.x, x + cos(angle) * sway - sin(angle) * spread, 0.1);
          this.y = lerp(this.y, y + sin(angle) * sway + cos(angle) * spread, 0.1);
        } else {
          this.state = STATES.chasing;
        }
        break;

      case STATES.fleeing:
        this.personality.flee(this, this.scareTarget);
        this.fleeFrames--;

        if (this.fleeFrames <= 0) {
          this.state = STATES.wandering;
        }
        break;
    }

    // stay on the canvas
    this.x = constrain(this.x, 15, width - 15);
    this.y = constrain(this.y, 15, height - 15);
  }

  wander() {
    this.x += random(-2, 2);
    this.y += random(-2, 2);
  }

  show(target) {
    let angle = atan2(target.y - this.y, target.x - this.x);

    if (this.state === STATES.fleeing) {
      angle = atan2(this.y - this.scareTarget.y,
          this.x - this.scareTarget.x);
    }

    let wingWidth = 12 + sin(frameCount * 0.5 + this.phase) * 5;

    push();
    translate(this.x, this.y);
    rotate(angle + PI / 2);
    noStroke();

    // four wings
    fill(this.personality.color);
    ellipse(-7, -3, wingWidth, 15);
    ellipse(7, -3, wingWidth, 15);
    ellipse(-5, 5, wingWidth * 0.7, 12);
    ellipse(5, 5, wingWidth * 0.7, 12);

    // body
    fill(92, 76, 62);
    ellipse(0, 0, 5, 19);

    // antennae
    stroke(220, 210, 185);
    strokeWeight(1);
    line(-1, -8, -5, -14);
    line(1, -8, 5, -14);
    pop();

    // show a question mark when confused
    if (this.state === STATES.confused) {
      noStroke();
      fill(255, 230, 150);
      textSize(16);
      text("?", this.x - 4, this.y - 20);
    }
  }
}

// push moths apart when they get too close
function separateMoths() {
  // repeat twice to help separate crowded groups
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < creatures.length; i++) {
      for (let j = i + 1; j < creatures.length; j++) {
        let a = creatures[i];
        let b = creatures[j];

        let d = dist(a.x, a.y, b.x, b.y);

        if (d < 30) {
          let angle = atan2(b.y - a.y, b.x - a.x);
          let push = (30 - d) / 2;

          a.x -= cos(angle) * push;
          a.y -= sin(angle) * push;

          b.x += cos(angle) * push;
          b.y += sin(angle) * push;
        }
      }
    }

    for (let c of creatures) {
      c.x = constrain(c.x, 15, width - 15);
      c.y = constrain(c.y, 15, height - 15);
    }
  }
}

function drawLantern(target) {
  push();
  translate(target.x, target.y);
  noStroke();

  // overlapping circles create a glow
  for (let r = 200; r > 0; r -= 20) {
    fill(255, 205, 100, 9);
    circle(0, 0, r);
  }

  stroke(200, 170, 100);
  strokeWeight(2);
  fill(255, 232, 160);
  rect(-7, -10, 14, 20, 3);
  line(-8, -10, 8, -10);
  line(-8, 10, 8, 10);
  noFill();
  arc(0, -10, 8, 8, PI, TWO_PI);
  pop();
}

function drawGarden() {
  // grass and leaves along the bottom
  noStroke();
  fill(30, 65, 47);

  for (let x = 0; x < width; x += 22) {
    ellipse(x, height, 35, 45 + 15 * sin(x));
  }

  stroke(54, 86, 58);
  strokeWeight(2);

  for (let x = 10; x < width; x += 35) {
    let h = 25 + 12 * sin(x);
    line(x, height, x - 10, height - h);
    line(x, height, x + 8, height - h - 7);
  }
}
