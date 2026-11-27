const express = require("express");
const controller = require("../controllers/userController");
const asyncHandler = require("../utils/asyncHandler");
const validate = require("../middleware/validate");
const schemas = require("../validation/schemas");
const { authenticate, authorize, requireMemberManagement, requireExport } = require("../middleware/authMiddleware");
const { ROLES } = require("../constants");

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR));
router.get("/", validate(schemas.listQuery), asyncHandler(controller.list));
router.get("/export", requireExport, asyncHandler(controller.exportAll));
router.patch("/:id/permissions", authorize(ROLES.SUPER_ADMIN), validate(schemas.userPermissions), asyncHandler(controller.updatePermissions));
router.patch("/:id", requireMemberManagement, validate(schemas.userUpdate), asyncHandler(controller.update));
router.delete("/:id", requireMemberManagement, validate(schemas.idParam), asyncHandler(controller.remove));

module.exports = router;
