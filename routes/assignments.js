//Assigning a document to a Signer
// listing assignments for a Signer
// retrieving assignment details.

const express = require("express");
const { body, param, validationResult } = require("express-validator");
const Assignment = require("../models/Assignment");
const Document = require("../models/Document");
const User = require("../models/User");
// const AuditLog = require("../models/AuditLog");
const authMiddleware = require("../middleware/auth");
const router = express.Router();
const mongoose = require("mongoose");

// Create an assignment (Uploader-user assigns a document to a Signer)
// Input from frontEND: { documentId, signerEmail }.
// from signerEmail-> signerId will be fetched
// / POST /api/assignments - Assign a document to a signer
// router.post("/", authMiddleware(["UPLOADER"]), async (req, res) => {
//   try {
//     console.log(req.body);
//     const { documentId, signerId } = req.body;

//     console.log("s: " + signerId);

//     // Validate request body
//     if (!documentId || !signerId) {
//       return res
//         .status(400)
//         .json({ message: "documentId and signerId are required" });
//     }

//     // Check if document exists and belongs to the uploader
//     const document = await Document.findOne({
//       _id: documentId,
//       uploaderId: req.user.id,
//     });
//     if (!document) {
//       return res
//         .status(404)
//         .json({ message: "Document not found or you are not authorized" });
//     }

//     // Check if document is already signed
//     if (document.status === "SIGNED") {
//       return res.status(400).json({ message: "Document is already signed" });
//     }

//     // Check if signer exists and has SIGNER role
//     const signer = await User.findOne({ _id: signerId, role: "SIGNER" });
//     if (!signer) {
//       return res
//         .status(404)
//         .json({ message: "Signer not found or not a SIGNER role" });
//     }

//     // Check for existing assignment
//     const existingAssignment = await Assignment.findOne({
//       documentId,
//       signerId,
//     });
//     if (existingAssignment) {
//       return res
//         .status(400)
//         .json({ message: "Document already assigned to this signer" });
//     }

//     // Create new assignment
//     const assignment = new Assignment({
//       documentId,
//       signerId,
//       createdAt: new Date(),
//       updatedAt: new Date(),
//     });
//     await assignment.save();

//     res.status(201).json({ assignment });
//   } catch (error) {
//     console.error("Assignment creation error:", error.message);
//     res.status(500).json({ message: "Server error: " + error.message });
//   }
// });
router.post("/", authMiddleware(["UPLOADER"]), async (req, res) => {
  try {
    console.log(req.body);
    const { documentId, emailId } = req.body;

    console.log(req.body);

    // Validate request body
    if (!documentId || !emailId) {
      return res
        .status(400)
        .json({ message: "documentId and emailId are required" });
    }

    // Validate documentId format
    if (!mongoose.isValidObjectId(documentId)) {
      return res.status(400).json({ message: "Invalid documentId" });
    }

    // Check if document exists and belongs to the uploader
    const document = await Document.findOne({
      _id: documentId,
      uploaderId: req.user.id,
    });
    if (!document) {
      return res
        .status(404)
        .json({ message: "Document not found or you are not authorized" });
    }

    // Check if document is already signed
    if (document.status === "SIGNED") {
      return res.status(400).json({ message: "Document is already signed" });
    }

    // Check if signer exists and has SIGNER role
    const signer = await User.findOne({ email: emailId, role: "SIGNER" });
    if (!signer) {
      return res
        .status(404)
        .json({ message: "Signer not found or not a SIGNER role" });
    }

    // Check for existing assignment
    const existingAssignment = await Assignment.findOne({
      documentId,
      signerId: signer._id,
    });
    if (existingAssignment) {
      return res
        .status(400)
        .json({ message: "Document already assigned to this signer" });
    }

    // Create new assignment
    const assignment = new Assignment({
      documentId,
      signerId: signer._id,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await assignment.save();

    res.status(201).json({ assignment });
  } catch (error) {
    console.error("Assignment creation error:", error.message);
    res.status(500).json({ message: "Server error: " + error.message });
  }
});

// Get all documents assigned to the authenticated Signer.
router.get("/", authMiddleware(["SIGNER"]), async (req, res) => {
  try {
    //Find all assignments with signerId ===  user.id.
    const assignments = await Assignment.find({ signerId: req.user.id })
      .populate({
        path: "documentId",
        select: "originalUrl status signatureFields createdAt",
        populate: {
          path: "uploaderId",
          select: "email",
        },
      })
      .sort({ createdAt: -1 });

    res.json({ assignments });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get specific assignment details (optional)
router.get(
  "/:id",
  authMiddleware(["SIGNER", "UPLOADER"]),
  [param("id").isMongoId().withMessage("Invalid assignment ID")],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const assignment = await Assignment.findById(req.params.id).populate({
        path: "documentId",
        select: "originalUrl status signatureFields createdAt",
        populate: {
          path: "uploaderId",
          select: "email",
        },
      });

      if (!assignment) {
        return res.status(404).json({ message: "Assignment not found" });
      }

      // Ensure user is either the assigned Signer or the document's Uploader
      const document = await Document.findById(assignment.documentId);
      if (
        assignment.signerId.toString() !== req.user.id &&
        document.uploaderId.toString() !== req.user.id
      ) {
        return res
          .status(403)
          .json({ message: "Unauthorized: Not assigned or uploader" });
      }

      res.json({ assignment });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

module.exports = router;
