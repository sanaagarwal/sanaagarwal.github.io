// The boat uses interpolation for its movement and an array for its wake.
class Boat {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 75;
    this.y = 405;
    this.angle = 0;
    this.wake = [];
  }

  moveTo(x, y, speed = 0.045) {
    if (dist(this.x, this.y, x, y) > 0.001) {
      this.angle = atan2(y - this.y, x - this.x);
      this.x = lerp(this.x, x, speed);
      this.y = lerp(this.y, y, speed);
      if (frameCount % 4 === 0) {
        this.wake.push({ x: this.x, y: this.y, life: 45 });
      }
    }
  }

  show() {
    for (let ripple of this.wake) {
      noFill();
      stroke(185, 229, 235, ripple.life * 3);
      strokeWeight(2);
      ellipse(ripple.x, ripple.y, 25 + (45 - ripple.life) * 2, 12 + (45 - ripple.life));
      ripple.life--;
    }
    this.wake = this.wake.filter((ripple) => ripple.life > 0);

    push();
    translate(this.x, this.y + sin(frameCount * 0.05) * 2);
    rotate(this.angle);
    noStroke();
    fill(244, 195, 116, 20);
    triangle(35, -8, 145, -48, 145, 48);
    fill('#0c2530');
    ellipse(-3, 6, 100, 48);
    fill('#d39454');
    beginShape();
    vertex(-43, -24);
    vertex(20, -24);
    vertex(47, 0);
    vertex(20, 24);
    vertex(-43, 24);
    endShape(CLOSE);
    fill('#dce8e6');
    rect(-18, -18, 39, 36, 6);
    fill('#345967');
    rect(7, -14, 11, 28, 3);
    fill('#f9dca4');
    circle(32, 0, 7);
    pop();
  }
}
