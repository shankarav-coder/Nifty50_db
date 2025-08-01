// src/utils/greeksHelpers.js

export function cumulativeNormalDistribution(x) {
  // Your implementation here ...
}

export function blackScholesGreeks(S, K, r, T, sigma, optionType) {
  // Your implementation here ...
}

export function calculateTimeToExpiry(expiryDateStr) {
  // Your implementation here ...
}

export function getATM(filteredStrikes, spotPrice) {
  if (!filteredStrikes || filteredStrikes.length === 0 || spotPrice == null) return null;
  let minDiff = Infinity, atm = filteredStrikes[0];
  filteredStrikes.forEach(s => {
    const diff = Math.abs(s - spotPrice);
    if (diff < minDiff) {
      minDiff = diff;
      atm = s;
    }
  });
  return atm;
}
