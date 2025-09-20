const express = require("express");
const { body, param, validationResult } = require("express-validator");
const { PDFDocument } = require("pdf-lib");
const multer = require("multer");
const Document = require("../models/Document");
const Assignment = require("../models/Assignment");
const User = require("../models/User");
const authMiddleware = require("../middleware/auth");
const router = express.Router();
const fs = require("fs");

// Configure AWS S3
const { s3, bucket } = require("../config/s3");
// // const s3 = new AWS.S3({
// //   accessKeyId: process.env.AWS_ACCESS_KEY_ID,
// //   secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
// });

// Configure Multer for file uploads
const upload = require("./pdfUploadS3");
// Upload a PDF (Uploader only) to s3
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

      //  Upload to S3
      const params = {
        Bucket: bucket,
        Key: `pdfs/${Date.now()}_${req.file.originalname}`,
        Body: req.file.buffer,
        ContentType: "application/pdf",
      };
      const { Location } = await s3.upload(params).promise(); //get location of file in s3 bucket

      //  Save document metadata
      const document = new Document({
        uploaderId,
        originalUrl: Location, //url is the address of file in s3
        signatureFields: signatureFields || [],
        status: "PENDING",
      });
      await document.save();

      //  Optional AuditLog
      /*
      await new AuditLog({
        documentId: document._id,
        userId: uploaderId,
        action: "UPLOADED",
        details: `Uploaded PDF: ${req.file.originalname}`,
      }).save();
      */

      res.status(201).json({ document });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

////////////////////////////UPLOAD LOCALLY/////////////////////////////
// const upload = require("./pdfUploadLocally");
// router.post(
//   "/upload",
//   authMiddleware(["UPLOADER"]),
//   upload.single("file"),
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
/////////////////////////////////////////////////////////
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

//FETCHED THE DOC FROM S3-> Sign THE documentS ->AND SAVES THE DOC TO S3 (Signer only)
// Allows Signers to submit a signed PDF with signature, name, email, and date.
// router.post("/:id/sign", authMiddleware(["SIGNER"]), async (req, res) => {
//   try {
//     const { signature, name, email, date } = req.body;
//     const document = await Document.findById(req.params.id);
//     if (!document) {
//       return res.status(404).json({ message: "Document not found" });
//     }
//     if (document.status !== "PENDING") {
//       return res
//         .status(400)
//         .json({ message: "Document is not in PENDING status" });
//     }

//     // Verify Signer is assigned this DOC.
//     const assignment = await Assignment.findOne({
//       documentId: req.params.id,
//       signerId: req.user.id,
//     });
//     if (!assignment) {
//       return res
//         .status(403)
//         .json({ message: "Unauthorized: Not assigned to you" });
//     }

//     // Fetch original PDF from S3
//     const s3Params = {
//       Bucket: bucket,
//       Key: document.originalUrl.split("/").pop(), //fetch only the URL part
//     };
//     // getObject retrieves the PDF file as a buffer (Body) from S3
//     const { Body } = await s3.getObject(s3Params).promise();

//     // Embed signature and fields using pdf-lib
//     // The PDF buffer (Body) is loaded into pdf-lib
//     // pdfDoc => represents an editable PDF.
//     const pdfDoc = await PDFDocument.load(Body);
//     const page = pdfDoc.getPage(0); // Assume signature on first page
//     const signatureImage = await pdfDoc.embedPng(
//       Buffer.from(signature, "base64")
//     );
//     page.drawImage(signatureImage, {
//       x: 100,
//       y: 100,
//       width: 100,
//       height: 50,
//     });
//     //draw Signer's NAME below the sign
//     page.drawText(name, { x: 100, y: 50 });

//     const pdfBytes = await pdfDoc.save();

//     // Upload signed PDF to S3
//     const signedKey = `signed/${Date.now()}_${s3Params.Key}`;
//     const uploadParams = {
//       Bucket: bucket,
//       Key: signedKey,
//       Body: pdfBytes,
//       ContentType: "application/pdf",
//     };
//     const { Location } = await s3.upload(uploadParams).promise();

//     // Update document and assignment
//     document.signedUrl = Location;
//     document.status = "SIGNED";
//     await document.save();

//     assignment.signedAt = new Date();
//     await assignment.save();

//     // res.json({ document });
//     res.json({
//       message: "Document signed successfully",
//       // signedFilePath: outputPdfPath,
//     });
//   } catch (error) {
//     res.status(500).json({ message: error.message });
//   }
// });

//THIS ROUTE TAKES THE DOC FROM THE LOCAL SERVER AND SAVES IT LOCALLY
//sample pdf is attached at the root level.
router.post("/:id/sign", authMiddleware(["SIGNER"]), async (req, res) => {
  try {
    console.log("checked here");
    const { signature, name, email, date } = req.body;

    const document = await Document.findById(req.params.id);
    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    // Verify document is in PENDING state
    if (document.status !== "PENDING") {
      return res
        .status(400)
        .json({ message: "Document is not in PENDING status" });
    }

    //  Verify signer assignment
    const assignment = await Assignment.findOne({
      documentId: req.params.id,
      signerId: req.user.id,
    });
    if (!assignment) {
      return res
        .status(403)
        .json({ message: "Unauthorized: Not assigned to you" });
    }

    //  Define input and output file paths
    const inputPdfPath = "./samplePDF.pdf";
    const outputPdfPath = `./signed_${req.params.id}.pdf`;

    //  Load the input PDF
    const pdfBytes = fs.readFileSync(inputPdfPath);
    const pdfDoc = await PDFDocument.load(pdfBytes);

    //  Get the first page
    const page = pdfDoc.getPage(0);

    //  Embed signature image (base64 -> buffer)
    const base64Data = signature.replace(/^data:image\/png;base64,/, "");
    const signatureImage = await pdfDoc.embedPng(
      Buffer.from(base64Data, "base64")
    );

    // Draw signature & signer info
    page.drawImage(signatureImage, {
      x: 100,
      y: 100,
      width: 100,
      height: 50,
    });

    page.drawText(`Signed by: ${name}`, { x: 100, y: 50, size: 7 });
    page.drawText(`Email: ${email}`, { x: 100, y: 35, size: 7 });
    page.drawText(`Date: ${date}`, { x: 100, y: 20, size: 5 });

    // Save new signed PDF
    const signedPdfBytes = await pdfDoc.save();
    fs.writeFileSync(outputPdfPath, signedPdfBytes);

    console.log("✅ Signed PDF saved to:", outputPdfPath);

    //  Update Assignment
    // assignment.status = "SIGNED";
    // assignment.signedAt = new Date();
    // assignment.signedBy = { name, email };
    // await assignment.save();

    // //  Check if all assignments are signed
    // const pendingAssignments = await Assignment.find({
    //   documentId: req.params.id,
    //   status: "PENDING",
    // });

    // if (pendingAssignments.length === 0) {
    //   document.status = "SIGNED";
    //   document.signedAt = new Date();
    // }
    // await document.save();

    // Return response
    res.json({
      message: "Document signed successfully",
      signedFilePath: outputPdfPath,
      document,
      assignment,
    });
  } catch (error) {
    console.error("❌ Error signing PDF:", error);
    res.status(500).json({ message: error.message });
  }
});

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
