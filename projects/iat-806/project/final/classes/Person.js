// A small animated silhouette. People have equal visual importance.
class Person {
  constructor(group, index) {
    this.group = group;
    this.x = group.x + (index - (group.count - 1) / 2) * 24;
    this.y = group.y;
    this.phase = random(TWO_PI);
  }

  show(opacity = 255, x = this.x, y = this.y) {
    push();
    translate(x, y + sin(frameCount * 0.045 + this.phase) * 1.5);
    if (this.group.id === 'A') scale(0.78);
    stroke(231, 236, 222, opacity);
    strokeWeight(4);
    strokeCap(ROUND);
    line(0, 0, 0, 16);
    line(0, 16, -6, 24);
    line(0, 16, 6, 24);
    line(0, 4, -8, -4 + sin(frameCount * 0.07 + this.phase) * 4);
    line(0, 4, 8, 10);
    noStroke();
    fill(231, 236, 222, opacity);
    circle(0, -9, 11);
    pop();
  }
}
