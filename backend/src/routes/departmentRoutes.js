const express = require("express");
const controller = require("../controllers/departmentController");
const asyncHandler = require("../utils/asyncHandler");
const validate = require("../middleware/validate");
const schemas = require("../validation/schemas");
const { authenticate, authorize } = require("../middleware/authMiddleware");
const { ROLES } = require("../constants");

const router = express.Router();

router.get("/", asyncHandler(controller.list));
router.get("/admin", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), asyncHandler(controller.adminList));
router.post("/", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), validate(schemas.departmentCreate), asyncHandler(controller.create));
router.patch("/:id", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), validate(schemas.departmentUpdate), asyncHandler(controller.update));
router.delete("/:id", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), validate(schemas.idParam), asyncHandler(controller.remove));
router.put("/:id/heads", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR), validate(schemas.departmentHeads), asyncHandler(controller.setHeads));

module.exports = router;
