// The agent's light and motion show whether a request is in progress.
class Agent {
  show(x, y, thinking = false) {
    push();
    translate(x, y + sin(frameCount * 0.045) * 5);
    noStroke();
    for (let r = 100; r > 45; r -= 10) {
      fill(106, 195, 220, 9);
      circle(0, 0, r);
    }
    fill('#7bb4c7');
    rect(-30, -26, 60, 52, 17);
    fill('#102b39');
    rect(-22, -16, 44, 30, 10);
    fill('#b4edf4');
    circle(-9, -3, thinking ? 4 + sin(frameCount * 0.2) * 3 : 7);
    circle(9, -3, thinking ? 4 + cos(frameCount * 0.2) * 3 : 7);
    pop();
  }
}
