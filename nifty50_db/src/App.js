import React from "react";
import OptionChainTable from "./components/OptionChainTable";
import { useThemeMode } from "./context/ThemeContext"; // Ensure this exists as per earlier instructions
import IconButton from "@mui/material/IconButton";
import Brightness4Icon from "@mui/icons-material/Brightness4";
import Brightness7Icon from "@mui/icons-material/Brightness7";

function App() {
  const { mode, toggleTheme } = useThemeMode();

  return (
    <>
      {/* Theme toggle button fixed at top-right */}
      <div
        style={{
          position: "fixed",
          top: 12,
          right: 18,
          zIndex: 2001,
          background: "rgba(255,255,255,0.8)", // light transparent bg for visibility
          borderRadius: 24,
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        }}
      >
        <IconButton onClick={toggleTheme} color="primary" aria-label="Toggle light/dark theme" size="large">
          {mode === "dark" ? <Brightness7Icon /> : <Brightness4Icon />}
        </IconButton>
      </div>

      {/* Your main table component */}
      <OptionChainTable />
    </>
  );
}

export default App;
