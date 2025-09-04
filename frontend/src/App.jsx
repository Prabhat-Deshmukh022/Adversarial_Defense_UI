import React, { useState, useEffect, useRef } from 'react';
import { Box, Button, Typography, Card, Paper, Grid, Alert, Chip, IconButton } from "@mui/material";
import { CloudUpload, PlayArrow, Stop, Link, LinkOff } from "@mui/icons-material";

const VideoAnalysisDashboard = () => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [connected, setConnected] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const socketRef = useRef(null);

  const handleFileChange = (e) => {
    setSelectedFile(e.target.files[0]);
    setUploadStatus("");
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadStatus("Please select a video file first!");
      return;
    }

    const formData = new FormData();
    formData.append("video", selectedFile);

    try {
      setUploadStatus("uploading");
      const response = await fetch("http://localhost:5000/upload_video", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      console.log("Response:", data);
      setUploadStatus("success");
    } catch (error) {
      console.error("Error uploading video:", error);
      setUploadStatus("error");
    }
  };

  const connectWebSocket = () => {
    if (socketRef.current) return;

    socketRef.current = new WebSocket("ws://localhost:8765/ws");

    socketRef.current.onopen = () => {
      console.log("WebSocket connected");
      setConnected(true);
    };

    socketRef.current.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setAlerts((prev) => [parsed, ...prev].slice(0, 10));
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
    return () => disconnectWebSocket();
  }, []);

  return (
    <Box
      sx={{
        minHeight: "100vh",
        backgroundColor: "#f0f2f5",
        backgroundImage: "linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        py: 4,
        px: 2,
      }}
    >
      <Box sx={{ 
        width: '100%', 
        maxWidth: '1200px', 
        mx: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center'
      }}>
        <Typography 
          variant="h3" 
          component="h1" 
          gutterBottom
          sx={{ 
            fontWeight: 'bold',
            color: '#2c3e50',
            textAlign: 'center',
            mb: 2,
            textShadow: '1px 1px 2px rgba(0,0,0,0.1)'
          }}
        >
          Video Analysis Dashboard
        </Typography>
        
        <Typography 
          variant="h6" 
          sx={{ 
            color: '#7f8c8d', 
            textAlign: 'center', 
            mb: 4, 
            maxWidth: '600px' 
          }}
        >
          Upload videos and monitor real-time detection alerts
        </Typography>

        <Grid container spacing={4} justifyContent="center">
          {/* Left Panel - Video Upload */}
          <Grid item xs={12} md={6} lg={5}>
            <Paper 
              elevation={8}
              sx={{
                p: 4,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                borderRadius: 3,
                background: 'white',
                boxShadow: '0 10px 30px rgba(0,0,0,0.1)',
              }}
            >
              <Typography 
                variant="h4" 
                gutterBottom 
                sx={{ 
                  fontWeight: '600', 
                  mb: 3, 
                  color: '#2c3e50',
                  textAlign: 'center'
                }}
              >
                Video Upload
              </Typography>
              
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  flexGrow: 1
                }}
              >
                {/* File selection */}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <input
                    accept="video/*"
                    id="upload-video"
                    type="file"
                    style={{ display: "none" }}
                    onChange={handleFileChange}
                  />
                  <label htmlFor="upload-video">
                    <Button 
                      variant="contained" 
                      component="span" 
                      startIcon={<CloudUpload />}
                      fullWidth
                      sx={{ 
                        py: 1.5,
                        borderRadius: 2,
                        fontSize: '1rem',
                        background: 'linear-gradient(45deg, #3498db, #2980b9)'
                      }}
                    >
                      Select Video File
                    </Button>
                  </label>
                  
                  {selectedFile && (
                    <Alert severity="info" sx={{ borderRadius: 2 }}>
                      <strong>Selected:</strong> {selectedFile.name}
                    </Alert>
                  )}
                </Box>

                {/* Status alerts */}
                {uploadStatus === "success" && (
                  <Alert severity="success" sx={{ borderRadius: 2 }}>
                    Video uploaded successfully!
                  </Alert>
                )}
                {uploadStatus === "error" && (
                  <Alert severity="error" sx={{ borderRadius: 2 }}>
                    Failed to upload video. Please try again.
                  </Alert>
                )}
                {uploadStatus === "Please select a video file first!" && (
                  <Alert severity="warning" sx={{ borderRadius: 2 }}>
                    {uploadStatus}
                  </Alert>
                )}

                {/* Upload button */}
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleUpload}
                  disabled={!selectedFile || uploadStatus === "uploading"}
                  size="large"
                  startIcon={<CloudUpload />}
                  sx={{ 
                    py: 1.5, 
                    mt: 2,
                    borderRadius: 2,
                    fontSize: '1.1rem',
                    background: 'linear-gradient(45deg, #27ae60, #219a52)',
                    '&:hover': {
                      background: 'linear-gradient(45deg, #219a52, #1e8449)'
                    }
                  }}
                >
                  {uploadStatus === "uploading" ? "Uploading..." : "Upload Video"}
                </Button>
              </Box>

              {/* WebSocket Connection Controls */}
              <Box sx={{ 
                mt: 5, 
                pt: 3, 
                borderTop: '2px dashed #e0e0e0',
                textAlign: 'center'
              }}>
                <Typography variant="h5" gutterBottom sx={{ fontWeight: '600', color: '#2c3e50' }}>
                  Real-time Detection
                </Typography>
                
                <Box sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  gap: 2, 
                  mb: 2 
                }}>
                  <Chip 
                    icon={connected ? <Link /> : <LinkOff />}
                    label={`Status: ${connected ? "Connected" : "Disconnected"}`}
                    color={connected ? "success" : "default"}
                    variant="filled"
                    sx={{ fontSize: '1rem', px: 1 }}
                  />
                  
                  <IconButton 
                    onClick={connectWebSocket} 
                    disabled={connected}
                    color="primary"
                    size="large"
                    sx={{ 
                      background: 'linear-gradient(45deg, #3498db, #2980b9)',
                      color: 'white',
                      '&:hover': { background: 'linear-gradient(45deg, #2980b9, #2471a3)' }
                    }}
                  >
                    <PlayArrow />
                  </IconButton>
                  
                  <IconButton 
                    onClick={disconnectWebSocket} 
                    disabled={!connected}
                    color="error"
                    size="large"
                    sx={{ 
                      background: 'linear-gradient(45deg, #e74c3c, #c0392b)',
                      color: 'white',
                      '&:hover': { background: 'linear-gradient(45deg, #c0392b, #a93226)' }
                    }}
                  >
                    <Stop />
                  </IconButton>
                </Box>
                
                <Typography variant="body1" color="text.secondary">
                  {connected 
                    ? "Receiving real-time detection alerts" 
                    : "Connect to start receiving detection alerts"
                  }
                </Typography>
              </Box>
            </Paper>
          </Grid>

          {/* Right Panel - Detection Alerts */}
          <Grid item xs={12} md={6} lg={5}>
            <Paper 
              elevation={8}
              sx={{
                p: 4,
                height: "100%",
                display: "flex",
                flexDirection: "column",
                borderRadius: 3,
                background: 'white',
                boxShadow: '0 10px 30px rgba(0,0,0,0.1)',
              }}
            >
              <Typography 
                variant="h4" 
                gutterBottom 
                sx={{ 
                  fontWeight: '600', 
                  mb: 3, 
                  color: '#2c3e50',
                  textAlign: 'center'
                }}
              >
                Detection Alerts
              </Typography>
              
              <Card
                sx={{
                  p: 3,
                  backgroundColor: "#f9f9f9",
                  flexGrow: 1,
                  overflowY: "auto",
                  minHeight: "400px",
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: alerts.length === 0 ? 'center' : 'flex-start',
                  borderRadius: 2,
                  border: '2px dashed #e0e0e0'
                }}
              >
                {alerts.length === 0 ? (
                  <Box 
                    sx={{ 
                      display: 'flex', 
                      justifyContent: 'center', 
                      alignItems: 'center', 
                      height: '100%',
                      color: '#7f8c8d',
                      flexDirection: 'column',
                      gap: 2
                    }}
                  >
                    <LinkOff sx={{ fontSize: 60, opacity: 0.3 }} />
                    <Typography variant="h6" align="center">
                      No alerts yet. Connect to start receiving alerts.
                    </Typography>
                  </Box>
                ) : (
                  <>
                    {alerts.map((alert, index) => (
                      <Box
                        key={index}
                        sx={{
                          mb: 2,
                          p: 2,
                          borderRadius: 2,
                          backgroundColor: alert.status === "ALERT" ? "#ffebee" : "#e8f5e9",
                          borderLeft: `5px solid ${alert.status === "ALERT" ? "#e74c3c" : "#27ae60"}`,
                          boxShadow: '0 2px 5px rgba(0,0,0,0.05)'
                        }}
                      >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: '#2c3e50' }}>
                            Frame: {alert.frame}
                          </Typography>
                          <Chip 
                            label={alert.status} 
                            size="medium"
                            color={alert.status === "ALERT" ? "error" : "success"}
                            sx={{ fontWeight: 'bold' }}
                          />
                        </Box>
                        
                        <Typography variant="body1" sx={{ mt: 1, color: '#34495e' }}>
                          <strong>Label:</strong> {alert.label}
                        </Typography>
                        
                        {alert.top_class && (
                          <Typography variant="body1" sx={{ color: '#34495e' }}>
                            <strong>Top Class:</strong> {alert.top_class}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </>
                )}
              </Card>
              
              {alerts.length > 0 && (
                <Button 
                  variant="outlined" 
                  onClick={() => setAlerts([])} 
                  sx={{ 
                    mt: 3, 
                    alignSelf: 'center',
                    borderRadius: 2,
                    px: 3
                  }}
                >
                  Clear All Alerts
                </Button>
              )}
            </Paper>
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
};

export default VideoAnalysisDashboard;