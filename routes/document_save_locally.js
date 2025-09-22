// const express = require("express");
// const { body, param, validationResult } = require("express-validator");
// const { PDFDocument } = require("pdf-lib");
// const Document = require("../models/Document");
// const Assignment = require("../models/Assignment");
// const authMiddleware = require("../middleware/auth");
// const router = express.Router();
// const fs = require("fs");

// const upload = require("./pdfUploadLocally");
// router.post(
//   "/savelocally",
//   authMiddleware(["UPLOADER"]),
//   upload.single("file"), //FILE SAVED ON SERVER
//   (req, res) => {
//     if (!req.file) {
//       return res
//         .status(400)
//         .json({ error: "No file uploaded or file is not a PDF" });
//     }

//     res.json({
//       message: "File uploaded successfully!",
//       fileUrl: req.file.location, // S3 file URL
//     });
//   }
// );

const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs").promises;
const { PDFDocument } = require("pdf-lib");
const Document = require("../models/Document");
const Assignment = require("../models/Assignment");
const authMiddleware = require("../middleware/authMiddleware");
const mongoose = require("mongoose");

// Configure Multer for local storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, "../uploads/pdfs");
    fs.mkdir(uploadDir, { recursive: true })
      .then(() => cb(null, uploadDir))
      .catch((err) => cb(err));
  },
  filename: (req, file, cb) => {
    const documentId = new mongoose.Types.ObjectId().toString();
    cb(null, `${documentId}.pdf`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("File must be a PDF"), false);
    }
  },
});

// POST /api/documents/upload - Upload a PDF and save metadata to MongoDB
router.post(
  "/upload",
  authMiddleware(["UPLOADER"]),
  upload.single("file"),
  async (req, res) => {
    try {
      // Validate request
      if (!req.file) {
        return res
          .status(400)
          .json({ message: "No file uploaded or file is not a PDF" });
      }

      // Parse signatureFields (optional)
      let signatureFields = [];
      if (req.body.signatureFields) {
        try {
          signatureFields = JSON.parse(req.body.signatureFields);
          if (!Array.isArray(signatureFields)) {
            return res
              .status(400)
              .json({ message: "signatureFields must be an array" });
          }
        } catch (err) {
          return res
            .status(400)
            .json({ message: "Invalid signatureFields format. Must be JSON." });
        }
      }

      // Save document to MongoDB
      const documentId = req.file.filename.replace(".pdf", "");
      const document = new Document({
        uploaderId: req.user.id,
        originalUrl: path.join("/uploads/pdfs", `${documentId}.pdf`),
        docname: documentId,
        signatureFields: signatureFields || [],
        status: "PENDING",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await document.save();

      res.status(201).json({ document });
    } catch (error) {
      console.error("Upload error:", error.message);
      // Clean up file if MongoDB save fails
      if (req.file) {
        await fs
          .unlink(req.file.path)
          .catch((err) => console.error("Cleanup error:", err));
      }
      res.status(500).json({ message: "Server error: " + error.message });
    }
  }
);

// POST /api/documents/:id/sign - Sign a document and save to signed folder
router.post("/:id/sign", authMiddleware(["SIGNER"]), async (req, res) => {
  try {
    const { id } = req.params;
    const { signature, name, email, date } = req.body;

    // Validate request
    if (!signature || !signature.startsWith("data:image/png;base64,")) {
      return res
        .status(400)
        .json({ message: "Valid base64 PNG signature required" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid document ID" });
    }

    // Verify document exists
    const document = await Document.findById(id);
    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }
    if (document.status !== "PENDING") {
      return res
        .status(400)
        .json({ message: "Document is not in PENDING status" });
    }

    // Verify signer is assigned
    const assignment = await Assignment.findOne({
      documentId: id,
      signerId: req.user.id,
    });
    if (!assignment) {
      return res
        .status(403)
        .json({ message: "Unauthorized: Not assigned to you" });
    }

    // Fetch original PDF from local storage
    const pdfPath = path.join(__dirname, "..", document.originalUrl);
    let pdfBuffer;
    try {
      pdfBuffer = await fs.readFile(pdfPath);
    } catch (err) {
      return res
        .status(404)
        .json({ message: "Original PDF not found on server" });
    }

    // Embed signature and fields using pdf-lib
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const signatureImage = await pdfDoc.embedPng(
      Buffer.from(signature.replace(/^data:image\/png;base64,/, ""), "base64")
    );

    // Apply signature and name based on signatureFields
    document.signatureFields.forEach((field) => {
      const page = pdfDoc.getPage(field.page - 1 || 0); // Page is 1-indexed
      if (field.type === "signature") {
        page.drawImage(signatureImage, {
          x: field.x || 100,
          y: field.y || 100,
          width: 100,
          height: 50,
        });
      } else if (field.type === "name") {
        page.drawText(name, {
          x: field.x || 100,
          y: (field.y || 100) - 10, // Below signature
          size: 12,
        });
      }
    });

    // Save signed PDF to signed folder
    const signedDir = path.join(__dirname, "../uploads/signed");
    await fs.mkdir(signedDir, { recursive: true });
    const signedFilename = `Signed_${document.docname}.pdf`;
    const signedPath = path.join(signedDir, signedFilename);
    const pdfBytes = await pdfDoc.save();
    await fs.writeFile(signedPath, pdfBytes);

    // Update document and assignment
    document.signedUrl = path.join("/uploads/signed", signedFilename);
    document.status = "SIGNED";
    document.signatureFields = document.signatureFields.map((field) => ({
      ...field,
      value:
        field.type === "signature"
          ? document.signedUrl
          : field.type === "name"
          ? name
          : field.value,
    }));
    await document.save();

    assignment.signedAt = new Date();
    await assignment.save();

    res.status(200).json({
      message: "Document signed successfully",
      document,
    });
  } catch (error) {
    console.error("Sign document error:", error.message);
    res.status(500).json({ message: "Server error: " + error.message });
  }
});

module.exports = router;
