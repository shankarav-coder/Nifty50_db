import React from "react";
import { Paper, Typography, Box, Tooltip } from "@mui/material";
import WhatshotIcon from "@mui/icons-material/Whatshot";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";

const MetricsBar = ({ pcr, iv, spotPrice, maxPain, className }) => {
  const metrics = [
    { label: "PCR", value: pcr, icon: <TrendingUpIcon fontSize="small" /> },
    { label: "IV", value: iv, icon: <WhatshotIcon fontSize="small" /> },
    { label: "Spot Price", value: spotPrice, icon: null },
    { label: "Max Pain", value: maxPain, icon: null },
  ];

  return (
    <Paper
      elevation={6}
      className={className}
      sx={{
        position: "sticky",
        top: 0,
        zIndex: 1200,
        backgroundColor: (theme) => theme.palette.background.paper,
        display: "flex",
        justifyContent: "space-evenly",
        padding: "10px 15px",
        borderBottom: (theme) => `2px solid ${theme.palette.divider}`,
        boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
        flexWrap: "nowrap",
      }}
    >
      {metrics.map(({ label, value, icon }) => (
        <Tooltip key={label} title={`Current ${label}`} arrow>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              minWidth: 90,
              margin: "4px 10px",
            }}
          >
            {icon && <Box sx={{ marginRight: 0.7, color: "primary.main" }}>{icon}</Box>}
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: "medium", letterSpacing: "0.05em" }}
              >
                {label}
              </Typography>
              <Typography
                variant="subtitle1"
                sx={{
                  fontWeight: label === "Max Pain" ? "bold" : "600",
                  color: label === "Max Pain" ? "primary.main" : "text.primary",
                }}
              >
                {value ?? "--"}
              </Typography>
            </Box>
          </Box>
        </Tooltip>
      ))}
    </Paper>
  );
};

export default MetricsBar;
