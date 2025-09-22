// server.js
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const uri =
  "mongodb+srv://mufaddal21810212_db_user:dni46W6o23n3d2vr@cluster01.7wr7ygz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster01";
const connectDB = async () => {
  try {
    await mongoose.connect(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ MongoDB Atlas connected using Mongoose");
  } catch (err) {
    console.error("❌ Error connecting to MongoDB:", err.message);
    process.exit(1);
  }
};

connectDB();
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  role: { type: String, default: "User" },
  createdAt: { type: Date, default: Date.now },
});
const User = mongoose.model("TestUser", userSchema);
const app = express();
// Middleware
app.use(cors());
app.use(express.json());

app.post("/users", async (req, res) => {
  try {
    const user = new User(req.body);
    await user.save();
    res.status(201).json(user);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/users", async (req, res) => {
  const users = await User.find();
  res.json(users);
});

app.get("/", (req, res) => {
  res.send("<h1>HEllo</h1>");
});
// Start server
const PORT = 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
