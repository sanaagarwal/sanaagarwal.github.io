// A simple p5.js chart for the final results page.
function setup() {
    const canvas = createCanvas(650, 115);
    canvas.parent('chart');
    textFont('sans-serif');
}

function draw() {
    const chart = document.querySelector('#chart');
    chart.hidden = currentScreen !== 'results';
    if (currentScreen !== 'results') {
        return;
    }
    background('#171523');
    const counts = countChoices();
    const colors = ['#ad8298', '#7495b3', '#b99a68'];
    for (let i = 0; i < counts.length; i++) {
        const y = 8 + i * 35;
        noStroke();
        fill('#f1eef9');
        textSize(15);
        text(counts[i].name, 5, y + 16);
        fill('#39354d');
        rect(180, y, 360, 18, 4);
        fill(colors[i]);
        rect(180, y, 360 * counts[i].count / totalRounds, 18, 4);
        fill('#f1eef9');
        text(`${counts[i].count}/${totalRounds}`, 555, y + 16);
    }
}
