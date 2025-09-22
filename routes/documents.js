const express = require("express");
const { body, param, validationResult } = require("express-validator");
const { PDFDocument } = require("pdf-lib");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const fsp = require("fs").promises;
const Document = require("../models/Document");
const Assignment = require("../models/Assignment");
const authMiddleware = require("../middleware/auth");
const router = express.Router();
const mongoose = require("mongoose");

// Configure AWS S3
// const { s3, bucket } = require("../config/s3");
// // const s3 = new AWS.S3({
// //   accessKeyId: procupload.single("file"), // Middleware to handle `multipart/form-data` uploadsess.env.AWS_ACCESS_KEY_ID,
// //   secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
// });

////////////////////////////UPLOAD S3/////////////////////////////
// Configure Multer for file uploads
/*
const upload = require("./pdfUploadS3");
router.post(
  "/upload",
  authMiddleware(["UPLOADER"]),
  upload.single("file"), // Middleware to handle `multipart/form-data` uploads

  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }
      // const { originalname } = req.file;
      console.log("🔍 A File Uploaded");

      //  Parse signatureFields (from multipart/form-data it's a string)
      let signatureFields = [];
      if (req.body.signatureFields) {
        try {
          signatureFields = JSON.parse(req.body.signatureFields);
        } catch (err) {
          return res
            .status(400)
            .json({ message: "Invalid signatureFields format. Must be JSON." });
        }
      }
      //-------------------------
      //  Upload to S3
      // const params = {
      //   Bucket: bucket,
      //   Key: `pdfs/${Date.now()}_${req.file.originalname}`,
      //   Body: req.file.buffer,
      //   ContentType: "application/pdf",
      // };
      // const { Location } = await s3.upload(params).promise(); //get location of file in s3 bucket

      //  Save document metadata
      const Location = "htp://s3bucketURL";
      const document = new Document({
        uploaderId: req.user.id,
        originalUrl: Location, //url is the address of file in s3
        signatureFields: signatureFields || [],
        status: "PENDING",
      });
      await document.save();

      //  Optional AuditLog
      
      // await new AuditLog({
      //   documentId: document._id,
      //   userId: uploaderId,
      //   action: "UPLOADED",
      //   details: `Uploaded PDF: ${req.file.originalname}`,
      // }).save();
      

      res.status(201).json({ document });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);
*/

////////////////////////////UPLOAD LOCALLY/////////////////////////////
// const upload = require("./pdfUploadLocally");
// Ensure upload directories exist
// const pdfsDir = path.join(__dirname, "./uploads/pdfs");
// const signedDir = path.join(__dirname, "./uploads/signed"); // use consistent lowercase

// (async () => {
//   await fs.mkdir(pdfsDir, { recursive: true });
//   await fs.mkdir(signedDir, { recursive: true });
// })();

const pdfsDir = path.join(__dirname, "uploads/pdfs");
const signedDir = path.join(__dirname, "uploads/signed");

// Configure Multer for local storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, pdfsDir); // save in uploads/pdfs
  },
  filename: (req, file, cb) => {
    const documentId = new mongoose.Types.ObjectId().toString();
    cb(null, `${documentId}.pdf`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("File must be a PDF"), false);
    }
  },
});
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

/*
////////////////////////////FETCH DOC FROM S3/////////////////////////////
// -> Sign THIS documentS ->AND SAVES IT TO S3 (Signer only)
// Allows Signers to submit a signed PDF with signature, name, email, and date.
router.post("/:id/sign", authMiddleware(["SIGNER"]), async (req, res) => {
  try {
    const { signature, name, email, date } = req.body;
    const document = await Document.findById(req.params.id);
    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }
    if (document.status !== "PENDING") {
      return res
        .status(400)
        .json({ message: "Document is not in PENDING status" });
    }

    // Verify Signer is assigned this DOC.
    const assignment = await Assignment.findOne({
      documentId: req.params.id,
      signerId: req.user.id,
    });
    if (!assignment) {
      return res
        .status(403)
        .json({ message: "Unauthorized: Not assigned to you" });
    }

    // Fetch original PDF from S3
    const s3Params = {
      Bucket: bucket,
      Key: document.originalUrl.split("/").pop(), //fetch only the URL part
    };
    // getObject retrieves the PDF file as a buffer (Body) from S3
    const { Body } = await s3.getObject(s3Params).promise();

    // Embed signature and fields using pdf-lib
    // The PDF buffer (Body) is loaded into pdf-lib
    // pdfDoc => represents an editable PDF.
    const pdfDoc = await PDFDocument.load(Body);
    const page = pdfDoc.getPage(0); // Assume signature on first page
    const signatureImage = await pdfDoc.embedPng(
      Buffer.from(signature, "base64")
    );
    page.drawImage(signatureImage, {
      x: 100,
      y: 100,
      width: 100,
      height: 50,
    });
    //draw Signer's NAME below the sign
    page.drawText(name, { x: 100, y: 50 });

    const pdfBytes = await pdfDoc.save();

    // Upload signed PDF to S3
    const signedKey = `signed/${Date.now()}_${s3Params.Key}`;
    const uploadParams = {
      Bucket: bucket,
      Key: signedKey,
      Body: pdfBytes,
      ContentType: "application/pdf",
    };
    const { Location } = await s3.upload(uploadParams).promise();

    // Update document and assignment
    document.signedUrl = Location;
    document.status = "SIGNED";
    await document.save();

    assignment.signedAt = new Date();
    await assignment.save();

    // res.json({ document });
    res.json({
      message: "Document signed successfully",
      // signedFilePath: outputPdfPath,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

*/

////////////////////////////FETCH DOC LOCALLY/////////////////////////////
//sample pdf is attached at the root level.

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
    const pdfPath = path.join(__dirname, document.originalUrl);
    // const pdfPath =
    //   "C:\\Users\\DELL\\IdeaProjects\\jumat01\\frontend\\reactApps\\signingPDF\\backend\\routes\\uploads\\pdfs\\68d1166a5045745194443eb7.pdf";

    // console.log(document.originalUrl)
    console.log(pdfPath);
    let pdfBuffer;
    try {
      pdfBuffer = await fsp.readFile(pdfPath);
    } catch (err) {
      console.error("❌ File read error:", err.message);
      return res.status(404).json({ message: "signed completed" });
    }
    console.log("passed 1");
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
    console.log("passed 2");
    // Save signed PDF to signed folder
    const signedDir = path.join(__dirname, "../routes/uploads/signed");
    console.log(signedDir);
    await fsp.mkdir(signedDir, { recursive: true });
    const signedFilename = `Signed_${document.docname}.pdf`;
    const signedPath = path.join(signedDir, signedFilename);
    const pdfBytes = await pdfDoc.save();
    await fsp.writeFile(signedPath, pdfBytes);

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

// **************************************the end*************************************************
// List documents (Uploader: all their documents; Signer: assigned documents)
router.get("/", authMiddleware(["UPLOADER", "SIGNER"]), async (req, res) => {
  try {
    let documents = [];
    if (req.user.role === "UPLOADER") {
      // Uploader sees all their documents
      documents = await Document.find({ uploaderId: req.user.id }).sort({
        createdAt: -1,
      });
    } else {
      // Signer sees documents assigned to them
      const assignments = await Assignment.find({
        signerId: req.user.id,
      }).select("documentId");
      const documentIds = assignments.map((a) => a.documentId);
      documents = await Document.find({ _id: { $in: documentIds } }).sort({
        createdAt: -1,
      });
    }

    res.json({ documents });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// View a specific document (Uploader or assigned Signer)
router.get(
  "/:id",
  authMiddleware(["UPLOADER", "SIGNER"]),
  // [param("id").isMongoId().withMessage("Invalid document ID")],
  async (req, res) => {
    try {
      // const errors = validationResult(req);
      // if (!errors.isEmpty()) {
      //   return res.status(400).json({ errors: errors.array() });
      // }

      const document = await Document.findById(req.params.id).populate(
        "uploaderId",
        "email"
      );
      if (!document) {
        return res.status(404).json({ message: "Document not found" });
      }

      // Check authorization
      if (
        req.user.role === "UPLOADER" &&
        document.uploaderId._id.toString() !== req.user.id
      ) {
        return res
          .status(403)
          .json({ message: "Unauthorized: Not your document" });
      }
      if (req.user.role === "SIGNER") {
        const assignment = await Assignment.findOne({
          documentId: req.params.id,
          signerId: req.user.id,
        });
        if (!assignment) {
          return res
            .status(403)
            .json({ message: "Unauthorized: Not assigned to you" });
        }
      }

      res.json({ document });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);
// Verify or reject a signed document (Uploader only)
// Allows Uploaders to accept or reject a signed document.
router.patch(
  "/:id/verify",
  authMiddleware(["UPLOADER"]),
  [
    param("id").isMongoId().withMessage("Invalid document ID"),
    body("action").isIn(["ACCEPT", "REJECT"]).withMessage("Invalid action"),
    body("reason").optional().isString().withMessage("Reason must be a string"),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { action, reason } = req.body;
      const document = await Document.findById(req.params.id);
      if (!document) {
        return res.status(404).json({ message: "Document not found" });
      }
      if (document.uploaderId.toString() !== req.user.id) {
        return res
          .status(403)
          .json({ message: "Unauthorized: Not your document" });
      }
      if (document.status !== "SIGNED") {
        return res
          .status(400)
          .json({ message: "Document is not in SIGNED status" });
      }

      // Update status
      document.status = action === "ACCEPT" ? "VERIFIED" : "REJECTED";
      await document.save();

      // Bonus: Log to AuditLog
      // await new AuditLog({
      //   documentId: req.params.id,
      //   userId: req.user.id,
      //   action: action === "ACCEPT" ? "VERIFIED" : "REJECTED",
      //   details: reason || `${action} by uploader`,
      // }).save();

      res.json({ document });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

module.exports = router;
