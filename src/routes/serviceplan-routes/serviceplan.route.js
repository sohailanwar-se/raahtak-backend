import express from "express";
const serviceplan_router = express.Router();
import auth_middleware from "../../Middlewares/authMiddleware.js";
import { editServicePlan, getAllServicePlans } from "../../controllers/serviceplanController.js/serviceplan.controller.js";


serviceplan_router.get(
    "/get-all-serviceplans",
    auth_middleware.auth_admin,
    getAllServicePlans
);
serviceplan_router.patch(
    "/edit-serviceplan/:id",
    auth_middleware.auth_admin,
    editServicePlan
);



export default serviceplan_router;