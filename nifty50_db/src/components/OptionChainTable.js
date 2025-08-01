// src/components/OptionChainTable.js
import React, { useState, useEffect, useRef, useMemo } from "react";
import { fetchOptionChainData, fetchLotSize } from "../services/optionChainService";
import MetricsBar from "./MetricsBar";
import { Sparklines, SparklinesLine } from "react-sparklines";

// --- Black-Scholes & Greeks Calculation Helpers ---

function cumulativeNormalDistribution(x) {
  const a1 = 0.31938153;
  const a2 = -0.356563782;
  const a3 = 1.781477937;
  const a4 = -1.821255978;
  const a5 = 1.330274429;
  const k = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly = ((((a5 * k + a4) * k + a3) * k + a2) * k + a1) * k;
  const approx = 1 - (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * x * x) * poly;
  return x >= 0 ? approx : 1 - approx;
}

function blackScholesGreeks(S, K, r, T, sigma, optionType) {
  if (T <= 0 || sigma <= 0 || S <= 0 || K <= 0) {
    return { delta: 0, gamma: 0, theta: 0, vega: 0 };
  }
  const d1 = (Math.log(S / K) + (r + (sigma * sigma) / 2) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);
  const Nd1 = cumulativeNormalDistribution(d1);
  const Nd2 = cumulativeNormalDistribution(d2);
  const Nnd2 = cumulativeNormalDistribution(-d2);
  let delta, gamma, theta, vega;
  if (optionType === "call") {
    delta = Nd1;
    theta =
      (-S * sigma * (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * d1 * d1)) / (2 * Math.sqrt(T)) -
      r * K * Math.exp(-r * T) * Nd2;
  } else {
    delta = Nd1 - 1;
    theta =
      (-S * sigma * (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * d1 * d1)) / (2 * Math.sqrt(T)) +
      r * K * Math.exp(-r * T) * Nnd2;
  }
  gamma = (1 / (S * sigma * Math.sqrt(T))) * (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * d1 * d1);
  vega = S * Math.sqrt(T) * (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * d1 * d1);
  return {
    delta,
    gamma,
    theta: theta / 365,
    vega: vega / 100,
  };
}

function isLastThursday(dateString) {
  const [day, monShort, year] = dateString.split("-");
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const month = monthNames.indexOf(monShort);
  const expiryDate = new Date(parseInt(year), month, parseInt(day));
  const lastDay = new Date(expiryDate.getFullYear(), expiryDate.getMonth() + 1, 0);
  const lastDayWeekday = lastDay.getDay();
  const offset = lastDayWeekday >= 4 ? lastDayWeekday - 4 : lastDayWeekday + 3;
  const lastThursdayDate = lastDay.getDate() - offset;
  return expiryDate.getDate() === lastThursdayDate;
}

function calculateMaxPain(strikes, ceOI, peOI) {
  let minPain = Infinity;
  let maxPainStrike = null;
  for (let i = 0; i < strikes.length; i++) {
    const strike = strikes[i];
    let callPain = 0,
      putPain = 0;
    for (let j = 0; j < strikes.length; j++) {
      callPain += Math.max(0, strikes[j] - strike) * ceOI[j];
      putPain += Math.max(0, strike - strikes[j]) * peOI[j];
    }
    const totalPain = callPain + putPain;
    if (totalPain < minPain) {
      minPain = totalPain;
      maxPainStrike = strike;
    }
  }
  return maxPainStrike;
}


function isUnusual(latest, history, multiplier = 1.3) {
  if (!history || history.length < 3) return false;
  const values = history.slice(0, -1);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return avg > 0 && latest > avg * multiplier;
}


const OptionChainTable = () => {
  const [optionData, setOptionData] = useState(null);
  const [expiryDates, setExpiryDates] = useState([]);
  const [selectedExpiry, setSelectedExpiry] = useState("");
  const [filteredOptions, setFilteredOptions] = useState([]);
  const [error, setError] = useState(null);
  const [displayInLots, setDisplayInLots] = useState(false);
  const [lotSize, setLotSize] = useState(75);
  const [pcr, setPcr] = useState(null);
  const [iv, setIv] = useState(null);
  const [spotPrice, setSpotPrice] = useState(null);
  const [maxPain, setMaxPain] = useState(null);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showGreeks, setShowGreeks] = useState(false);

  const isFetching = useRef(false);
  const historyRef = useRef({});

  useEffect(() => {
    const storedAnalytics = localStorage.getItem("niftyShowAnalytics");
    if (storedAnalytics !== null) setShowAnalytics(storedAnalytics === "true");
    const storedGreeks = localStorage.getItem("niftyShowGreeks");
    if (storedGreeks !== null) setShowGreeks(storedGreeks === "true");
  }, []);
  useEffect(() => {
    localStorage.setItem("niftyShowAnalytics", showAnalytics);
  }, [showAnalytics]);
  useEffect(() => {
    localStorage.setItem("niftyShowGreeks", showGreeks);
  }, [showGreeks]);

  useEffect(() => {
    (async () => {
      const size = await fetchLotSize("NIFTY");
      setLotSize(size);
    })();
  }, []);

  useEffect(() => {
    let intervalId;
    let isMounted = true;

    async function getData() {
      if (isFetching.current) return;
      isFetching.current = true;
      try {
        const data = await fetchOptionChainData();
        if (isMounted) {
          setOptionData(data.records.data);
          setExpiryDates(data.records.expiryDates);
          setError(null);
          if (!selectedExpiry && data.records.expiryDates.length > 0)
            setSelectedExpiry(data.records.expiryDates[0]);

          data.records.data.forEach((item) => {
            const strike = item.strikePrice;
            if (!historyRef.current[strike]) {
              historyRef.current[strike] = {
                CE: { oi: [], iv: [], ltp: [], vol: [], chgOi: [] },
                PE: { oi: [], iv: [], ltp: [], vol: [], chgOi: [] },
              };
            }
            const updHistory = (hist, val) => [...hist.slice(-9), val ?? 0];
            if (item.CE) {
              historyRef.current[strike].CE.oi = updHistory(historyRef.current[strike].CE.oi, item.CE.openInterest);
              historyRef.current[strike].CE.iv = updHistory(historyRef.current[strike].CE.iv, item.CE.impliedVolatility);
              historyRef.current[strike].CE.ltp = updHistory(historyRef.current[strike].CE.ltp, item.CE.lastPrice);
              historyRef.current[strike].CE.vol = updHistory(historyRef.current[strike].CE.vol, item.CE.totalTradedVolume);
              historyRef.current[strike].CE.chgOi = updHistory(historyRef.current[strike].CE.chgOi, item.CE.changeinOpenInterest);
            }
            if (item.PE) {
              historyRef.current[strike].PE.oi = updHistory(historyRef.current[strike].PE.oi, item.PE.openInterest);
              historyRef.current[strike].PE.iv = updHistory(historyRef.current[strike].PE.iv, item.PE.impliedVolatility);
              historyRef.current[strike].PE.ltp = updHistory(historyRef.current[strike].PE.ltp, item.PE.lastPrice);
              historyRef.current[strike].PE.vol = updHistory(historyRef.current[strike].PE.vol, item.PE.totalTradedVolume);
              historyRef.current[strike].PE.chgOi = updHistory(historyRef.current[strike].PE.chgOi, item.PE.changeinOpenInterest);
            }
          });

          const underlying = data.records.data.length > 0 ?
            data.records.data[0]?.PE?.underlyingValue ?? data.records.data[0]?.CE?.underlyingValue : null;
          setSpotPrice(underlying);
        }
      } catch (err) {
        if (isMounted) setError("Failed to fetch data. Retrying...");
      } finally {
        isFetching.current = false;
      }
    }
    getData();

    const refreshIfActive = () => {
      if (!document.hidden) getData();
    };
    intervalId = setInterval(refreshIfActive, 60000);
    document.addEventListener("visibilitychange", refreshIfActive);
    return () => {
      isMounted = false;
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshIfActive);
    };
  }, [selectedExpiry]);

  useEffect(() => {
    if (!optionData || !selectedExpiry) {
      setFilteredOptions([]);
      return;
    }
    const filteredByExpiry = optionData.filter(i => i.expiryDate === selectedExpiry);
    const strikeMap = {};
    filteredByExpiry.forEach(item => {
      if (!strikeMap[item.strikePrice]) strikeMap[item.strikePrice] = { strikePrice: item.strikePrice, CE: null, PE: null };
      if (item.CE) strikeMap[item.strikePrice].CE = item.CE;
      if (item.PE) strikeMap[item.strikePrice].PE = item.PE;
    });
    const allStrikes = Object.values(strikeMap).sort((a,b) => a.strikePrice - b.strikePrice);

    if (showGreeks) {
      setFilteredOptions(allStrikes);
    } else {
      const monthly = isLastThursday(selectedExpiry);
      const underlyingVal = filteredByExpiry.length > 0 ? filteredByExpiry[0]?.PE?.underlyingValue ?? filteredByExpiry[0]?.CE?.underlyingValue : null;
      let atmIndex = 0;
      if (underlyingVal != null) {
        let minDiff = Infinity;
        allStrikes.forEach((item,i) => {
          const diff = Math.abs(item.strikePrice - underlyingVal);
          if (diff < minDiff) {
            minDiff = diff;
            atmIndex = i;
          }
        });
      }
      const range = monthly ? 40 : 10;
      setFilteredOptions(allStrikes.slice(Math.max(atmIndex - range, 0), Math.min(atmIndex + range + 1, allStrikes.length)));
    }
  }, [optionData, selectedExpiry, showGreeks]);

  // ATM strike fix: calculate closest strike exactly once
  const atmStrike = useMemo(() => {
    if (!filteredOptions || filteredOptions.length === 0 || !spotPrice) return null;
    let closest = null;
    let minDiff = Infinity;
    for (const opt of filteredOptions) {
      const diff = Math.abs(opt.strikePrice - spotPrice);
      if (diff < minDiff) {
        minDiff = diff;
        closest = opt.strikePrice;
      }
    }
    return closest;
  }, [filteredOptions, spotPrice]);

  const filteredOptionsWithHistory = useMemo(() => filteredOptions.map(item => {
    const hist = historyRef.current[item.strikePrice] || {
      CE: { oi: [], iv: [], ltp: [], vol: [], chgOi: [] },
      PE: { oi: [], iv: [], ltp: [], vol: [], chgOi: [] },
    };
    return {
      ...item,
      CE: {
        ...item.CE,
        openInterestHistory: hist.CE.oi,
        impliedVolatilityHistory: hist.CE.iv,
        lastPriceHistory: hist.CE.ltp,
        volumeHistory: hist.CE.vol,
        changeinOpenInterestHistory: hist.CE.chgOi,
      },
      PE: {
        ...item.PE,
        openInterestHistory: hist.PE.oi,
        impliedVolatilityHistory: hist.PE.iv,
        lastPriceHistory: hist.PE.ltp,
        volumeHistory: hist.PE.vol,
        changeinOpenInterestHistory: hist.PE.chgOi,
      },
    };
  }), [filteredOptions]);

  useEffect(() => {
    if (!filteredOptions.length || !optionData) {
      setMaxPain(null);
      setPcr(null);
      setIv(null);
      setSpotPrice(null);
      return;
    }
    const strikes = filteredOptions.map(i => i.strikePrice);
    const ceOI = filteredOptions.map(i => i.CE?.openInterest || 0);
    const peOI = filteredOptions.map(i => i.PE?.openInterest || 0);
    setMaxPain(calculateMaxPain(strikes, ceOI, peOI));
    const totalPE_OI = peOI.reduce((a, b) => a + b, 0);
    const totalCE_OI = ceOI.reduce((a, b) => a + b, 0);
    setPcr(totalCE_OI > 0 ? (totalPE_OI / totalCE_OI).toFixed(2) : null);
    let weightedIvSum = 0;
    let totalVolume = 0;
    filteredOptions.forEach(({ CE, PE }) => {
      if (CE?.impliedVolatility !== undefined && CE?.totalTradedVolume) {
        weightedIvSum += CE.impliedVolatility * CE.totalTradedVolume;
        totalVolume += CE.totalTradedVolume;
      }
      if (PE?.impliedVolatility !== undefined && PE?.totalTradedVolume) {
        weightedIvSum += PE.impliedVolatility * PE.totalTradedVolume;
        totalVolume += PE.totalTradedVolume;
      }
    });
    setIv(totalVolume > 0 ? (weightedIvSum / totalVolume).toFixed(2) : null);
  }, [filteredOptions, optionData]);


  const maxValues = useMemo(() => {
    function topTwo(arr) {
      return [...new Set(arr.sort((a, b) => b - a).slice(0, 2))];
    }
    return {
      ceOiTop: new Set(topTwo(filteredOptions.map(x => x.CE?.openInterest || 0))),
      ceChgOiTop: new Set(topTwo(filteredOptions.map(x => x.CE?.changeinOpenInterest || 0))),
      peOiTop: new Set(topTwo(filteredOptions.map(x => x.PE?.openInterest || 0))),
      peChgOiTop: new Set(topTwo(filteredOptions.map(x => x.PE?.changeinOpenInterest || 0))),
      ceVolTop: new Set(topTwo(filteredOptions.map(x => x.CE?.totalTradedVolume || 0))),
      peVolTop: new Set(topTwo(filteredOptions.map(x => x.PE?.totalTradedVolume || 0))),
    };
  }, [filteredOptions]);

  const maxTradeValue = useMemo(() => {
    let maxVal = 0;
    filteredOptions.forEach(f => {
      const ceVal = f.CE?.lastPrice && f.CE?.totalTradedVolume ? (f.CE.lastPrice * f.CE.totalTradedVolume) / 1e7 : 0;
      const peVal = f.PE?.lastPrice && f.PE?.totalTradedVolume ? (f.PE.lastPrice * f.PE.totalTradedVolume) / 1e7 : 0;
      maxVal = Math.max(maxVal, ceVal, peVal);
    });
    return maxVal;
  }, [filteredOptions]);

  function formatVal(value) {
    if (value == null || value === "-") return "-";
    return displayInLots ? (value / lotSize).toFixed(2) : value.toFixed(0);
  }

  function calculateTimeToExpiry(expiryDateStr) {
    if (!expiryDateStr) return 0;
    const parts = expiryDateStr.split("-");
    if (parts.length !== 3) return 0;
    const [day, monShort, year] = parts;
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const month = monthNames.indexOf(monShort);
    if (month === -1) return 0;
    const expiryDate = new Date(parseInt(year), month, parseInt(day));
    const now = new Date();
    const diff = expiryDate.getTime() - now.getTime();
    return diff > 0 ? diff / (1000 * 60 * 60 * 24 * 365) : 0;
  }


  const totalGreeks = useMemo(() => {
    if (!showGreeks || !filteredOptionsWithHistory.length) return null;
    const riskFreeRate = 0.07;
    const T = calculateTimeToExpiry(selectedExpiry);
    const S = spotPrice || 0;
    if (T <= 0) return null;
    let ceDelta = 0, ceGamma = 0, ceTheta = 0, ceVega = 0;
    let peDelta = 0, peGamma = 0, peTheta = 0, peVega = 0;
    filteredOptionsWithHistory.forEach(row => {
      const ce = row.CE || {};
      const pe = row.PE || {};
      if (ce.impliedVolatility !== undefined) {
        const greeks = blackScholesGreeks(S, row.strikePrice, riskFreeRate, T, (ce.impliedVolatility || 0) / 100, "call");
        ceDelta += greeks.delta || 0;
        ceGamma += greeks.gamma || 0;
        ceTheta += greeks.theta || 0;
        ceVega += greeks.vega || 0;
      }
      if (pe.impliedVolatility !== undefined) {
        const greeks = blackScholesGreeks(S, row.strikePrice, riskFreeRate, T, (pe.impliedVolatility || 0) / 100, "put");
        peDelta += greeks.delta || 0;
        peGamma += greeks.gamma || 0;
        peTheta += greeks.theta || 0;
        peVega += greeks.vega || 0;
      }
    });
    return {
      ce: { delta: ceDelta, gamma: ceGamma, theta: ceTheta, vega: ceVega },
      pe: { delta: peDelta, gamma: peGamma, theta: peTheta, vega: peVega },
    };
  }, [showGreeks, filteredOptionsWithHistory, selectedExpiry, spotPrice]);

  const tableContainerStyle = {
    overflowX: "auto",
    overflowY: "auto",
    maxHeight: "70vh",
    position: "relative",
  };

  const tableStyle = {
    width: "100%",
    borderCollapse: "collapse",
    textAlign: "center",
  };

  const stickyHeaderStyle = {
    position: "sticky",
    top: 0,
    backgroundColor: "#1976d2",
    color: "white",
    fontWeight: "bold",
    zIndex: 100,
    boxShadow: "0 2px 5px -1px rgba(0,0,0,0.4)",
  };

  return (
    <div style={{ padding: 20, fontFamily: '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif' }}>
      <h1>Nifty50 Option Chain</h1>
      {error && <div style={{ color: "red", marginBottom: 10, fontWeight: "bold" }}>{error}</div>}

      <MetricsBar pcr={pcr} iv={iv} spotPrice={spotPrice} maxPain={maxPain} className="metrics-bar" />

      <div style={{ marginBottom: 15 }}>
        <label style={{ marginRight: 10, fontWeight: "bold" }}>Select Expiry:</label>
        <select
          value={selectedExpiry}
          onChange={(e) => setSelectedExpiry(e.target.value)}
          style={{ padding: 5, marginRight: 20 }}
          aria-label="Select expiry"
        >
          {expiryDates.map(e => <option key={e} value={e}>{e}</option>)}
        </select>

        <label style={{ marginRight: 10, fontWeight: "bold" }}>Display as:</label>
        <select
          value={displayInLots ? "lots" : "quantity"}
          onChange={(e) => setDisplayInLots(e.target.value === "lots")}
          style={{ padding: 5 }}
        >
          <option value="quantity">Quantity</option>
          <option value="lots">Lots</option>
        </select>

        <label style={{ marginLeft: 20 }}>
          <input
            type="checkbox"
            checked={showAnalytics}
            onChange={(e) => setShowAnalytics(e.target.checked)}
            style={{ marginRight: 6 }}
          />
          Show Analytics (Trends)
        </label>

        <label style={{ marginLeft: 20 }}>
          <input
            type="checkbox"
            checked={showGreeks}
            onChange={(e) => setShowGreeks(e.target.checked)}
            style={{ marginRight: 6 }}
          />
          Show Greeks View
        </label>
      </div>

      {showAnalytics && (
        <div style={{ fontSize: 11, marginBottom: 10 }}>
          <span style={{ color: "#1976d2" }}>■ OI</span>
          <span style={{ color: "#ff9800", marginLeft: 10 }}>■ IV</span>
          <span style={{ color: "#43a047", marginLeft: 10 }}>■ LTP</span>
        </div>
      )}

      <div className="option-container" style={tableContainerStyle}>
        <table className="option-table" style={tableStyle} border="1">
          <thead>
            <tr>
              {/* CE Side */}
              <th style={stickyHeaderStyle}>Trade Value (Cr)</th>
              <th style={stickyHeaderStyle}>Vol</th>

              {!showGreeks ? (
                <>
                  <th style={stickyHeaderStyle}>OI</th>
                  <th style={stickyHeaderStyle}>Chg OI</th>
                </>
              ) : (
                <>
                  <th style={stickyHeaderStyle}>Delta</th>
                  <th style={stickyHeaderStyle}>Gamma</th>
                  <th style={stickyHeaderStyle}>Theta</th>
                  <th style={stickyHeaderStyle}>Vega</th>
                </>
              )}

              {showAnalytics && <th style={{ ...stickyHeaderStyle, whiteSpace: "nowrap", minWidth: 70 }}>Trends</th>}

              <th style={stickyHeaderStyle}>IV (%)</th>
              <th style={stickyHeaderStyle}>LTP</th>

              {/* Strike */}
              <th style={{ ...stickyHeaderStyle, backgroundColor: "#fff", color: "#1976d2", fontWeight: "bold" }}>Strike</th>

              {/* PE Side */}
              <th style={stickyHeaderStyle}>LTP</th>
              <th style={stickyHeaderStyle}>IV (%)</th>

              {!showGreeks ? (
                <>
                  <th style={stickyHeaderStyle}>Chg OI</th>
                  <th style={stickyHeaderStyle}>OI</th>
                </>
              ) : (
                <>
                  <th style={stickyHeaderStyle}>Delta</th>
                  <th style={stickyHeaderStyle}>Gamma</th>
                  <th style={stickyHeaderStyle}>Theta</th>
                  <th style={stickyHeaderStyle}>Vega</th>
                </>
              )}

              <th style={stickyHeaderStyle}>Vol</th>
              <th style={stickyHeaderStyle}>Trade Value (Cr)</th>
            </tr>
          </thead>
          <tbody>
            {filteredOptionsWithHistory.length === 0 ? (
              <tr><td colSpan={15} style={{ padding: 20 }}>Loading or no data available for the selected expiry.</td></tr>
            ) : filteredOptionsWithHistory.map(row => {
              const ce = row.CE || {};
              const pe = row.PE || {};

              const ceTradeValueCr = ce.lastPrice && ce.totalTradedVolume ? (ce.lastPrice * ce.totalTradedVolume) / 1e7 : 0;
              const peTradeValueCr = pe.lastPrice && pe.totalTradedVolume ? (pe.lastPrice * pe.totalTradedVolume) / 1e7 : 0;

              // ATM strike fixed here using exact closest strike
              const isATM = row.strikePrice === atmStrike;

              const ceOiSpike = isUnusual(ce.openInterest, ce.openInterestHistory);
              const ceChgOiSpike = isUnusual(ce.changeinOpenInterest, ce.changeinOpenInterestHistory);
              const peOiSpike = isUnusual(pe.openInterest, pe.openInterestHistory);
              const peChgOiSpike = isUnusual(pe.changeinOpenInterest, pe.changeinOpenInterestHistory);

              const ceVolTop = maxValues.ceVolTop.has(ce.totalTradedVolume || 0);
              const peVolTop = maxValues.peVolTop.has(pe.totalTradedVolume || 0);

              const ceOiTop = maxValues.ceOiTop.has(ce.openInterest);
              const ceChgOiTop = maxValues.ceChgOiTop.has(ce.changeinOpenInterest);
              const peOiTop = maxValues.peOiTop.has(pe.openInterest);
              const peChgOiTop = maxValues.peChgOiTop.has(pe.changeinOpenInterest);

              const riskFreeRate = 0.07;
              const T = calculateTimeToExpiry(selectedExpiry);
              const S = spotPrice || 0;

              const ceGreeks = showGreeks && ce && T > 0
                ? blackScholesGreeks(S, row.strikePrice, riskFreeRate, T, (ce.impliedVolatility || 0) / 100, "call")
                : null;

              const peGreeks = showGreeks && pe && T > 0
                ? blackScholesGreeks(S, row.strikePrice, riskFreeRate, T, (pe.impliedVolatility || 0) / 100, "put")
                : null;

              return (
                <tr key={row.strikePrice} style={isATM ? { backgroundColor: "#fff9c4", fontWeight: "bold" } : undefined}>
                  <td style={{
                    backgroundColor: ceTradeValueCr === maxTradeValue && ceTradeValueCr > 0 ? "#ffff99" : "transparent",
                    fontWeight: ceTradeValueCr === maxTradeValue ? "bold" : "normal",
                  }} title="CE Trade Value (Cr)">
                    {ceTradeValueCr > 0 ? ceTradeValueCr.toFixed(2) : "-"}
                  </td>

                  <td style={{
                    backgroundColor: ceVolTop ? "#c8e6c9" : "transparent",
                    fontWeight: ceVolTop ? "bold" : "normal",
                  }}>
                    {formatVal(ce.totalTradedVolume)}
                  </td>

                  {!showGreeks ? (
                    <>
                      <td style={{
                        backgroundColor: ceOiTop ? "#c8e6c9" : "transparent",
                        fontWeight: ceOiTop ? "bold" : "normal",
                        position: "relative",
                      }}>
                        {formatVal(ce.openInterest)}
                        {ceOiSpike && <span title="Unusual OI" style={{ color: "#d32f2f", marginLeft: 4 }}>●</span>}
                      </td>

                      <td style={{
                        backgroundColor: ceChgOiTop ? "#c8e6c9" : "transparent",
                        fontWeight: ceChgOiTop ? "bold" : "normal",
                        position: "relative",
                      }}>
                        {formatVal(ce.changeinOpenInterest)}
                        {ceChgOiSpike && <span title="Unusual Change in OI" style={{ color: "#d32f2f", marginLeft: 4 }}>●</span>}
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{ceGreeks ? ceGreeks.delta.toFixed(3) : "-"}</td>
                      <td>{ceGreeks ? ceGreeks.gamma.toFixed(3) : "-"}</td>
                      <td>{ceGreeks ? ceGreeks.theta.toFixed(3) : "-"}</td>
                      <td>{ceGreeks ? ceGreeks.vega.toFixed(3) : "-"}</td>
                    </>
                  )}

                  {showAnalytics && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      <span style={{ display: "inline-block", width: 22, verticalAlign: "middle" }}>
                        {ce.openInterestHistory?.length > 1 ? (
                          <Sparklines data={ce.openInterestHistory} width={20} height={14}>
                            <SparklinesLine color="#1976d2" />
                          </Sparklines>
                        ) : (
                          "-"
                        )}
                      </span>
                      <span style={{ display: "inline-block", width: 22, marginLeft: 2, verticalAlign: "middle" }}>
                        {ce.impliedVolatilityHistory?.length > 1 ? (
                          <Sparklines data={ce.impliedVolatilityHistory} width={20} height={14}>
                            <SparklinesLine color="#ff9800" />
                          </Sparklines>
                        ) : (
                          "-"
                        )}
                      </span>
                      <span style={{ display: "inline-block", width: 22, marginLeft: 2, verticalAlign: "middle" }}>
                        {ce.lastPriceHistory?.length > 1 ? (
                          <Sparklines data={ce.lastPriceHistory} width={20} height={14}>
                            <SparklinesLine color="#43a047" />
                          </Sparklines>
                        ) : (
                          "-"
                        )}
                      </span>
                    </td>
                  )}

                  <td>{ce.impliedVolatility !== undefined ? ce.impliedVolatility.toFixed(2) : "-"}</td>
                  <td>{ce.lastPrice !== undefined ? ce.lastPrice.toFixed(2) : "-"}</td>

                  <td style={{
                    backgroundColor: isATM ? "#fff9c4" : "#f1f8ff",
                    fontWeight: "bold",
                    fontSize: "1.14em",
                    color: "#1565c0",
                    boxShadow: "inset 0 0 6px #dae4f2",
                    borderLeft: "2px solid #1976d2",
                    borderRight: "2px solid #1976d2",
                    borderRadius: "6px",
                    letterSpacing: "0.5px",
                  }}>
                    {row.strikePrice}
                  </td>

                  <td>{pe.lastPrice !== undefined ? pe.lastPrice.toFixed(2) : "-"}</td>
                  <td>{pe.impliedVolatility !== undefined ? pe.impliedVolatility.toFixed(2) : "-"}</td>

                  {!showGreeks ? (
                    <>
                      <td style={{
                        backgroundColor: peChgOiTop ? "#c8e6c9" : "transparent",
                        fontWeight: peChgOiTop ? "bold" : "normal",
                        position: "relative",
                      }}>
                        {formatVal(pe.changeinOpenInterest)}
                        {peChgOiSpike && <span title="Unusual Change in OI" style={{ color: "#d32f2f", marginLeft: 4 }}>●</span>}
                      </td>

                      <td style={{
                        backgroundColor: peOiTop ? "#c8e6c9" : "transparent",
                        fontWeight: peOiTop ? "bold" : "normal",
                        position: "relative",
                      }}>
                        {formatVal(pe.openInterest)}
                        {peOiSpike && <span title="Unusual OI" style={{ color: "#d32f2f", marginLeft: 4 }}>●</span>}
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{peGreeks ? peGreeks.delta.toFixed(3) : "-"}</td>
                      <td>{peGreeks ? peGreeks.gamma.toFixed(3) : "-"}</td>
                      <td>{peGreeks ? peGreeks.theta.toFixed(3) : "-"}</td>
                      <td>{peGreeks ? peGreeks.vega.toFixed(3) : "-"}</td>
                    </>
                  )}

                  <td style={{
                    backgroundColor: peVolTop ? "#c8e6c9" : "transparent",
                    fontWeight: peVolTop ? "bold" : "normal",
                  }}>
                    {formatVal(pe.totalTradedVolume)}
                  </td>

                  <td style={{
                    backgroundColor: peTradeValueCr === maxTradeValue && peTradeValueCr > 0 ? "#ffff99" : "transparent",
                    fontWeight: peTradeValueCr === maxTradeValue ? "bold" : "normal",
                  }} title="PE Trade Value (Cr)">
                    {peTradeValueCr > 0 ? peTradeValueCr.toFixed(2) : "-"}
                  </td>
                </tr>
              );
            })}
          </tbody>

          {showGreeks && totalGreeks && (
            <tfoot>
              <tr style={{ fontWeight: "bold", backgroundColor: "#e3eaf6" }}>
                {/* CE side: Trade Value, Vol - empty */}
                <td></td>
                <td></td>

                {/* CE Greeks sum */}
                <td>{totalGreeks.ce.delta.toFixed(3)}</td>
                <td>{totalGreeks.ce.gamma.toFixed(3)}</td>
                <td>{totalGreeks.ce.theta.toFixed(3)}</td>
                <td>{totalGreeks.ce.vega.toFixed(3)}</td>

                {/* Empty cell for Analytics column if shown */}
                {showAnalytics && <td></td>}

                {/* CE IV, LTP empty */}
                <td></td>
                <td></td>

                {/* Strike column label */}
                <td style={{ color: "#1976d2" }}>Total</td>

                {/* PE IV, LTP empty */}
                <td></td>
                <td></td>

                {/* PE Greeks sum */}
                <td>{totalGreeks.pe.delta.toFixed(3)}</td>
                <td>{totalGreeks.pe.gamma.toFixed(3)}</td>
                <td>{totalGreeks.pe.theta.toFixed(3)}</td>
                <td>{totalGreeks.pe.vega.toFixed(3)}</td>

                {/* PE Vol, Trade Value empty */}
                <td></td>
                <td></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};

export default OptionChainTable;
