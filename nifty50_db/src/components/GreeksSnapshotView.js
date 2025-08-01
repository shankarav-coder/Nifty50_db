// src/components/GreeksSnapshotView.js
import React from "react";

const fmt = (val, decimals = 3) => (val != null ? val.toFixed(decimals) : "-");

const GreeksSnapshotView = ({
  expiryDates,
  frozenGreeks,
  optionData,
  spotPrice,
  riskFreeRate = 0.07,
  calculateTimeToExpiry,
  blackScholesGreeks,
  getATM,
  handleManualRecord,
}) => {
  const computeCurrentGreeks = (expiry) => {
    if (!optionData || !spotPrice) return null;
    const optionsForExpiry = optionData.filter(item => item.expiryDate === expiry);
    if (!optionsForExpiry.length) return null;

    const strikes = optionsForExpiry.map(row => row.strikePrice);
    const atmStrike = getATM(strikes, spotPrice);
    if (!atmStrike) return null;

    const T = calculateTimeToExpiry(expiry);
    if (T <= 0) return null;

    const ceRows = optionsForExpiry.filter(row => row.strikePrice >= atmStrike && row.CE);
    const peRows = optionsForExpiry.filter(row => row.strikePrice <= atmStrike && row.PE);

    let ceGreeks = { delta: 0, gamma: 0, theta: 0, vega: 0 };
    let peGreeks = { delta: 0, gamma: 0, theta: 0, vega: 0 };

    ceRows.forEach(row => {
      const iv = row.CE?.impliedVolatility;
      if (!iv) return;
      const g = blackScholesGreeks(spotPrice, row.strikePrice, riskFreeRate, T, iv / 100, "call");
      ceGreeks.delta += g.delta;
      ceGreeks.gamma += g.gamma;
      ceGreeks.theta += g.theta;
      ceGreeks.vega += g.vega;
    });
    peRows.forEach(row => {
      const iv = row.PE?.impliedVolatility;
      if (!iv) return;
      const g = blackScholesGreeks(spotPrice, row.strikePrice, riskFreeRate, T, iv / 100, "put");
      peGreeks.delta += g.delta;
      peGreeks.gamma += g.gamma;
      peGreeks.theta += g.theta;
      peGreeks.vega += g.vega;
    });

    return { ce: ceGreeks, pe: peGreeks };
  };

  const greeksChangeData = expiryDates.slice(0, 3).map(expiry => {
    const frozen = frozenGreeks[expiry] || null;
    const current = computeCurrentGreeks(expiry);

    const diff = frozen && current ? {
      ce: {
        delta: current.ce.delta - frozen.ce.delta,
        gamma: current.ce.gamma - frozen.ce.gamma,
        theta: current.ce.theta - frozen.ce.theta,
        vega: current.ce.vega - frozen.ce.vega,
      },
      pe: {
        delta: current.pe.delta - frozen.pe.delta,
        gamma: current.pe.gamma - frozen.pe.gamma,
        theta: current.pe.theta - frozen.pe.theta,
        vega: current.pe.vega - frozen.pe.vega,
      }
    } : null;

    return { expiry, frozen, current, diff };
  });

  // Accumulators for totals
  const zeroGreeks = { delta: 0, gamma: 0, theta: 0, vega: 0 };
  const totalAccumulator = {
    frozen: { ce: { ...zeroGreeks }, pe: { ...zeroGreeks } },
    current: { ce: { ...zeroGreeks }, pe: { ...zeroGreeks } },
    diff: { ce: { ...zeroGreeks }, pe: { ...zeroGreeks } },
  };

  greeksChangeData.forEach(({ frozen, current, diff }) => {
    if (!frozen || !current || !diff) return;
    ["delta", "gamma", "theta", "vega"].forEach(key => {
      totalAccumulator.frozen.ce[key] += frozen.ce[key];
      totalAccumulator.frozen.pe[key] += frozen.pe[key];
      totalAccumulator.current.ce[key] += current.ce[key];
      totalAccumulator.current.pe[key] += current.pe[key];
      totalAccumulator.diff.ce[key] += diff.ce[key];
      totalAccumulator.diff.pe[key] += diff.pe[key];
    });
  });

  const renderGreeksRow = (label, greekData) => {
    const total = greekData.ce + greekData.pe;
    return (
      <tr key={label}>
        <td>{label}</td>
        <td>{fmt(greekData.ce)}</td>
        <td>{fmt(greekData.pe)}</td>
        <td>{fmt(total)}</td>
      </tr>
    );
  };

  return (
    <div>
      <h2>Frozen Greeks (Market Open Snapshot)</h2>
      {expiryDates.slice(0, 3).map(expiry => {
        const frozen = frozenGreeks[expiry];
        if (!frozen) return (
          <div key={expiry}>
            <strong>{expiry}:</strong> <em>No snapshot recorded yet today.</em>{" "}
            <button onClick={() => handleManualRecord(expiry)}>Record Now</button>
          </div>
        );

        return (
          <div key={expiry} style={{ margin: "20px 0", border: "1px solid #1976d2", padding: 10, borderRadius: 6 }}>
            <strong>{expiry}</strong> (Recorded at: {new Date(frozen.time).toLocaleString()})
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8, textAlign: "center" }} border="1">
              <thead style={{ backgroundColor: "#1976d2", color: "#fff" }}>
                <tr>
                  <th>Greek</th>
                  <th>Call (CE)</th>
                  <th>Put (PE)</th>
                  <th>Total (CE + PE)</th>
                </tr>
              </thead>
              <tbody>
                {["Delta", "Gamma", "Theta", "Vega"].map(greek => renderGreeksRow(greek, { ce: frozen.ce[greek.toLowerCase()], pe: frozen.pe[greek.toLowerCase()] }))}
              </tbody>
            </table>
            <button onClick={() => handleManualRecord(expiry)} style={{ marginTop: 6 }}>Record Now</button>
          </div>
        );
      })}

      {/* Total Frozen Greeks for all 3 expiries */}
      <div style={{ marginTop: 30, borderTop: "2px solid #1976d2", paddingTop: 10 }}>
        <h3>Total Frozen Greeks for All 3 Expiries</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "center" }} border="1">
          <thead style={{ backgroundColor: "#1976d2", color: "#fff" }}>
            <tr>
              <th>Greek</th>
              <th>Total CE</th>
              <th>Total PE</th>
              <th>Grand Total (CE + PE)</th>
            </tr>
          </thead>
          <tbody>
            {["Delta", "Gamma", "Theta", "Vega"].map(greek =>
              renderGreeksRow(greek, {
                ce: totalAccumulator.frozen.ce[greek.toLowerCase()],
                pe: totalAccumulator.frozen.pe[greek.toLowerCase()],
              })
            )}
          </tbody>
        </table>
      </div>

      <h2 style={{ marginTop: 40 }}>Greeks Change from Market Open</h2>
      {!greeksChangeData.length ? (
        <em>No frozen data available to show changes.</em>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "center", fontSize: 14 }} border="1">
          <thead>
            <tr style={{ backgroundColor: "#1976d2", color: "#fff" }}>
              <th rowSpan={2}>Expiry</th>
              <th colSpan={4}>Frozen CE Greeks</th>
              <th colSpan={4}>Current CE Greeks</th>
              <th colSpan={4}>Change CE Greeks</th>
              <th colSpan={4}>Frozen PE Greeks</th>
              <th colSpan={4}>Current PE Greeks</th>
              <th colSpan={4}>Change PE Greeks</th>
              <th colSpan={4}>Total</th>
            </tr>
            <tr style={{ backgroundColor: "#e3eaf6" }}>
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"fce-" + g}>{g}</th>)}
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"cce-" + g}>{g}</th>)}
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"dce-" + g}>Δ</th>)}
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"fpe-" + g}>{g}</th>)}
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"cpe-" + g}>{g}</th>)}
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"dpe-" + g}>Δ</th>)}
              {["Delta", "Gamma", "Theta", "Vega"].map(g => <th key={"total-" + g}>{g}</th>)}
            </tr>
          </thead>
          <tbody>
            {greeksChangeData.map(({ expiry, frozen, current, diff }) => {
              if (!frozen || !current || !diff) {
                return (
                  <tr key={expiry}>
                    <td colSpan={33} style={{ textAlign: "center" }}>No frozen data for {expiry}</td>
                  </tr>
                );
              }

              return (
                <tr key={expiry}>
                  <td style={{ fontWeight: "bold", color: "#1976d2" }}>{expiry}</td>

                  {["delta", "gamma", "theta", "vega"].map(key => <td key={"fce-" + key}>{fmt(frozen.ce[key])}</td>)}
                  {["delta", "gamma", "theta", "vega"].map(key => <td key={"cce-" + key}>{fmt(current.ce[key])}</td>)}
                  {["delta", "gamma", "theta", "vega"].map(key => (
                    <td key={"dce-" + key} style={{ color: diff.ce[key] > 0 ? "green" : diff.ce[key] < 0 ? "red" : "black" }}>
                      {fmt(diff.ce[key])}
                    </td>
                  ))}

                  {["delta", "gamma", "theta", "vega"].map(key => <td key={"fpe-" + key}>{fmt(frozen.pe[key])}</td>)}
                  {["delta", "gamma", "theta", "vega"].map(key => <td key={"cpe-" + key}>{fmt(current.pe[key])}</td>)}
                  {["delta", "gamma", "theta", "vega"].map(key => (
                    <td key={"dpe-" + key} style={{ color: diff.pe[key] > 0 ? "green" : diff.pe[key] < 0 ? "red" : "black" }}>
                      {fmt(diff.pe[key])}
                    </td>
                  ))}

                  {/* total columns: sum frozen+current+diff for CE+PE */}
                  {["delta", "gamma", "theta", "vega"].map(key => {
                    const totalVal = (frozen.ce[key] + frozen.pe[key]) + (current.ce[key] + current.pe[key]) + (diff.ce[key] + diff.pe[key]);
                    return <td key={"total-" + key} style={{ fontWeight: "bold" }}>{fmt(totalVal)}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ fontWeight: "bold", backgroundColor: "#d4e2f5" }}>
              <td>Total for All Expiries</td>
              {["delta", "gamma", "theta", "vega"].map(key => <td key={"tot-fce-" + key}>{fmt(totalAccumulator.frozen.ce[key])}</td>)}
              {["delta", "gamma", "theta", "vega"].map(key => <td key={"tot-cce-" + key}>{fmt(totalAccumulator.current.ce[key])}</td>)}
              {["delta", "gamma", "theta", "vega"].map(key =>
                <td key={"tot-dce-" + key} style={{ color: totalAccumulator.diff.ce[key] > 0 ? "green" : totalAccumulator.diff.ce[key] < 0 ? "red" : "black" }}>
                  {fmt(totalAccumulator.diff.ce[key])}
                </td>
              )}
              {["delta", "gamma", "theta", "vega"].map(key => <td key={"tot-fpe-" + key}>{fmt(totalAccumulator.frozen.pe[key])}</td>)}
              {["delta", "gamma", "theta", "vega"].map(key => <td key={"tot-cpe-" + key}>{fmt(totalAccumulator.current.pe[key])}</td>)}
              {["delta", "gamma", "theta", "vega"].map(key =>
                <td key={"tot-dpe-" + key} style={{ color: totalAccumulator.diff.pe[key] > 0 ? "green" : totalAccumulator.diff.pe[key] < 0 ? "red" : "black" }}>
                  {fmt(totalAccumulator.diff.pe[key])}
                </td>
              )}
              {["delta", "gamma", "theta", "vega"].map(key => {
                const val = totalAccumulator.frozen.ce[key] + totalAccumulator.frozen.pe[key] +
                  totalAccumulator.current.ce[key] + totalAccumulator.current.pe[key] +
                  totalAccumulator.diff.ce[key] + totalAccumulator.diff.pe[key];
                return <td key={"tot-all-" + key} style={{ fontWeight: "bold" }}>{fmt(val)}</td>;
              })}
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
};

export default GreeksSnapshotView;
