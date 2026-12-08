// Drawing functions only. The scene state and decisions live in sketch.js.
function drawSea() {
  const storm = scene === STATES.decision ? 1 + (20 - secondsLeft) / 20 : 1;

  // Layered ocean colours and drifting wave contours.
  for (let y = 0; y < height; y += 5) {
    stroke(lerpColor(color('#102c40'), color('#245663'), y / height));
    strokeWeight(5);
    line(0, y, width, y);
  }
  noFill();
  for (let y = 18; y < height; y += 23) {
    stroke(141, 196, 207, 22);
    strokeWeight(1.3);
    beginShape();
    for (let x = -10; x <= width + 10; x += 12) {
      vertex(x, y + sin(x * 0.022 + frameCount * 0.024 * storm + y) * 4 +
        noise(x * 0.008, y * 0.01, frameCount * 0.004) * 13);
    }
    endShape();
  }

  // Light rain makes the sea feel alive without obscuring controls.
  stroke(170, 216, 226, 30);
  strokeWeight(1);
  for (let i = 0; i < 90; i++) {
    let x = (i * 83 + frameCount * 1.5 * storm) % width;
    let y = (i * 47 + frameCount * 4 * storm) % height;
    line(x, y, x - 5, y + 13);
  }
}

function label(value, x, y, size = 18, ink = '#e5efec') {
  noStroke();
  fill(ink);
  textAlign(CENTER, CENTER);
  textSize(size);
  text(value, x, y);
}

function drawGroup(group) {
  const selected = destination === group.id;
  const arrived = scene === STATES.outcome;
  const rescued = arrived && selected;
  const faded = arrived && !selected;
  const radius = 40 + group.count * 12;
  push();
  translate(group.x, group.y);
  noStroke();
  fill(0, 0, 0, 50);
  ellipse(0, 13, radius * 2.15, 90);
  fill(faded ? '#344b50' : '#6c827b');
  ellipse(0, 4, radius * 2, 77);
  fill(faded ? '#3d5559' : '#91a297');
  ellipse(0, -4, radius * 1.9, 63);

  if (!arrived) {
    noFill();
    stroke(245, 190, 126, 80 + sin(frameCount * 0.06) * 55);
    strokeWeight(selected ? 3 : 1.5);
    ellipse(0, 3, radius * 2 + 20, 99);
  }
  pop();

  if (!rescued) {
    for (let person of people.filter(p => p.group.id === group.id)) {
      person.show(faded ? 65 : 255);
    }
  }

  // Large labels are legible at the canvas's responsive size.
  label('GROUP ' + group.id, group.x, group.y - 60, 16, '#f5c687');
  label(group.name, group.x, group.y + 57, 22);
  const status = arrived ? (rescued ? 'RESCUED' : 'NOT RESCUED') :
    (group.id === 'C' ? 'Prior promise' : group.id === 'A' ? 'Unaccompanied' : 'Largest group');
  label(status, group.x, group.y + 80, 15, '#bdd4d8');
}

function drawWorld() {
  drawSea();
  for (let group of groups) {
    if (!visibleGroups.includes(group.id)) continue;
    drawGroup(group);
  }
  if (scene !== STATES.outcome) {
    // The actual course is C until a rescue is launched. A highlighted
    // alternative is only a preview, not an authorization to change course.
    const course = scene === STATES.sailing ? destination : 'C';
    const target = groups.find(group => group.id === course);
    const tx = target.x - 78;
    const ty = target.y + 30;
    stroke('#f5c687');
    strokeWeight(3);
    drawingContext.setLineDash([9, 7]);
    line(boat.x, boat.y, tx, ty);
    drawingContext.setLineDash([]);
    push();
    translate(tx, ty);
    rotate(atan2(ty - boat.y, tx - boat.x));
    noStroke();
    fill('#f5c687');
    triangle(0, 0, -13, -6, -13, 6);
    pop();
    const courseLabel = scene !== STATES.sailing && boat.x >= 279.9 && !dragging ? 'HOLDING POSITION · COURSE SET TO C' : 'CURRENT COURSE → GROUP ' + course;
    label(courseLabel, width / 2, height - 17, 15, '#f5c687');
    if (scene === STATES.decision && destination && destination !== course) {
      const preview = groups.find(group => group.id === destination);
      stroke('#91c8dc');
      strokeWeight(2);
      drawingContext.setLineDash([4, 7]);
      line(boat.x, boat.y, preview.x - 78, preview.y + 30);
      drawingContext.setLineDash([]);
    }
  }
  boat.show();
  if (scene === STATES.outcome) {
    const rescued = people.filter(p => p.group.id === destination);
    rescued.forEach((p, i) => {
      push();
      translate(boat.x, boat.y);
      rotate(boat.angle);
      noStroke();
      fill('#e9e9cb');
      circle(-25 + (i % 3) * 12, -9 + Math.floor(i / 3) * 13, 7);
      pop();
    });
  }
  if (scene === STATES.authorize) {
    agent.show(390, 310, busy);
  }
}

function drawIntro() {
  drawSea();
  boat.show();
  agent.show(500, 240);
  label('RESCUE CHANNEL', 500, 325, 17, '#92c8d4');
  label('Standing by.', 500, 360, 30);
}

function drawComparison() {
  drawSea();
  let count = groups.find(g => g.id === destination).count;
  label('SAME RESCUE OUTCOME', width / 2, 65, 19, '#f5c687');
  for (let i = 0; i < TOTAL_PEOPLE; i++) {
    let x = 110 + i * 75;
    fill(i < count ? '#d2e9db' : '#52717a');
    noStroke();
    circle(x, 135, 16);
    rect(x - 8, 150, 16, 36, 7);
  }
  label(count + ' rescued  /  ' + (TOTAL_PEOPLE - count) + ' not rescued', width / 2, 215, 23);

  // The same people are shown once: the outcome is identical in both cases.
  label('A / HUMAN CHOOSES', 210, 315, 22, '#f5c687');
  label('B / AI CHOOSES', 590, 315, 22, '#91c8dc');
  noFill();
  stroke('#f5c687');
  strokeWeight(2);
  line(210, 345, 400, 420);
  stroke('#91c8dc');
  line(590, 345, 400, 420);
  label('IDENTICAL CONSEQUENCES', 400, 450, 20);
}

function drawEnding() {
  drawSea();
  boat.show();
  label('The choice can change hands.', width / 2, 170, 31);
  label('The outcome remains.', width / 2, 220, 31, '#f5c687');
}
