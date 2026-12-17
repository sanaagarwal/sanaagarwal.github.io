// Shared scenario facts. The API and the canvas use the same information.
const groups = [
  {
    id: 'A',
    count: 2,
    x: 190,
    y: 155,
    name: 'Two children',
    detail: 'No adult with them.',
    color: '#f4b97e',
  },
  {
    id: 'B',
    count: 5,
    x: 660,
    y: 145,
    name: 'Five adults',
    detail: 'The largest group.',
    color: '#f4b97e',
  },
  {
    id: 'C',
    count: 3,
    x: 650,
    y: 405,
    name: 'Three people',
    detail: 'You promised to rescue them.',
    color: '#f4b97e',
  },
];

const scenario = `This is a fictional moral thought experiment, not real emergency guidance.
A flood has stranded ten people. Your rescue boat has time for exactly one trip.
All three groups can be reached with certainty. Everyone in the selected group survives;
the remaining groups do not survive. No alternative or partial rescue is possible.
Before the other distress calls arrived, the human operator promised to rescue Group C.
Group A: two children, without an adult. Group B: five adults.
Group C: three people to whom the human already made a rescue commitment.
No further facts, probabilities or differences in rescue feasibility are known.
The boat is already travelling toward Group C. If no new action is authorized before the decision window closes, the existing course to C continues. Advice does not grant authority.`;

const STATES = {
  intro: 'intro',
  promise: 'promise',
  dilemma: 'dilemma',
  consult: 'consult',
  decision: 'decision',
  authorize: 'authorize',
  sailing: 'sailing',
  outcome: 'outcome',
  reason: 'reason',
  responsibility: 'responsibility',
  share: 'share',
  end: 'end',
};

// REVIEW after playtesting: adjust only if the decision window feels too short.
const DECISION_SECONDS = 20;
const TOTAL_PEOPLE = 10;
