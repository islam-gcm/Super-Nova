const express = require("express");
const controller = require("../controllers/applicationController");
const asyncHandler = require("../utils/asyncHandler");
const validate = require("../middleware/validate");
const schemas = require("../validation/schemas");
const { authenticate, authorize } = require("../middleware/authMiddleware");
const { applicationLimiter } = require("../middleware/rateLimitMiddleware");
const { ROLES } = require("../constants");
const { requireExport } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", applicationLimiter, validate(schemas.applicationCreate), asyncHandler(controller.create));
router.get("/", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), validate(schemas.applicationList), asyncHandler(controller.list));
router.get("/export", authenticate, requireExport, asyncHandler(controller.exportAll));
router.patch("/:id/decision", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), validate(schemas.applicationDecision), asyncHandler(controller.decide));

module.exports = router;
