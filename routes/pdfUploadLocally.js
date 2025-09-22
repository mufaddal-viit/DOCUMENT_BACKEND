// // multer Config.js
// //saves the file into local storage.

// const multer = require("multer");
// const path = require("path");
// const fs = require("fs");

// // Ensure upload directories exist
// const pdfsDir = path.join(__dirname, "../uploads/pdfs");
// const signedDir = path.join(__dirname, "../Uploads/signed");
// (async () => {
//   await fs.mkdir(pdfsDir, { recursive: true });
//   await fs.mkdir(signedDir, { recursive: true });
// })();

// // Configure Multer for local storage
// const storage = multer.diskStorage({
//   destination: (req, file, cb) => {
//     cb(null, pdfsDir); // Directly use pre-created directory
//   },
//   filename: (req, file, cb) => {
//     const documentId = new mongoose.Types.ObjectId().toString();
//     cb(null, `${documentId}.pdf`);
//   },
// });
// const upload = multer({
//   storage,
//   limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
//   fileFilter: (req, file, cb) => {
//     if (file.mimetype === "application/pdf") {
//       cb(null, true);
//     } else {
//       cb(new Error("File must be a PDF"), false);
//     }
//   },
// });

// module.exports = upload;

// // // Create uploads directory if it doesn't exist
// // const uploadDir = path.join(__dirname, "uploads");
// // if (!fs.existsSync(uploadDir)) {
// //   fs.mkdirSync(uploadDir);
// // }

// // const storage = multer.diskStorage({
// //   destination: function (req, file, cb) {
// //     cb(null, uploadDir);
// //   },
// //   filename: function (req, file, cb) {
// //     const ext = path.extname(file.originalname);
// //     const filename = `${file.originalname}`;
// //     cb(null, filename);
// //   },
// // });

// // const fileFilter = function (req, file, cb) {
// //   if (file.mimetype === "application/pdf") {
// //     cb(null, true);
// //   } else {
// //     cb(new Error("Only PDF files are allowed!"), false);
// //   }
// // };

// // const upload = multer({
// //   storage: storage,
// //   limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
// //   fileFilter: fileFilter,
// // });

// // module.exports = upload;

// // // const multer = require("multer");
// // // // const path = require("path");
// // // const upload = multer({
// // //   dest: "ALL/",
// // // });
// // // module.exports = upload;
