const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// Serve static files (your frontend)
app.use(express.static(__dirname));

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});