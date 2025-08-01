// src/context/ThemeContext.js
import React, { createContext, useMemo, useState, useContext } from "react";
import { ThemeProvider, createTheme } from "@mui/material/styles";

const ThemeModeContext = createContext();

export function useThemeMode() {
  return useContext(ThemeModeContext);
}

const lightPalette = {
  mode: "light",
  primary: { main: "#1976d2" },
  background: { default: "#f5f8fa", paper: "#fff" },
};

const darkPalette = {
  mode: "dark",
  primary: { main: "#90caf9" },
  background: { default: "#181a20", paper: "#23242a" },
};

export default function CustomThemeProvider({ children }) {
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

  const [mode, setMode] = useState(() => {
    const saved = localStorage.getItem("appTheme");
    if (saved === "dark" || saved === "light") return saved;
    return prefersDark ? "dark" : "light";
  });

  const toggleTheme = () => {
    setMode((prevMode) => {
      const nextMode = prevMode === "dark" ? "light" : "dark";
      localStorage.setItem("appTheme", nextMode);
      return nextMode;
    });
  };

  const theme = useMemo(
    () =>
      createTheme({
        palette: mode === "dark" ? darkPalette : lightPalette,
        shape: { borderRadius: 8 },
        typography: { fontFamily: '"Segoe UI", Arial, sans-serif' },
      }),
    [mode]
  );

  return (
    <ThemeModeContext.Provider value={{ mode, toggleTheme }}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </ThemeModeContext.Provider>
  );
}
