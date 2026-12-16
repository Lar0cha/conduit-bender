// Bend math, using the field tables in reference-tables/. Unit-agnostic: pass inches or mm,
// get the same unit back (except take-up, which comes from the table for the chosen unit).
const rad = deg => deg * Math.PI / 180;

// 1-compensacion-curva-90: take-up (deduct) for a 90.
const TAKE_UP = {
  in: { '1/2" EMT': 5, '3/4" EMT': 6, '1/2" rigid': 6, '1" EMT': 8, '3/4" rigid': 8, '1-1/4" EMT': 11, '1" rigid': 11 },
  mm: { '1/2" EMT': 127, '3/4" EMT': 152, '1/2" rigid': 152, '1" EMT': 203, '3/4" rigid': 203, '1-1/4" EMT': 279, '1" rigid': 279 },
};

// 2-formulas-offsets: multiplier and shrink per inch of offset, by bend angle.
const OFFSET = { 10: [6, 1 / 16], 22.5: [2.6, 3 / 16], 30: [2, 1 / 4], 45: [1.4, 3 / 8], 60: [1.2, 1 / 2] };

// 3-formulas-saddle-3-curvas: per inch of obstacle, [shrink added to center, center to side mark].
// 30° center is not in the table: 15° sides, csc 15° ≈ 3.9" per inch, shrink ≈ 1/8" per inch.
const SADDLE3 = { 30: [1 / 8, 3.9], 45: [3 / 16, 2.5], 60: [1 / 4, 2] };

// Offset: distance between the two marks and how much the run shrinks.
function offset(height, angleDeg) {
  const [mult, shrink] = OFFSET[angleDeg];
  return { distance: height * mult, shrink: height * shrink };
}

// 90° stub-up: mark measured from the conduit end, arrow on the mark.
function stub90(height, size, unit) {
  return { mark: height - TAKE_UP[unit][size] };
}

// Back-to-back 90: mark at the outside-to-outside length from the back of the first 90,
// then put the bender's star (back-of-90 mark) on it, bender facing the other way.
function backToBack(length) {
  return { mark: length };
}

// 3-point saddle, 30°, 45° or 60° center (sides are half). dist = conduit end to obstacle center.
// length = obstacle length along the run: the pipe slopes down from the peak, so the
// center is raised by (length/2)·tan(side angle) to clear both edges.
function saddle3(obstacle, dist, length = 0, centerDeg = 45) {
  const height = obstacle + (length / 2) * Math.tan(rad(centerDeg / 2));
  const [shrink, side] = SADDLE3[centerDeg].map(k => k * height);
  const center = dist + shrink;
  return { first: center - side, center, last: center + side, shrink, height };
}

// 4-point saddle: two offsets. dist = conduit end to where the obstacle starts.
function saddle4(height, width, dist, angleDeg) {
  const o = offset(height, angleDeg);
  const m2 = dist + o.shrink;
  return { marks: [m2 - o.distance, m2, m2 + width, m2 + width + o.distance], shrink: 2 * o.shrink };
}

// Kick: one bend that rises height. travel = pipe length in the slope, run = floor distance.
function kick(height, angleDeg) {
  return { travel: height * OFFSET[angleDeg][0], run: height / Math.tan(rad(angleDeg)) };
}

// Rolling offset: rise and roll at right angles. Bend it as a normal offset of the true (diagonal)
// height, with the conduit turned roll degrees from vertical in the bender.
function rollingOffset(rise, roll, angleDeg) {
  const trueH = Math.hypot(rise, roll);
  return { ...offset(trueH, angleDeg), trueH, roll: Math.atan2(roll, rise) * 180 / Math.PI };
}

// Parallel offsets: each next pipe's marks move by spacing × tan(angle/2) (center-to-center spacing).
function parallelShift(spacing, angleDeg) {
  return spacing * Math.tan(rad(angleDeg / 2));
}

// Several bends on one stick. Each bend: {type: "offset"|"kick"|"s3", pos, h, a}, pos = where it
// sits on the finished run, from the end. Shrink of earlier bends pushes later marks out.
function multi(bends) {
  let acc = 0;
  return [...bends].sort((p, q) => p.pos - q.pos).map(b => {
    let marks;
    if (b.type === "offset") {
      const o = offset(b.h, b.a), m1 = b.pos + acc;
      marks = [m1, m1 + o.distance]; acc += o.shrink;
    } else if (b.type === "kick") {
      marks = [b.pos + acc];
    } else {
      const s = saddle3(b.h, b.pos + acc);
      marks = [s.first, s.center, s.last]; acc += 2 * s.shrink; // table shrink is to the center; the far side shrinks as much again
    }
    return { ...b, marks, shrinkSoFar: acc };
  });
}

// Lengths typed as "30", "30.5", "30 1/2" or "1/2".
function parseLen(str) {
  const m = String(str).trim().match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?$/);
  if (!m || (!m[1] && !m[2]) || m[3] === "0") return NaN;
  return (parseFloat(m[1]) || 0) + (m[2] ? m[2] / m[3] : 0);
}

// Read like a tape: inches to the nearest 1/8" (29.61 → 29 5/8"), mm to the nearest whole mm.
// step = 16 gives sixteenths, for the reference tables.
function tape(x, unit, step = 8) {
  if (unit === "mm") return `${Math.round(x)} mm`;
  const parts = Math.round(x * step);
  let whole = Math.floor(parts / step), num = parts % step, den = step;
  while (num && num % 2 === 0) { num /= 2; den /= 2; }
  return num ? `${whole ? whole + " " : ""}${num}/${den}"` : `${whole}"`;
}

if (typeof module !== "undefined") module.exports = { TAKE_UP, offset, stub90, backToBack, saddle3, saddle4, kick, rollingOffset, parallelShift, multi, parseLen, tape };
