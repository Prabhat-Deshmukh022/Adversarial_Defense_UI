import React, { useState, useEffect, useRef } from "react";
import { Box, Button, Typography, Card } from "@mui/material";

export default function DetectionAlerts() {
  const [connected, setConnected] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const socketRef = useRef(null);

  const connectWebSocket = () => {
    if (socketRef.current) return;

    socketRef.current = new WebSocket("ws://localhost:8765/ws"); // Your backend WS URL

    socketRef.current.onopen = () => {
      console.log("WebSocket connected");
      setConnected(true);
    };

    socketRef.current.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setAlerts((prev) => [...prev, parsed]);
      } catch (err) {
        console.error("Invalid JSON:", event.data);
      }
    };

    socketRef.current.onclose = () => {
      console.log("WebSocket disconnected");
      setConnected(false);
      socketRef.current = null;
    };

    socketRef.current.onerror = (error) => {
      console.error("WebSocket error:", error);
      socketRef.current.close();
    };
  };

  const disconnectWebSocket = () => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
  };

  useEffect(() => {
    return () => disconnectWebSocket(); // Cleanup on unmount
  }, []);

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#121212",
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          backgroundColor: "#1e1e1e",
          p: 4,
          borderRadius: 2,
          boxShadow: 3,
          color: "#fff",
          width: "400px",
        }}
      >
        <Typography variant="h4" gutterBottom>
          Detection Alerts
        </Typography>

        <Box sx={{ display: "flex", gap: 2, mb: 2 }}>
          <Button
            variant="contained"
            color="primary"
            onClick={connectWebSocket}
            disabled={connected}
          >
            CONNECT
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={disconnectWebSocket}
            disabled={!connected}
          >
            DISCONNECT
          </Button>
        </Box>

        <Typography sx={{ mb: 2 }}>
          Status:{" "}
          <span style={{ color: connected ? "lime" : "red" }}>
            {connected ? "Connected" : "Disconnected"}
          </span>
        </Typography>

        <Card
          sx={{
            p: 2,
            backgroundColor: "#333",
            width: "100%",
            maxHeight: "250px",
            overflowY: "auto",
          }}
        >
          {alerts.length === 0 ? (
            <Typography>No alerts yet...</Typography>
          ) : (
            alerts.map((alert, index) => (
              <Box
                key={index}
                sx={{
                  mb: 1,
                  p: 1,
                  borderRadius: 1,
                  backgroundColor:
                    alert.status === "ALERT" ? "#ff4444" : "#444",
                  color: "#fff",
                }}
              >
                <Typography variant="body2">
                  <strong>Frame:</strong> {alert.frame}
                </Typography>
                <Typography variant="body2">
                  <strong>Status:</strong> {alert.status}
                </Typography>
                <Typography variant="body2">
                  <strong>Label:</strong> {alert.label}
                </Typography>
                <Typography variant="body2">
                  <strong>Top Class:</strong> {alert.top_class}
                </Typography>
              </Box>
            ))
          )}
        </Card>
      </Box>
    </Box>
  );
}
