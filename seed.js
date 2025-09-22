// Clear existing data
//     await User.deleteMany({});
//     await Document.deleteMany({});
//     await Assignment.deleteMany({});
//     // await AuditLog.deleteMany({});
//     console.log("completed first part");

// Create sample users
//     const uploader = await User.create({
//       email: "uploader@test.com",
//       name: "Uploader User", // Add name
//       password: await bcrypt.hash("password123", 10),
//       role: "UPLOADER",
//     });

//USING API ENDPOINT
//     const signer = await User.create({
//       email: "signer@test.com",
//       name: "Signer User", // Add name
//       password: await bcrypt.hash("password123", 10),
//       role: "SIGNER",
//     });

// Create sample documents
//     const documents = await Document.create([
//       {
//         uploaderId: '68cfecf1ad1f7b050355528a',
//         originalUrl: `https://${
//           process.env.AWS_S3_BUCKET
//         }.s3.amazonaws.com/pdfs/${uploader._id}/${Date.now()}_sample1.pdf`,
//         status: "PENDING",
//         signatureFields: [
//           { type: "signature", x: 100, y: 100, page: 1 },
//           { type: "name", x: 100, y: 50, page: 1 },
//         ],
//       },
//       {
//         uploaderId: uploader._id,
//         originalUrl: `https://${
//           process.env.AWS_S3_BUCKET
//         }.s3.amazonaws.com/pdfs/${uploader._id}/${Date.now()}_sample2.pdf`,
//         status: "PENDING",
//       },
//     ]);

// Create sample assignments
//     const assignment = await Assignment.create(
// {
//       documentId: 68cff1e41fcfcb2ac296beac,
//       signerId: signer._id,
//     }
// );
