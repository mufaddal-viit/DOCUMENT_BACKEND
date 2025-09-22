// // config/db.js
// const mongoose = require("mongoose");

// const connectDB = async () => {
//   try {
//     console.log(process.env.MONGO_URI);
//     const conn = await mongoose.connect(process.env.MONGO_URI, {
//       useNewUrlParser: true,
//       useUnifiedTopology: true,
//     });

//     console.log(`✅ MongoDB connected: ${conn.connection.host}`);
//   } catch (error) {
//     console.error("❌ MongoDB connection error:", error.message);
//     process.exit(1); // Stop the app if DB connection fails
//   }
// };

// module.exports = connectDB;

//CONNECT DB=> MONGODB ATLAS
const mongoose = require("mongoose");
require("dotenv").config();
const uri = process.env.MONGO_URI;
// "mongodb+srv://mufaddal21810212_db_user:dni46W6o23n3d2vr@cluster01.7wr7ygz.mongodb.net/DOCUMENTSIGNPDF?retryWrites=true&w=majority&appName=Cluster01";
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

module.exports = connectDB;
