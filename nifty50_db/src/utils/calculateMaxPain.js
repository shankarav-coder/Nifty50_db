// src/utils/calculateMaxPain.js
function calculateMaxPain(strikes, ceOI, peOI) {
  let minPain = Infinity;
  let maxPainStrike = null;

  for (let i = 0; i < strikes.length; i++) {
    let strike = strikes[i];
    let callPain = 0, putPain = 0;

    for (let j = 0; j < strikes.length; j++) {
      callPain += Math.max(0, strikes[j] - strike) * ceOI[j];
      putPain += Math.max(0, strike - strikes[j]) * peOI[j];
    }

    let totalPain = callPain + putPain;
    if (totalPain < minPain) {
      minPain = totalPain;
      maxPainStrike = strike;
    }
  }
  return maxPainStrike;
}

export default calculateMaxPain;
