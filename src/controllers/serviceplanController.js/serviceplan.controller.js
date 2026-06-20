import mongoose from "mongoose";
import servicePlanModel from "../../models/serviceplan.model.js";


export const getAllServicePlans = async (req, res) => {
    try {
        const admin_id = req.admin?._id;
        if (!admin_id) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        const servicePlans = await servicePlanModel.find();
        if (!servicePlans) {
            return res.status(404).json({ message: "No service plans found" });
        }

        res.status(200).json({
            success: true,
            message: "Service plans fetched successfully",
            servicePlans
        });
    } catch (error) {
        console.log(error);

        res.status(500).json({ message: "Internal Server Error" });
    }
};



export const editServicePlan = async (req, res) => {
    try {

        const admin_id = req.admin?._id;
        if (!admin_id) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }


        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid service plan id" });
        }

        const { title, description, benefits, fee } = req.body;
        const updates = {};


        if (typeof title !== "undefined") {
            if (typeof title !== "string") {
                return res.status(400).json({ success: false, message: "title must be a string" });
            }
            updates.title = title.trim();
        }


        if (typeof description !== "undefined") {
            if (typeof description !== "string") {
                return res.status(400).json({ success: false, message: "description must be a string" });
            }
            updates.description = description.trim();
        }


        if (typeof benefits !== "undefined") {
            if (!Array.isArray(benefits) || !benefits.every(b => typeof b === "string")) {
                return res.status(400).json({ success: false, message: "benefits must be an array of strings" });
            }
            updates.benefits = benefits.map(b => b.trim()).filter(Boolean); // trim & drop empties
        }

        if (typeof fee !== "undefined") {
            const num = Number(fee);
            if (!Number.isFinite(num) || num < 0) {
                return res.status(400).json({ success: false, message: "fee must be a non-negative number" });
            }
            updates.fee = num;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ success: false, message: "Nothing to update" });
        }

        const updated = await servicePlanModel.findByIdAndUpdate(
            id,
            { $set: updates },
            { new: true, runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({ success: false, message: "Service plan not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Service plan updated successfully",
            servicePlan: updated
        });
    } catch (error) {
        console.error("editServicePlan error:", error);
        return res.status(500).json({ success: false, message: "Internal Server Error" });
    }
};
